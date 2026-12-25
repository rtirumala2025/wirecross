"""Loads curriculum.json into DSQL. Run by hand, as admin, after schema.sql:

    DSQL_CLUSTER_ENDPOINT=... AWS_PROFILE=wirecross AWS_REGION=us-east-2 python3 seed_curriculum.py

Re-running it updates existing rows.
"""

import json
import os

import boto3
import psycopg

from handler import _upsert_sql, bundled_curriculum

UNIT_COLUMNS = ("order_index", "slug", "title", "description", "track")
LAB_COLUMNS = ("unit_id", "order_index", "slug", "title", "difficulty", "xp_reward", "spec_json", "is_published")


def main() -> None:
    endpoint = os.environ["DSQL_CLUSTER_ENDPOINT"]
    region = os.environ.get("AWS_REGION", "us-east-2")
    token = boto3.client("dsql", region_name=region).generate_db_connect_admin_auth_token(
        Hostname=endpoint, Region=region
    )
    catalog = bundled_curriculum()
    with psycopg.connect(
        host=endpoint, port=5432, dbname="postgres", user="admin", password=token, sslmode="verify-full", sslrootcert="system"
    ) as conn, conn.cursor() as cur:
        for u in catalog["units"]:
            cur.execute(
                _upsert_sql("wirecross.curriculum_units", ("unit_id",), UNIT_COLUMNS),
                (u["unitId"], u["orderIndex"], u["slug"], u["title"], u["description"], u["track"]),
            )
        for lab in catalog["labs"]:
            cur.execute(
                _upsert_sql("wirecross.lab_definitions", ("lab_id",), LAB_COLUMNS),
                (
                    lab["labId"], lab["unitId"], lab["orderIndex"], lab["slug"], lab["title"],
                    lab["difficulty"], lab["xpReward"], json.dumps(lab["spec"]), True,
                ),
            )
    print(f"Seeded {len(catalog['units'])} units and {len(catalog['labs'])} labs.")


if __name__ == "__main__":
    main()
