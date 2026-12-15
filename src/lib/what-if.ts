export interface ScenarioParams {
  name: string;
  color: string;
  monthlyIncome: number;
  monthlyExpenses: number;
  currentSavings: number;
  monthlySip: number;
  expectedReturn: number;
  inflationRate: number;
  incomeGrowth: number;
  sipStepUp: number;
  retirementAge: number;
  currentAge: number;
  horizonYears: number;
  lumpsum: number;
  emiPerMonth: number;
  emiEndYear: number;
}

export interface YearProjection {
  year: number;
  age: number;
  income: number;
  expenses: number;
  savings: number;
  sipContribution: number;
  corpus: number;
  netWorth: number;
}

export const SCENARIO_COLORS = [
  "#1a2744",
  "#d4a843",
  "#10b981",
  "#ef4444",
  "#8b5cf6",
  "#3b82f6",
];

export function defaultParams(overrides?: Partial<ScenarioParams>): ScenarioParams {
  return {
    name: "Base Case",
    color: SCENARIO_COLORS[0],
    monthlyIncome: 100000,
    monthlyExpenses: 50000,
    currentSavings: 500000,
    monthlySip: 15000,
    expectedReturn: 12,
    inflationRate: 6,
    incomeGrowth: 8,
    sipStepUp: 10,
    retirementAge: 60,
    currentAge: 30,
    horizonYears: 35,
    lumpsum: 0,
    emiPerMonth: 0,
    emiEndYear: 0,
    ...overrides,
  };
}

export function projectScenario(params: ScenarioParams): YearProjection[] {
  const data: YearProjection[] = [];
  let income = params.monthlyIncome * 12;
  let expenses = params.monthlyExpenses * 12;
  let investedCorpus = params.currentSavings + params.lumpsum;
  let cashReserve = 0;
  let annualSip = params.monthlySip * 12;
  const returnRate = params.expectedReturn / 100;
  const inflationRate = params.inflationRate / 100;
  const incomeGrowth = params.incomeGrowth / 100;
  const sipStepUp = params.sipStepUp / 100;

  for (let y = 1; y <= params.horizonYears; y++) {
    const age = params.currentAge + y;
    const isRetired = age > params.retirementAge;

    if (isRetired) {
      income = 0;
    } else {
      income = income * (1 + incomeGrowth);
    }
    expenses = expenses * (1 + inflationRate);

    let emiAnnual = 0;
    if (y <= params.emiEndYear && params.emiPerMonth > 0) {
      emiAnnual = params.emiPerMonth * 12;
    }

    const netIncome = income - expenses - emiAnnual;
    let actualSip = 0;

    if (!isRetired) {
      actualSip = Math.min(annualSip, Math.max(0, netIncome));
      const uninvestedSurplus = Math.max(0, netIncome - actualSip);
      investedCorpus = investedCorpus * (1 + returnRate) + actualSip;
      cashReserve = cashReserve * 1.04 + uninvestedSurplus;
    } else {
      investedCorpus = investedCorpus * (1 + returnRate);
      cashReserve = cashReserve * 1.04;
    }

    if (netIncome < 0) {
      const deficit = -netIncome;
      if (cashReserve >= deficit) {
        cashReserve -= deficit;
      } else {
        const rem = deficit - cashReserve;
        cashReserve = 0;
        investedCorpus -= rem;
      }
    }

    const corpus = investedCorpus + cashReserve;
    const netWorth = Math.max(corpus, 0);

    data.push({
      year: y,
      age,
      income: Math.round(income),
      expenses: Math.round(expenses + emiAnnual),
      savings: Math.round(Math.max(netIncome, 0)),
      sipContribution: Math.round(actualSip),
      corpus: Math.round(corpus),
      netWorth: Math.round(netWorth),
    });

    if (!isRetired) {
      annualSip = annualSip * (1 + sipStepUp);
    }
  }

  return data;
}
