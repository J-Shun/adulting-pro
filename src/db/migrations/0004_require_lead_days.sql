-- Items without their own lead days followed the user's lead_days_default.
-- Copy that value onto them first, so every item keeps the same N and so the
-- same status; 0005 then drops the user-level default.
UPDATE "maintenance_items" AS "item"
SET "lead_days" = "owner"."lead_days_default"
FROM "user" AS "owner"
WHERE "item"."user_id" = "owner"."id" AND "item"."lead_days" IS NULL;--> statement-breakpoint
ALTER TABLE "maintenance_items" ALTER COLUMN "lead_days" SET DEFAULT 7;--> statement-breakpoint
ALTER TABLE "maintenance_items" ALTER COLUMN "lead_days" SET NOT NULL;
