# WireCross API (AWS)

Cloud sync for signed-in learners. Cognito handles sign-in, an HTTP API checks the ID token,
a Python 3.12 Lambda reads and writes Aurora DSQL. Guests never call it; their progress stays
in `localStorage`.

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | none | liveness check |
| `GET /curriculum` | ID token | units and published labs |
| `GET /profile`, `PUT /profile` | ID token | onboarding choices, XP, streak |
| `GET /progress` | ID token | the caller's rows |
| `PUT /progress/{lab_id}` | ID token | upsert the caller's row for one lab |

The caller is the verified JWT `sub`; a missing or malformed one returns 401. XP and streaks
are computed by the server.

## Layout

| File | Purpose |
| --- | --- |
| `template.yaml` | SAM: user pool, app client, optional Google IdP, DSQL cluster, HTTP API, Lambda, IAM |
| `src/handler.py` | Lambda |
| `src/curriculum.json` | Generated from `web/lib/curriculum` (`cd web && npm run export:curriculum`) |
| `src/seed_curriculum.py` | Optional: load the curriculum into DSQL |
| `schema.sql`, `roles.sql` | Tables, and the non-admin database role |
| `tests/test_handler.py` | Unit tests with in-memory and fake storage |

## Test (no AWS needed)

```bash
cd backend && python3 -m unittest discover -s tests
```

## Deploy

These commands create resources in your AWS account. All are billed by use, so an idle stack
costs about nothing; check the current free-tier terms for your plan. Needs SAM CLI, Docker
and `psql` (`brew install aws-sam-cli libpq`).

### 1. Stack

```bash
cd backend
sam build --use-container
sam deploy --profile wirecross --region us-east-2 --stack-name wirecross-api \
  --resolve-s3 --capabilities CAPABILITY_IAM \
  --parameter-overrides CognitoDomainPrefix=wirecross-REPLACE-ME
```

For Google sign-in, create an OAuth client in Google Cloud Console with redirect URI
`https://<prefix>.auth.us-east-2.amazoncognito.com/oauth2/idpresponse`, then add
`GoogleClientId=... GoogleClientSecret=...` to `--parameter-overrides`. Keep the secret out
of git and `samconfig.toml`.

Print the outputs:

```bash
aws cloudformation describe-stacks --stack-name wirecross-api --profile wirecross --region us-east-2 \
  --query "Stacks[0].Outputs" --output table
```

### 2. Database (once per cluster)

Set `DSQL` to the `DsqlEndpoint` output and `ROLE_ARN` to `ApiRoleArn`, then connect as admin.
The token expires after 15 minutes.

```bash
export PGPASSWORD=$(aws dsql generate-db-connect-admin-auth-token --hostname "$DSQL" --profile wirecross --region us-east-2)
```

```bash
psql "host=$DSQL dbname=postgres user=admin sslmode=verify-full sslrootcert=system" -v ON_ERROR_STOP=1 -f schema.sql
```

```bash
psql "host=$DSQL dbname=postgres user=admin sslmode=verify-full sslrootcert=system" -v ON_ERROR_STOP=1 -v role_arn="$ROLE_ARN" -f roles.sql
```

`schema.sql` creates the `wirecross` schema and is not idempotent; add later DDL as new files.

Seeding is optional, since the Lambda falls back to its bundled copy. It needs `boto3` and
`psycopg[binary]` installed locally:

```bash
DSQL_CLUSTER_ENDPOINT="$DSQL" AWS_PROFILE=wirecross AWS_REGION=us-east-2 python3 src/seed_curriculum.py
```

Once seeded, the database copy wins, so re-run it after changing labs.

### 3. Web app

Set these in Vercel and, for local work, `web/.env.local` (public identifiers, not secrets):

```bash
NEXT_PUBLIC_COGNITO_DOMAIN=<CognitoDomain output>
NEXT_PUBLIC_COGNITO_CLIENT_ID=<UserPoolClientId output>
NEXT_PUBLIC_COGNITO_REDIRECT_URI=https://wirecross.vercel.app/auth/callback
NEXT_PUBLIC_AWS_API_URL=<ApiUrl output>
```

For another domain, pass `CallbackUrls`, `LogoutUrls` and `AllowedOrigins` as parameter overrides.

## Known gaps

- **Not run against live AWS.** The tests use fake storage. The DSQL connection, TLS settings,
  upserts and the template itself are unproven until the first deploy. Check `GET /progress`
  and one `PUT` before relying on them.
- **Completion is client-reported.** The server computes XP but does not re-run the patch
  checks, so a signed-in user can claim a lab they did not solve. Don't use XP for anything
  competitive without server-side verification.
