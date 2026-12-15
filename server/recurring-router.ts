import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { recurringTransactions } from "@db/schema";
import { eq, and } from "drizzle-orm";
import { safeDecimal } from "./lib/validation";

const txnInput = z.object({
  name: z.string().min(1).max(255),
  type: z.enum(["sip", "emi", "subscription", "insurance", "rent", "other"]),
  amount: safeDecimal({ min: 1 }),
  frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]).default("monthly"),
  dueDay: z.number().int().min(1).max(31),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  autoPay: z.boolean().default(false),
  notes: z.string().max(500).nullish(),
});

export type RecurringTxnLike = {
  id: number;
  name: string;
  type: string;
  amount: string | number;
  frequency: string;
  dueDay: number;
  startDate: string;
  endDate: string | null;
  autoPay: boolean | null;
};

/** Extract YYYY-MM-DD and numeric date parts in Asia/Kolkata (IST). */
export function todayPartsIST(now = new Date()): {
  year: number;
  month: number;
  day: number;
  dateStr: string;
} {
  const dateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [year, month, day] = dateStr.split("-").map(Number);
  return { year: year!, month: month!, day: day!, dateStr };
}

/**
 * Compute upcoming recurring debits over the next `days` starting from today (IST).
 * For weekly frequency, `dueDay` 1..7 represents ISO weekday (1=Mon..7=Sun),
 * falling back to startDate's weekday when dueDay > 7.
 */
export function computeUpcomingDebits(
  txns: RecurringTxnLike[],
  days: number,
  now = new Date(),
): Array<{
  id: number;
  name: string;
  type: string;
  amount: string;
  date: string;
  autoPay: boolean | null;
}> {
  const ist = todayPartsIST(now);
  const upcoming: Array<{
    id: number;
    name: string;
    type: string;
    amount: string;
    date: string;
    autoPay: boolean | null;
  }> = [];

  for (let d = 0; d < days; d++) {
    const dateUtc = new Date(Date.UTC(ist.year, ist.month - 1, ist.day + d));
    const year = dateUtc.getUTCFullYear();
    const month0 = dateUtc.getUTCMonth(); // 0-indexed
    const dayOfMonth = dateUtc.getUTCDate();
    const lastDayOfMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
    const dateStr = `${year}-${String(month0 + 1).padStart(2, "0")}-${String(dayOfMonth).padStart(2, "0")}`;

    for (const txn of txns) {
      if (txn.endDate && dateStr > txn.endDate) continue;
      if (dateStr < txn.startDate) continue;

      const [startY, startM, startD] = txn.startDate.split("-").map(Number);
      const startDateUtc = new Date(Date.UTC(startY || year, (startM || 1) - 1, startD || 1));
      const effectiveDueDay = Math.min(txn.dueDay, lastDayOfMonth);

      let matches = false;
      if (txn.frequency === "weekly") {
        const targetWeekday =
          txn.dueDay >= 1 && txn.dueDay <= 7 ? txn.dueDay % 7 : startDateUtc.getUTCDay();
        if (dateUtc.getUTCDay() === targetWeekday) {
          matches = true;
        }
      } else if (txn.frequency === "monthly" && dayOfMonth === effectiveDueDay) {
        matches = true;
      } else if (txn.frequency === "quarterly" && dayOfMonth === effectiveDueDay) {
        const monthsDiff =
          (year - startDateUtc.getUTCFullYear()) * 12 + (month0 - startDateUtc.getUTCMonth());
        if (monthsDiff >= 0 && monthsDiff % 3 === 0) matches = true;
      } else if (
        txn.frequency === "yearly" &&
        dayOfMonth === effectiveDueDay &&
        month0 === startDateUtc.getUTCMonth()
      ) {
        matches = true;
      }

      if (matches) {
        upcoming.push({
          id: txn.id,
          name: txn.name,
          type: txn.type,
          amount: String(txn.amount),
          date: dateStr,
          autoPay: txn.autoPay,
        });
      }
    }
  }

  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  return upcoming;
}

/**
 * Sum normalized monthly recurring outflow for currently active transactions (IST today).
 * Excludes expired (`endDate < today`) and not-yet-started (`startDate > today`) items.
 */
export function computeMonthlyRecurringTotal(
  txns: Pick<RecurringTxnLike, "amount" | "frequency" | "startDate" | "endDate">[],
  now = new Date(),
): number {
  const { dateStr: todayStr } = todayPartsIST(now);
  let total = 0;
  for (const txn of txns) {
    if (txn.startDate > todayStr) continue;
    if (txn.endDate && txn.endDate < todayStr) continue;
    const amount = Number(txn.amount) || 0;
    switch (txn.frequency) {
      case "weekly":
        total += (amount * 52) / 12;
        break;
      case "monthly":
        total += amount;
        break;
      case "quarterly":
        total += amount / 3;
        break;
      case "yearly":
        total += amount / 12;
        break;
    }
  }
  return Math.round(total);
}

export const recurringRouter = createRouter({
  list: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    return db.query.recurringTransactions.findMany({
      where: eq(recurringTransactions.userId, ctx.user.id),
      orderBy: (t, { asc }) => [asc(t.dueDay)],
    });
  }),

  create: authedQuery
    .input(txnInput)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [row] = await db.insert(recurringTransactions).values({
        userId: ctx.user.id,
        name: input.name,
        type: input.type,
        amount: String(input.amount),
        frequency: input.frequency,
        dueDay: input.dueDay,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        autoPay: input.autoPay,
        notes: input.notes ?? null,
      }).returning();
      return row;
    }),

  update: authedQuery
    .input(z.object({ id: z.number().int() }).merge(txnInput.partial()))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const { id, ...data } = input;
      const updates: Record<string, unknown> = {};
      if (data.name !== undefined) updates.name = data.name;
      if (data.type !== undefined) updates.type = data.type;
      if (data.amount !== undefined) updates.amount = String(data.amount);
      if (data.frequency !== undefined) updates.frequency = data.frequency;
      if (data.dueDay !== undefined) updates.dueDay = data.dueDay;
      if (data.startDate !== undefined) updates.startDate = data.startDate;
      if (data.endDate !== undefined) updates.endDate = data.endDate ?? null;
      if (data.autoPay !== undefined) updates.autoPay = data.autoPay;
      if (data.notes !== undefined) updates.notes = data.notes ?? null;

      if (Object.keys(updates).length === 0) {
        return { success: true };
      }

      await db.update(recurringTransactions)
        .set(updates)
        .where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, ctx.user.id)));
      return { success: true };
    }),

  delete: authedQuery
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db.delete(recurringTransactions)
        .where(and(eq(recurringTransactions.id, input.id), eq(recurringTransactions.userId, ctx.user.id)));
      return { success: true };
    }),

  // Get upcoming debits for next N days
  upcoming: authedQuery
    .input(z.object({ days: z.number().int().min(1).max(90).default(30) }).optional())
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const days = input?.days ?? 30;
      const txns = await db.query.recurringTransactions.findMany({
        where: eq(recurringTransactions.userId, ctx.user.id),
      });

      return computeUpcomingDebits(txns, days);
    }),

  // Monthly total
  monthlyTotal: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const txns = await db.query.recurringTransactions.findMany({
      where: eq(recurringTransactions.userId, ctx.user.id),
    });
    return { monthlyTotal: computeMonthlyRecurringTotal(txns) };
  }),
});
