"""WireCross progress API: Lambda behind an HTTP API with a Cognito JWT authorizer.

Routes (see template.yaml):
  GET  /health                    public
  GET  /progress                  signed in: rows for the caller's Cognito sub
  PUT  /progress/{scenario_id}    signed in: upsert the caller's row for one scenario

The caller's identity comes only from the verified JWT claims (`sub`). Request bodies
never choose a user id. Missing or malformed `sub` fails closed with 401.
"""

from __future__ import annotations

import base64
import json
import logging
import os
import re
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any

LOG = logging.getLogger()
LOG.setLevel(logging.INFO)

SCENARIO_IDS = frozenset({"uart-snooping", "ssh-credentials", "lock-replay"})
STATUSES = frozenset({"not_started", "in_progress", "completed"})
MAX_BODY_BYTES = 64 * 1024
MAX_PATCH_CODE_CHARS = 32 * 1024
TRANSACTION_ATTEMPTS = 3
# Aurora DSQL reports optimistic-concurrency conflicts with these SQLSTATE codes.
RETRYABLE_SQLSTATES = frozenset({"40001", "OC000", "OC001"})

PROGRESS_PATH = "/progress"
SCENARIO_PATH = re.compile(r"^/progress/([a-z0-9-]+)$")


class BadRequest(Exception):
    """Client error whose message is safe to return."""


def _json(status: int, body: Any) -> dict[str, Any]:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(body),
    }


def _method(event: dict[str, Any]) -> str:
    http = (event.get("requestContext") or {}).get("http") or {}
    return str(http.get("method") or "").upper()


def _path(event: dict[str, Any]) -> str:
    return str(event.get("rawPath") or "")


def caller_sub(event: dict[str, Any]) -> str | None:
    """Return the verified caller's Cognito sub as a canonical UUID, or None (fail closed)."""
    authorizer = (event.get("requestContext") or {}).get("authorizer") or {}
    claims = (authorizer.get("jwt") or {}).get("claims") or {}
    sub = claims.get("sub")
    if not isinstance(sub, str):
        return None
    try:
        return str(uuid.UUID(sub))
    except ValueError:
        return None


def _body_dict(event: dict[str, Any]) -> dict[str, Any]:
    raw = event.get("body") or ""
    if event.get("isBase64Encoded"):
        try:
            raw = base64.b64decode(raw).decode("utf-8")
        except (ValueError, UnicodeDecodeError) as exc:
            raise BadRequest("Body is not valid base64 UTF-8.") from exc
    if len(raw.encode("utf-8")) > MAX_BODY_BYTES:
        raise BadRequest("Body is too large.")
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise BadRequest("Body must be JSON.") from exc
    if not isinstance(data, dict):
        raise BadRequest("Body must be a JSON object.")
    return data


def _parse_progress_patch(data: dict[str, Any]) -> dict[str, Any]:
    status = data.get("status")
    if status not in STATUSES:
        raise BadRequest("status must be not_started, in_progress or completed.")

    flag_raw = data.get("flagCapturedAt")
    flag_at: datetime | None = None
    if flag_raw is not None:
        if not isinstance(flag_raw, str):
            raise BadRequest("flagCapturedAt must be an ISO-8601 string or null.")
        try:
            parsed = datetime.fromisoformat(flag_raw.replace("Z", "+00:00"))
        except ValueError as exc:
            raise BadRequest("flagCapturedAt is not a valid ISO-8601 time.") from exc
        if parsed.tzinfo is None:
            raise BadRequest("flagCapturedAt must include a timezone.")
        flag_at = parsed.astimezone(timezone.utc)

    patch_code = data.get("patchCode")
    if patch_code is not None:
        if not isinstance(patch_code, str):
            raise BadRequest("patchCode must be a string or null.")
        if len(patch_code) > MAX_PATCH_CODE_CHARS:
            raise BadRequest("patchCode is too long.")

    return {"status": status, "flag_captured_at": flag_at, "patch_code": patch_code}


def _iso(value: Any) -> str | None:
    return value.astimezone(timezone.utc).isoformat() if isinstance(value, datetime) else None


def _list_progress(conn: Any, user_id: str) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT scenario_id, status, flag_captured_at, patch_code, updated_at "
            "FROM scenario_progress WHERE user_id = %s ORDER BY scenario_id",
            (user_id,),
        )
        rows = cur.fetchall()
    progress = [
        {
            "scenarioId": scenario_id,
            "status": status,
            "flagCapturedAt": _iso(flag_at),
            "patchCode": patch_code,
            "updatedAt": _iso(updated_at),
        }
        for scenario_id, status, flag_at, patch_code, updated_at in rows
    ]
    return _json(200, {"progress": progress})


def _upsert_progress(conn: Any, user_id: str, scenario_id: str, patch: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    with conn.cursor() as cur:
        # Aurora DSQL has no foreign keys or triggers, so the upsert is a single statement.
        cur.execute(
            "INSERT INTO scenario_progress "
            "(user_id, scenario_id, status, flag_captured_at, patch_code, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, %s) "
            "ON CONFLICT (user_id, scenario_id) DO UPDATE SET "
            "status = EXCLUDED.status, "
            "flag_captured_at = EXCLUDED.flag_captured_at, "
            "patch_code = EXCLUDED.patch_code, "
            "updated_at = EXCLUDED.updated_at",
            (user_id, scenario_id, patch["status"], patch["flag_captured_at"], patch["patch_code"], now),
        )
    return _json(
        200,
        {
            "scenarioId": scenario_id,
            "status": patch["status"],
            "flagCapturedAt": _iso(patch["flag_captured_at"]),
            "patchCode": patch["patch_code"],
            "updatedAt": _iso(now),
        },
    )


def _connect_default() -> Any:
    """IAM-authenticated connection to Aurora DSQL. No static database password."""
    import boto3
    import psycopg

    endpoint = os.environ["DSQL_ENDPOINT"]
    region = os.environ.get("AWS_REGION", "us-east-2")
    user = os.environ.get("DSQL_USER", "admin")
    dbname = os.environ.get("DSQL_DATABASE", "postgres")

    dsql = boto3.client("dsql", region_name=region)
    if user == "admin":
        token = dsql.generate_db_connect_admin_auth_token(Hostname=endpoint, Region=region)
    else:
        token = dsql.generate_db_connect_auth_token(Hostname=endpoint, Region=region)

    return psycopg.connect(
        host=endpoint,
        port=5432,
        dbname=dbname,
        user=user,
        password=token,
        sslmode="require",
        connect_timeout=5,
    )


@contextmanager
def _transaction(conn: Any) -> Iterator[Any]:
    with conn.transaction():
        yield conn


def _run_in_transaction(connect: Callable[[], Any], work: Callable[[Any], dict[str, Any]]) -> dict[str, Any]:
    """Retries optimistic-concurrency conflicts, which Aurora DSQL reports instead of blocking."""
    for attempt in range(1, TRANSACTION_ATTEMPTS + 1):
        conn = connect()
        try:
            with _transaction(conn) as tx:
                return work(tx)
        except Exception as exc:  # noqa: BLE001 - classified below, then re-raised
            retryable = getattr(exc, "sqlstate", None) in RETRYABLE_SQLSTATES
            if not retryable or attempt == TRANSACTION_ATTEMPTS:
                raise
            LOG.info("retrying after concurrency conflict (attempt %s)", attempt)
        finally:
            conn.close()
    raise RuntimeError("unreachable")


def lambda_handler(event: dict[str, Any], context: Any, connect: Callable[[], Any] | None = None) -> dict[str, Any]:
    method = _method(event)
    path = _path(event)

    if method == "GET" and path == "/health":
        return _json(200, {"ok": True})

    user_id = caller_sub(event)
    if user_id is None:
        return _json(401, {"error": "unauthorized"})

    open_connection = connect or _connect_default
    try:
        if method == "GET" and path == PROGRESS_PATH:
            return _run_in_transaction(open_connection, lambda conn: _list_progress(conn, user_id))

        match = SCENARIO_PATH.match(path)
        if method == "PUT" and match:
            scenario_id = match.group(1)
            if scenario_id not in SCENARIO_IDS:
                return _json(404, {"error": "unknown scenario"})
            patch = _parse_progress_patch(_body_dict(event))
            return _run_in_transaction(
                open_connection,
                lambda conn: _upsert_progress(conn, user_id, scenario_id, patch),
            )
    except BadRequest as exc:
        return _json(400, {"error": str(exc)})
    except Exception:
        LOG.exception("progress request failed")
        return _json(500, {"error": "internal error"})

    return _json(404, {"error": "not found"})
