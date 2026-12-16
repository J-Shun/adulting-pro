-- Google tokens are no longer stored (src/lib/auth-tokens.ts). Clear the ones
-- written before that. Run after the code with the account hooks is live, so
-- no sign-in writes new tokens afterwards.
UPDATE "account"
SET
  "access_token" = NULL,
  "refresh_token" = NULL,
  "id_token" = NULL,
  "access_token_expires_at" = NULL,
  "refresh_token_expires_at" = NULL
WHERE "provider_id" = 'google';
