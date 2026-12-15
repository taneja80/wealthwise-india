CREATE TABLE IF NOT EXISTS "action_checklist_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "userId" integer NOT NULL,
  "itemKey" varchar(120),
  "title" varchar(255) NOT NULL,
  "category" varchar(40) DEFAULT 'general' NOT NULL,
  "priority" "priority" DEFAULT 'medium' NOT NULL,
  "completed" boolean DEFAULT false NOT NULL,
  "completedAt" timestamp,
  "notes" text,
  "createdAt" timestamp DEFAULT now() NOT NULL,
  "updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "action_checklist_user_idx" ON "action_checklist_items" ("userId");
