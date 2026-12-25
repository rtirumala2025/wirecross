# WireCross progress API (AWS)

Signed-in progress storage for WireCross. Cognito issues the sign-in, an HTTP API checks the
ID token, a Python Lambda reads and writes Aurora DSQL. Guests never call this API; their
progress stays in `localStorage`.

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | none | liveness check |
| `GET /progress` | Cognito ID token | rows for the caller's `sub` |
| `PUT /progress/{scenario_id}` | Cognito ID token | upsert the caller's row for one scenario |

Region: `us-east-2`. CLI profile: `wirecross`. Every command below assumes both.

## Files

- `handler.py`: Lambda handler. Identity comes only from the verified JWT `sub` claim. A missing or malformed `sub` returns 401.
- `schema.sql`: DSQL tables. No foreign keys, triggers, procedures or extensions.
- `template.yaml`: SAM template. HTTP API, Cognito JWT authorizer, Lambda, CORS, one output (`ApiUrl`).
- `requirements.txt`: `boto3` and `psycopg[binary]` (bundled by `sam build`).
- `test_handler.py`: stdlib unit tests with a fake database connection. No AWS needed.

## 1. Run the tests (no AWS needed)

```bash
cd backend
python3 -m unittest -v test_handler
```

## 2. Create the identity and database resources (one time, by hand)

These create billable or public-facing resources, so run them yourself.

**Cognito user pool (Essentials tier).** Use the console (Cognito → Create user pool) with
email sign-in, or run:

```bash
aws cognito-idp create-user-pool --pool-name wirecross-users --region us-east-2 --profile wirecross \
  --username-attributes email --auto-verified-attributes email --user-pool-tier ESSENTIALS
```

Save the `Id` it returns as `POOL_ID`.

**Google sign-in.** In Google Cloud Console, create an OAuth client (Web application). Its
redirect URI is `https://<domain-prefix>.auth.us-east-2.amazoncognito.com/oauth2/idpresponse`.
Then, in the user pool, add a Google identity provider with the client ID and secret.

**Hosted UI domain.** The prefix must be globally unique:

```bash
aws cognito-idp create-user-pool-domain --domain wirecross-REPLACE-ME --user-pool-id POOL_ID \
  --region us-east-2 --profile wirecross
```

**Public app client (PKCE, no secret).** Use the same callback and sign-out URLs that
`web/` sends:

```bash
aws cognito-idp create-user-pool-client --region us-east-2 --profile wirecross \
  --user-pool-id POOL_ID --client-name wirecross-web --no-generate-secret \
  --allowed-o-auth-flows code --allowed-o-auth-flows-user-pool-client \
  --allowed-o-auth-scopes openid email profile \
  --callback-urls https://wirecross.io/auth/callback http://localhost:3000/auth/callback \
  --logout-urls https://wirecross.io/ http://localhost:3000/ \
  --supported-identity-providers COGNITO Google \
  --prevent-user-existence-errors ENABLED
```

Save the returned `ClientId` as `CLIENT_ID`.

**Aurora DSQL cluster.** Create it, then note its endpoint from `list-clusters`:

```bash
aws dsql create-cluster --region us-east-2 --profile wirecross
aws dsql list-clusters --region us-east-2 --profile wirecross
```

The endpoint looks like `abc123xyz.dsql.us-east-2.on.aws`. Save it as `DSQL_ENDPOINT`.

## 3. Apply the schema

Each statement runs in its own transaction (psql's default in autocommit mode). Run it once per cluster:

```bash
TOKEN=$(aws dsql generate-db-connect-admin-auth-token --hostname DSQL_ENDPOINT \
  --region us-east-2 --profile wirecross)
PGPASSWORD="$TOKEN" psql "host=DSQL_ENDPOINT port=5432 dbname=postgres user=admin sslmode=require" \
  -v ON_ERROR_STOP=1 -f backend/schema.sql
```

The token lasts 15 minutes by default. Install `psql` first if it is missing (`brew install libpq`).

## 4. Deploy the API

Install SAM CLI and Docker first (`brew install aws-sam-cli`). `--use-container` builds the
`psycopg` wheel for Lambda's Linux runtime:

```bash
cd backend
sam build --use-container
sam deploy --guided --region us-east-2 --profile wirecross
```

At the prompts, set `UserPoolId`, `UserPoolClientId`, `DsqlEndpoint`, and keep `AllowedOrigins`
unless you have another domain. Accept the defaults for the rest. Use the stack name `wirecross-progress`.

When it finishes, copy the `ApiUrl` output:

```bash
aws cloudformation describe-stacks --stack-name wirecross-progress --region us-east-2 \
  --profile wirecross --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text
```

## 5. Point the web app at it

Set these in Vercel (Project → Settings → Environment Variables) and in `web/.env.local`
for local work. They are public identifiers, not secrets (see `web/.env.example`):

```bash
NEXT_PUBLIC_COGNITO_DOMAIN=https://wirecross-REPLACE-ME.auth.us-east-2.amazoncognito.com
NEXT_PUBLIC_COGNITO_CLIENT_ID=CLIENT_ID
NEXT_PUBLIC_COGNITO_REDIRECT_URI=https://wirecross.io/auth/callback
NEXT_PUBLIC_AWS_API_URL=APIURL_FROM_STEP_4
```

Smoke test the deployed API (expects 200 and then 401 without a token):

```bash
curl -s https://APIURL/health
curl -s -o /dev/null -w "%{http_code}\n" https://APIURL/progress
```

## Known gaps

- **Not run against a live DSQL cluster.** The unit tests use a fake connection. The upsert
  (`INSERT ... ON CONFLICT DO UPDATE`) and the psycopg/IAM connection path have not been
  exercised on DSQL. Test them with `GET /progress` and a `PUT` on a dev stack before relying on them.
- **Admin role.** The Lambda connects as `admin` (`dsql:DbConnectAdmin`). Replace it with a
  scoped database role and `dsql:DbConnect` before real users rely on this.
- **Schema changes.** `schema.sql` is not idempotent. Add new DDL as separate files.
