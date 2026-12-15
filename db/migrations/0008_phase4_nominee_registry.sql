CREATE TABLE IF NOT EXISTS "nominee_registry" (
  "id" serial PRIMARY KEY NOT NULL,
  "userId" integer NOT NULL,
  "institution" varchar(160) NOT NULL,
  "accountType" varchar(80) NOT NULL,
  "country" varchar(8) DEFAULT 'IN' NOT NULL,
  "nomineeName" varchar(160) NOT NULL,
  "relationship" varchar(80),
  "nomineeSharePct" integer DEFAULT 100 NOT NULL,
  "contactOrNotes" text,
  "verifiedAt" varchar(10),
  "createdAt" timestamp DEFAULT now() NOT NULL,
  "updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nominee_registry_user_idx" ON "nominee_registry" ("userId");
