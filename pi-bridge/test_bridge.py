"""Tests for the Pi bridge.

Run from the repo root or from pi-bridge/:
    pi-bridge/.venv/bin/python -m unittest -v pi-bridge/test_bridge.py
"""

from __future__ import annotations

import os
import sys
import unittest

# Make `main` importable whatever the working directory is.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient  # noqa: E402
from starlette.websockets import WebSocketDisconnect  # noqa: E402

from main import PARSE_ERROR_DETAIL, create_app, find_usb_serial_port, resolve_mode  # noqa: E402

SIM_ENV = {"SIM_MODE": "true"}
FRAME_KEYS = {"timestamp", "direction", "hex", "ascii", "raw", "severity"}
SCENARIOS = ["uart-snooping", "ssh-credentials", "lock-replay"]


class ResolveModeTests(unittest.TestCase):
    def test_no_port_defaults_to_sim(self) -> None:
        self.assertEqual(resolve_mode({}), ("sim", None))

    def test_serial_port_selects_serial(self) -> None:
        self.assertEqual(resolve_mode({"SERIAL_PORT": "/dev/ttyACM0"}), ("serial", "/dev/ttyACM0"))

    def test_sim_flag_wins_over_serial_port(self) -> None:
        self.assertEqual(resolve_mode({"SIM_MODE": "1", "SERIAL_PORT": "/dev/ttyACM0"}), ("sim", None))

    def test_auto_picks_mac_mini_uno(self) -> None:
        devices = lambda: ["/dev/cu.Bluetooth-Incoming-Port", "/dev/cu.usbmodem14101"]  # noqa: E731
        self.assertEqual(resolve_mode({"SERIAL_PORT": "auto"}, devices), ("serial", "/dev/cu.usbmodem14101"))

    def test_auto_falls_back_to_sim_when_no_usb_serial_device(self) -> None:
        devices = lambda: ["/dev/cu.Bluetooth-Incoming-Port"]  # noqa: E731
        self.assertEqual(resolve_mode({"SERIAL_PORT": "AUTO"}, devices), ("sim", None))


class FindUsbSerialPortTests(unittest.TestCase):
    def test_macos_usbmodem_and_usbserial_are_recognised(self) -> None:
        self.assertEqual(find_usb_serial_port(["/dev/cu.usbserial-1420"]), "/dev/cu.usbserial-1420")
        self.assertEqual(find_usb_serial_port(["/dev/cu.usbmodem2101"]), "/dev/cu.usbmodem2101")

    def test_linux_ttyacm_and_ttyusb_are_recognised(self) -> None:
        self.assertEqual(find_usb_serial_port(["/dev/ttyUSB0"]), "/dev/ttyUSB0")
        self.assertEqual(find_usb_serial_port(["/dev/ttyACM0"]), "/dev/ttyACM0")

    def test_native_uno_is_preferred_over_clone_and_stable_across_order(self) -> None:
        devices = ["/dev/ttyUSB0", "/dev/ttyACM1", "/dev/ttyACM0"]
        self.assertEqual(find_usb_serial_port(devices), "/dev/ttyACM0")
        self.assertEqual(find_usb_serial_port(reversed(devices)), "/dev/ttyACM0")

    def test_no_match_returns_none(self) -> None:
        self.assertIsNone(find_usb_serial_port(["/dev/tty.Bluetooth", "/dev/ttyS0"]))


class HealthTests(unittest.TestCase):
    def test_health_reports_sim_mode_and_scenarios(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client:
            response = client.get("/health")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["mode"], "sim")
        self.assertIs(body["serialConnected"], False)
        self.assertIsInstance(body["serialPorts"], list)
        self.assertEqual(body["scenarios"], SCENARIOS)


class WebSocketTests(unittest.TestCase):
    def test_both_endpoints_send_simulated_status_on_connect(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client:
            for path in ("/ws", "/ws/hardware"):
                with client.websocket_connect(path) as ws:
                    message = ws.receive_json()
                self.assertEqual(message["type"], "status", path)
                self.assertIs(message["serialConnected"], False, path)
                self.assertIn("simulated", message["detail"].lower(), path)

    def test_subscribe_streams_well_formed_frames(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client, client.websocket_connect("/ws") as ws:
            ws.receive_json()  # status
            ws.send_json({"type": "subscribe", "scenarioId": "uart-snooping"})
            messages = [ws.receive_json() for _ in range(2)]
        for message in messages:
            self.assertEqual(message["type"], "frame")
            self.assertEqual(set(message["frame"].keys()), FRAME_KEYS)
            self.assertIn(message["frame"]["direction"], {"TX", "RX", "SYS"})
            self.assertIn(message["frame"]["severity"], {"info", "warn", "alert", "secure"})

    def test_sim_output_never_prints_the_real_pin(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client, client.websocket_connect("/ws") as ws:
            ws.receive_json()
            ws.send_json({"type": "subscribe", "scenarioId": "uart-snooping"})
            texts = [ws.receive_json()["frame"]["ascii"] for _ in range(4)]
        self.assertFalse(any("4829" in text for text in texts))

    def test_write_in_sim_mode_echoes_labelled_rx_frame(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client, client.websocket_connect("/ws") as ws:
            ws.receive_json()
            ws.send_json({"type": "write", "data": "1234"})
            frame = ws.receive_json()["frame"]
        self.assertEqual(frame["direction"], "RX")
        self.assertEqual(frame["severity"], "info")
        self.assertIn("simulated: no device attached", frame["ascii"])

    def test_malformed_json_gets_status_and_socket_stays_usable(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client, client.websocket_connect("/ws") as ws:
            ws.receive_json()
            ws.send_text("{not json")
            status = ws.receive_json()
            self.assertEqual(status["type"], "status")
            self.assertEqual(status["detail"], PARSE_ERROR_DETAIL)
            ws.send_json({"type": "write", "data": "hello"})
            self.assertEqual(ws.receive_json()["type"], "frame")

    def test_unknown_origin_is_refused(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client:
            with self.assertRaises(WebSocketDisconnect):
                with client.websocket_connect("/ws", headers={"origin": "https://evil.example"}):
                    pass

    def test_allowed_origin_is_accepted(self) -> None:
        with TestClient(create_app(SIM_ENV)) as client:
            with client.websocket_connect("/ws", headers={"origin": "http://localhost:3000"}) as ws:
                self.assertEqual(ws.receive_json()["type"], "status")


class SerialFailureTests(unittest.TestCase):
    """Serial mode with a port that cannot be opened must say so and must not fake frames."""

    def test_unopenable_port_reports_disconnected_with_reason(self) -> None:
        missing = "/dev/wirecross-test-missing-port"
        with TestClient(create_app({"SERIAL_PORT": missing})) as client:
            health = client.get("/health").json()
            with client.websocket_connect("/ws") as ws:
                status = ws.receive_json()
        self.assertEqual(health["mode"], "serial")
        self.assertIs(health["serialConnected"], False)
        self.assertEqual(status["type"], "status")
        self.assertIs(status["serialConnected"], False)
        self.assertIn(missing, status["detail"])
        self.assertIn("No frames are being generated", status["detail"])


if __name__ == "__main__":
    unittest.main()
