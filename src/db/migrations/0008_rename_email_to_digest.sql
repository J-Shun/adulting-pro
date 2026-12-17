-- The daily digest moved from email to LINE (docs/DEVELOPMENT_PLAN.md section 3).
-- Rename the two switches in place so every user's choices are kept.
ALTER TABLE "user" RENAME COLUMN "email_paused" TO "digest_paused";--> statement-breakpoint
ALTER TABLE "maintenance_items" RENAME COLUMN "email_enabled" TO "digest_enabled";
