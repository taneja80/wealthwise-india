ALTER TABLE "financial_profiles" ADD COLUMN IF NOT EXISTS "currencyEntries" jsonb;
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "assetClassLabel" varchar(80);
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "nativeMonthlySip" numeric(15, 2);
