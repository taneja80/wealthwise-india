import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { motion } from "framer-motion";
import { Calculator, TrendingUp, IndianRupee, DollarSign, Percent, Clock } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { formatMoney, formatMoneyCompact } from "@/lib/format";
import { useDisplayCurrency } from "@/providers/currency";

type SipFrequency = "weekly" | "fortnightly" | "monthly" | "quarterly";

const FREQUENCY_CONFIG: Record<SipFrequency, { label: string; periodsPerYear: number }> = {
  weekly: { label: "Weekly", periodsPerYear: 52 },
  fortnightly: { label: "Fortnightly", periodsPerYear: 26 },
  monthly: { label: "Monthly", periodsPerYear: 12 },
  quarterly: { label: "Quarterly", periodsPerYear: 4 },
};

const SIP_BOUNDS = {
  INR: { defaultSip: 10000, sipMax: 500000, sipStep: 500, lumpsumMax: 10000000, lumpsumStep: 10000 },
  USD: { defaultSip: 500, sipMax: 10000, sipStep: 50, lumpsumMax: 250000, lumpsumStep: 1000 },
} as const;

function generateChartData(
  sipAmount: number,
  lumpsum: number,
  rate: number,
  years: number,
  stepUpPercent: number,
  frequency: SipFrequency = "monthly",
) {
  const ppy = FREQUENCY_CONFIG[frequency].periodsPerYear;
  const data = [];
  let totalInvested = lumpsum;
  let currentSip = sipAmount;
  let corpus = lumpsum;

  for (let year = 1; year <= years; year++) {
    const periodRate = rate / 100 / ppy;
    for (let p = 0; p < ppy; p++) {
      corpus = (corpus + currentSip) * (1 + periodRate);
    }
    totalInvested += currentSip * ppy;

    data.push({
      year,
      invested: Math.round(totalInvested),
      corpus: Math.round(corpus),
      returns: Math.round(corpus - totalInvested),
    });

    // Annual step-up
    currentSip = currentSip * (1 + stepUpPercent / 100);
  }

  return data;
}

const CustomTooltip = ({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ color?: string; name?: string; value?: number }>;
  label?: string | number;
  currency: string;
}) => {
  if (!active || !payload) return null;
  return (
    <div className="bg-white p-3 rounded-lg shadow-lg border border-border/50 text-sm">
      <p className="font-medium mb-1">Year {label}</p>
      {payload.map((entry, i) => (
        <p key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium">{formatMoney(entry.value, currency)}</span>
        </p>
      ))}
    </div>
  );
};

function parseNumericParam(raw: string | null, fallback: number): number {
  if (raw === null || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export default function SIPCalculatorPage() {
  const [searchParams] = useSearchParams();
  const { currency } = useDisplayCurrency();
  const bounds = SIP_BOUNDS[currency];
  const MoneyIcon = currency === "USD" ? DollarSign : IndianRupee;
  const hasSipParam = searchParams.get("sip") !== null;
  const hasLumpsumParam = searchParams.get("lumpsum") !== null;

  const [monthlySip, setMonthlySip] = useState(() =>
    parseNumericParam(searchParams.get("sip"), bounds.defaultSip),
  );
  const [lumpsum, setLumpsum] = useState(() => parseNumericParam(searchParams.get("lumpsum"), 0));
  const [expectedReturn, setExpectedReturn] = useState(() =>
    parseNumericParam(searchParams.get("return"), 12),
  );
  const [timePeriod, setTimePeriod] = useState(() =>
    Math.max(1, parseNumericParam(searchParams.get("years"), 15)),
  );
  const [stepUp, setStepUp] = useState(0);
  const [frequency, setFrequency] = useState<SipFrequency>("monthly");
  const [lastCurrency, setLastCurrency] = useState(currency);
  const goalName = searchParams.get("goal");

  useEffect(() => {
    if (currency === lastCurrency) return;
    const frameId = requestAnimationFrame(() => {
      if (!hasSipParam) setMonthlySip(SIP_BOUNDS[currency].defaultSip);
      if (!hasLumpsumParam) setLumpsum(0);
      setLastCurrency(currency);
    });
    return () => cancelAnimationFrame(frameId);
  }, [currency, lastCurrency, hasSipParam, hasLumpsumParam]);

  const chartData = useMemo(
    () => generateChartData(monthlySip, lumpsum, expectedReturn, timePeriod, stepUp, frequency),
    [monthlySip, lumpsum, expectedReturn, timePeriod, stepUp, frequency],
  );

  const finalData = chartData[chartData.length - 1];
  const totalInvested = finalData?.invested ?? 0;
  const totalCorpus = finalData?.corpus ?? 0;
  const totalReturns = totalCorpus - totalInvested;
  const wealthMultiple = totalInvested > 0 ? (totalCorpus / totalInvested).toFixed(1) : "0";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold text-[#0f1a2e] flex items-center gap-2">
          <Calculator className="w-6 h-6 text-[#d4a843]" />
          SIP Calculator ({currency})
        </h1>
        <p className="text-muted-foreground mt-1">
          Plan your investments with SIP, lumpsum, and step-up analysis in {currency}
        </p>
      </motion.div>

      {goalName && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#d4a843]/10 border border-[#d4a843]/30 text-sm">
            <Calculator className="w-4 h-4 text-[#d4a843]" />
            <span className="text-[#0f1a2e] font-medium">Planning for goal:</span>
            <span className="text-[#d4a843] font-semibold">{goalName}</span>
            <span className="text-muted-foreground ml-1">— values pre-filled from your goal</span>
          </div>
        </motion.div>
      )}

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Inputs */}
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-2 space-y-5"
        >
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Investment Parameters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* SIP Frequency */}
              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">SIP Frequency</Label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.entries(FREQUENCY_CONFIG) as [SipFrequency, { label: string }][]).map(
                    ([key, { label }]) => (
                      <button
                        key={key}
                        onClick={() => setFrequency(key)}
                        className={`text-xs py-1.5 px-2 rounded-md border transition-colors ${
                          frequency === key
                            ? "bg-[#0f1a2e] text-white border-[#0f1a2e]"
                            : "border-border hover:border-[#d4a843]/50"
                        }`}
                      >
                        {label}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <MoneyIcon className="w-3.5 h-3.5" /> {FREQUENCY_CONFIG[frequency].label} SIP
                  </Label>
                  <span className="text-sm font-medium">{formatMoney(monthlySip, currency)}</span>
                </div>
                <Slider
                  value={[Math.min(monthlySip, bounds.sipMax)]}
                  onValueChange={([v]) => setMonthlySip(v)}
                  min={0}
                  max={bounds.sipMax}
                  step={bounds.sipStep}
                />
                <Input
                  type="number"
                  value={monthlySip}
                  onChange={(e) => setMonthlySip(Math.max(0, Number(e.target.value)))}
                  className="mt-2 h-8 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <MoneyIcon className="w-3.5 h-3.5" /> Lumpsum (optional)
                  </Label>
                  <span className="text-sm font-medium">{formatMoney(lumpsum, currency)}</span>
                </div>
                <Slider
                  value={[Math.min(lumpsum, bounds.lumpsumMax)]}
                  onValueChange={([v]) => setLumpsum(v)}
                  min={0}
                  max={bounds.lumpsumMax}
                  step={bounds.lumpsumStep}
                />
                <Input
                  type="number"
                  value={lumpsum}
                  onChange={(e) => setLumpsum(Math.max(0, Number(e.target.value)))}
                  className="mt-2 h-8 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5" /> Expected Return (p.a.)
                  </Label>
                  <span className="text-sm font-medium">{expectedReturn}%</span>
                </div>
                <Slider
                  value={[expectedReturn]}
                  onValueChange={([v]) => setExpectedReturn(v)}
                  min={1}
                  max={30}
                  step={0.5}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Time Period
                  </Label>
                  <span className="text-sm font-medium">{timePeriod} years</span>
                </div>
                <Slider
                  value={[timePeriod]}
                  onValueChange={([v]) => setTimePeriod(v)}
                  min={1}
                  max={40}
                  step={1}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5" /> Annual Step-Up
                  </Label>
                  <span className="text-sm font-medium">{stepUp}%</span>
                </div>
                <Slider
                  value={[stepUp]}
                  onValueChange={([v]) => setStepUp(v)}
                  min={0}
                  max={25}
                  step={1}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Results */}
        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-3 space-y-5"
        >
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Invested", value: formatMoneyCompact(totalInvested, currency), color: "text-blue-600", bg: "bg-blue-50" },
              { label: "Returns", value: formatMoneyCompact(totalReturns, currency), color: "text-emerald-600", bg: "bg-emerald-50" },
              { label: "Total Corpus", value: formatMoneyCompact(totalCorpus, currency), color: "text-[#d4a843]", bg: "bg-[#d4a843]/10" },
            ].map((stat) => (
              <Card key={stat.label}>
                <CardContent className="p-4 text-center">
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                  <p className={`text-lg font-bold mt-1 ${stat.color}`}>{stat.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardContent className="p-4">
              <div className="grid sm:grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-xs text-muted-foreground">Total Invested</p>
                  <p className="text-sm font-semibold">{formatMoney(totalInvested, currency)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Estimated Returns</p>
                  <p className="text-sm font-semibold text-emerald-600">{formatMoney(totalReturns, currency)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Final Corpus ({wealthMultiple}x)</p>
                  <p className="text-sm font-semibold text-[#d4a843]">{formatMoney(totalCorpus, currency)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Wealth Growth Projection</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="sipCorpus" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#d4a843" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#d4a843" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="sipInvested" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => formatMoneyCompact(v, currency)}
                    />
                    <ReTooltip content={<CustomTooltip currency={currency} />} />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="invested"
                      name="Invested"
                      stroke="#3b82f6"
                      fill="url(#sipInvested)"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="corpus"
                      name="Corpus"
                      stroke="#d4a843"
                      fill="url(#sipCorpus)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Year-by-Year Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white border-b">
                    <tr>
                      <th className="text-left py-2">Year</th>
                      <th className="text-right py-2">Invested</th>
                      <th className="text-right py-2">Returns</th>
                      <th className="text-right py-2">Corpus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((row) => (
                      <tr key={row.year} className="border-b border-border/30">
                        <td className="py-1.5">{row.year}</td>
                        <td className="text-right">{formatMoneyCompact(row.invested, currency)}</td>
                        <td className="text-right text-emerald-600">{formatMoneyCompact(row.returns, currency)}</td>
                        <td className="text-right font-medium">{formatMoneyCompact(row.corpus, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
