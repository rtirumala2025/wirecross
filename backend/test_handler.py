"""Unit tests for the progress API. They use a fake connection, so no AWS or database is needed.

Run from this folder:  python3 -m unittest -v test_handler
"""

from __future__ import annotations

import base64
import json
import unittest
from contextlib import contextmanager
from datetime import datetime, timezone

import handler

USER = "3f1c2b7e-8a4d-4c1e-9b7a-2d6e5f4a3b21"


class FakeCursor:
    def __init__(self, conn: "FakeConn") -> None:
        self.conn = conn

    def __enter__(self) -> "FakeCursor":
        return self

    def __exit__(self, *exc: object) -> None:
        return None

    def execute(self, sql: str, params: tuple = ()) -> None:
        self.conn.executed.append((" ".join(sql.split()), params))
        if self.conn.fail_times > 0:
            self.conn.fail_times -= 1
            error = Exception("conflict")
            error.sqlstate = "OC000"  # type: ignore[attr-defined]
            raise error

    def fetchall(self) -> list[tuple]:
        return self.conn.rows


class FakeConn:
    def __init__(self, rows: list[tuple] | None = None, fail_times: int = 0) -> None:
        self.rows = rows or []
        self.fail_times = fail_times
        self.executed: list[tuple[str, tuple]] = []
        self.closed = False

    def cursor(self) -> FakeCursor:
        return FakeCursor(self)

    @contextmanager
    def transaction(self):
        yield self

    def close(self) -> None:
        self.closed = True


def event(method: str, path: str, sub: str | None = USER, body: str | None = None, b64: bool = False) -> dict:
    request = {"requestContext": {"http": {"method": method}}, "rawPath": path}
    if sub is not None:
        request["requestContext"]["authorizer"] = {"jwt": {"claims": {"sub": sub}}}
    if body is not None:
        request["body"] = base64.b64encode(body.encode()).decode() if b64 else body
        request["isBase64Encoded"] = b64
    return request


def connect_to(conn: FakeConn):
    return lambda: conn


class HealthAndAuthTests(unittest.TestCase):
    def test_health_is_public(self) -> None:
        response = handler.lambda_handler(event("GET", "/health", sub=None), None, connect_to(FakeConn()))
        self.assertEqual(response["statusCode"], 200)

    def test_progress_without_sub_is_401(self) -> None:
        conn = FakeConn()
        response = handler.lambda_handler(event("GET", "/progress", sub=None), None, connect_to(conn))
        self.assertEqual(response["statusCode"], 401)
        self.assertEqual(conn.executed, [])

    def test_put_with_malformed_sub_is_401(self) -> None:
        conn = FakeConn()
        body = json.dumps({"status": "completed"})
        response = handler.lambda_handler(
            event("PUT", "/progress/uart-snooping", sub="not-a-uuid", body=body), None, connect_to(conn)
        )
        self.assertEqual(response["statusCode"], 401)
        self.assertEqual(conn.executed, [])

    def test_unknown_route_is_404(self) -> None:
        response = handler.lambda_handler(event("DELETE", "/progress"), None, connect_to(FakeConn()))
        self.assertEqual(response["statusCode"], 404)


class ListProgressTests(unittest.TestCase):
    def test_lists_only_the_callers_rows(self) -> None:
        when = datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)
        conn = FakeConn(rows=[("uart-snooping", "completed", when, "code", when)])
        response = handler.lambda_handler(event("GET", "/progress"), None, connect_to(conn))

        self.assertEqual(response["statusCode"], 200)
        body = json.loads(response["body"])
        self.assertEqual(body["progress"][0]["scenarioId"], "uart-snooping")
        self.assertEqual(body["progress"][0]["flagCapturedAt"], "2026-01-02T03:04:05+00:00")
        sql, params = conn.executed[0]
        self.assertIn("WHERE user_id = %s", sql)
        self.assertEqual(params, (USER,))
        self.assertTrue(conn.closed)


class PutProgressTests(unittest.TestCase):
    def test_upserts_for_the_caller_only(self) -> None:
        conn = FakeConn()
        body = json.dumps(
            {
                "status": "completed",
                "flagCapturedAt": "2026-01-02T03:04:05Z",
                "patchCode": "void setup() {}",
            }
        )
        response = handler.lambda_handler(
            event("PUT", "/progress/uart-snooping", body=body), None, connect_to(conn)
        )

        self.assertEqual(response["statusCode"], 200)
        sql, params = conn.executed[0]
        self.assertIn("ON CONFLICT (user_id, scenario_id) DO UPDATE", sql)
        self.assertEqual(params[0], USER)
        self.assertEqual(params[1], "uart-snooping")
        self.assertEqual(params[2], "completed")
        self.assertEqual(params[3], datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc))
        self.assertEqual(params[4], "void setup() {}")

    def test_body_cannot_choose_the_user(self) -> None:
        conn = FakeConn()
        body = json.dumps({"status": "in_progress", "userId": "00000000-0000-4000-8000-000000000000"})
        handler.lambda_handler(event("PUT", "/progress/lock-replay", body=body), None, connect_to(conn))
        self.assertEqual(conn.executed[0][1][0], USER)

    def test_rejects_unknown_status_without_touching_the_db(self) -> None:
        conn = FakeConn()
        response = handler.lambda_handler(
            event("PUT", "/progress/uart-snooping", body='{"status": "owned"}'), None, connect_to(conn)
        )
        self.assertEqual(response["statusCode"], 400)
        self.assertEqual(conn.executed, [])

    def test_rejects_unknown_scenario(self) -> None:
        response = handler.lambda_handler(
            event("PUT", "/progress/not-a-scenario", body='{"status": "completed"}'),
            None,
            connect_to(FakeConn()),
        )
        self.assertEqual(response["statusCode"], 404)

    def test_rejects_timestamp_without_timezone(self) -> None:
        response = handler.lambda_handler(
            event("PUT", "/progress/uart-snooping", body='{"status": "completed", "flagCapturedAt": "2026-01-02T03:04:05"}'),
            None,
            connect_to(FakeConn()),
        )
        self.assertEqual(response["statusCode"], 400)

    def test_rejects_oversized_body(self) -> None:
        body = json.dumps({"status": "completed", "patchCode": "x" * (handler.MAX_BODY_BYTES + 1)})
        response = handler.lambda_handler(event("PUT", "/progress/uart-snooping", body=body), None, connect_to(FakeConn()))
        self.assertEqual(response["statusCode"], 400)

    def test_rejects_patch_code_over_limit(self) -> None:
        body = json.dumps({"status": "completed", "patchCode": "x" * (handler.MAX_PATCH_CODE_CHARS + 1)})
        response = handler.lambda_handler(event("PUT", "/progress/uart-snooping", body=body), None, connect_to(FakeConn()))
        self.assertEqual(response["statusCode"], 400)

    def test_accepts_base64_encoded_body(self) -> None:
        conn = FakeConn()
        response = handler.lambda_handler(
            event("PUT", "/progress/ssh-credentials", body='{"status": "in_progress"}', b64=True),
            None,
            connect_to(conn),
        )
        self.assertEqual(response["statusCode"], 200)

    def test_rejects_non_object_body(self) -> None:
        response = handler.lambda_handler(event("PUT", "/progress/uart-snooping", body="[1, 2]"), None, connect_to(FakeConn()))
        self.assertEqual(response["statusCode"], 400)

    def test_retries_a_concurrency_conflict_then_succeeds(self) -> None:
        conn_attempts: list[FakeConn] = []

        def connect() -> FakeConn:
            conn = FakeConn(fail_times=1 if not conn_attempts else 0)
            conn_attempts.append(conn)
            return conn

        response = handler.lambda_handler(
            event("PUT", "/progress/uart-snooping", body='{"status": "completed"}'), None, connect
        )
        self.assertEqual(response["statusCode"], 200)
        self.assertEqual(len(conn_attempts), 2)
        self.assertTrue(all(conn.closed for conn in conn_attempts))

    def test_internal_errors_do_not_leak_details(self) -> None:
        class BrokenConn(FakeConn):
            def cursor(self):
                raise RuntimeError("secret host name")

        response = handler.lambda_handler(
            event("PUT", "/progress/uart-snooping", body='{"status": "completed"}'),
            None,
            connect_to(BrokenConn()),
        )
        self.assertEqual(response["statusCode"], 500)
        self.assertNotIn("secret", response["body"])


if __name__ == "__main__":
    unittest.main()
