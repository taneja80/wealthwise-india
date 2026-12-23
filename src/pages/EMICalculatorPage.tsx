import { useState, useMemo, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import { Calculator, IndianRupee, DollarSign, Percent, Clock, Building2, Car, GraduationCap } from "lucide-react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  Legend,
  BarChart,
  Bar,
} from "recharts";
import { formatMoney, formatMoneyCompact } from "@/lib/format";
import { useDisplayCurrency } from "@/providers/currency";

function computeEMI(principal: number, annualRate: number, tenureMonths: number): number {
  if (annualRate === 0) return principal / tenureMonths;
  const r = annualRate / 100 / 12;
  return (principal * r * Math.pow(1 + r, tenureMonths)) / (Math.pow(1 + r, tenureMonths) - 1);
}

function generateAmortization(principal: number, annualRate: number, tenureMonths: number) {
  const r = annualRate / 100 / 12;
  const emi = computeEMI(principal, annualRate, tenureMonths);
  let balance = principal;
  const schedule: Array<{
    month: number;
    year: number;
    emi: number;
    principal: number;
    interest: number;
    balance: number;
  }> = [];

  for (let m = 1; m <= tenureMonths; m++) {
    const interestPart = balance * r;
    const principalPart = emi - interestPart;
    balance = Math.max(0, balance - principalPart);

    schedule.push({
      month: m,
      year: Math.ceil(m / 12),
      emi: Math.round(emi),
      principal: Math.round(principalPart),
      interest: Math.round(interestPart),
      balance: Math.round(balance),
    });
  }

  return schedule;
}

function aggregateByYear(schedule: ReturnType<typeof generateAmortization>) {
  const yearMap = new Map<number, { principal: number; interest: number }>();
  for (const row of schedule) {
    const existing = yearMap.get(row.year) ?? { principal: 0, interest: 0 };
    existing.principal += row.principal;
    existing.interest += row.interest;
    yearMap.set(row.year, existing);
  }
  return Array.from(yearMap.entries()).map(([year, data]) => ({
    year,
    principal: Math.round(data.principal),
    interest: Math.round(data.interest),
    total: Math.round(data.principal + data.interest),
  }));
}

const PRESETS_BY_CURRENCY = {
  INR: [
    { label: "Home Loan", icon: Building2, principal: 5000000, rate: 8.5, tenure: 240 },
    { label: "Car Loan", icon: Car, principal: 800000, rate: 9.5, tenure: 60 },
    { label: "Education Loan", icon: GraduationCap, principal: 1500000, rate: 10.5, tenure: 84 },
  ],
  USD: [
    { label: "Home Loan", icon: Building2, principal: 300000, rate: 6.5, tenure: 360 },
    { label: "Car Loan", icon: Car, principal: 35000, rate: 6.0, tenure: 60 },
    { label: "Education Loan", icon: GraduationCap, principal: 60000, rate: 7.0, tenure: 120 },
  ],
} as const;

const SLIDER_BOUNDS = {
  INR: { min: 100000, max: 50000000, step: 100000, prepayStep: 50000 },
  USD: { min: 5000, max: 2000000, step: 5000, prepayStep: 1000 },
} as const;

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

export default function EMICalculatorPage() {
  const { currency } = useDisplayCurrency();
  const presets = PRESETS_BY_CURRENCY[currency];
  const bounds = SLIDER_BOUNDS[currency];
  const MoneyIcon = currency === "USD" ? DollarSign : IndianRupee;

  const [principal, setPrincipal] = useState<number>(presets[0].principal);
  const [interestRate, setInterestRate] = useState<number>(presets[0].rate);
  const [tenureMonths, setTenureMonths] = useState<number>(presets[0].tenure);
  const [prepayment, setPrepayment] = useState(0);
  const [lastCurrency, setLastCurrency] = useState(currency);

  useEffect(() => {
    if (currency === lastCurrency) return;
    const nextPreset = PRESETS_BY_CURRENCY[currency][0];
    const frameId = requestAnimationFrame(() => {
      setPrincipal(nextPreset.principal);
      setInterestRate(nextPreset.rate);
      setTenureMonths(nextPreset.tenure);
      setPrepayment(0);
      setLastCurrency(currency);
    });
    return () => cancelAnimationFrame(frameId);
  }, [currency, lastCurrency]);

  const effectivePrincipal = Math.max(0, principal - prepayment);

  const schedule = useMemo(
    () => generateAmortization(effectivePrincipal, interestRate, tenureMonths),
    [effectivePrincipal, interestRate, tenureMonths],
  );

  const yearlyData = useMemo(() => aggregateByYear(schedule), [schedule]);

  const emi = schedule.length > 0 ? schedule[0].emi : 0;
  const totalPayment = emi * tenureMonths;
  const totalInterest = totalPayment - effectivePrincipal;
  const interestPercent = effectivePrincipal > 0 ? ((totalInterest / effectivePrincipal) * 100).toFixed(0) : "0";
  const tenureYears = Math.floor(tenureMonths / 12);
  const tenureRemMonths = tenureMonths % 12;

  const applyPreset = (preset: (typeof presets)[number]) => {
    setPrincipal(preset.principal);
    setInterestRate(preset.rate);
    setTenureMonths(preset.tenure);
    setPrepayment(0);
  };

  const handlePrincipalChange = (next: number) => {
    const clamped = Math.max(0, next);
    setPrincipal(clamped);
    setPrepayment((p) => Math.min(p, clamped));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold text-[#0f1a2e] flex items-center gap-2">
          <Calculator className="w-6 h-6 text-[#d4a843]" />
          EMI Calculator ({currency})
        </h1>
        <p className="text-muted-foreground mt-1">
          Calculate EMI for home, car, or education loans with amortization schedule in {currency}
        </p>
      </motion.div>

      {/* Presets */}
      <div className="flex gap-3 flex-wrap">
        {presets.map((preset) => {
          const Icon = preset.icon;
          return (
            <button
              key={preset.label}
              onClick={() => applyPreset(preset)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border hover:border-[#d4a843] hover:bg-[#d4a843]/5 transition-all text-sm"
            >
              <Icon className="w-4 h-4" />
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Inputs */}
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="lg:col-span-2 space-y-5"
        >
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Loan Parameters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <MoneyIcon className="w-3.5 h-3.5" /> Loan Amount
                  </Label>
                  <span className="text-sm font-medium">{formatMoney(principal, currency)}</span>
                </div>
                <Slider
                  value={[Math.min(principal, bounds.max)]}
                  onValueChange={([v]) => handlePrincipalChange(v)}
                  min={bounds.min}
                  max={bounds.max}
                  step={bounds.step}
                />
                <Input
                  type="number"
                  value={principal}
                  onChange={(e) => handlePrincipalChange(Number(e.target.value) || 0)}
                  className="mt-2 h-8 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5" /> Interest Rate (%)
                  </Label>
                  <span className="text-sm font-medium">{interestRate}%</span>
                </div>
                <Slider
                  value={[interestRate]}
                  onValueChange={([v]) => setInterestRate(v)}
                  min={1}
                  max={25}
                  step={0.1}
                />
                <Input
                  type="number"
                  step="0.1"
                  value={interestRate}
                  onChange={(e) => setInterestRate(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-2 h-8 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Tenure
                  </Label>
                  <span className="text-sm font-medium">
                    {tenureYears}y {tenureRemMonths > 0 ? `${tenureRemMonths}m` : ""}
                  </span>
                </div>
                <Slider
                  value={[tenureMonths]}
                  onValueChange={([v]) => setTenureMonths(v)}
                  min={12}
                  max={360}
                  step={6}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="flex items-center gap-1.5">
                    <MoneyIcon className="w-3.5 h-3.5" /> Prepayment (optional)
                  </Label>
                  <span className="text-sm font-medium">{formatMoney(prepayment, currency)}</span>
                </div>
                <Slider
                  value={[prepayment]}
                  onValueChange={([v]) => setPrepayment(v)}
                  min={0}
                  max={Math.max(principal, bounds.prepayStep)}
                  step={bounds.prepayStep}
                />
                <Input
                  type="number"
                  value={prepayment}
                  onChange={(e) => setPrepayment(Math.max(0, Math.min(principal, Number(e.target.value) || 0)))}
                  className="mt-2 h-8 text-sm"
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
              { label: "Monthly EMI", value: formatMoneyCompact(emi, currency), color: "text-blue-600" },
              { label: "Total Interest", value: formatMoneyCompact(totalInterest, currency), color: "text-red-500" },
              { label: "Total Payment", value: formatMoneyCompact(totalPayment, currency), color: "text-[#d4a843]" },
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
                  <p className="text-xs text-muted-foreground">Monthly EMI</p>
                  <p className="text-sm font-semibold">{formatMoney(emi, currency)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Total Interest ({interestPercent}% of loan)</p>
                  <p className="text-sm font-semibold text-red-500">{formatMoney(totalInterest, currency)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Total Payment</p>
                  <p className="text-sm font-semibold text-[#d4a843]">{formatMoney(totalPayment, currency)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Tabs defaultValue="chart">
            <TabsList>
              <TabsTrigger value="chart">Principal vs Interest</TabsTrigger>
              <TabsTrigger value="schedule">Amortization Schedule</TabsTrigger>
            </TabsList>

            <TabsContent value="chart">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Yearly Payment Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={yearlyData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatMoneyCompact(v, currency)} />
                        <ReTooltip content={<CustomTooltip currency={currency} />} />
                        <Legend />
                        <Bar dataKey="principal" name="Principal" stackId="a" fill="#1a2744" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="interest" name="Interest" stackId="a" fill="#d4a843" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="schedule">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Year-by-Year Schedule</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-white border-b">
                        <tr>
                          <th className="text-left py-2">Year</th>
                          <th className="text-right py-2">Principal</th>
                          <th className="text-right py-2">Interest</th>
                          <th className="text-right py-2">Total Paid</th>
                        </tr>
                      </thead>
                      <tbody>
                        {yearlyData.map((row) => (
                          <tr key={row.year} className="border-b border-border/30">
                            <td className="py-1.5">{row.year}</td>
                            <td className="text-right">{formatMoneyCompact(row.principal, currency)}</td>
                            <td className="text-right text-red-500">{formatMoneyCompact(row.interest, currency)}</td>
                            <td className="text-right font-medium">{formatMoneyCompact(row.total, currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </motion.div>
      </div>
    </div>
  );
}
