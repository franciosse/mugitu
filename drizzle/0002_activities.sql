ALTER TABLE "activities" ADD COLUMN "max_hr" integer;--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "analysis" jsonb;--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "vma_at_import" real;--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "imported_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_connections" ADD COLUMN "status" text DEFAULT 'ok' NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_connections" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "activity_connections" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "hr_max" integer;--> statement-breakpoint
ALTER TABLE "vma_suggestions" ADD COLUMN "decided_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "activities_session_idx" ON "activities" USING btree ("matched_session_id");