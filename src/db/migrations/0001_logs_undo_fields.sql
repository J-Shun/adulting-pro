ALTER TABLE "maintenance_logs" ALTER COLUMN "due_before" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "maintenance_logs" ADD COLUMN "anchor_day_before" smallint;--> statement-breakpoint
ALTER TABLE "maintenance_logs" ADD CONSTRAINT "maintenance_logs_anchor_day_before_check" CHECK ("maintenance_logs"."anchor_day_before" between 1 and 31);