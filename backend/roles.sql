-- Least-privilege database role for the Lambda. Run once, as admin, after schema.sql.
-- Pass the Lambda's IAM role ARN (the stack output ApiRoleArn):
--   psql "..." -v ON_ERROR_STOP=1 -v role_arn=arn:aws:iam::123456789012:role/NAME -f roles.sql

CREATE ROLE wirecross_api WITH LOGIN;

AWS IAM GRANT wirecross_api TO :'role_arn';

GRANT USAGE ON SCHEMA wirecross TO wirecross_api;

GRANT SELECT, INSERT, UPDATE, DELETE ON wirecross.user_profiles TO wirecross_api;

GRANT SELECT, INSERT, UPDATE, DELETE ON wirecross.user_lab_progress TO wirecross_api;

GRANT SELECT, INSERT, UPDATE, DELETE ON wirecross.deleted_accounts TO wirecross_api;

GRANT SELECT ON wirecross.curriculum_units TO wirecross_api;

GRANT SELECT ON wirecross.lab_definitions TO wirecross_api;
