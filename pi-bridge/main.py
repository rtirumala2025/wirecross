"""WireCross Pi bridge: a FastAPI + WebSocket relay between the web lab and an Arduino Uno.

Two modes:
- sim:    no hardware attached. Streams short canned frames per scenario, always labelled as simulated.
- serial: reads lines from SERIAL_PORT at 115200 baud and forwards them to every connected client.

Run locally (no hardware):  SIM_MODE=true python main.py
Run on the Raspberry Pi:    SERIAL_PORT=/dev/ttyACM0 python main.py   (or SERIAL_PORT=auto)
Run on a Mac mini:          SERIAL_PORT=auto python main.py           (finds /dev/cu.usbmodem*)

Frame shapes mirror PacketFrame in web/lib/types.ts. Keep the two in sync.
"""

from __future__ import annotations

import asyncio
import fnmatch
import os
import threading
from collections.abc import AsyncIterator, Callable, Iterable, Mapping
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Annotated, Literal, NamedTuple

import serial
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, TypeAdapter, ValidationError
from serial.tools import list_ports

BAUD_RATE = 115200
SIM_DELAY_SECONDS = 0.35
# Browsers on these origins may use the bridge. Browsers block ws:// from https pages,
# so the hosted site needs wss:// (or local hosting) once Task 6 ships.
ALLOWED_ORIGINS = ["http://localhost:3000", "https://wirecross.io"]
SCENARIOS = ("uart-snooping", "ssh-credentials", "lock-replay")
PARSE_ERROR_DETAIL = "Ignored a message the bridge could not parse."

Mode = Literal["sim", "serial"]
ScenarioId = Literal["uart-snooping", "ssh-credentials", "lock-replay"]
Direction = Literal["TX", "RX", "SYS"]
Severity = Literal["info", "warn", "alert", "secure"]


# ---------- Message shapes (pydantic) ----------


class PacketFrame(BaseModel):
    timestamp: str  # ISO-8601 UTC, e.g. 2026-01-01T12:00:00.000Z
    direction: Direction
    hex: str  # space-separated uppercase bytes, "--" for SYS
    ascii: str
    raw: str  # ascii + "\n" for wire frames, ascii for SYS
    severity: Severity


class FrameMessage(BaseModel):
    type: Literal["frame"] = "frame"
    frame: PacketFrame


class StatusMessage(BaseModel):
    type: Literal["status"] = "status"
    serialConnected: bool
    detail: str | None = None


class WriteMessage(BaseModel):
    type: Literal["write"]
    data: str = Field(max_length=256)


class SubscribeMessage(BaseModel):
    type: Literal["subscribe"]
    scenarioId: ScenarioId


ClientMessage = Annotated[WriteMessage | SubscribeMessage, Field(discriminator="type")]
client_message_adapter: TypeAdapter[WriteMessage | SubscribeMessage] = TypeAdapter(ClientMessage)


# ---------- Frame construction ----------


def build_frame(direction: Direction, text: str, severity: Severity) -> PacketFrame:
    """Build one frame. Call from handlers and timers only, so timestamps are real."""
    timestamp = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    if direction == "SYS":
        return PacketFrame(
            timestamp=timestamp, direction=direction, hex="--", ascii=text, raw=text, severity=severity
        )
    hex_bytes = " ".join(f"{byte:02X}" for byte in text.encode("utf-8"))
    return PacketFrame(
        timestamp=timestamp, direction=direction, hex=hex_bytes, ascii=text, raw=f"{text}\n", severity=severity
    )


class SimLine(NamedTuple):
    direction: Direction
    text: str
    severity: Severity


# Canned output for sim mode. The real admin PIN never appears here: sim masks it as ****.
SIM_SCRIPTS: dict[ScenarioId, tuple[SimLine, ...]] = {
    "uart-snooping": (
        SimLine("TX", "[BOOT] keypad ready", "info"),
        SimLine("RX", "1234", "info"),
        SimLine("TX", "[DEBUG] comparing 1234 with ****", "warn"),
        SimLine("TX", "[LOCK] access denied", "info"),
    ),
    "ssh-credentials": (
        SimLine("SYS", "sshd: connection from 10.0.0.23 (simulated)", "info"),
        SimLine("SYS", "sshd: password authentication enabled on port 22", "warn"),
        SimLine("SYS", "sshd: authentication failed for user admin", "info"),
    ),
    "lock-replay": (
        SimLine("RX", "CMD:UNLOCK;SEQ:NONE;CRC:A1F2", "warn"),
        SimLine("SYS", "lock: unlock accepted (no sequence check)", "alert"),
    ),
}


# ---------- Runtime state ----------


@dataclass
class BridgeState:
    """Everything mutable at runtime: the client set, the serial handle and its reader thread."""

    mode: Mode
    port: str | None
    clients: set[WebSocket] = field(default_factory=set)
    # Created inside the lifespan so it binds to the running event loop.
    frames: asyncio.Queue[PacketFrame] | None = None
    serial_port: serial.Serial | None = None
    serial_error: str | None = None
    write_lock: threading.Lock = field(default_factory=threading.Lock)
    stop_reader: threading.Event = field(default_factory=threading.Event)


# Device name patterns for a USB-attached Arduino or its clone, checked in this order.
# macOS (Mac mini): cu.usbmodem = Uno's native USB, cu.usbserial = CH340/FTDI clones.
# Linux (Raspberry Pi): ttyACM = Uno's native USB, ttyUSB = CH340/FTDI clones.
USB_SERIAL_PATTERNS: tuple[str, ...] = (
    "/dev/cu.usbmodem*",
    "/dev/cu.usbserial*",
    "/dev/ttyACM*",
    "/dev/ttyUSB*",
)


def find_usb_serial_port(devices: Iterable[str]) -> str | None:
    """Return the first USB serial device by pattern order, then name, so the choice is stable."""
    names = list(devices)
    for pattern in USB_SERIAL_PATTERNS:
        matches = sorted(name for name in names if fnmatch.fnmatchcase(name, pattern))
        if matches:
            return matches[0]
    return None


def resolve_mode(
    env: Mapping[str, str], list_devices: Callable[[], list[str]] | None = None
) -> tuple[Mode, str | None]:
    """SIM_MODE=true or 1 forces sim. SERIAL_PORT=auto picks a USB serial device, falling back to sim.
    Any other SERIAL_PORT value is used as given. Unset means sim, so the bridge runs with no hardware."""
    forced_sim = env.get("SIM_MODE", "").strip().lower() in {"true", "1"}
    port = env.get("SERIAL_PORT", "").strip() or None
    if forced_sim or port is None:
        return "sim", None
    if port.lower() == "auto":
        detected = find_usb_serial_port((list_devices or list_serial_ports)())
        return ("serial", detected) if detected else ("sim", None)
    return "serial", port


def serial_ok(state: BridgeState) -> bool:
    return state.serial_port is not None and state.serial_error is None


def current_status(state: BridgeState) -> StatusMessage:
    """Be honest: say what is attached, or why nothing is."""
    if state.mode == "sim":
        return StatusMessage(
            serialConnected=False, detail="Simulated frames only: no serial device is attached."
        )
    if serial_ok(state):
        return StatusMessage(serialConnected=True, detail=f"Serial device {state.port} connected at {BAUD_RATE} baud.")
    return StatusMessage(
        serialConnected=False,
        detail=f"Serial device {state.port} is not available: {state.serial_error}. No frames are being generated.",
    )


def list_serial_ports() -> list[str]:
    try:
        return [port.device for port in list_ports.comports()]
    except Exception:  # pyserial can fail on some platforms; /health must still answer
        return []


# ---------- Serial mode ----------


def open_serial(state: BridgeState, loop: asyncio.AbstractEventLoop) -> None:
    """Open the port and start the reader thread. Failures are recorded, never faked."""
    assert state.port is not None
    try:
        state.serial_port = serial.Serial(state.port, BAUD_RATE, timeout=0.5)
    except (serial.SerialException, OSError, ValueError) as exc:
        state.serial_error = str(exc) or exc.__class__.__name__
        return
    threading.Thread(
        target=read_serial_lines, args=(state, loop), name="serial-reader", daemon=True
    ).start()


def read_serial_lines(state: BridgeState, loop: asyncio.AbstractEventLoop) -> None:
    """Worker thread: read lines and hand each one to the event loop, thread-safely."""
    port = state.serial_port
    frames = state.frames
    assert port is not None and frames is not None
    while not state.stop_reader.is_set():
        try:
            raw_line = port.readline()
        except (serial.SerialException, OSError) as exc:
            if state.stop_reader.is_set():
                return  # port closed on shutdown
            state.serial_error = str(exc)
            loop.call_soon_threadsafe(frames.put_nowait, build_frame("SYS", f"serial read failed: {exc}", "alert"))
            return
        text = raw_line.decode("utf-8", errors="replace").rstrip("\r\n")
        if text:
            loop.call_soon_threadsafe(frames.put_nowait, build_frame("RX", text, "info"))


async def broadcast_serial_frames(state: BridgeState) -> None:
    """Forward frames from the reader thread (and serial writes) to every connected client."""
    assert state.frames is not None
    while True:
        frame = await state.frames.get()
        payload = FrameMessage(frame=frame).model_dump()
        for ws in list(state.clients):
            try:
                await ws.send_json(payload)
            except Exception:  # client went away mid-send; its handler cleans up
                state.clients.discard(ws)


# ---------- Sim mode ----------


async def stream_sim_scenario(ws: WebSocket, scenario: ScenarioId) -> None:
    """Send one scenario's canned script. Cancelled on re-subscribe or disconnect."""
    lines = [SimLine("SYS", f"scenario started: {scenario} (simulated)", "info"), *SIM_SCRIPTS[scenario]]
    try:
        for line in lines:
            await asyncio.sleep(SIM_DELAY_SECONDS)
            await ws.send_json(FrameMessage(frame=build_frame(line.direction, line.text, line.severity)).model_dump())
    except Exception:  # socket closed; nothing left to send
        return


# ---------- Client message handling ----------


async def handle_write(ws: WebSocket, state: BridgeState, data: str) -> None:
    """Sim: echo a labelled RX frame. Serial: forward data + newline and echo the TX frame."""
    if state.mode == "sim":
        echo = build_frame("RX", f"echo: {data} (simulated: no device attached)", "info")
        await ws.send_json(FrameMessage(frame=echo).model_dump())
        return
    if "\n" in data or "\r" in data:
        await ws.send_json(StatusMessage(serialConnected=serial_ok(state), detail="Write rejected: one line at a time.").model_dump(exclude_none=True))
        return
    if not serial_ok(state) or state.serial_port is None or state.frames is None:
        await ws.send_json(StatusMessage(serialConnected=False, detail="Write not sent: no serial device is attached.").model_dump(exclude_none=True))
        return
    try:
        with state.write_lock:
            state.serial_port.write(f"{data}\n".encode("utf-8"))
    except (serial.SerialException, OSError) as exc:
        state.serial_error = str(exc)
        await ws.send_json(StatusMessage(serialConnected=False, detail=f"Write failed: {exc}").model_dump(exclude_none=True))
        return
    state.frames.put_nowait(build_frame("TX", data, "info"))


# ---------- App factory ----------


def create_app(env: Mapping[str, str] | None = None) -> FastAPI:
    """Build the app. Pass an explicit env mapping in tests; the module-level app reads os.environ."""
    mode, port = resolve_mode(os.environ if env is None else env)
    state = BridgeState(mode=mode, port=port)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        state.frames = asyncio.Queue()
        if state.mode == "serial":
            open_serial(state, asyncio.get_running_loop())
        broadcaster = asyncio.create_task(broadcast_serial_frames(state))
        yield
        broadcaster.cancel()
        state.stop_reader.set()
        if state.serial_port is not None:
            state.serial_port.close()

    app = FastAPI(title="WireCross Pi bridge", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["GET"], allow_headers=["*"])

    @app.get("/health")
    def health() -> dict[str, object]:
        return {
            "status": "ok",
            "mode": state.mode,
            "serialConnected": serial_ok(state),
            "serialPorts": list_serial_ports(),
            "scenarios": list(SCENARIOS),
        }

    @app.websocket("/ws")
    @app.websocket("/ws/hardware")
    async def bridge_socket(ws: WebSocket) -> None:
        # Browsers always send Origin on WebSocket handshakes. Refusing unknown origins stops
        # a random web page from driving a USB device on the local network.
        origin = ws.headers.get("origin")
        if origin is not None and origin not in ALLOWED_ORIGINS:
            await ws.close(code=1008)
            return
        await ws.accept()
        state.clients.add(ws)
        stream: asyncio.Task[None] | None = None
        try:
            await ws.send_json(current_status(state).model_dump(exclude_none=True))
            while True:
                text = await ws.receive_text()
                try:
                    message = client_message_adapter.validate_json(text)
                except ValidationError:
                    status = StatusMessage(serialConnected=serial_ok(state), detail=PARSE_ERROR_DETAIL)
                    await ws.send_json(status.model_dump(exclude_none=True))
                    continue
                if isinstance(message, WriteMessage):
                    await handle_write(ws, state, message.data)
                elif state.mode == "sim":
                    if stream is not None:
                        stream.cancel()
                    stream = asyncio.create_task(stream_sim_scenario(ws, message.scenarioId))
        except (WebSocketDisconnect, RuntimeError):
            pass  # client left, or a send raced with its close
        finally:
            state.clients.discard(ws)
            if stream is not None:
                stream.cancel()

    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
