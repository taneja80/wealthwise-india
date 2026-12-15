ALTER TABLE "retirement_models" ADD COLUMN IF NOT EXISTS "carveOutReserves" jsonb;
--> statement-breakpoint
ALTER TABLE "retirement_models" ADD COLUMN IF NOT EXISTS "contributionPlan" jsonb;
--> statement-breakpoint
ALTER TABLE "retirement_models" ADD COLUMN IF NOT EXISTS "destinationScenarios" jsonb;
