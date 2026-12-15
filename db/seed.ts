/**
 * Local/demo bootstrap seed.
 *
 * Creates (or refreshes) a deterministic demo account with profile, financial
 * profile, one goal, and a few holdings so `npm run dev` is immediately usable.
 *
 * Usage (with DATABASE_URL pointing at embedded or shared Postgres):
 *   npm run db:seed
 *
 * Demo credentials (local only — change before any shared/preview DB):
 *   email:    demo@wealthwise.local
 *   password: DemoPass1!
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { ensureDbReady } from "../server/queries/connection";
import {
  localUsers,
  userProfiles,
  financialProfiles,
  goals,
  assetHoldings,
} from "./schema";

const DEMO_EMAIL = "demo@wealthwise.local";
const DEMO_PASSWORD = "DemoPass1!";
const DEMO_NAME = "Demo User";

async function seed() {
  const db = await ensureDbReady();
  console.log("Seeding database…");

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const existing = await db.query.localUsers.findFirst({
    where: eq(localUsers.email, DEMO_EMAIL),
  });

  let userId: number;
  if (existing) {
    await db
      .update(localUsers)
      .set({
        passwordHash,
        name: DEMO_NAME,
        updatedAt: new Date(),
        lastSignInAt: new Date(),
      })
      .where(eq(localUsers.id, existing.id));
    userId = existing.id;
    console.log(`Updated demo user id=${userId}`);
  } else {
    const [inserted] = await db
      .insert(localUsers)
      .values({
        email: DEMO_EMAIL,
        passwordHash,
        name: DEMO_NAME,
      })
      .returning({ id: localUsers.id });
    userId = inserted.id;
    console.log(`Created demo user id=${userId}`);
  }

  const existingProfile = await db.query.userProfiles.findFirst({
    where: eq(userProfiles.userId, userId),
  });
  if (existingProfile) {
    await db
      .update(userProfiles)
      .set({
        age: 32,
        profession: "Software Engineer",
        familyStatus: "married",
        dependents: 1,
        city: "Bengaluru",
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.userId, userId));
  } else {
    await db.insert(userProfiles).values({
      userId,
      age: 32,
      profession: "Software Engineer",
      familyStatus: "married",
      dependents: 1,
      city: "Bengaluru",
    });
  }

  const existingFin = await db.query.financialProfiles.findFirst({
    where: eq(financialProfiles.userId, userId),
  });
  const finValues = {
    monthlyIncome: "180000",
    monthlyExpenses: "95000",
    emergencyFund: "400000",
    totalAssets: "1850000",
    totalLiabilities: "1200000",
    equityInvestments: "850000",
    debtInvestments: "420000",
    realEstate: "0",
    gold: "180000",
    otherAssets: "0",
    inflationScenario: "moderate" as const,
    planningHorizon: 30,
  };
  if (existingFin) {
    await db
      .update(financialProfiles)
      .set({ ...finValues, updatedAt: new Date() })
      .where(eq(financialProfiles.userId, userId));
  } else {
    await db.insert(financialProfiles).values({ userId, ...finValues });
  }

  // Replace demo goals/holdings so re-seed stays deterministic
  await db.delete(goals).where(eq(goals.userId, userId));
  await db.delete(assetHoldings).where(eq(assetHoldings.userId, userId));

  await db.insert(goals).values([
    {
      userId,
      name: "Retirement corpus",
      category: "retirement",
      targetAmount: "30000000",
      currentAmount: "1200000",
      timelineYears: 28,
      priority: "high",
      description: "Comfortable retirement at 60",
      monthlyContribution: "25000",
      expectedReturn: "11.00",
    },
    {
      userId,
      name: "Home down payment",
      category: "home",
      targetAmount: "2500000",
      currentAmount: "400000",
      timelineYears: 5,
      priority: "medium",
      monthlyContribution: "15000",
      expectedReturn: "9.00",
    },
  ]);

  await db.insert(assetHoldings).values([
    {
      userId,
      assetClass: "equity",
      instrument: "Parag Parikh Flexi Cap Fund",
      currentValue: "850000",
      nativeCurrentValue: "850000",
      investedAmount: "620000",
      nativeInvestedAmount: "620000",
      monthlySip: "10000",
      expectedReturn: "12.00",
      riskScore: "6.50",
      taxTreatment: "equity_ltcg",
      schemeCode: "122639",
      units: "1200.5000",
      currency: "INR",
      platform: "MFCentral",
      country: "IN",
      accountType: "resident",
      terPercent: "0.630",
    },
    {
      userId,
      assetClass: "debt",
      instrument: "HDFC Corporate Bond Fund",
      currentValue: "420000",
      nativeCurrentValue: "420000",
      investedAmount: "365000",
      nativeInvestedAmount: "365000",
      monthlySip: "5000",
      expectedReturn: "7.00",
      riskScore: "3.00",
      taxTreatment: "debt_ltcg",
      currency: "INR",
      platform: "MFCentral",
      country: "IN",
      accountType: "resident",
      terPercent: "0.350",
    },
    {
      userId,
      assetClass: "gold",
      instrument: "Nippon India ETF Gold BeES",
      currentValue: "180000",
      nativeCurrentValue: "180000",
      investedAmount: "140000",
      nativeInvestedAmount: "140000",
      monthlySip: "0",
      expectedReturn: "8.00",
      riskScore: "4.00",
      taxTreatment: "gold_ltcg",
      ticker: "GOLDBEES.NS",
      units: "2500.0000",
      currency: "INR",
      platform: "Zerodha",
      country: "IN",
      accountType: "resident",
      terPercent: "0.790",
    },
  ]);

  console.log("Done.");
  console.log(`  Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
