ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "residencyStatus" varchar(20) DEFAULT 'resident' NOT NULL;
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "residenceCountry" varchar(8) DEFAULT 'IN' NOT NULL;
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "displayCurrency" varchar(8) DEFAULT 'INR' NOT NULL;
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "currency" varchar(8) DEFAULT 'INR' NOT NULL;
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "nativeCurrentValue" numeric(15, 2);
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "investedAmount" numeric(15, 2);
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "nativeInvestedAmount" numeric(15, 2);
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "platform" varchar(80);
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "country" varchar(8) DEFAULT 'IN' NOT NULL;
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "accountType" varchar(20) DEFAULT 'resident' NOT NULL;
--> statement-breakpoint
ALTER TABLE "asset_holdings" ADD COLUMN IF NOT EXISTS "terPercent" numeric(5, 3);
