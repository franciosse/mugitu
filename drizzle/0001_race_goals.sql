CREATE TABLE "race_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"date" date NOT NULL,
	"distance_km" real NOT NULL,
	"target_time_sec" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "weeks" ADD COLUMN "phase" text DEFAULT 'base' NOT NULL;--> statement-breakpoint
ALTER TABLE "weeks" ADD COLUMN "race_goal_id" uuid;--> statement-breakpoint
ALTER TABLE "race_goals" ADD CONSTRAINT "race_goals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "race_goals_user_date_idx" ON "race_goals" USING btree ("user_id","date");--> statement-breakpoint
ALTER TABLE "weeks" ADD CONSTRAINT "weeks_race_goal_id_race_goals_id_fk" FOREIGN KEY ("race_goal_id") REFERENCES "public"."race_goals"("id") ON DELETE set null ON UPDATE no action;