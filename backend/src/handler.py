"""WireCross API: Lambda behind an HTTP API with a Cognito JWT authorizer.

Routes (see template.yaml):
  GET  /health                 public
  GET  /curriculum             units and published labs
  GET  /profile                the caller's profile, XP and streak
  PUT  /profile                skill level, focus track, hardware setup, handle
  DELETE /profile              the caller's rows and their Cognito user
  GET  /progress               the caller's rows
  PUT  /progress/{lab_id}      upsert the caller's row for one lab

Identity comes only from the verified JWT `sub` claim; request bodies never choose a user.
A missing or malformed `sub` fails closed with 401. XP and streaks are computed here.

Data lives in Aurora DSQL when DSQL_CLUSTER_ENDPOINT is set, reached with a short-lived IAM
token as a non-admin role. Without it, data routes answer 503. MemoryRepository backs tests.
"""

from __future__ import annotations

import base64
import copy
import json
import logging
import os
import re
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any, TypeVar

LOG = logging.getLogger()
LOG.setLevel(logging.INFO)

MAX_BODY_BYTES = 64 * 1024
MAX_PATCH_CODE_CHARS = 32 * 1024
MAX_HANDLE_CHARS = 64
MAX_ATTEMPTS = 1_000_000
TRANSACTION_ATTEMPTS = 3
# The longest a Cognito ID token can live. A deleted account is refused writes for this long,
# so a device that is still signed in cannot recreate its rows.
TOKEN_LIFETIME = timedelta(days=1)
# Aurora DSQL reports optimistic-concurrency conflicts with these SQLSTATE codes.
RETRYABLE_SQLSTATES = frozenset({"40001", "OC000", "OC001"})

STATUSES = ("in_progress", "completed")
PROFILE_CHOICES = {
    "skillLevel": ("skill_level", ("beginner", "basics", "vet")),
    "focusTrack": ("focus_track", ("embedded", "iot", "firmware-rf", "all")),
    "hardwareSetup": ("hardware_setup", ("browser", "arduino", "raspberry-pi", "mac-mini")),
}
# Deepest coach tier used before completion -> share of XP kept.
TIER_PERCENT = {0: 100, 1: 100, 2: 90, 3: 75}

PROFILE_COLUMNS = (
    "handle", "skill_level", "focus_track", "hardware_setup", "xp", "streak_days", "last_active_at", "created_at",
)
PROGRESS_COLUMNS = (
    "status", "best_patch_code", "attempts", "coach_tier_used", "xp_earned", "completed_at", "updated_at",
)

Row = dict[str, Any]
T = TypeVar("T")


class BadRequest(Exception):
    """Client error whose message is safe to return."""


class PatchRejected(Exception):
    """A completion whose patch cannot be the fix it claims to be."""


class AccountDeleted(Exception):
    """A write from a token that outlived its account."""


@lru_cache(maxsize=1)
def bundled_curriculum() -> dict[str, list[Row]]:
    """The curriculum exported from web/lib/curriculum and deployed with the function."""
    return json.loads(Path(__file__).with_name("curriculum.json").read_text(encoding="utf-8"))


def bundled_lab(lab_id: str) -> Row | None:
    return next((lab for lab in bundled_curriculum()["labs"] if lab["labId"] == lab_id), None)


# ---------- Completion checks ----------
#
# The full verifier is TypeScript and runs in the browser. These are the parts that can be
# repeated here without ever refusing a genuine fix: a patch must exist and differ from the
# starter, and settings files must satisfy their single-setting rules. They stop a bare
# "completed" request, not someone determined to cheat: the rules and answers are public.

# Unclosed comments and strings run to the end, so a hostile file is still scanned once.
_TOKENS = {
    "c": re.compile(r"""//.*|/\*[\s\S]*?(?:\*/|\Z)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?"""),
    "python": re.compile(
        r"#.*"
        r'|"""[\s\S]*?(?:"""|\Z)'
        r"|\'\'\'[\s\S]*?(?:\'\'\'|\Z)"
        r'|"(?:\\.|[^"\\\n])*"?'
        r"|'(?:\\.|[^'\\\n])*'?"
    ),
}
_CONF_COMMENT = re.compile(r"(^|\s)#.*")
_DIRECTIVE = re.compile(r"^([\w.-]+)(?:\s*[=:]\s*|\s+|$)(.*)$", re.ASCII)


def _without_comments(code: str, language: str) -> str:
    code = code.replace("\r\n", "\n")
    if language == "conf":
        return _CONF_COMMENT.sub(r"\1", code)
    return _TOKENS[language].sub(lambda m: " " if m[0].startswith(("//", "/*", "#")) else m[0], code)


def _directive_holds(text: str, rule: Row) -> bool:
    """Mirrors the `directive` rule in web/lib/engine/verifier.ts."""
    block = (rule.get("blockKeyword") or "").lower()
    conditional = False
    found: list[tuple[str, bool]] = []
    for line in text.split("\n"):
        # The browser treats a non-breaking space as a space; ASCII matching here would not.
        match = _DIRECTIVE.match(line.replace("\xa0", " ").strip())
        if not match:
            continue
        key = match[1].lower()
        value = re.sub(r"[\"';]", "", match[2]).strip().lower()
        if block and key == block:
            conditional = value != "all"
        elif key == rule["key"].lower():
            found.append((value, conditional))
    if any(value not in rule["allowed"] for value, _ in found):
        return False
    return any(not inside for _, inside in found) or (not found and bool(rule.get("absentOk")))


def check_patch(patch: Row, code: str | None) -> None:
    """Raises PatchRejected unless `code` could be a fix for this lab."""
    if not code or not code.strip():
        raise PatchRejected("A completed lab needs the patch that completed it.")
    fixed = _without_comments(code, patch["language"])
    if "".join(fixed.split()) == "".join(_without_comments(patch["starter"], patch["language"]).split()):
        raise PatchRejected("That patch is the starter code.")
    if any(rule["kind"] == "directive" and not _directive_holds(fixed, rule) for rule in patch["rules"]):
        raise PatchRejected("That patch leaves a required setting unsafe.")


# ---------- Repositories ----------


class MemoryRepository:
    """In-process storage with the same interface as DsqlRepository. For tests only."""

    def __init__(self) -> None:
        self.profiles: dict[str, Row] = {}
        self.progress: dict[tuple[str, str], Row] = {}
        self.deleted: dict[str, datetime] = {}

    def run(self, work: Callable[["MemoryRepository"], T]) -> T:
        saved = copy.deepcopy((self.profiles, self.progress, self.deleted))
        try:
            return work(self)
        except Exception:
            self.profiles, self.progress, self.deleted = saved
            raise

    def get_profile(self, user_id: str) -> Row | None:
        return copy.copy(self.profiles.get(user_id))

    def put_profile(self, user_id: str, row: Row) -> None:
        self.profiles[user_id] = dict(row)

    def list_progress(self, user_id: str) -> list[tuple[str, Row]]:
        return sorted((lab, dict(row)) for (user, lab), row in self.progress.items() if user == user_id)

    def get_progress(self, user_id: str, lab_id: str) -> Row | None:
        return copy.copy(self.progress.get((user_id, lab_id)))

    def put_progress(self, user_id: str, lab_id: str, row: Row) -> None:
        self.progress[(user_id, lab_id)] = dict(row)

    def deleted_at(self, user_id: str) -> datetime | None:
        return self.deleted.get(user_id)

    def delete_account(self, user_id: str) -> None:
        self.progress = {key: row for key, row in self.progress.items() if key[0] != user_id}
        self.profiles.pop(user_id, None)

    def mark_deleted(self, user_id: str, now: datetime) -> None:
        self.deleted = {user: at for user, at in self.deleted.items() if now - at < TOKEN_LIFETIME}
        self.deleted[user_id] = now

    def curriculum(self) -> dict[str, list[Row]]:
        return bundled_curriculum()


def _upsert_sql(table: str, keys: tuple[str, ...], columns: tuple[str, ...]) -> str:
    """Column names come only from the constants above, never from a request."""
    every = keys + columns
    return (
        f"INSERT INTO {table} ({', '.join(every)}) VALUES ({', '.join(['%s'] * len(every))}) "
        f"ON CONFLICT ({', '.join(keys)}) DO UPDATE SET "
        + ", ".join(f"{c} = EXCLUDED.{c}" for c in columns)
    )


class DsqlTransaction:
    def __init__(self, conn: Any) -> None:
        self.conn = conn

    def _query(self, sql: str, params: tuple = ()) -> list[tuple]:
        with self.conn.cursor() as cur:
            cur.execute(sql, params)
            return cur.fetchall()

    def _execute(self, sql: str, params: tuple) -> None:
        with self.conn.cursor() as cur:
            cur.execute(sql, params)

    def get_profile(self, user_id: str) -> Row | None:
        rows = self._query(
            f"SELECT {', '.join(PROFILE_COLUMNS)} FROM wirecross.user_profiles WHERE user_id = %s", (user_id,)
        )
        return dict(zip(PROFILE_COLUMNS, rows[0])) if rows else None

    def put_profile(self, user_id: str, row: Row) -> None:
        self._execute(
            _upsert_sql("wirecross.user_profiles", ("user_id",), PROFILE_COLUMNS),
            (user_id, *(row[c] for c in PROFILE_COLUMNS)),
        )

    def list_progress(self, user_id: str) -> list[tuple[str, Row]]:
        rows = self._query(
            f"SELECT lab_id, {', '.join(PROGRESS_COLUMNS)} FROM wirecross.user_lab_progress "
            "WHERE user_id = %s ORDER BY lab_id",
            (user_id,),
        )
        return [(row[0], dict(zip(PROGRESS_COLUMNS, row[1:]))) for row in rows]

    def get_progress(self, user_id: str, lab_id: str) -> Row | None:
        rows = self._query(
            f"SELECT {', '.join(PROGRESS_COLUMNS)} FROM wirecross.user_lab_progress "
            "WHERE user_id = %s AND lab_id = %s",
            (user_id, lab_id),
        )
        return dict(zip(PROGRESS_COLUMNS, rows[0])) if rows else None

    def put_progress(self, user_id: str, lab_id: str, row: Row) -> None:
        self._execute(
            _upsert_sql("wirecross.user_lab_progress", ("user_id", "lab_id"), PROGRESS_COLUMNS),
            (user_id, lab_id, *(row[c] for c in PROGRESS_COLUMNS)),
        )

    def deleted_at(self, user_id: str) -> datetime | None:
        rows = self._query("SELECT deleted_at FROM wirecross.deleted_accounts WHERE user_id = %s", (user_id,))
        return rows[0][0] if rows else None

    def delete_account(self, user_id: str) -> None:
        self._execute("DELETE FROM wirecross.user_lab_progress WHERE user_id = %s", (user_id,))
        self._execute("DELETE FROM wirecross.user_profiles WHERE user_id = %s", (user_id,))

    def mark_deleted(self, user_id: str, now: datetime) -> None:
        self._execute("DELETE FROM wirecross.deleted_accounts WHERE deleted_at < %s", (now - TOKEN_LIFETIME,))
        self._execute(
            _upsert_sql("wirecross.deleted_accounts", ("user_id",), ("deleted_at",)), (user_id, now)
        )

    def curriculum(self) -> dict[str, list[Row]]:
        """Database content when it has been seeded, else the bundled copy."""
        units = self._query(
            "SELECT unit_id, order_index, slug, title, description, track "
            "FROM wirecross.curriculum_units ORDER BY order_index"
        )
        labs = self._query(
            "SELECT lab_id, unit_id, order_index, slug, title, difficulty, xp_reward, spec_json "
            "FROM wirecross.lab_definitions WHERE is_published ORDER BY unit_id, order_index"
        )
        if not units or not labs:
            return bundled_curriculum()
        unit_keys = ("unitId", "orderIndex", "slug", "title", "description", "track")
        lab_keys = ("labId", "unitId", "orderIndex", "slug", "title", "difficulty", "xpReward")
        return {
            "units": [dict(zip(unit_keys, row)) for row in units],
            "labs": [{**dict(zip(lab_keys, row[:-1])), "spec": json.loads(row[-1])} for row in labs],
        }


def connect_dsql() -> Any:
    """IAM-authenticated connection to Aurora DSQL. No static database password."""
    import boto3
    import psycopg

    endpoint = os.environ["DSQL_CLUSTER_ENDPOINT"]
    region = os.environ.get("AWS_REGION", "us-east-2")
    user = os.environ.get("DSQL_DB_ROLE", "wirecross_api")
    if user == "admin":
        raise RuntimeError("The API must not connect to DSQL as admin.")

    token = boto3.client("dsql", region_name=region).generate_db_connect_auth_token(
        Hostname=endpoint, Region=region
    )
    return psycopg.connect(
        host=endpoint,
        port=5432,
        dbname=os.environ.get("DSQL_DATABASE", "postgres"),
        user=user,
        password=token,
        # Verify the server certificate; the default path is Amazon Linux's CA bundle on Lambda.
        sslmode="verify-full",
        sslrootcert=os.environ.get("DSQL_CA_BUNDLE", "/etc/pki/tls/certs/ca-bundle.crt"),
        connect_timeout=5,
    )


class DsqlRepository:
    def __init__(self, connect: Callable[[], Any] = connect_dsql) -> None:
        self.connect = connect

    def run(self, work: Callable[[DsqlTransaction], T]) -> T:
        """One transaction, retried when DSQL reports a concurrency conflict."""
        for attempt in range(1, TRANSACTION_ATTEMPTS + 1):
            conn = self.connect()
            try:
                with conn.transaction():
                    return work(DsqlTransaction(conn))
            except Exception as exc:  # noqa: BLE001 - classified, then re-raised
                retryable = getattr(exc, "sqlstate", None) in RETRYABLE_SQLSTATES
                if not retryable or attempt == TRANSACTION_ATTEMPTS:
                    raise
                LOG.info("retrying after concurrency conflict (attempt %s)", attempt)
            finally:
                conn.close()
        raise RuntimeError("unreachable")


# ---------- HTTP helpers ----------


def _json(status: int, body: Any) -> dict[str, Any]:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(body),
    }


def _claims(event: dict[str, Any]) -> dict[str, Any]:
    authorizer = (event.get("requestContext") or {}).get("authorizer") or {}
    return (authorizer.get("jwt") or {}).get("claims") or {}


def caller_sub(event: dict[str, Any]) -> str | None:
    """The verified caller's Cognito sub as a canonical UUID, or None (fail closed)."""
    sub = _claims(event).get("sub")
    if not isinstance(sub, str):
        return None
    try:
        return str(uuid.UUID(sub))
    except ValueError:
        return None


def _body(event: dict[str, Any]) -> Row:
    raw = event.get("body") or ""
    if event.get("isBase64Encoded"):
        try:
            raw = base64.b64decode(raw, validate=True).decode("utf-8")
        except (ValueError, UnicodeDecodeError) as exc:
            raise BadRequest("Body is not valid base64 UTF-8.") from exc
    if len(raw.encode("utf-8")) > MAX_BODY_BYTES:
        raise BadRequest("Body is too large.")
    try:
        data = json.loads(raw)
    except (ValueError, RecursionError) as exc:  # also absurdly deep or long values
        raise BadRequest("Body must be JSON.") from exc
    if not isinstance(data, dict):
        raise BadRequest("Body must be a JSON object.")
    return data


def _storable(value: str) -> bool:
    """Postgres text cannot hold NUL or unpaired surrogates."""
    return "\x00" not in value and not any("\ud800" <= char <= "\udfff" for char in value)


def _count(data: Row, name: str, maximum: int) -> int:
    value = data.get(name, 0)
    # bool is a subclass of int, so rule it out first.
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= maximum:
        raise BadRequest(f"{name} must be an integer from 0 to {maximum}.")
    return value


def _iso(value: Any) -> str | None:
    return value.astimezone(timezone.utc).isoformat() if isinstance(value, datetime) else None


# ---------- Domain rules ----------


def xp_for(reward: int, tier: int) -> int:
    """Rounds half up, matching Math.round in the web client."""
    return (reward * TIER_PERCENT[tier] + 50) // 100


# One missed day is forgiven, as in the browser, so learning every other day keeps a streak going.
STREAK_GAP = timedelta(days=2)


def next_streak(streak: int, last_active: datetime | None, now: datetime) -> int:
    """UTC days with progress, none more than STREAK_GAP after the one before."""
    if last_active is None:
        return 1
    last_day = last_active.astimezone(timezone.utc).date()
    if last_day == now.date():
        return max(streak, 1)
    return streak + 1 if last_day >= now.date() - STREAK_GAP else 1


def _new_profile(now: datetime) -> Row:
    return {**dict.fromkeys(PROFILE_COLUMNS), "xp": 0, "streak_days": 0, "created_at": now}


def _profile_json(row: Row, now: datetime) -> Row:
    last = row["last_active_at"]
    alive = last is not None and last.astimezone(timezone.utc).date() >= now.date() - STREAK_GAP
    return {
        "handle": row["handle"],
        "skillLevel": row["skill_level"],
        "focusTrack": row["focus_track"],
        "hardwareSetup": row["hardware_setup"],
        "xp": row["xp"] or 0,
        "streakDays": (row["streak_days"] or 0) if alive else 0,
        "lastActiveAt": _iso(last),
    }


def _progress_json(lab_id: str, row: Row) -> Row:
    return {
        "labId": lab_id,
        "status": row["status"],
        "bestPatchCode": row["best_patch_code"],
        "attempts": row["attempts"],
        "coachTierUsed": row["coach_tier_used"],
        "xpEarned": row["xp_earned"],
        "completedAt": _iso(row["completed_at"]),
        "updatedAt": _iso(row["updated_at"]),
    }


def put_profile(tx: Any, user_id: str, data: Row, now: datetime) -> Row:
    changes: Row = {}
    for field, (column, allowed) in PROFILE_CHOICES.items():
        if field in data and data[field] is not None:
            if data[field] not in allowed:
                raise BadRequest(f"{field} must be one of: {', '.join(allowed)}.")
            changes[column] = data[field]
    handle = data.get("handle")
    if handle is not None:
        if not isinstance(handle, str) or len(handle) > MAX_HANDLE_CHARS or not _storable(handle):
            raise BadRequest(f"handle must be a string of at most {MAX_HANDLE_CHARS} characters.")
        changes["handle"] = handle

    # xp and streak_days are never taken from the request.
    row = {**(tx.get_profile(user_id) or _new_profile(now)), **changes}
    tx.put_profile(user_id, row)
    return _profile_json(row, now)


def put_progress(tx: Any, user_id: str, lab: Row, data: Row, now: datetime) -> Row:
    lab_id, reward = lab["labId"], lab["xpReward"]
    status = data.get("status")
    if status not in STATUSES:
        raise BadRequest("status must be in_progress or completed.")
    patch_code = data.get("bestPatchCode")
    if patch_code is not None and (
        not isinstance(patch_code, str) or len(patch_code) > MAX_PATCH_CODE_CHARS or not _storable(patch_code)
    ):
        raise BadRequest(f"bestPatchCode must be a string of at most {MAX_PATCH_CODE_CHARS} characters, or null.")
    attempts = _count(data, "attempts", MAX_ATTEMPTS)
    tier = _count(data, "coachTierUsed", 3)

    old = tx.get_progress(user_id, lab_id)
    done = old is not None and old["status"] == "completed"
    completing = status == "completed" and not done
    if completing:
        check_patch(lab["spec"]["patch"], patch_code if patch_code is not None else (old and old["best_patch_code"]))
    tier = old["coach_tier_used"] if done else max(tier, old["coach_tier_used"] if old else 0)
    row = {
        # Completion is permanent, and its XP and tier are fixed at that moment.
        "status": "completed" if done or completing else "in_progress",
        "best_patch_code": patch_code if patch_code is not None else (old["best_patch_code"] if old else None),
        "attempts": max(attempts, old["attempts"] if old else 0),
        "coach_tier_used": tier,
        "xp_earned": xp_for(reward, tier) if completing else (old["xp_earned"] if old else 0),
        "completed_at": now if completing else (old["completed_at"] if old else None),
        "updated_at": now,
    }
    tx.put_progress(user_id, lab_id, row)

    profile = tx.get_profile(user_id) or _new_profile(now)
    profile["xp"] = sum(r["xp_earned"] or 0 for _, r in tx.list_progress(user_id))
    profile["streak_days"] = next_streak(profile["streak_days"] or 0, profile["last_active_at"], now)
    profile["last_active_at"] = now
    tx.put_profile(user_id, profile)
    return _progress_json(lab_id, row)


def _refuse_if_deleted(tx: Any, user_id: str, now: datetime) -> None:
    deleted = tx.deleted_at(user_id)
    if deleted is not None and now - deleted < TOKEN_LIFETIME:
        raise AccountDeleted


def delete_cognito_user(username: str) -> None:
    """Removes the sign-in itself. Succeeds if it is already gone, so a retry can finish."""
    import boto3

    client = boto3.client("cognito-idp")
    try:
        client.admin_delete_user(UserPoolId=os.environ["COGNITO_USER_POOL_ID"], Username=username)
    except client.exceptions.UserNotFoundException:
        LOG.info("cognito user already deleted")


# ---------- Routing ----------


def lambda_handler(
    event: dict[str, Any],
    context: Any,
    repository: Any = None,
    now: datetime | None = None,
    delete_identity: Callable[[str], None] | None = None,
) -> dict[str, Any]:
    method = str(((event.get("requestContext") or {}).get("http") or {}).get("method") or "").upper()
    # The stage name prefixes rawPath on a named HTTP API stage.
    stage = (event.get("requestContext") or {}).get("stage")
    path = str(event.get("rawPath") or "")
    if stage and path.startswith(f"/{stage}/"):
        path = path[len(stage) + 1 :]

    if method == "GET" and path == "/health":
        return _json(200, {"ok": True})

    user_id = caller_sub(event)
    if user_id is None:
        return _json(401, {"error": "unauthorized"})

    if delete_identity is None:
        if os.environ.get("COGNITO_USER_POOL_ID"):
            delete_identity = delete_cognito_user
        elif repository is not None:  # tests with fake storage have no user pool
            delete_identity = lambda username: None

    if repository is None:
        if not os.environ.get("DSQL_CLUSTER_ENDPOINT"):
            return _json(503, {"error": "database not configured"})
        repository = DsqlRepository()
    moment = now or datetime.now(timezone.utc)

    try:
        if method == "GET" and path == "/curriculum":
            return _json(200, repository.run(lambda tx: tx.curriculum()))
        if method == "GET" and path == "/profile":
            row = repository.run(lambda tx: tx.get_profile(user_id))
            return _json(200, {"profile": _profile_json(row, moment) if row else None})
        if method == "PUT" and path == "/profile":
            data = _body(event)

            def save_profile(tx: Any) -> Row:
                _refuse_if_deleted(tx, user_id, moment)
                return put_profile(tx, user_id, data, moment)

            return _json(200, repository.run(save_profile))
        if method == "DELETE" and path == "/profile":
            # Refuse up front rather than delete the rows and leave the sign-in behind.
            if delete_identity is None:
                return _json(503, {"error": "account deletion not configured"})
            username = _claims(event).get("cognito:username")
            repository.run(lambda tx: tx.delete_account(user_id))
            delete_identity(username if isinstance(username, str) and username else user_id)

            def close_account(tx: Any) -> None:
                tx.delete_account(user_id)  # anything another device wrote in the meantime
                tx.mark_deleted(user_id, moment)

            repository.run(close_account)
            return _json(200, {"deleted": True})
        if method == "GET" and path == "/progress":
            rows = repository.run(lambda tx: tx.list_progress(user_id))
            return _json(200, {"progress": [_progress_json(lab, row) for lab, row in rows]})
        if method == "PUT" and path.startswith("/progress/"):
            # The catalog is the allow-list, so unknown ids never reach the database.
            lab = bundled_lab(path.removeprefix("/progress/"))
            if lab is None:
                return _json(404, {"error": "unknown lab"})
            data = _body(event)

            def save_progress(tx: Any) -> Row:
                _refuse_if_deleted(tx, user_id, moment)
                return put_progress(tx, user_id, lab, data, moment)

            return _json(200, repository.run(save_progress))
    except AccountDeleted:
        return _json(410, {"error": "account deleted"})
    except PatchRejected as exc:
        return _json(422, {"error": str(exc)})
    except BadRequest as exc:
        return _json(400, {"error": str(exc)})
    except Exception:
        LOG.exception("request failed")
        return _json(500, {"error": "internal error"})

    return _json(404, {"error": "not found"})
