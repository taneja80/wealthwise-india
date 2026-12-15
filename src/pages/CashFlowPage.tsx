import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { motion } from "framer-motion";
import {
  TrendingUp,
  RefreshCw,
  IndianRupee,
  AlertCircle,
  Info,
  ArrowRight,
  Shield,
  Target,
  MessageSquare,
  WalletCards,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
  LineChart,
  Line,
  ReferenceLine,
} from "recharts";
import { formatCurrency, formatCompact } from "@/lib/format";
import { PlanJourney } from "@/components/PlanJourney";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function chartFormatCurrency(value: number) {
  return formatCompact(value);
}

const INFLATION_LABELS: Record<string, { label: string; rate: string }> = {
  low: { label: "Low", rate: "4%" },
  moderate: { label: "Moderate", rate: "6%" },
  high: { label: "High", rate: "8%" },
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload) return null;
  return (
    <div className="bg-white p-3 rounded-lg shadow-lg border border-border/50 text-sm">
      <p className="font-medium mb-2">Year {label}</p>
      {payload.map((entry: any, index: number) => (
        <p key={index} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium">{formatCurrency(entry.value)}</span>
        </p>
      ))}
    </div>
  );
};

export default function CashFlowPage() {
  const { user } = useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const autoGenerateAttempted = useRef(false);
  const [showAllYears, setShowAllYears] = useState(false);

  const { data: storedProjections, isLoading } = trpc.cashFlow.get.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: financialProfile } = trpc.profile.getFinancialProfile.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: goals } = trpc.goals.list.useQuery(undefined, { enabled: !!user });
  const { data: retirementModel } = trpc.retirement.getModel.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: userProfile } = trpc.profile.getUserProfile.useQuery(undefined, {
    enabled: !!user,
  });

  const generateMutation = trpc.cashFlow.generate.useMutation({
    onSuccess: () => {
      void utils.cashFlow.get.invalidate();
    },
    onError: (err) => {
      toast.error(err.message || "Could not generate cash flow projections");
    },
  });
  const generateCashFlow = generateMutation.mutate;

  const saveProfile = trpc.profile.createFinancialProfile.useMutation({
    onSuccess: () => {
      void utils.profile.getFinancialProfile.invalidate();
      generateMutation.mutate();
    },
    onError: (err) => {
      toast.error(err.message || "Could not update inflation scenario");
    },
  });

  useEffect(() => {
    if (!user || isLoading || autoGenerateAttempted.current) return;
    if (storedProjections && storedProjections.length === 0) {
      autoGenerateAttempted.current = true;
      generateCashFlow();
    }
  }, [user, isLoading, storedProjections, generateCashFlow]);

  const displayData =
    generateMutation.data?.map((p) => ({
      year: p.year,
      age: p.age,
      income: p.income,
      expenses: p.expenses,
      savings: p.savings,
      investments: p.investments,
      netWorth: p.netWorth,
      goalContributions: p.goalContributions,
    })) ??
    storedProjections?.map((p) => ({
      year: p.year,
      age: p.age,
      income: Number(p.income),
      expenses: Number(p.expenses),
      savings: Number(p.savings),
      investments: Number(p.investments),
      netWorth: Number(p.netWorth),
      goalContributions: p.goalContributions,
    })) ??
    [];

  const handleRefresh = () => {
    generateMutation.mutate();
  };

  const scenario = financialProfile?.inflationScenario ?? "moderate";
  const retirementAge = retirementModel?.retirementAge ?? 60;
  const currentAge = userProfile?.age ?? 30;
  const retirementYear =
    retirementAge > currentAge
      ? displayData.find((d) => (d.age ?? 0) >= retirementAge)?.year
      : undefined;

  const setInflationScenario = (next: "low" | "moderate" | "high") => {
    if (!financialProfile || next === scenario || saveProfile.isPending) return;
    saveProfile.mutate({
      monthlyIncome: Number(financialProfile.monthlyIncome),
      monthlyExpenses: Number(financialProfile.monthlyExpenses),
      emergencyFund: Number(financialProfile.emergencyFund ?? 0),
      totalAssets: Number(financialProfile.totalAssets ?? 0),
      totalLiabilities: Number(financialProfile.totalLiabilities ?? 0),
      equityInvestments: Number(financialProfile.equityInvestments ?? 0),
      debtInvestments: Number(financialProfile.debtInvestments ?? 0),
      realEstate: Number(financialProfile.realEstate ?? 0),
      gold: Number(financialProfile.gold ?? 0),
      otherAssets: Number(financialProfile.otherAssets ?? 0),
      inflationScenario: next,
      planningHorizon: financialProfile.planningHorizon ?? 30,
    });
  };

  const chartData = displayData.map((d) => ({
    year: d.year,
    age: d.age,
    Income: d.income,
    Expenses: d.expenses,
    Savings: d.savings,
    Investments: d.investments,
    NetWorth: d.netWorth,
  }));

  const latest = displayData[displayData.length - 1];
  const first = displayData[0];
  const startingNetWorth = financialProfile
    ? Number(financialProfile.totalAssets ?? 0) - Number(financialProfile.totalLiabilities ?? 0)
    : (first?.netWorth ?? 0);
  const horizonYears = financialProfile?.planningHorizon ?? 30;
  const tableRows = showAllYears ? displayData : displayData.slice(0, 10);
  const hasGoals = (goals?.length ?? 0) > 0;
  const hasCashFlow = displayData.length > 0;
  const missingProfile = !financialProfile || !userProfile;
  const isBusy = generateMutation.isPending || saveProfile.isPending;

  return (
    <TooltipProvider delayDuration={300}>
      <div className="max-w-6xl mx-auto space-y-6">
        <PlanJourney active="cash-flow" hasGoals={hasGoals} hasCashFlow={hasCashFlow} />

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <h1 className="text-2xl font-bold text-[#0f1a2e]">Cash Flow Projections</h1>
            <p className="text-muted-foreground mt-1">
              {horizonYears}-year forecast from your income, expenses, goals, and inflation scenario
            </p>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                onClick={handleRefresh}
                disabled={isBusy || missingProfile}
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${isBusy ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">
              <p>Regenerate projections with your latest profile and goals data</p>
            </TooltipContent>
          </Tooltip>
        </motion.div>

        {/* Inflation scenario controls */}
        {financialProfile && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="border-[#d4a843]/20">
              <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0f1a2e]">Expense inflation scenario</p>
                  <p className="text-xs text-muted-foreground">
                    Applied to yearly expenses. Income grows at 5%; portfolio at ~7% (or goal returns).
                    {retirementYear != null && (
                      <> Retirement assumed at age {retirementAge} (year {retirementYear}).</>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(["low", "moderate", "high"] as const).map((key) => {
                    const meta = INFLATION_LABELS[key];
                    const selected = scenario === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setInflationScenario(key)}
                        className={cn(
                          "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors border",
                          selected
                            ? "bg-[#1a2744] text-[#d4a843] border-[#1a2744]"
                            : "bg-white text-muted-foreground border-border hover:border-[#d4a843]/40",
                        )}
                      >
                        {meta.label} · {meta.rate}
                      </button>
                    );
                  })}
                  <Button asChild variant="ghost" size="sm" className="text-xs">
                    <Link to="/financial-profile">
                      <WalletCards className="w-3.5 h-3.5 mr-1" />
                      Profile
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {missingProfile && (
          <Card className="border-dashed border-2">
            <CardContent className="p-8 text-center space-y-4">
              <AlertCircle className="w-8 h-8 text-[#d4a843] mx-auto" />
              <div>
                <h3 className="font-semibold text-[#0f1a2e] mb-1">Profile needed for projections</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Add your age and income/expenses so we can project cash flow. Goals improve accuracy
                  but are optional for a first forecast.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                  <Link to="/profile-setup">
                    Set up profile
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/financial-profile">Financial details</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {!missingProfile && displayData.length === 0 && !isBusy && (
          <Card className="border-dashed border-2">
            <CardContent className="p-8 text-center space-y-4">
              <AlertCircle className="w-8 h-8 text-[#d4a843] mx-auto" />
              <div>
                <h3 className="font-semibold text-[#0f1a2e] mb-1">No projections yet</h3>
                <p className="text-sm text-muted-foreground">
                  Generate a forecast from your current profile
                  {hasGoals ? " and goals" : ""}.
                </p>
              </div>
              <Button onClick={handleRefresh} disabled={isBusy} className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                Generate cash flow
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}

        {displayData.length > 0 && (
          <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  title: "Starting Net Worth",
                  value: formatCompact(startingNetWorth),
                  fullValue: formatCurrency(startingNetWorth),
                  icon: IndianRupee,
                  color: "text-blue-600",
                  bg: "bg-blue-50",
                  tooltip: "Your current net worth at the beginning of the projection period",
                },
                {
                  title: "Projected Net Worth",
                  value: formatCompact(latest?.netWorth ?? 0),
                  fullValue: formatCurrency(latest?.netWorth ?? 0),
                  icon: TrendingUp,
                  color: "text-emerald-600",
                  bg: "bg-emerald-50",
                  tooltip:
                    "Estimated net worth at the end of your planning horizon, assuming consistent savings and investment growth",
                },
                {
                  title: "Total Savings",
                  value: formatCompact(
                    displayData.reduce((sum, d) => sum + (d.savings > 0 ? d.savings : 0), 0),
                  ),
                  fullValue: formatCurrency(
                    displayData.reduce((sum, d) => sum + (d.savings > 0 ? d.savings : 0), 0),
                  ),
                  icon: TrendingUp,
                  color: "text-[#d4a843]",
                  bg: "bg-[#d4a843]/10",
                  tooltip:
                    "Cumulative positive savings over the projection (income minus expenses minus goal contributions)",
                },
                {
                  title: "Final Age",
                  value: `${latest?.age ?? 0} years`,
                  icon: IndianRupee,
                  color: "text-slate-600",
                  bg: "bg-slate-50",
                  tooltip: `Age at the end of the planning horizon. Income and expenses step down after retirement (age ${retirementAge}).`,
                },
              ].map((stat, i) => {
                const Icon = stat.icon;
                return (
                  <motion.div
                    key={stat.title}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.05 }}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Card className="cursor-help">
                          <CardContent className="p-5">
                            <div className="flex items-center justify-between mb-3">
                              <div className={`w-9 h-9 rounded-lg ${stat.bg} flex items-center justify-center`}>
                                <Icon className={`w-4 h-4 ${stat.color}`} />
                              </div>
                              <Info className="w-3 h-3 text-muted-foreground/40" />
                            </div>
                            <p className="text-2xl font-bold text-[#0f1a2e]">{stat.value}</p>
                            <p className="text-sm text-muted-foreground mt-1">{stat.title}</p>
                          </CardContent>
                        </Card>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="max-w-xs text-xs">
                        <p>{stat.tooltip}</p>
                        {stat.fullValue && (
                          <p className="mt-1 text-[#d4a843] font-medium">Full value: {stat.fullValue}</p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </motion.div>
                );
              })}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              <Card>
                <CardHeader className="pb-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <CardTitle className="text-lg cursor-help flex items-center gap-2">
                        Net Worth Growth
                        <Info className="w-3.5 h-3.5 text-muted-foreground/40" />
                      </CardTitle>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-xs">
                      <p>
                        Shows how your total net worth is projected to grow through savings and
                        investment returns. The dashed line marks planned retirement.
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <defs>
                          <linearGradient id="networthGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#d4a843" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#d4a843" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={chartFormatCurrency} />
                        <ReTooltip content={<CustomTooltip />} />
                        {retirementYear != null && (
                          <ReferenceLine
                            x={retirementYear}
                            stroke="#1a2744"
                            strokeDasharray="4 4"
                            label={{ value: "Retire", position: "insideTopRight", fontSize: 11 }}
                          />
                        )}
                        <Area
                          type="monotone"
                          dataKey="NetWorth"
                          stroke="#d4a843"
                          strokeWidth={2}
                          fill="url(#networthGradient)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <Card>
                <CardHeader className="pb-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <CardTitle className="text-lg cursor-help flex items-center gap-2">
                        Income vs Expenses Over Time
                        <Info className="w-3.5 h-3.5 text-muted-foreground/40" />
                      </CardTitle>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-xs">
                      <p>
                        Income grows at 5% annually. Expenses grow at your selected inflation rate.
                        After retirement, income and expenses both step down.
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={chartFormatCurrency} />
                        <ReTooltip content={<CustomTooltip />} />
                        <Legend />
                        {retirementYear != null && (
                          <ReferenceLine x={retirementYear} stroke="#1a2744" strokeDasharray="4 4" />
                        )}
                        <Line type="monotone" dataKey="Income" stroke="#10b981" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="Expenses" stroke="#ef4444" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="Savings" stroke="#3b82f6" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
            >
              <Card>
                <CardHeader className="pb-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <CardTitle className="text-lg cursor-help flex items-center gap-2">
                        Annual Savings & Investments
                        <Info className="w-3.5 h-3.5 text-muted-foreground/40" />
                      </CardTitle>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-xs">
                      <p>
                        Savings = income minus expenses minus goal contributions. Investments include
                        70% of leftover surplus plus funded goal SIPs (never invents cash beyond
                        surplus).
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData.slice(0, 15)}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={chartFormatCurrency} />
                        <ReTooltip content={<CustomTooltip />} />
                        <Legend />
                        <Bar dataKey="Savings" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Investments" fill="#d4a843" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
            >
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <CardTitle className="text-lg cursor-help flex items-center gap-2">
                          Yearly Breakdown
                          <Info className="w-3.5 h-3.5 text-muted-foreground/40" />
                        </CardTitle>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs text-xs">
                        <p>
                          Detailed year-by-year numbers. Rows at/after retirement age are highlighted.
                        </p>
                      </TooltipContent>
                    </Tooltip>
                    {displayData.length > 10 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowAllYears((v) => !v)}
                      >
                        {showAllYears ? "Show first 10 years" : `Show all ${displayData.length} years`}
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/50">
                          <th className="text-left py-2 px-3 font-medium text-muted-foreground">Year</th>
                          <th className="text-left py-2 px-3 font-medium text-muted-foreground">Age</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Income</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Expenses</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Savings</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Net Worth</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tableRows.map((row) => {
                          const isRetired = (row.age ?? 0) >= retirementAge;
                          return (
                            <tr
                              key={row.year}
                              className={cn(
                                "border-b border-border/30 hover:bg-muted/30 transition-colors",
                                isRetired && "bg-[#1a2744]/[0.03]",
                              )}
                            >
                              <td className="py-2 px-3">
                                {row.year}
                                {row.year === retirementYear && (
                                  <span className="ml-2 text-[10px] uppercase tracking-wide text-[#d4a843] font-semibold">
                                    Retire
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3">{row.age}</td>
                              <td className="text-right py-2 px-3 text-emerald-600">
                                {formatCurrency(row.income)}
                              </td>
                              <td className="text-right py-2 px-3 text-red-500">
                                {formatCurrency(row.expenses)}
                              </td>
                              <td className="text-right py-2 px-3 text-blue-600">
                                {formatCurrency(row.savings)}
                              </td>
                              <td className="text-right py-2 px-3 font-medium">
                                {formatCurrency(row.netWorth)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground mt-3 text-center">
                    Inflation: {INFLATION_LABELS[scenario]?.label ?? "Moderate"} (
                    {INFLATION_LABELS[scenario]?.rate ?? "6%"}). Goal SIPs never invent cash beyond
                    annual surplus.
                  </p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
              <Card className="border-[#d4a843]/20 bg-gradient-to-r from-[#d4a843]/5 to-transparent">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Next steps</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Use this forecast to stress-test retirement and keep goals funded.
                  </p>
                </CardHeader>
                <CardContent className="grid sm:grid-cols-3 gap-3">
                  <Button asChild variant="outline" className="justify-start h-auto py-3">
                    <Link to="/retirement">
                      <Shield className="w-4 h-4 mr-2 text-[#d4a843]" />
                      <span className="text-left">
                        <span className="block font-semibold">Retirement corpus</span>
                        <span className="block text-xs text-muted-foreground font-normal">
                          SIP needed vs Monte Carlo
                        </span>
                      </span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="justify-start h-auto py-3">
                    <Link to="/goals">
                      <Target className="w-4 h-4 mr-2 text-[#d4a843]" />
                      <span className="text-left">
                        <span className="block font-semibold">Adjust goals</span>
                        <span className="block text-xs text-muted-foreground font-normal">
                          Fix SIP shortfalls in the plan
                        </span>
                      </span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="justify-start h-auto py-3">
                    <Link to="/advisor">
                      <MessageSquare className="w-4 h-4 mr-2 text-[#d4a843]" />
                      <span className="text-left">
                        <span className="block font-semibold">Ask Advisor</span>
                        <span className="block text-xs text-muted-foreground font-normal">
                          Gemini on this cash-flow path
                        </span>
                      </span>
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
