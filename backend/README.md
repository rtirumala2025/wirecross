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
| `DELETE /profile` | ID token | delete the caller's rows and their Cognito user |

The caller is the verified JWT `sub`; a missing or malformed one returns 401. XP and streaks
are computed by the server.

## Layout

| File | Purpose |
| --- | --- |
| `template.yaml` | SAM: user pool, sign-in page branding, app client, optional Google IdP, DSQL cluster, HTTP API, Lambda, IAM |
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
costs about nothing; check the current free-tier terms for your plan.

Once: install the tools, start Docker, and sign the `wirecross` CLI profile in.

```bash
brew install awscli aws-sam-cli libpq && brew link --force libpq
```

Run everything below from `backend/`, in the same terminal.

### 1. Build

```bash
sam build --use-container
```

### 2. Deploy the stack

```bash
sam deploy --profile wirecross --region us-east-2 --stack-name wirecross-api --resolve-s3 --capabilities CAPABILITY_IAM --parameter-overrides CognitoDomainPrefix=wirecross-ritvik
```

The domain prefix must be unused by anyone else in the region; if the deploy says it is taken,
pick another and use it in the steps below.

Then load the outputs into variables:

```bash
out() { aws cloudformation describe-stacks --stack-name wirecross-api --profile wirecross --region us-east-2 --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
```

```bash
export DSQL=$(out DsqlEndpoint) ROLE_ARN=$(out ApiRoleArn)
```

### 3. Database (once per cluster)

Connect as admin with a short-lived token (it expires after 15 minutes):

```bash
export PGPASSWORD=$(aws dsql generate-db-connect-admin-auth-token --hostname "$DSQL" --profile wirecross --region us-east-2)
```

```bash
psql "host=$DSQL dbname=postgres user=admin sslmode=verify-full sslrootcert=system" -v ON_ERROR_STOP=1 -f schema.sql
```

```bash
psql "host=$DSQL dbname=postgres user=admin sslmode=verify-full sslrootcert=system" -v ON_ERROR_STOP=1 -v role_arn="$ROLE_ARN" -f roles.sql
```

`sslrootcert=system` needs `psql` 16 or newer. `schema.sql` is not idempotent; add later DDL as
new files.

Seeding the curriculum is optional, since the Lambda falls back to its bundled copy. It needs
`boto3` and `psycopg[binary]` installed locally:

```bash
DSQL_CLUSTER_ENDPOINT="$DSQL" AWS_PROFILE=wirecross AWS_REGION=us-east-2 python3 src/seed_curriculum.py
```

Once seeded, the database copy wins, so re-run it after changing labs.

### 4. Google sign-in (optional)

The web app always shows **Continue with Google**, and that button only works after this step.

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), configure the
   OAuth consent screen with the privacy policy `https://wirecross.vercel.app/privacy`.
2. Create an **OAuth client ID** of type *Web application* with this authorized redirect URI:
   `https://wirecross-ritvik.auth.us-east-2.amazoncognito.com/oauth2/idpresponse`
3. Deploy again with the client id and secret. Keep the secret out of git and `samconfig.toml`:

```bash
read -r GOOGLE_ID && read -rs GOOGLE_SECRET
```

```bash
sam deploy --profile wirecross --region us-east-2 --stack-name wirecross-api --resolve-s3 --capabilities CAPABILITY_IAM --parameter-overrides CognitoDomainPrefix=wirecross-ritvik GoogleClientId="$GOOGLE_ID" GoogleClientSecret="$GOOGLE_SECRET"
```

### 5. Web app

In Vercel, under **Settings → Environment Variables**, add these four for Production. They are
public identifiers, not secrets.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_COGNITO_DOMAIN` | output of `out CognitoDomain` |
| `NEXT_PUBLIC_COGNITO_CLIENT_ID` | output of `out UserPoolClientId` |
| `NEXT_PUBLIC_COGNITO_REDIRECT_URI` | `https://wirecross.vercel.app/auth/callback` |
| `NEXT_PUBLIC_AWS_API_URL` | output of `out ApiUrl` |

Then **redeploy** (Deployments → latest → Redeploy, without the build cache). The values are read
at build time, including by the Content-Security-Policy.

Setting these also limits guests to Unit 1; the other units then ask for a sign-in.

For local work, put the same four in `web/.env.local` with the redirect URI
`http://localhost:3000/auth/callback`. For another domain, pass `CallbackUrls`, `LogoutUrls` and
`AllowedOrigins` as parameter overrides.

### After the first deploy

Sign up, finish a lab, check it appears after signing in on another browser, then delete that
test account from `/account`.

## Completion checks

XP is priced by the server from the bundled curriculum. A lab is only recorded as completed when the
request carries a patch that differs from the starter and, for settings files, sets every required
value; otherwise the API answers 422. The full verifier runs in the browser and the answers are
public, so this stops a bare request, not a determined cheat.

## Known gaps

- **Tests use fake storage.** The stack is deployed, and sign-in, progress save and load, and
  account deletion were checked by hand against it. The automated tests do not reach DSQL, so
  repeat those checks after changing SQL or the template.
- **Completion is client-reported.** The server computes XP but does not re-run the patch
  checks, so a signed-in user can claim a lab they did not solve. Don't use XP for anything
  competitive without server-side verification.
