ALTER TABLE "local_users" ALTER COLUMN "passwordHash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "local_users" ADD COLUMN "supabaseUserId" varchar(255);--> statement-breakpoint
ALTER TABLE "local_users" ADD CONSTRAINT "local_users_supabaseUserId_unique" UNIQUE("supabaseUserId");
