"""Unit tests for the API. They use in-memory or fake storage, so no AWS or database is needed.

Run from backend/:  python3 -m unittest discover -s tests
"""

from __future__ import annotations

import base64
import json
import os
import sys
import unittest
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import handler  # noqa: E402

USER = "3f1c2b7e-8a4d-4c1e-9b7a-2d6e5f4a3b21"
OTHER = "00000000-0000-4000-8000-000000000000"
NOW = datetime(2026, 3, 10, 12, 0, tzinfo=timezone.utc)
LAB = "/progress/uart-snooping"  # worth 100 XP

# One working fix per lab, written by `npm run export:curriculum`.
FIXES = json.loads(Path(__file__).with_name("reference_patches.json").read_text(encoding="utf-8"))


def finished(lab="uart-snooping", **extra):
    """A completion request the API accepts."""
    return {"status": "completed", "bestPatchCode": FIXES[lab][0], **extra}


def event(method, path, sub=USER, body=None, b64=False):
    request = {"requestContext": {"http": {"method": method}}, "rawPath": path}
    if sub is not None:
        request["requestContext"]["authorizer"] = {"jwt": {"claims": {"sub": sub}}}
    if body is not None:
        text = body if isinstance(body, str) else json.dumps(body)
        request["body"] = base64.b64encode(text.encode()).decode() if b64 else text
        request["isBase64Encoded"] = b64
    return request


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.repo = handler.MemoryRepository()

    def call(self, method, path, now=NOW, **kwargs):
        response = handler.lambda_handler(event(method, path, **kwargs), None, self.repo, now)
        return response["statusCode"], json.loads(response["body"])


class AuthTests(ApiTest):
    def test_health_is_public(self):
        self.assertEqual(self.call("GET", "/health", sub=None)[0], 200)

    def test_every_data_route_fails_closed_without_a_sub(self):
        routes = [("GET", "/curriculum"), ("GET", "/profile"), ("PUT", "/profile"), ("GET", "/progress"), ("PUT", LAB)]
        for sub in (None, "", "not-a-uuid", 42):
            for method, path in routes:
                with self.subTest(method=method, path=path, sub=sub):
                    self.assertEqual(self.call(method, path, sub=sub, body={"status": "completed"})[0], 401)
        self.assertEqual((self.repo.profiles, self.repo.progress), ({}, {}))

    def test_unconfigured_database_is_503_not_memory(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            response = handler.lambda_handler(event("GET", "/progress"), None)
        self.assertEqual(response["statusCode"], 503)

    def test_stage_prefix_is_ignored(self):
        request = event("GET", "/prod/health", sub=None)
        request["requestContext"]["stage"] = "prod"
        self.assertEqual(handler.lambda_handler(request, None)["statusCode"], 200)

    def test_unknown_route_is_404(self):
        self.assertEqual(self.call("DELETE", "/progress")[0], 404)


class DeleteAccountTests(ApiTest):
    def setUp(self):
        super().setUp()
        self.removed = []

    def delete(self, sub=USER, claims=None, now=NOW, identity=None):
        request = event("DELETE", "/profile", sub=sub)
        if claims:
            request["requestContext"]["authorizer"]["jwt"]["claims"].update(claims)
        response = handler.lambda_handler(request, None, self.repo, now, identity or self.removed.append)
        return response["statusCode"], json.loads(response["body"])

    def seed(self, sub):
        self.call("PUT", "/profile", sub=sub, body={"handle": "kit"})
        self.call("PUT", LAB, sub=sub, body=finished())

    def test_missing_sub_is_401_and_deletes_nothing(self):
        self.seed(USER)
        for sub in (None, "", "not-a-uuid"):
            with self.subTest(sub=sub):
                self.assertEqual(self.delete(sub=sub)[0], 401)
        self.assertEqual((len(self.repo.profiles), len(self.repo.progress), self.removed), (1, 1, []))

    def test_removes_the_callers_rows_and_sign_in_only(self):
        self.seed(USER)
        self.seed(OTHER)
        self.assertEqual(self.delete(claims={"cognito:username": "Google_123"}), (200, {"deleted": True}))
        self.assertEqual(list(self.repo.profiles), [OTHER])
        self.assertEqual(list(self.repo.progress), [(OTHER, "uart-snooping")])
        self.assertEqual(self.removed, ["Google_123"])

    def test_no_progress_and_repeat_calls_succeed(self):
        self.assertEqual(self.delete(), (200, {"deleted": True}))
        self.assertEqual(self.delete(), (200, {"deleted": True}))
        self.assertEqual(self.removed, [USER, USER])

    def test_a_still_valid_token_cannot_recreate_rows(self):
        self.delete()
        later = NOW + timedelta(minutes=30)
        self.assertEqual(self.call("PUT", LAB, now=later, body={"status": "completed"})[0], 410)
        self.assertEqual(self.call("PUT", "/profile", now=later, body={"handle": "kit"})[0], 410)
        self.assertEqual((self.repo.profiles, self.repo.progress), ({}, {}))

    def test_a_failed_sign_in_removal_is_reported_and_can_be_retried(self):
        def broken(username):
            raise RuntimeError("cognito is down")

        self.seed(USER)
        self.assertEqual(self.delete(identity=broken)[0], 500)
        # The account still exists, so it must not be treated as deleted.
        self.assertEqual(self.repo.deleted, {})
        self.assertEqual(self.delete(), (200, {"deleted": True}))
        self.assertEqual(self.removed, [USER])

    def test_without_a_user_pool_nothing_is_deleted(self):
        with mock.patch.dict(os.environ, {"DSQL_CLUSTER_ENDPOINT": "x"}, clear=True):
            response = handler.lambda_handler(event("DELETE", "/profile"), None)
        self.assertEqual(response["statusCode"], 503)

    def test_calls_cognito_and_tolerates_an_already_deleted_user(self):
        class Gone(Exception):
            pass

        boto3 = mock.MagicMock()
        client = boto3.client.return_value
        client.exceptions.UserNotFoundException = Gone
        with mock.patch.dict(sys.modules, {"boto3": boto3}), mock.patch.dict(
            os.environ, {"COGNITO_USER_POOL_ID": "pool"}
        ):
            handler.delete_cognito_user("kit")
            client.admin_delete_user.assert_called_once_with(UserPoolId="pool", Username="kit")
            client.admin_delete_user.side_effect = Gone
            handler.delete_cognito_user("kit")

    def test_database_deletes_are_parameterised_and_scoped(self):
        conn = FakeConn()
        repo = handler.DsqlRepository(connect=lambda: conn)
        response = handler.lambda_handler(event("DELETE", "/profile"), None, repo, NOW, self.removed.append)
        self.assertEqual(response["statusCode"], 200)
        for table in ("user_lab_progress", "user_profiles"):
            self.assertIn((f"DELETE FROM wirecross.{table} WHERE user_id = %s", (USER,)), conn.executed)


class CurriculumTests(ApiTest):
    def test_serves_the_bundled_curriculum(self):
        status, body = self.call("GET", "/curriculum")
        self.assertEqual(status, 200)
        self.assertEqual(body, handler.bundled_curriculum())
        self.assertGreaterEqual(len(body["labs"]), 18)


class ProfileTests(ApiTest):
    def test_no_profile_yet(self):
        self.assertEqual(self.call("GET", "/profile"), (200, {"profile": None}))

    def test_saves_choices_and_ignores_client_xp(self):
        body = {"skillLevel": "vet", "focusTrack": "iot", "hardwareSetup": "mac-mini", "xp": 99999, "streakDays": 50}
        status, saved = self.call("PUT", "/profile", body=body)
        self.assertEqual(status, 200)
        self.assertEqual((saved["skillLevel"], saved["xp"], saved["streakDays"]), ("vet", 0, 0))
        self.assertEqual(self.call("GET", "/profile")[1]["profile"]["focusTrack"], "iot")

    def test_partial_update_keeps_other_fields(self):
        self.call("PUT", "/profile", body={"skillLevel": "basics"})
        saved = self.call("PUT", "/profile", body={"handle": "kit"})[1]
        self.assertEqual((saved["skillLevel"], saved["handle"]), ("basics", "kit"))

    def test_rejects_unknown_choices_and_long_handles(self):
        for body in ({"skillLevel": "wizard"}, {"hardwareSetup": "toaster"}, {"handle": "x" * 65}, {"handle": 5}):
            with self.subTest(body=body):
                self.assertEqual(self.call("PUT", "/profile", body=body)[0], 400)


class XpTests(ApiTest):
    def complete(self, path=LAB, tier=0, **extra):
        return self.call("PUT", path, body=finished(path.rsplit("/", 1)[-1], coachTierUsed=tier, attempts=1) | extra)[1]

    def test_tier_penalties(self):
        self.assertEqual([handler.xp_for(100, t) for t in range(4)], [100, 100, 90, 75])
        self.assertEqual(handler.xp_for(250, 3), 188)  # half rounds up, as in the web client
        self.assertEqual(handler.xp_for(150, 2), 135)

    def test_server_computes_xp(self):
        row = self.complete(tier=3, xpEarned=5000)
        self.assertEqual(row["xpEarned"], 75)
        self.assertEqual(self.call("GET", "/profile")[1]["profile"]["xp"], 75)

    def test_tier_recorded_before_completion_still_counts(self):
        self.call("PUT", LAB, body={"status": "in_progress", "coachTierUsed": 3})
        self.assertEqual(self.complete(tier=0)["xpEarned"], 75)

    def test_completion_is_permanent_and_xp_is_fixed(self):
        self.complete(tier=0)
        later = self.call("PUT", LAB, body={"status": "in_progress", "coachTierUsed": 3, "attempts": 4})[1]
        self.assertEqual((later["status"], later["xpEarned"], later["coachTierUsed"]), ("completed", 100, 0))
        self.assertEqual(later["attempts"], 4)
        self.assertEqual(self.complete(tier=3)["xpEarned"], 100)

    def test_profile_xp_sums_labs(self):
        self.complete()
        self.complete("/progress/exposed-jtag-pads", tier=2)
        self.assertEqual(self.call("GET", "/profile")[1]["profile"]["xp"], 100 + 225)

    def test_streak_counts_consecutive_days(self):
        def streak(offset):
            when = NOW + timedelta(days=offset)
            self.call("PUT", LAB, now=when, body={"status": "in_progress"})
            return self.call("GET", "/profile", now=when)[1]["profile"]["streakDays"]

        # One missed day (2 to 4) carries on; two missed days (4 to 7) start again.
        self.assertEqual([streak(0), streak(0), streak(1), streak(2), streak(4), streak(7)], [1, 1, 2, 3, 4, 1])
        stale = self.call("GET", "/profile", now=NOW + timedelta(days=10))[1]["profile"]
        self.assertEqual(stale["streakDays"], 0)


class ProgressTests(ApiTest):
    def test_lists_only_the_callers_rows(self):
        self.call("PUT", LAB, body={"status": "in_progress", "bestPatchCode": "mine"})
        self.call("PUT", LAB, sub=OTHER, body={"status": "in_progress", "bestPatchCode": "theirs"})
        rows = self.call("GET", "/progress")[1]["progress"]
        self.assertEqual([r["bestPatchCode"] for r in rows], ["mine"])

    def test_body_cannot_choose_the_user(self):
        self.call("PUT", LAB, body={"status": "in_progress", "userId": OTHER, "user_id": OTHER})
        self.assertEqual(list(self.repo.progress), [(USER, "uart-snooping")])

    def test_unknown_lab_is_404(self):
        self.assertEqual(self.call("PUT", "/progress/not-a-lab", body={"status": "completed"})[0], 404)

    def test_rejects_bad_input_without_writing(self):
        bad = [
            {"status": "owned"},
            {"status": "completed", "coachTierUsed": 9},
            {"status": "completed", "coachTierUsed": True},
            {"status": "completed", "attempts": -1},
            {"status": "completed", "bestPatchCode": "x" * (handler.MAX_PATCH_CODE_CHARS + 1)},
            "[1, 2]",
            "not json",
            "x" * (handler.MAX_BODY_BYTES + 1),
        ]
        for body in bad:
            with self.subTest(body=str(body)[:40]):
                self.assertEqual(self.call("PUT", LAB, body=body)[0], 400)
        self.assertEqual(self.repo.progress, {})

    def test_hostile_json_and_unstorable_text_are_400(self):
        bad = ["[" * 60000, '{"attempts": ' + "9" * 5000 + "}", {"status": "in_progress", "bestPatchCode": "a\x00b"}]
        for body in bad:
            with self.subTest(body=str(body)[:30]):
                self.assertEqual(self.call("PUT", LAB, body=body)[0], 400)
        self.assertEqual(self.call("PUT", "/profile", body='{"handle": "\\ud800"}')[0], 400)

    def test_accepts_base64_bodies(self):
        self.assertEqual(self.call("PUT", LAB, body={"status": "in_progress"}, b64=True)[0], 200)


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return None

    def execute(self, sql, params=()):
        self.conn.executed.append((" ".join(sql.split()), params))
        if self.conn.error:
            raise self.conn.error

    def fetchall(self):
        return []


class FakeConn:
    def __init__(self, error=None):
        self.error = error
        self.executed = []
        self.closed = False

    def cursor(self):
        return FakeCursor(self)

    @contextmanager
    def transaction(self):
        yield self

    def close(self):
        self.closed = True


class DsqlRepositoryTests(unittest.TestCase):
    def put(self, connections):
        repo = handler.DsqlRepository(connect=lambda: connections.pop(0))
        request = event("PUT", LAB, body=finished())
        return handler.lambda_handler(request, None, repo, NOW)

    def test_writes_are_parameterised_and_scoped_to_the_caller(self):
        conn = FakeConn()
        self.assertEqual(self.put([conn])["statusCode"], 200)
        writes = [(sql, params) for sql, params in conn.executed if sql.startswith("INSERT")]
        self.assertIn("ON CONFLICT (user_id, lab_id) DO UPDATE", writes[0][0])
        self.assertTrue(all(params[0] == USER for _, params in writes))
        self.assertTrue(all("wirecross." in sql for sql, _ in conn.executed))
        self.assertTrue(conn.closed)

    def test_retries_a_concurrency_conflict(self):
        conflict = Exception("conflict")
        conflict.sqlstate = "OC000"
        attempts = [FakeConn(conflict), FakeConn()]
        first = attempts[0]
        self.assertEqual(self.put(attempts)["statusCode"], 200)
        self.assertTrue(first.closed)
        self.assertEqual(attempts, [])

    def test_errors_do_not_leak_details(self):
        response = self.put([FakeConn(RuntimeError("secret host name"))])
        self.assertEqual(response["statusCode"], 500)
        self.assertNotIn("secret", response["body"])

    def test_refuses_the_admin_role(self):
        fake = {"boto3": mock.MagicMock(), "psycopg": mock.MagicMock()}
        with mock.patch.dict(sys.modules, fake), mock.patch.dict(
            os.environ, {"DSQL_CLUSTER_ENDPOINT": "x", "DSQL_DB_ROLE": "admin"}
        ):
            with self.assertRaises(RuntimeError):
                handler.connect_dsql()

    def test_uses_a_non_admin_iam_token(self):
        boto3, psycopg = mock.MagicMock(), mock.MagicMock()
        with mock.patch.dict(sys.modules, {"boto3": boto3, "psycopg": psycopg}), mock.patch.dict(
            os.environ, {"DSQL_CLUSTER_ENDPOINT": "cluster.example"}, clear=True
        ):
            handler.connect_dsql()
        client = boto3.client.return_value
        client.generate_db_connect_auth_token.assert_called_once()
        client.generate_db_connect_admin_auth_token.assert_not_called()
        self.assertEqual(psycopg.connect.call_args.kwargs["user"], "wirecross_api")


class CompletionCheckTests(ApiTest):
    def test_every_reference_fix_is_accepted_and_every_starter_refused(self):
        for lab in handler.bundled_curriculum()["labs"]:
            patch = lab["spec"]["patch"]
            self.assertTrue(FIXES[lab["labId"]], lab["labId"])
            for code in FIXES[lab["labId"]]:
                with self.subTest(lab=lab["labId"]):
                    handler.check_patch(patch, code)
            for code in (None, "", "   ", patch["starter"], patch["starter"] + "\n\n"):
                with self.subTest(lab=lab["labId"], code=code), self.assertRaises(handler.PatchRejected):
                    handler.check_patch(patch, code)

    def test_a_bare_completion_is_refused_and_writes_nothing(self):
        status, body = self.call("PUT", LAB, body={"status": "completed"})
        self.assertEqual((status, "patch" in body["error"]), (422, True))
        self.assertEqual((self.repo.profiles, self.repo.progress), ({}, {}))

    def test_adding_only_a_comment_is_refused(self):
        starter = handler.bundled_lab("uart-snooping")["spec"]["patch"]["starter"]
        body = {"status": "completed", "bestPatchCode": "// fixed\n" + starter + "/* done */"}
        self.assertEqual(self.call("PUT", LAB, body=body)[0], 422)

    def test_settings_files_must_set_safe_values(self):
        lab = "flash-dump-secrets"
        code = FIXES[lab][0].replace("CONFIG_NVS_ENCRYPTION=y", "CONFIG_NVS_ENCRYPTION=n # =y")
        body = {"status": "completed", "bestPatchCode": code}
        self.assertEqual(self.call("PUT", f"/progress/{lab}", body=body)[0], 422)

    def test_the_stored_patch_counts_for_a_later_completion(self):
        self.call("PUT", LAB, body={"status": "in_progress", "bestPatchCode": FIXES["uart-snooping"][0]})
        status, row = self.call("PUT", LAB, body={"status": "completed"})
        self.assertEqual((status, row["xpEarned"]), (200, 100))

    def test_non_breaking_spaces_count_as_spaces(self):
        patch = handler.bundled_lab("flash-dump-secrets")["spec"]["patch"]
        handler.check_patch(patch, FIXES["flash-dump-secrets"][0].replace("=", "\xa0=\xa0"))

    def test_unclosed_quotes_do_not_stall_the_check(self):
        patch = handler.bundled_lab("uart-snooping")["spec"]["patch"]
        started = datetime.now()
        handler.check_patch(patch, ('"' + "\\a" * 20) * 700)
        self.assertLess(datetime.now() - started, timedelta(seconds=1))

    def test_unclosed_comments_do_not_stall_the_check(self):
        for lab, word in (("uart-snooping", "/* a "), ("unsigned-ota-update", '"""a ')):
            patch = handler.bundled_lab(lab)["spec"]["patch"]
            started = datetime.now()
            handler.check_patch(patch, word * (handler.MAX_PATCH_CODE_CHARS // len(word)))
            self.assertLess(datetime.now() - started, timedelta(seconds=1))


if __name__ == "__main__":
    unittest.main()
