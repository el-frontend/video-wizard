CREATE TABLE "studio_voice_clips" (
	"owner_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"input_hash" text NOT NULL,
	"asset_id" uuid,
	"failure" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_voice_clips_owner_id_request_id_pk" PRIMARY KEY("owner_id","request_id")
);
--> statement-breakpoint
CREATE TABLE "studio_voice_connections" (
	"owner_id" uuid PRIMARY KEY NOT NULL,
	"encrypted_key" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studio_voice_clips" ADD CONSTRAINT "studio_voice_clips_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_voice_clips" ADD CONSTRAINT "studio_voice_clips_asset_id_studio_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."studio_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_voice_connections" ADD CONSTRAINT "studio_voice_connections_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "studio_voice_clips_recent_idx" ON "studio_voice_clips" USING btree ("owner_id","created_at");