import { useState, useEffect } from "react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import {
  Shield,
  TrendingUp,
  AlertCircle,
  HeartPulse,
  Clock,
  Target,
  ArrowRight,
  Info,
  MessageSquare,
  GitCompareArrows,
  WalletCards,
  Globe,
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
} from "recharts";
import { useDisplayCurrency } from "@/providers/currency";
import { PlanJourney } from "@/components/PlanJourney";
import { MultiLocationComparator } from "@/components/retirement/MultiLocationComparator";
import { toast } from "sonner";

function TooltipLabel({ label, tip }: { label: string; tip: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <Label className="text-sm">{label}</Label>
      <Tooltip>
        <TooltipTrigger asChild>
          <Info className="w-3 h-3 text-muted-foreground/50 cursor-help" />
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-xs">
          <p>{tip}</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

const CustomTooltip = ({
  active,
  payload,
  label,
  labelPrefix = "Year",
  formatAmount,
}: {
  active?: boolean;
  payload?: any[];
  label?: string | number;
  labelPrefix?: string;
  formatAmount: (v: number) => string;
}) => {
  if (!active || !payload) return null;
  return (
    <div className="bg-white p-3 rounded-lg shadow-lg border border-border/50 text-sm">
      <p className="font-medium mb-1">
        {labelPrefix} {label}
      </p>
      {payload.map((entry: any, i: number) => (
        <p key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium">{formatAmount(entry.value)}</span>
        </p>
      ))}
    </div>
  );
};

export default function RetirementPage() {
  useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const {
    format: formatDisplay,
    formatCompact: formatDisplayCompact,
    currency: displayCurrency,
    symbol,
    fromINR,
    toINR,
  } = useDisplayCurrency();
  const { data: model } = trpc.retirement.getModel.useQuery();
  const { data: calculation } = trpc.retirement.calculate.useQuery();
  const { data: monteCarlo } = trpc.retirement.monteCarlo.useQuery();
  const { data: multiPlan } = trpc.retirement.getMultiLocationPlan.useQuery();
  const { data: fProfile } = trpc.profile.getFinancialProfile.useQuery();
  const { data: uProfile } = trpc.profile.getUserProfile.useQuery();
  const { data: goals } = trpc.goals.list.useQuery();
  const { data: cashFlow } = trpc.cashFlow.get.useQuery();

  const [form, setForm] = useState({
    retirementAge: model?.retirementAge ?? 60,
    currentMonthlyExpense: Math.round(fromINR(model?.currentMonthlyExpense ?? fProfile?.monthlyExpenses ?? 0)),
    postRetirementExpensePercent: model?.postRetirementExpensePercent ?? 70,
    healthcareInflation: Number(model?.healthcareInflation ?? 10),
    lifestyleInflation: Number(model?.lifestyleInflation ?? 6),
    lifeExpectancy: model?.lifeExpectancy ?? 85,
    monthlyPension: Math.round(fromINR(model?.monthlyPension ?? 0)),
    rentalIncomePostRetirement: Math.round(fromINR(model?.rentalIncomePostRetirement ?? 0)),
  });

  const [hydratedCurrency, setHydratedCurrency] = useState<string | null>(null);

  useEffect(() => {
    if ((!model && !fProfile) || hydratedCurrency === displayCurrency) return;

    const frameId = requestAnimationFrame(() => {
      setForm({
        retirementAge: model?.retirementAge ?? 60,
        currentMonthlyExpense: Math.round(fromINR(model?.currentMonthlyExpense ?? fProfile?.monthlyExpenses ?? 0)),
        postRetirementExpensePercent: model?.postRetirementExpensePercent ?? 70,
        healthcareInflation: Number(model?.healthcareInflation ?? 10),
        lifestyleInflation: Number(model?.lifestyleInflation ?? 6),
        lifeExpectancy: model?.lifeExpectancy ?? 85,
        monthlyPension: Math.round(fromINR(model?.monthlyPension ?? 0)),
        rentalIncomePostRetirement: Math.round(fromINR(model?.rentalIncomePostRetirement ?? 0)),
      });
      setHydratedCurrency(displayCurrency);
    });

    return () => cancelAnimationFrame(frameId);
  }, [model, fProfile, displayCurrency, hydratedCurrency, fromINR]);

  const saveModel = trpc.retirement.saveModel.useMutation({
    onSuccess: () => {
      utils.retirement.getModel.invalidate();
      utils.retirement.calculate.invalidate();
      utils.retirement.monteCarlo.invalidate();
      utils.retirement.getMultiLocationPlan.invalidate();
      toast.success("Retirement plan updated");
    },
    onError: (err) => {
      toast.error(err.message || "Could not save retirement model");
    },
  });

  const handleSave = () => {
    saveModel.mutate({
      ...form,
      currentMonthlyExpense: Math.round(toINR(form.currentMonthlyExpense) * 100) / 100,
      monthlyPension: Math.round(toINR(form.monthlyPension) * 100) / 100,
      rentalIncomePostRetirement: Math.round(toINR(form.rentalIncomePostRetirement) * 100) / 100,
    });
  };

  const summary = calculation?.summary;
  const preRetirement = calculation?.preRetirement ?? [];
  const postRetirement = calculation?.postRetirement ?? [];
  const age = uProfile?.age ?? 30;
  const hasGoals = (goals?.length ?? 0) > 0;
  const hasCashFlow = (cashFlow?.length ?? 0) > 0;
  const missingBasics = !fProfile || !uProfile;

  return (
    <TooltipProvider delayDuration={300}>
      <div className="max-w-6xl mx-auto space-y-6">
        <PlanJourney
          active="retirement"
          hasGoals={hasGoals}
          hasCashFlow={hasCashFlow}
        />

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 rounded-lg bg-[#1a2744] flex items-center justify-center">
              <Shield className="w-4 h-4 text-[#d4a843]" />
            </div>
            <h1 className="text-2xl font-bold text-[#0f1a2e]">Retirement Planning</h1>
          </div>
          <p className="text-muted-foreground">
            Model corpus need, 3-bucket reserves, cross-border destinations, and Monte Carlo outcomes ({displayCurrency} view)
          </p>
        </motion.div>

        <Tabs defaultValue="core" className="space-y-4">
          <TabsList>
            <TabsTrigger value="core">Core Plan &amp; Monte Carlo</TabsTrigger>
            <TabsTrigger value="multi-location" className="gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#d4a843]" />
              Multi-Location &amp; 3-Bucket
            </TabsTrigger>
          </TabsList>

          <TabsContent value="core" className="space-y-6 mt-0">

        {missingBasics && (
          <Card className="border-dashed border-2">
            <CardContent className="p-8 text-center space-y-4">
              <AlertCircle className="w-8 h-8 text-[#d4a843] mx-auto" />
              <div>
                <h3 className="font-semibold text-[#0f1a2e] mb-1">Profile needed for retirement math</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Age and monthly expenses drive corpus and SIP calculations. Complete Financial
                  Profile first, then tune parameters here.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                  <Link to="/financial-profile">
                    <WalletCards className="w-4 h-4 mr-2" />
                    Financial Profile
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/cash-flow">View cash flow</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Summary Cards */}
        {summary && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Card className="cursor-help border-[#d4a843]/20 bg-[#d4a843]/5">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Corpus Needed</p>
                      <p className="text-xl font-bold text-[#d4a843]">{formatDisplayCompact(summary.corpusNeeded)}</p>
                      <p className="text-xs text-muted-foreground">at age {summary.retirementAge}</p>
                    </CardContent>
                  </Card>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">
                  <p>Total corpus needed using 3.5% safe withdrawal rule</p>
                  <p>Full value: {formatDisplay(summary.corpusNeeded)}</p>
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Card className="cursor-help">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Current Assets</p>
                      <p className="text-xl font-bold text-[#0f1a2e]">{formatDisplayCompact(summary.currentAssets)}</p>
                    </CardContent>
                  </Card>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">Your current total assets</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Card className="cursor-help">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Gap to Fill</p>
                      <p className={`text-xl font-bold ${summary.corpusGap > 0 ? "text-red-500" : "text-emerald-600"}`}>
                        {formatDisplayCompact(summary.corpusGap)}
                      </p>
                    </CardContent>
                  </Card>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">
                  {summary.corpusGap > 0 ? "Additional savings needed" : "You have surplus!"}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Card className="cursor-help">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">Monthly SIP Needed</p>
                      <p className="text-xl font-bold text-blue-600">{formatDisplay(summary.monthlySavingsNeeded)}</p>
                    </CardContent>
                  </Card>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">
                  Monthly investment needed at 8% return to bridge the gap
                </TooltipContent>
              </Tooltip>
            </div>
          </motion.div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Configuration Form */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="lg:col-span-1">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#d4a843]" />
                  Retirement Parameters
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <TooltipLabel label="Current Age" tip="Your current age from profile" />
                    <Input value={age} disabled className="bg-muted/50" />
                  </div>
                  <div className="space-y-1">
                    <TooltipLabel label="Retire At" tip="Age when you plan to retire. Determines accumulation period." />
                    <Input type="number" value={form.retirementAge} onChange={(e) => setForm({ ...form, retirementAge: Number(e.target.value) })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <TooltipLabel label={`Monthly Expenses (${symbol})`} tip="Current monthly expenses. Post-retirement expenses are a percentage of this." />
                  <Input type="number" value={form.currentMonthlyExpense} onChange={(e) => setForm({ ...form, currentMonthlyExpense: Number(e.target.value) })} />
                </div>
                <div className="space-y-1">
                  <TooltipLabel label="Post-Retirement Expense %" tip="Expenses typically reduce to 60-80% after retirement. Healthcare costs may offset some savings." />
                  <Input type="number" value={form.postRetirementExpensePercent} onChange={(e) => setForm({ ...form, postRetirementExpensePercent: Number(e.target.value) })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <TooltipLabel label="Healthcare Inflation %" tip="Medical costs in India rise 10-12% annually, much faster than general inflation." />
                    <Input type="number" value={form.healthcareInflation} onChange={(e) => setForm({ ...form, healthcareInflation: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <TooltipLabel label="Lifestyle Inflation %" tip="General cost of living increase. Historical average in India is ~6%." />
                    <Input type="number" value={form.lifestyleInflation} onChange={(e) => setForm({ ...form, lifestyleInflation: Number(e.target.value) })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <TooltipLabel label="Life Expectancy" tip="How long you expect to live. Plan for 85-90 to be safe." />
                  <Input type="number" value={form.lifeExpectancy} onChange={(e) => setForm({ ...form, lifeExpectancy: Number(e.target.value) })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <TooltipLabel label={`Monthly Pension (${symbol})`} tip="Expected pension, annuity, or other regular post-retirement income." />
                    <Input type="number" value={form.monthlyPension} onChange={(e) => setForm({ ...form, monthlyPension: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1">
                    <TooltipLabel label={`Rental Income (${symbol})`} tip="Expected monthly rental income post-retirement from property." />
                    <Input type="number" value={form.rentalIncomePostRetirement} onChange={(e) => setForm({ ...form, rentalIncomePostRetirement: Number(e.target.value) })} />
                  </div>
                </div>
                <Button onClick={handleSave} disabled={saveModel.isPending} className="w-full bg-[#1a2744] hover:bg-[#1a2744]/90">
                  {saveModel.isPending ? "Calculating..." : "Update & Calculate"}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </CardContent>
            </Card>

            {summary && (
              <Card className="mt-4">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <HeartPulse className="w-4 h-4 text-red-500" />
                    Key Insights
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-xs text-muted-foreground">Years to Retirement</p>
                    <p className="font-semibold">{summary.yearsToRetirement} years</p>
                  </div>
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-xs text-muted-foreground">Years in Retirement</p>
                    <p className="font-semibold">{summary.yearsInRetirement} years</p>
                  </div>
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-xs text-muted-foreground">Safe Withdrawal Rate</p>
                    <p className="font-semibold">{summary.safeWithdrawalRate}%</p>
                    <p className="text-xs text-muted-foreground">Adjusted for Indian inflation</p>
                  </div>
                  {(summary.monthlyPension > 0 || summary.monthlyRentalIncome > 0) && (
                    <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                      <p className="text-xs text-emerald-600">Monthly Income Sources</p>
                      <p className="font-semibold text-emerald-700">{formatDisplay(summary.monthlyPension + summary.monthlyRentalIncome)}</p>
                      <p className="text-xs text-emerald-600">Reduces corpus needed</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </motion.div>

          {/* Charts */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="lg:col-span-2 space-y-4">
            <Tabs defaultValue="pre">
              <TabsList>
                <TabsTrigger value="pre">Pre-Retirement</TabsTrigger>
                <TabsTrigger value="post">Post-Retirement</TabsTrigger>
                <TabsTrigger value="monte">Monte Carlo</TabsTrigger>
              </TabsList>

              <TabsContent value="pre" className="mt-4">
                {preRetirement.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-[#d4a843]" />
                        Expense Growth Until Retirement
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={preRetirement}>
                            <defs>
                              <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2} />
                                <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                            <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={(v) => formatDisplayCompact(v)} />
                            <ReTooltip content={<CustomTooltip formatAmount={formatDisplay} />} />
                            <Legend />
                            <Area type="monotone" dataKey="annualIncome" name="Annual Income" stroke="#10b981" strokeWidth={2} fill="transparent" />
                            <Area type="monotone" dataKey="annualExpense" name="Annual Expenses" stroke="#ef4444" strokeWidth={2} fill="url(#expenseGrad)" />
                            <Area type="monotone" dataKey="annualSavings" name="Annual Savings" stroke="#3b82f6" strokeWidth={2} fill="transparent" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="post" className="mt-4">
                {postRetirement.length > 0 && (
                  <>
                    <Card className="mb-4">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-red-500" />
                          Post-Retirement Monthly Expenses
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="h-72">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={postRetirement}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                              <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                              <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={(v) => formatDisplayCompact(v)} />
                              <ReTooltip content={<CustomTooltip labelPrefix="Age" formatAmount={formatDisplay} />} />
                              <Legend />
                              <Line type="monotone" dataKey="monthlyExpense" name="Monthly Expense" stroke="#ef4444" strokeWidth={2} dot={false} />
                              <Line type="monotone" dataKey="monthlyPension" name="Pension" stroke="#10b981" strokeWidth={2} dot={false} />
                              <Line type="monotone" dataKey="monthlyRental" name="Rental Income" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Target className="w-4 h-4 text-[#d4a843]" />
                          Annual Shortfall by Year
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="h-72">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={postRetirement}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                              <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                              <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={(v) => formatDisplayCompact(v)} />
                              <ReTooltip content={<CustomTooltip labelPrefix="Age" formatAmount={formatDisplay} />} />
                              <Bar dataKey="annualShortfall" name="Annual Shortfall" fill="#ef4444" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </CardContent>
                    </Card>
                  </>
                )}
              </TabsContent>

              {/* Monte Carlo Simulation */}
              <TabsContent value="monte" className="mt-4 space-y-4">
                {monteCarlo ? (
                  <>
                    {/* Success rate card */}
                    <Card className={`border-2 ${monteCarlo.successRate >= 75 ? "border-emerald-300 bg-emerald-50/50" : monteCarlo.successRate >= 50 ? "border-amber-300 bg-amber-50/50" : "border-red-300 bg-red-50/50"}`}>
                      <CardContent className="p-5 text-center">
                        <p className="text-sm text-muted-foreground mb-1">Probability of Reaching Target Corpus</p>
                        <p className={`text-5xl font-bold ${monteCarlo.successRate >= 75 ? "text-emerald-600" : monteCarlo.successRate >= 50 ? "text-amber-600" : "text-red-600"}`}>
                          {monteCarlo.successRate}%
                        </p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Target: {formatDisplayCompact(monteCarlo.corpusTarget)} · Based on 1000 simulations
                        </p>
                      </CardContent>
                    </Card>

                    {/* Percentile cards */}
                    <div className="grid grid-cols-5 gap-2">
                      {[
                        { label: "Pessimistic (10th)", value: monteCarlo.finalCorpus.p10, color: "text-red-600" },
                        { label: "25th %ile", value: monteCarlo.finalCorpus.p25, color: "text-amber-600" },
                        { label: "Median (50th)", value: monteCarlo.finalCorpus.p50, color: "text-blue-600" },
                        { label: "75th %ile", value: monteCarlo.finalCorpus.p75, color: "text-emerald-500" },
                        { label: "Optimistic (90th)", value: monteCarlo.finalCorpus.p90, color: "text-emerald-700" },
                      ].map((p) => (
                        <Card key={p.label}>
                          <CardContent className="p-3 text-center">
                            <p className="text-[10px] text-muted-foreground leading-tight">{p.label}</p>
                            <p className={`text-sm font-bold ${p.color}`}>{formatDisplayCompact(p.value)}</p>
                          </CardContent>
                        </Card>
                      ))}
                    </div>

                    {/* Probability cone chart */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <TrendingUp className="w-4 h-4 text-[#d4a843]" />
                          Corpus Probability Cone
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="h-80">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={monteCarlo.percentileData}>
                              <defs>
                                <linearGradient id="mc_p10_90" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.08} />
                                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                                </linearGradient>
                                <linearGradient id="mc_p25_75" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0.05} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                              <XAxis dataKey="age" stroke="#94a3b8" fontSize={12} label={{ value: "Age", position: "insideBottom", offset: -5 }} />
                              <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(v) => formatDisplayCompact(v)} />
                              <ReTooltip content={<CustomTooltip labelPrefix="Age" formatAmount={formatDisplay} />} />
                              <Legend />
                              <Area type="monotone" dataKey="p10" name="10th %ile" stroke="#e5e7eb" strokeWidth={1} fill="url(#mc_p10_90)" strokeDasharray="4 2" />
                              <Area type="monotone" dataKey="p25" name="25th %ile" stroke="#a5b4fc" strokeWidth={1} fill="url(#mc_p25_75)" strokeDasharray="4 2" />
                              <Area type="monotone" dataKey="p50" name="Median" stroke="#6366f1" strokeWidth={2.5} fill="transparent" />
                              <Area type="monotone" dataKey="p75" name="75th %ile" stroke="#a5b4fc" strokeWidth={1} fill="transparent" strokeDasharray="4 2" />
                              <Area type="monotone" dataKey="p90" name="90th %ile" stroke="#e5e7eb" strokeWidth={1} fill="transparent" strokeDasharray="4 2" />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2 text-center">
                          Shaded area shows the range of possible outcomes. The cone widens over time reflecting greater uncertainty.
                        </p>
                      </CardContent>
                    </Card>
                  </>
                ) : (
                  <Card>
                    <CardContent className="p-8 text-center text-muted-foreground">
                      Set up your profile and retirement parameters to run Monte Carlo simulations.
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            </Tabs>
          </motion.div>
        </div>
          </TabsContent>

          <TabsContent value="multi-location" className="mt-0">
            {multiPlan ? (
              <MultiLocationComparator
                initialData={multiPlan}
                retirementAge={form.retirementAge}
                lifeExpectancy={form.lifeExpectancy}
              />
            ) : (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  Complete your Financial Profile first to run the Multi-Location &amp; 3-Bucket retirement simulator.
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>

        {summary && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
            <Card className="border-[#d4a843]/20 bg-gradient-to-r from-[#d4a843]/5 to-transparent">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Next steps</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Cross-check the 30-year cash-flow path, stress-test assumptions, or ask Advisor.
                </p>
              </CardHeader>
              <CardContent className="grid sm:grid-cols-3 gap-3">
                <Button asChild variant="outline" className="justify-start h-auto py-3">
                  <Link to="/cash-flow">
                    <TrendingUp className="w-4 h-4 mr-2 text-[#d4a843]" />
                    <span className="text-left">
                      <span className="block font-semibold">Cash flow path</span>
                      <span className="block text-xs text-muted-foreground font-normal">
                        See income step-down at age {summary.retirementAge}
                      </span>
                    </span>
                  </Link>
                </Button>
                <Button asChild variant="outline" className="justify-start h-auto py-3">
                  <Link to="/what-if">
                    <GitCompareArrows className="w-4 h-4 mr-2 text-[#d4a843]" />
                    <span className="text-left">
                      <span className="block font-semibold">What-If scenarios</span>
                      <span className="block text-xs text-muted-foreground font-normal">
                        Delay retirement or raise SIP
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
                        Review corpus gap with Gemini
                      </span>
                    </span>
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </TooltipProvider>
  );
}
