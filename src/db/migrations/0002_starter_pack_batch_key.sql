-- Nothing has written to this table yet, so request_hash can be NOT NULL
-- without a default. The old primary key is dropped by hand: drizzle-kit
-- cannot look up its name.
DROP INDEX "starter_pack_batches_user_id_idx";--> statement-breakpoint
ALTER TABLE "starter_pack_batches" DROP CONSTRAINT "starter_pack_batches_pkey";--> statement-breakpoint
ALTER TABLE "starter_pack_batches" ADD CONSTRAINT "starter_pack_batches_user_id_id_pk" PRIMARY KEY("user_id","id");--> statement-breakpoint
ALTER TABLE "starter_pack_batches" ADD COLUMN "request_hash" text NOT NULL;
