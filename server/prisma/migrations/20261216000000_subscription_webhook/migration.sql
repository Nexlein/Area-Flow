-- A Service account may hold a webhook URL (Discord): sealed like its tokens (SEC-CRYPTO).
ALTER TABLE "Subscription" ADD COLUMN "webhookEncrypted" BYTEA;
