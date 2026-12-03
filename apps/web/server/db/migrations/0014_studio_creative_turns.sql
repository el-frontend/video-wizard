CREATE TABLE "studio_creative_turns" (
	"sequence" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "studio_creative_turns_sequence_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"request_id" uuid,
	"source" text NOT NULL,
	"prompt" text,
	"reply" text,
	"status" text NOT NULL,
	"artifacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_creative_turns_project_id_unique" UNIQUE("project_id","id")
);
--> statement-breakpoint
ALTER TABLE "studio_creative_turns" ADD CONSTRAINT "studio_creative_turns_request_id_studio_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."studio_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_creative_turns" ADD CONSTRAINT "studio_creative_turns_project_owner_fk" FOREIGN KEY ("project_id","owner_id") REFERENCES "public"."studio_projects"("id","owner_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "studio_creative_turns_project_sequence_idx" ON "studio_creative_turns" USING btree ("project_id","sequence");