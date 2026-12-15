# WealthWise India — User Guide

A comprehensive personal finance and investment management app built for Indian investors. Track your net worth, plan goals, optimize taxes, and get AI-powered financial insights — all in one place.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Dashboard & Financial Health](#dashboard--financial-health)
3. [Goal-Based Planning](#goal-based-planning)
4. [Asset Portfolio Management](#asset-portfolio-management)
5. [Cash Flow Projections](#cash-flow-projections)
6. [Retirement Planning](#retirement-planning)
7. [Tax Optimization (FY 2025–26)](#tax-optimization-fy-202526)
8. [Mutual Fund Search](#mutual-fund-search)
9. [SIP & EMI Calculators](#sip--emi-calculators)
10. [AI Chat Assistant](#ai-chat-assistant)
11. [Data Import & Export](#data-import--export)
12. [Currency Converter](#currency-converter)

---

## Getting Started

1. **Sign Up / Log In** — Create an account with **email and password** (minimum 8 characters with upper, lower, digit, and special character), or use **Continue with Google** when Supabase Auth is configured (see `docs/oauth-plan.md` / `HOSTING.md`). The same email links to one wallet whether you started with password or Google.
2. **Forgot password?** — On the login page, request a **password-reset email** (Resend). Links expire; the app never confirms whether an email is registered. Google-only accounts can set a password via reset if needed.
3. **Set Up Profile** — Age, profession, family status, then Financial Profile (income, expenses, assets, inflation scenario).
4. **Create Goals** — Define what you're saving for with timelines and target amounts.
5. **Import holdings (optional)** — Follow Import → Holdings → Allocation → MF Search for portfolio setup.

Once set up, your Dashboard will show a real-time financial health score and personalized insights.

---

## Dashboard & Financial Health

### Financial Health Score (0–100)
A single number that summarizes your financial well-being, calculated from:

| Factor | Max Points |
|--------|-----------|
| Savings Rate (% of income saved) | 25 |
| Emergency Fund Adequacy | 20 |
| Goal Progress (on track / behind) | 25 |
| Portfolio Diversification | 15 |
| Profile Completeness | 15 |

**Score Ranges:**
- **75–100** (Green): Excellent — you're in great shape
- **50–74** (Amber): Needs Attention — some areas to improve
- **0–49** (Red): Action Required — critical gaps to address

### Key Insights Panel
Automatically generated alerts and tips:
- Low savings rate warnings
- Emergency fund gaps
- SIP shortfall to meet goals
- Portfolio drift / rebalancing alerts
- Concentration risk warnings (any single holding > 25%)

### Quick Stats
- Net Worth, Monthly Income, Monthly Expenses, Savings Rate, Total Goals

---

## Goal-Based Planning

### Creating Goals
Use quick templates or create custom goals for:
- 🎓 Education
- 🏠 Home Purchase
- 🚗 Vehicle
- 💍 Wedding
- ✈️ Travel
- 🛡️ Emergency Fund
- 💎 Wealth Building
- 🏖️ Retirement

Each goal includes: target amount, timeline (years), expected return, monthly SIP contribution.

### Goal Tracking (Key Feature)
The app tracks whether you're **Ahead**, **On Track**, **Behind**, or **At Risk** for each goal:

- **Inflation-Adjusted Targets** — Goals automatically inflate at 6% (general) or 10% (education) so you don't fall short in real terms.
- **Projected Value** — Shows what your current savings + SIP will grow to by the goal date.
- **SIP Gap Indicator** — Tells you exactly how much more per month you need to invest.
- **Liquid vs Illiquid Split** — By default, only liquid assets (equity, debt, liquid, international) count toward goal funding. Toggle a switch to include gold/real estate if you plan to sell them.

### Emergency Fund Monitor
- Shows current liquid reserves vs recommended (6 months of expenses)
- Status: Adequate / Low / Missing
- Calculates exact shortfall amount

---

## Asset Portfolio Management

### Portfolio Overview
- View all holdings by asset class (equity, debt, gold, real estate, liquid, international)
- Per-holding: instrument name, units, current value, monthly SIP, expected return, tax treatment

### Portfolio Health Check (Key Feature)
- **Weighted Portfolio Return** — Blended expected return across all holdings
- **Risk Score** — Weighted average risk based on asset class
- **Drift Detection** — Compares your current allocation vs optimal (based on age/risk tolerance). Flags when drift > 5%.
- **Rebalancing Alerts** — Specific "increase equity by X%" or "reduce gold by Y%" suggestions
- **Concentration Risk** — Warns if any single holding exceeds 25% of portfolio

### Asset Allocation View
- Visual breakdown of portfolio by asset class
- Goal-based **target vs actual** comparison (Import → Holdings → Align → Funds)
- Actionable gaps: underweight classes deep-link to MF Search; overweight classes point back to Holdings
- Optimal allocation recommendations based on risk tolerance:
  - Aggressive (age < 35): 70% equity, 10% debt, 5% gold, 5% real estate, 5% liquid, 5% international
  - Moderate (age 35–50): 50% equity, 25% debt, 10% gold, 10% real estate, 5% liquid, 0% international
  - Conservative (age > 50): 30% equity, 40% debt, 15% gold, 10% real estate, 5% liquid, 0% international

---

## Cash Flow Projections

Part of the **Plan path**: Goals → Cash Flow → Retirement (banner on each page).

### 30-Year Forecast
Projects your income, expenses, savings, and net worth over your planning horizon with:
- **Three inflation scenarios** (Low 4% / Moderate 6% / High 8%) — switch on the page; saves to Financial Profile and regenerates
- **Retirement marker** — charts and table highlight your planned retirement age (from Retirement model, default 60); income/expenses step down after that age
- **Surplus-safe funding** — goal SIPs never invent cash beyond annual surplus
- **Year-by-year table** — first 10 years by default, expand to the full horizon
- **Next steps** — jump to Retirement, Goals, or Advisor

---

## Retirement Planning

Continues the **Plan path** after Cash Flow.

### Corpus Calculator
- Estimates total corpus needed from current expenses, lifestyle/healthcare inflation, life expectancy, and a **3.5% safe withdrawal** assumption
- Includes pension and rental income to reduce corpus need
- Shows years to / in retirement and monthly SIP required to close the gap

### Charts & Monte Carlo
- Pre-retirement expense growth vs income/savings
- Post-retirement monthly expenses vs pension/rental
- Monte Carlo success rate and corpus probability cone (1,000 simulations)

### What-If & next steps
- Tune parameters and **Update & Calculate**
- Cross-link to Cash Flow, What-If scenarios, and Advisor

---

## Tax Optimization (FY 2025–26)

Guided Plan journey on **Tax Planning**: Income (from Financial Profile) → Deductions → live regime Compare → actionable Next steps.

### Old vs New Regime Comparison
Calculates tax under both regimes with the latest slabs — side by side, with taxable income, effective rate, and marginal rate:

**New Regime (FY 2025–26):**
| Income Slab | Rate |
|-------------|------|
| Up to ₹4L | 0% |
| ₹4L – ₹8L | 5% |
| ₹8L – ₹12L | 10% |
| ₹12L – ₹16L | 15% |
| ₹16L – ₹20L | 20% |
| ₹20L – ₹24L | 25% |
| Above ₹24L | 30% |

Standard deduction: ₹75,000 | Section 87A rebate: income ≤ ₹12L

**Old Regime:**
| Income Slab | Rate |
|-------------|------|
| Up to ₹2.5L | 0% |
| ₹2.5L – ₹5L | 5% |
| ₹5L – ₹10L | 20% |
| Above ₹10L | 30% |

Standard deduction: ₹50,000 | Section 87A rebate: income ≤ ₹5L

### Smart Tax Suggestions
- Recommends regime based on your deductions, with one-click “Use this regime”
- Live draft preview as you edit (save to lock the profile)
- Shows savings potential using your **actual marginal tax rate** (not a generic 30%)
- Prioritised next steps for 80C, 80D, NPS, and Advisor follow-up

---

## Mutual Fund Search

- Search AMFI database of Indian mutual funds
- View fund details: category, NAV, and historical returns (1D–5Y)
- Compare funds side by side

---

## SIP & EMI Calculators

### SIP Calculator
- Input: monthly amount, expected return, duration
- Output: total invested, estimated returns, final corpus
- Visual growth chart

### EMI Calculator
- Input: loan amount, interest rate, tenure
- Output: monthly EMI, total interest, total payment
- Amortization schedule breakdown

---

## AI Chat Assistant

- Powered by **Gemini 3.8 Flash** (Google AI / Vercel AI Gateway)
- Ask natural language questions about your finances
- Get personalized suggestions based on your actual portfolio and goals
- Examples: "Should I increase my SIP?", "Am I saving enough for retirement?", "Which fund is better for my risk profile?"

---

## Data Import & Export

### Import
- Upload portfolio data via CSV
- Bulk-add holdings from broker statements

### Export
- Download complete financial data as CSV
- Includes all holdings, goals, and transaction history

---

## Currency Converter

- Real-time exchange rates
- Useful for tracking international investments in INR terms

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui, Framer Motion |
| Backend | Hono (Node.js / Vercel serverless), tRPC (type-safe APIs), Zod validation |
| Database | Supabase Postgres with Drizzle ORM |
| Auth | Local email/password + HTTP-only session cookies; Google via Supabase Auth (bridged to the same cookie); email password reset via Resend (`APP_URL` + `RESEND_API_KEY`). Setup: `docs/oauth-plan.md` |
| AI | Gemini 3.8 Flash (direct API or Vercel AI Gateway) |
| Deployment | Vercel (see `vercel.json` / `HOSTING.md`) |

---

## Key Differentiators vs Other Apps

| Feature | WealthWise India | ET Money | Kuvera |
|---------|-----------------|----------|--------|
| Financial Health Score | ✅ | ❌ | ❌ |
| Inflation-Adjusted Goal Targets | ✅ | Partial | ❌ |
| Portfolio Drift & Rebalancing Alerts | ✅ | ❌ | Basic |
| Emergency Fund Monitor | ✅ | ❌ | ❌ |
| 30-Year Cash Flow Projection | ✅ | ❌ | ❌ |
| Old vs New Tax Regime Optimizer | ✅ | Basic | ❌ |
| Retirement SIP Calculator | ✅ | Basic | Basic |
| AI Chat for Financial Queries | ✅ | ❌ | ❌ |
| Concentration Risk Alerts | ✅ | ❌ | ❌ |
| Open Source / Self-Hostable | ✅ | ❌ | ❌ |

---

## Running Locally

```bash
# Install dependencies
npm install

# Start development server (auto-starts local embedded Postgres & applies migrations)
npm run dev

# Or push schema migrations to an external DATABASE_URL:
npm run db:migrate

# Run tests
npm test

# Build for production
npm run build && npm start
```

---

*Built with ❤️ for Indian investors who want professional-grade financial planning without the fees.*
