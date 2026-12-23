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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Link } from "react-router";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import {
  PieChart as RechartsPie,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  Legend,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  Target,
  TrendingUp,
  Wallet,
  PieChart,
  ArrowRight,
  AlertCircle,
  IndianRupee,
  Percent,
  Clock,
  Info,
  Calculator,
  Landmark,
  Shield,
  Download,
  Trash2,
  CheckCircle2,
  Circle,
  Upload,
  Globe,
} from "lucide-react";
import { formatPercent } from "@/lib/format";
import { setupSteps } from "@/lib/nav";
import { useDisplayCurrency } from "@/providers/currency";
import {
  findAssetClassPreset,
  resolveAssetClassLabel,
} from "@contracts/constants";

function timeAgo(timestamp: number): string {
  if (!timestamp) return "";
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function Dashboard() {
  const { user, isLoading: authLoading } = useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const { currency, format, formatCompact: formatDispCompact, convert } = useDisplayCurrency();
  const { data: userProfile } = trpc.profile.getUserProfile.useQuery(undefined, { enabled: !!user });
  const { data: financialProfile, dataUpdatedAt: fpUpdatedAt } = trpc.profile.getFinancialProfile.useQuery(undefined, { enabled: !!user });
  const { data: goals } = trpc.goals.list.useQuery(undefined, { enabled: !!user });
  const { data: nwHistory } = trpc.netWorth.history.useQuery(undefined, { enabled: !!user });

  // Record today's net worth snapshot once per page load, refreshing live
  // valuations first (server throttles external calls to once per 15 min)
  const snapshotMutation = trpc.netWorth.snapshot.useMutation({
    onSuccess: () => {
      utils.netWorth.history.invalidate();
      utils.asset.listHoldings.invalidate();
    },
  });
  const snapshotFiredRef = useRef(false);
  useEffect(() => {
    if (!user || snapshotFiredRef.current) return;
    snapshotFiredRef.current = true;
    snapshotMutation.mutate({ refresh: true });
  }, [user, snapshotMutation]);

  const [deleteConfirm, setDeleteConfirm] = useState("");

  const exportMutation = trpc.export.allData.useQuery(undefined, {
    enabled: false, // only fetch on demand
  });

  const deleteAccountMutation = trpc.account.deleteAccount.useMutation({
    onSuccess: () => {
      window.location.href = "/";
    },
  });

  const handleExport = async () => {
    const result = await exportMutation.refetch();
    if (result.data) {
      const blob = new Blob([result.data.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = result.data.filename;
      link.click();
      URL.revokeObjectURL(url);
    }
  };

  const { data: goalTracking } = trpc.goals.trackProgress.useQuery(
    { includeIlliquid: false },
    { enabled: !!user && (goals?.length ?? 0) > 0 },
  );
  const { data: portfolioHealth } = trpc.asset.portfolioHealth.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: holdings, dataUpdatedAt: holdingsUpdatedAt } = trpc.asset.listHoldings.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: analytics } = trpc.asset.portfolioAnalytics.useQuery(undefined, {
    enabled: !!user && (holdings?.length ?? 0) > 0,
  });
  const { data: taxProfile } = trpc.tax.getProfile.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: gapReport } = trpc.allocation.compareToHoldings.useQuery(undefined, {
    enabled: !!user,
  });

  const ALLOC_PALETTE = [
    "#1a2744",
    "#8b5cf6",
    "#d4a843",
    "#0ea5e9",
    "#10b981",
    "#f59e0b",
    "#3b82f6",
    "#ec4899",
    "#f97316",
    "#14b8a6",
    "#84cc16",
    "#6366f1",
  ];

  const allocationData = (() => {
    const grouped = new Map<string, { name: string; value: number; color: string }>();
    const addEntry = (assetClass: string, assetClassLabel: string | null | undefined, valueInr: number) => {
      if (valueInr <= 0) return;
      const displayLabel = resolveAssetClassLabel(assetClass, assetClassLabel);
      const key = displayLabel.trim().toLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.value += valueInr;
      } else {
        const presetColor = findAssetClassPreset(assetClass, assetClassLabel)?.color;
        grouped.set(key, {
          name: displayLabel,
          value: valueInr,
          color: presetColor ?? ALLOC_PALETTE[grouped.size % ALLOC_PALETTE.length],
        });
      }
    };

    if (holdings && holdings.length > 0) {
      for (const h of holdings) {
        addEntry(h.assetClass, h.assetClassLabel, Number(h.currentValue) || 0);
      }
    } else if (financialProfile?.currencyEntries?.assetItems?.length) {
      for (const a of financialProfile.currencyEntries.assetItems) {
        const inrVal = convert(Number(a.amount) || 0, a.currency, "INR");
        addEntry(a.assetClass, a.assetClassLabel, inrVal);
      }
    }

    return Array.from(grouped.values()).map((entry) => ({
      ...entry,
      value: Math.round(entry.value),
    }));
  })();

  const nwTrend = (nwHistory ?? []).map((s) => ({
    date: s.date,
    label: new Date(`${s.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    netWorth: s.netWorth,
    totalAssets: s.totalAssets,
    totalLiabilities: s.totalLiabilities,
  }));

  const nwChange = (() => {
    if (nwTrend.length < 2) return null;
    const first = nwTrend[0];
    const last = nwTrend[nwTrend.length - 1];
    const delta = last.netWorth - first.netWorth;
    const pct = first.netWorth !== 0 ? (delta / Math.abs(first.netWorth)) * 100 : 0;
    return { delta, pct, since: first.label };
  })();

  if (authLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-4 border-[#d4a843] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const totalGoals = goals?.length ?? 0;
  const totalTarget = goals?.reduce((sum, g) => sum + Number(g.targetAmount), 0) ?? 0;
  const holdingsCount = holdings?.length ?? 0;
  const hasHoldings = holdingsCount > 0;
  const holdingsTotal = holdings?.reduce((s, h) => s + Number(h.currentValue), 0) ?? 0;
  const totalAssetsEffective =
    holdingsTotal > 0 ? holdingsTotal : Number(financialProfile?.totalAssets ?? 0);
  const monthlyIncome = Number(financialProfile?.monthlyIncome ?? 0);
  const monthlyExpenses = Number(financialProfile?.monthlyExpenses ?? 0);
  const netWorth = totalAssetsEffective - Number(financialProfile?.totalLiabilities ?? 0);
  const savingsRate = monthlyIncome > 0 ? ((monthlyIncome - monthlyExpenses) / monthlyIncome) * 100 : 0;
  const hasProfile = !!userProfile && !!financialProfile;
  const showPortfolioNudge = hasProfile && totalGoals > 0 && !hasHoldings;
  const showAlignNudge =
    hasProfile &&
    hasHoldings &&
    !!gapReport?.ready &&
    (gapReport.actions?.length ?? 0) > 0;
  const showTaxNudge =
    hasProfile &&
    monthlyIncome > 0 &&
    totalGoals > 0 &&
    !taxProfile &&
    !showPortfolioNudge &&
    !showAlignNudge;

  // Financial health score (0-100)
  const healthScore = (() => {
    if (!hasProfile) return null;
    let score = 0;
    score += Math.max(0, Math.min(savingsRate, 50)) * 0.5;
    const efStatus = goalTracking?.summary?.emergencyFund?.status;
    if (efStatus === "adequate") score += 20;
    else if (efStatus === "low") score += 10;
    const gs = goalTracking?.summary?.overallStatus;
    if (gs === "ahead") score += 25;
    else if (gs === "on_track") score += 20;
    else if (gs === "behind") score += 10;
    if (portfolioHealth && !portfolioHealth.needsRebalancing) score += 15;
    else if (portfolioHealth) score += 7;
    if (hasProfile) score += 10;
    if (totalGoals > 0) score += 5;
    return Math.max(0, Math.min(Math.round(score), 100));
  })();

  const healthColor =
    healthScore === null ? "text-muted-foreground" :
    healthScore >= 75 ? "text-emerald-600" :
    healthScore >= 50 ? "text-amber-600" : "text-red-600";

  const healthLabel =
    healthScore === null ? "Set up profile" :
    healthScore >= 75 ? "Excellent" :
    healthScore >= 50 ? "Needs Attention" : "Action Required";

  const insights: Array<{ text: string; type: "warning" | "success" | "info" }> = [];
  if (hasProfile) {
    if (savingsRate < 20) {
      insights.push({ text: `Savings rate is ${formatPercent(savingsRate)} — aim for at least 20% for financial security`, type: "warning" });
    } else if (savingsRate >= 30) {
      insights.push({ text: `Great savings rate of ${formatPercent(savingsRate)} — you're building wealth efficiently`, type: "success" });
    }
    if (goalTracking?.summary?.emergencyFund?.status === "none") {
      insights.push({ text: `No emergency fund detected — build at least ${formatDispCompact(goalTracking.summary.emergencyFund.recommended)} (6 months expenses)`, type: "warning" });
    } else if (goalTracking?.summary?.emergencyFund?.status === "low") {
      insights.push({ text: `Emergency fund is low (${formatDispCompact(goalTracking.summary.emergencyFund.current)}) — target ${formatDispCompact(goalTracking.summary.emergencyFund.recommended)}`, type: "warning" });
    }
    if (goalTracking?.summary?.sipGap && goalTracking.summary.sipGap > 0) {
      insights.push({ text: `Increase SIP by ${format(goalTracking.summary.sipGap)}/mo to stay on track for all goals`, type: "info" });
    }
    if (analytics && analytics.fees.highFeeHoldings.length > 0) {
      insights.push({
        text: `${analytics.fees.highFeeHoldings.length} high-fee holding(s) (>=1% TER) add ~${formatDispCompact(analytics.fees.tenYearFeeDragInr)} in 10-year fee drag`,
        type: "warning",
      });
    }
    if (gapReport?.ready && gapReport.actions.length > 0) {
      const top = gapReport.actions[0];
      const label = top.assetClass.replace("_", " ");
      insights.push({
        text:
          top.action === "increase"
            ? `${label} is underweight by ~${Math.abs(top.diffPct)}% vs goal target — find funds to close the gap`
            : `${label} is overweight by ~${Math.abs(top.diffPct)}% vs goal target — review holdings to rebalance`,
        type: "warning",
      });
    } else if (portfolioHealth?.needsRebalancing) {
      insights.push({ text: `Portfolio has drifted ${portfolioHealth.totalDriftPct}% from optimal allocation — consider rebalancing`, type: "warning" });
    }
    if (portfolioHealth?.concentrationAlerts && portfolioHealth.concentrationAlerts.length > 0) {
      insights.push({ text: `${portfolioHealth.concentrationAlerts[0].instrument} is ${portfolioHealth.concentrationAlerts[0].portfolioPct}% of portfolio — diversify to reduce risk`, type: "warning" });
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="max-w-6xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-start sm:items-center justify-between flex-col sm:flex-row gap-2">
            <div>
              <h1 className="text-2xl font-bold text-[#0f1a2e]">
                Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
              </h1>
              <p className="text-muted-foreground mt-1">
                Here&apos;s your financial overview at a glance
              </p>
            </div>
            {(fpUpdatedAt > 0 || holdingsUpdatedAt > 0) && (
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                {fpUpdatedAt > 0 && (
                  <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-muted/50">
                    <Clock className="w-3 h-3" /> Financials: {timeAgo(fpUpdatedAt)}
                  </span>
                )}
                {holdingsUpdatedAt > 0 && (
                  <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-muted/50">
                    <Clock className="w-3 h-3" /> Portfolio: {timeAgo(holdingsUpdatedAt)}
                  </span>
                )}
              </div>
            )}
          </div>
        </motion.div>

        {!hasProfile && (() => {
          const checklist = setupSteps.map((item) => ({
            ...item,
            done:
              item.step === 1
                ? !!userProfile
                : item.step === 2
                  ? !!financialProfile
                  : totalGoals > 0,
          }));
          const doneCount = checklist.filter((s) => s.done).length;
          const nextStep = checklist.find((s) => !s.done) ?? checklist[0];
          return (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <Card className="border-[#d4a843]/30 bg-gradient-to-r from-[#d4a843]/5 to-transparent overflow-hidden">
                <CardContent className="p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-5">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#d4a843]/10 flex items-center justify-center shrink-0">
                        <Wallet className="w-5 h-5 text-[#d4a843]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-[#0f1a2e]">Finish your setup</h3>
                        <p className="text-sm text-muted-foreground">
                          {doneCount} of {checklist.length} steps done — next: {nextStep.label}
                        </p>
                      </div>
                    </div>
                    <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90 shrink-0">
                      <Link to={nextStep.path}>
                        Continue setup
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Link>
                    </Button>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#d4a843]/15 mb-5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#d4a843] transition-all duration-500"
                      style={{ width: `${(doneCount / checklist.length) * 100}%` }}
                    />
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {checklist.map((item) => {
                      const isNext = item.path === nextStep.path && !item.done;
                      return (
                        <Link key={item.step} to={item.path}>
                          <div
                            className={`p-4 rounded-xl border transition-all hover:shadow-md h-full ${
                              item.done
                                ? "bg-emerald-50 border-emerald-200"
                                : isNext
                                  ? "bg-white border-[#d4a843] shadow-sm ring-1 ring-[#d4a843]/20"
                                  : "bg-white border-border hover:border-[#d4a843]/50"
                            }`}
                          >
                            <div className="flex items-center gap-2 mb-2">
                              {item.done ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                              ) : (
                                <Circle className={`w-5 h-5 ${isNext ? "text-[#d4a843]" : "text-muted-foreground/30"}`} />
                              )}
                              <span className="text-xs font-medium text-muted-foreground">Step {item.step}</span>
                              {isNext && (
                                <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-[#d4a843]">
                                  Next
                                </span>
                              )}
                            </div>
                            <p className={`text-sm font-semibold ${item.done ? "text-emerald-700" : "text-[#0f1a2e]"}`}>
                              {item.label}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
                            {!item.done && (
                              <span className="inline-flex items-center gap-1 text-xs text-[#d4a843] font-medium mt-2">
                                {isNext ? "Continue" : "Open"} <ArrowRight className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })()}

        {showPortfolioNudge && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
            <Card className="border-[#1a2744]/15 bg-gradient-to-r from-[#1a2744]/5 via-transparent to-[#d4a843]/8 overflow-hidden">
              <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#1a2744]/10 flex items-center justify-center shrink-0">
                      <Upload className="w-5 h-5 text-[#1a2744]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[#0f1a2e]">Put your portfolio in</h3>
                      <p className="text-sm text-muted-foreground">
                        Goals are set — import CAS/CSV holdings, then review them in one Holdings view.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                      <Link to="/import">
                        Import portfolio
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Link>
                    </Button>
                    <Button variant="outline" asChild>
                      <Link to="/assets">Open Holdings</Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {showAlignNudge && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.13 }}>
            <Card className="border-[#d4a843]/30 bg-gradient-to-r from-[#d4a843]/10 via-transparent to-[#1a2744]/5 overflow-hidden">
              <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#d4a843]/15 flex items-center justify-center shrink-0">
                      <PieChart className="w-5 h-5 text-[#d4a843]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[#0f1a2e]">Close allocation gaps</h3>
                      <p className="text-sm text-muted-foreground">
                        {gapReport!.actions.length} asset class
                        {gapReport!.actions.length === 1 ? "" : "es"} off your goal target
                        {gapReport!.comparison
                          ? ` (~${gapReport!.comparison.totalAbsDiffPct}% drift)`
                          : ""}
                        . Align mix, then fill underweights with mutual funds.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                      <Link to="/allocation">
                        Align portfolio
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Link>
                    </Button>
                    {gapReport!.actions.find((a) => a.mfSearchPath)?.mfSearchPath && (
                      <Button variant="outline" asChild>
                        <Link to={gapReport!.actions.find((a) => a.mfSearchPath)!.mfSearchPath!}>
                          Find funds
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {showTaxNudge && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}>
            <Card className="border-red-200/60 bg-gradient-to-r from-red-50/80 via-transparent to-[#d4a843]/8 overflow-hidden">
              <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center shrink-0">
                      <Calculator className="w-5 h-5 text-red-500" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[#0f1a2e]">Optimise this year&apos;s tax</h3>
                      <p className="text-sm text-muted-foreground">
                        Income is on file — compare old vs new regime, fill 80C/80D, and lock a recommended pick.
                      </p>
                    </div>
                  </div>
                  <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90 shrink-0">
                    <Link to="/tax-planning">
                      Open Tax Planning
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Stats Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: `Net Worth (${currency})`,
              value: formatDispCompact(netWorth),
              fullValue: format(netWorth),
              icon: Wallet,
              color: "text-emerald-600",
              bg: "bg-emerald-50",
              tooltip: holdingsTotal > 0
                ? "Tracked holdings minus total liabilities (matches your Net Worth Trend)."
                : "Financial Profile assets minus liabilities. Add holdings to track live portfolio net worth.",
            },
            { title: "Monthly Income", value: format(monthlyIncome), icon: IndianRupee, color: "text-[#d4a843]", bg: "bg-[#d4a843]/10", tooltip: "Your total monthly income from all sources including salary, business, rent, etc." },
            { title: "Savings Rate", value: formatPercent(savingsRate), icon: Percent, color: "text-blue-600", bg: "bg-blue-50", tooltip: "Percentage of income left after expenses. Aim for at least 20-30% for healthy financial growth." },
            { title: "Active Goals", value: `${totalGoals}`, icon: Target, color: "text-purple-600", bg: "bg-purple-50", tooltip: "Number of financial goals you are actively tracking and saving towards." },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <motion.div key={stat.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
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
                    {stat.fullValue && <p className="mt-1 text-[#d4a843] font-medium">Full value: {stat.fullValue}</p>}
                  </TooltipContent>
                </Tooltip>
              </motion.div>
            );
          })}
        </div>

        {/* Net Worth Trend */}
        {hasProfile && nwTrend.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <CardTitle className="text-lg cursor-help flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-[#d4a843]" />
                        Net Worth Trend
                        <Info className="w-3.5 h-3.5 text-muted-foreground/40" />
                      </CardTitle>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-xs">
                      <p>A snapshot of your net worth (assets minus liabilities) is recorded each day you visit, so you can see how your wealth grows over time.</p>
                    </TooltipContent>
                  </Tooltip>
                  {nwChange && (
                    <span className={`text-sm font-semibold px-2.5 py-1 rounded-lg ${
                      nwChange.delta >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                    }`}>
                      {nwChange.delta >= 0 ? "+" : "−"}{formatDispCompact(Math.abs(nwChange.delta))}
                      {" "}({nwChange.delta >= 0 ? "+" : ""}{nwChange.pct.toFixed(1)}%) since {nwChange.since}
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={nwTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="nwGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#d4a843" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#d4a843" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => formatDispCompact(v)}
                        width={64}
                      />
                      <ReTooltip
                        formatter={(value: number | string | readonly (number | string)[] | undefined, name: number | string | undefined) => {
                          const nextValue = Array.isArray(value) ? value[0] : value;
                          const numeric = typeof nextValue === "number" ? nextValue : Number(nextValue ?? 0);
                          const label = name === "netWorth" ? "Net Worth" : name === "totalAssets" ? "Assets" : "Liabilities";
                          return [format(numeric), label];
                        }}
                        labelFormatter={(_label, payload) => {
                          const row = Array.isArray(payload) && payload.length > 0 ? payload[0]?.payload : undefined;
                          return row?.date ?? _label;
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="netWorth"
                        stroke="#d4a843"
                        strokeWidth={2.5}
                        fill="url(#nwGradient)"
                        dot={nwTrend.length <= 31 ? { r: 3, fill: "#d4a843" } : false}
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                {nwTrend.length === 1 && (
                  <p className="text-xs text-muted-foreground mt-2">
                    First snapshot recorded today — keep visiting and your wealth trend will appear here.
                  </p>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Financial Health Score & Insights */}
        {hasProfile && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <div className="grid sm:grid-cols-3 gap-4">
              {/* Health Score */}
              <Card className="sm:col-span-1">
                <CardContent className="p-5 flex flex-col items-center justify-center text-center">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Financial Health</p>
                  <p className={`text-4xl font-bold ${healthColor}`}>{healthScore ?? "—"}</p>
                  <p className={`text-sm font-medium mt-1 ${healthColor}`}>{healthLabel}</p>
                  <p className="text-xs text-muted-foreground mt-2">Score out of 100</p>
                </CardContent>
              </Card>
              {/* Insights */}
              <Card className="sm:col-span-2">
                <CardContent className="p-5">
                  <p className="text-sm font-medium text-[#0f1a2e] mb-3">Key Insights</p>
                  {insights.length > 0 ? (
                    <div className="space-y-2">
                      {insights.slice(0, 4).map((insight, i) => (
                        <div key={i} className={`flex items-start gap-2 text-sm p-2 rounded-lg ${
                          insight.type === "warning" ? "bg-amber-50 text-amber-700" :
                          insight.type === "success" ? "bg-emerald-50 text-emerald-700" :
                          "bg-blue-50 text-blue-700"
                        }`}>
                          {insight.type === "warning" && <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
                          {insight.type === "success" && <TrendingUp className="w-4 h-4 mt-0.5 flex-shrink-0" />}
                          {insight.type === "info" && <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />}
                          <span>{insight.text}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Add goals and assets to get personalized financial insights.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </motion.div>
        )}

        {/* Portfolio Allocation Donut */}
        {allocationData.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[#d4a843]" />
                  Portfolio Allocation
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsPie>
                      <Pie
                        data={allocationData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={3}
                        dataKey="value"
                        nameKey="name"
                        label={({ name, percent = 0 }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      >
                        {allocationData.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <ReTooltip
                        formatter={(value: number | string | readonly (number | string)[] | undefined) => {
                          const nextValue = Array.isArray(value) ? value[0] : value;
                          const numeric = typeof nextValue === "number" ? nextValue : Number(nextValue ?? 0);
                          return [format(numeric), "Value"];
                        }}
                      />
                      <Legend />
                    </RechartsPie>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Global Portfolio, Currency Exposure & Fees Snapshot */}
        {hasHoldings && analytics && analytics.summary.totalValueInr > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28 }}>
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#d4a843]" />
                    Global Exposure, P&amp;L &amp; Fees
                  </CardTitle>
                  <Link to="/assets" className="text-xs text-[#d4a843] hover:underline font-medium">
                    Full breakdown →
                  </Link>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                  <div className="p-3 rounded-lg bg-muted/40">
                    <p className="text-xs text-muted-foreground">Unrealized P&amp;L</p>
                    {analytics.summary.totalInvestedInr > 0 ? (
                      <>
                        <p className={`font-bold ${analytics.summary.unrealizedGainInr >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                          {analytics.summary.unrealizedGainInr >= 0 ? "+" : ""}
                          {formatDispCompact(analytics.summary.unrealizedGainInr)} ({analytics.summary.unrealizedGainPct >= 0 ? "+" : ""}{analytics.summary.unrealizedGainPct}%)
                        </p>
                        <p className="text-[11px] text-muted-foreground">{analytics.summary.costBasisCoveragePct}% cost basis tracked</p>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground mt-1">Add cost basis in Holdings</p>
                    )}
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40">
                    <p className="text-xs text-muted-foreground">Currency Split</p>
                    <p className="font-bold text-[#0f1a2e]">
                      {Math.round((100 - analytics.foreignCurrencyPct) * 10) / 10}% INR / {analytics.foreignCurrencyPct}% Foreign
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {analytics.byCurrency.slice(0, 3).map((c) => `${c.currency} ${c.pct}%`).join(" · ")}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40">
                    <p className="text-xs text-muted-foreground">Repatriability</p>
                    <p className="font-bold text-emerald-700">{analytics.repatriability.repatriablePct}% Repatriable</p>
                    <p className="text-[11px] text-muted-foreground">
                      {analytics.repatriability.indiaDomesticPct}% India · {analytics.repatriability.lockedPensionPct}% Pension
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-muted/40">
                    <p className="text-xs text-muted-foreground">Weighted TER</p>
                    {analytics.fees.weightedTerPct != null ? (
                      <>
                        <p className={`font-bold ${analytics.fees.weightedTerPct >= 1 ? "text-amber-600" : "text-[#0f1a2e]"}`}>
                          {analytics.fees.weightedTerPct}% p.a.
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          10Y drag ~{formatDispCompact(analytics.fees.tenYearFeeDragInr)}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground mt-1">Add TER % in Holdings</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Quick Actions — mirrors Plan / Portfolio / Tools journeys */}
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-3">
            Where to go next
          </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { title: "Goals", description: totalGoals > 0 ? `${totalGoals} goals · ${formatDispCompact(totalTarget)} target` : "Create retirement, home, or education goals", icon: Target, path: "/goals", color: "from-purple-500/10 to-purple-500/5", iconColor: "text-purple-600", tooltip: "Create, edit and track progress on all your financial goals" },
            { title: "Cash Flow", description: "30-year income and savings forecast", icon: TrendingUp, path: "/cash-flow", color: "from-emerald-500/10 to-emerald-500/5", iconColor: "text-emerald-600", tooltip: "See how your income, expenses, and net worth will evolve over decades" },
            ...(hasHoldings
              ? [{
                  title: "Holdings",
                  description: `${holdingsCount} instrument${holdingsCount === 1 ? "" : "s"} · refresh & project`,
                  icon: Landmark,
                  path: "/assets",
                  color: "from-blue-500/10 to-blue-500/5",
                  iconColor: "text-blue-500",
                  tooltip: "Review imported holdings, project growth, and see CAPM-based optimal allocation",
                }]
              : [{
                  title: "Import portfolio",
                  description: "Paste CAS / CSV, then land in Holdings",
                  icon: Upload,
                  path: "/import",
                  color: "from-blue-500/10 to-blue-500/5",
                  iconColor: "text-blue-500",
                  tooltip: "Bring investments in via CAS or broker CSV, then review them in Holdings",
                }]),
            { title: "Tax Planning", description: "Old vs new regime comparison", icon: Calculator, path: "/tax-planning", color: "from-red-500/10 to-red-500/5", iconColor: "text-red-500", tooltip: "Compare tax under old vs new regime and find deductions to maximize savings" },
            { title: "Retirement", description: "Corpus and SIP needed to retire", icon: Shield, path: "/retirement", color: "from-emerald-600/10 to-emerald-600/5", iconColor: "text-emerald-600", tooltip: "Model post-retirement expenses with healthcare inflation and corpus planning" },
            { title: "Allocation", description: hasHoldings ? "Target mix vs actual holdings" : "Recommended mix by goal", icon: PieChart, path: "/allocation", color: "from-[#d4a843]/10 to-[#d4a843]/5", iconColor: "text-[#d4a843]", tooltip: "Compare goal-based targets to your holdings and close actionable gaps with MF search" },
          ].map((action, i) => {
            const Icon = action.icon;
            return (
              <motion.div key={action.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.1 }}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link to={action.path}>
                      <Card className={`group hover:shadow-md transition-all duration-300 bg-gradient-to-br ${action.color} border-0 cursor-pointer`}>
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between">
                            <div className="w-10 h-10 rounded-xl bg-white shadow-sm flex items-center justify-center">
                              <Icon className={`w-5 h-5 ${action.iconColor}`} />
                            </div>
                            <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-[#d4a843] group-hover:translate-x-1 transition-all" />
                          </div>
                          <h3 className="font-semibold text-[#0f1a2e] mt-3">{action.title}</h3>
                          <p className="text-sm text-muted-foreground mt-1">{action.description}</p>
                        </CardContent>
                      </Card>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs text-xs">
                    <p>{action.tooltip}</p>
                  </TooltipContent>
                </Tooltip>
              </motion.div>
            );
          })}
        </div>
        </div>

        {/* Recent Goals */}
        {goals && goals.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <CardTitle className="text-lg cursor-help flex items-center gap-2">
                        Your Financial Goals
                        <Info className="w-3.5 h-3.5 text-muted-foreground/40" />
                      </CardTitle>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs text-xs">
                      <p>Track your progress towards each goal. The bar shows what percentage of the target amount you have saved so far.</p>
                    </TooltipContent>
                  </Tooltip>
                  <Link to="/goals">
                    <Button variant="ghost" size="sm" className="text-[#d4a843]">
                      View All
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {goals.slice(0, 4).map((goal) => {
                    const progress = Number(goal.targetAmount) > 0 ? (Number(goal.currentAmount) / Number(goal.targetAmount)) * 100 : 0;
                    return (
                      <Tooltip key={goal.id}>
                        <TooltipTrigger asChild>
                          <div className="flex items-center gap-4 p-3 rounded-xl bg-muted/50 cursor-help hover:bg-muted/80 transition-colors">
                            <div className="w-10 h-10 rounded-lg bg-[#1a2744] flex items-center justify-center flex-shrink-0">
                              <Target className="w-4 h-4 text-[#d4a843]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-1">
                                <p className="font-medium text-sm truncate">{goal.name}</p>
                                <span className="text-xs text-muted-foreground">{goal.timelineYears} years</span>
                              </div>
                              <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-[#d4a843] to-[#b8923d] rounded-full transition-all" style={{ width: `${Math.min(progress, 100)}%` }} />
                              </div>
                              <div className="flex items-center justify-between mt-1">
                                <span className="text-xs text-muted-foreground">
                                  {format(goal.currentAmount)} / {format(goal.targetAmount)}
                                </span>
                                <span className="text-xs font-medium text-[#d4a843]">{formatPercent(progress)}</span>
                              </div>
                            </div>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="text-xs">
                          <p><span className="font-medium">Goal:</span> {goal.name}</p>
                          <p><span className="font-medium">Category:</span> {goal.category}</p>
                          <p><span className="font-medium">Saved:</span> {format(goal.currentAmount)} of {format(goal.targetAmount)}</p>
                          <p><span className="font-medium">Remaining:</span> {format(Number(goal.targetAmount) - Number(goal.currentAmount))}</p>
                          <p><span className="font-medium">Monthly SIP:</span> {format(goal.monthlyContribution)}</p>
                          <p><span className="font-medium">Expected Return:</span> {goal.expectedReturn}%</p>
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Profile Summary */}
        {hasProfile && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
            <Card>
              <CardHeader className="pb-3">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <CardTitle className="text-lg cursor-help flex items-center gap-2">
                      Profile Summary
                      <Info className="w-3.5 h-3.5 text-muted-foreground/40" />
                    </CardTitle>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs text-xs">
                    <p>Key details from your profile used to generate personalized projections.</p>
                  </TooltipContent>
                </Tooltip>
              </CardHeader>
              <CardContent>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { icon: Clock, label: "Age", value: `${userProfile?.age} years`, tip: "Your current age determines retirement timeline and risk capacity" },
                    { icon: Wallet, label: "Profession", value: `${userProfile?.profession}`, tip: "Profession affects income growth rate assumptions" },
                    { icon: Percent, label: "Inflation Scenario", value: `${financialProfile?.inflationScenario ?? ""}`, tip: "Low=4%, Moderate=6%, High=8% annual inflation applied to expenses" },
                    { icon: TrendingUp, label: "Planning Horizon", value: `${financialProfile?.planningHorizon} years`, tip: "Number of years for which cash flow projections are generated" },
                  ].map((item, i) => (
                    <Tooltip key={i}>
                      <TooltipTrigger asChild>
                        <div className="flex items-center gap-3 cursor-help">
                          <item.icon className="w-4 h-4 text-muted-foreground" />
                          <div>
                            <p className="text-xs text-muted-foreground">{item.label}</p>
                            <p className="font-medium capitalize">{item.value}</p>
                          </div>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="text-xs">
                        <p>{item.tip}</p>
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Account Management */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Account Management</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  variant="outline"
                  onClick={handleExport}
                  disabled={exportMutation.isFetching}
                >
                  <Download className="w-4 h-4 mr-2" />
                  {exportMutation.isFetching ? "Exporting..." : "Export All Data (CSV)"}
                </Button>

                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive">
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete Account
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete your account and all associated data including
                        goals, projections, investments, and chat history. This action cannot be undone.
                        <br /><br />
                        Type <strong>DELETE</strong> below to confirm.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <Input
                      placeholder="Type DELETE to confirm"
                      value={deleteConfirm}
                      onChange={(e) => setDeleteConfirm(e.target.value)}
                    />
                    <AlertDialogFooter>
                      <AlertDialogCancel onClick={() => setDeleteConfirm("")}>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        disabled={deleteConfirm !== "DELETE" || deleteAccountMutation.isPending}
                        onClick={() => deleteAccountMutation.mutate({ confirmation: "DELETE" })}
                        className="bg-red-600 hover:bg-red-700"
                      >
                        {deleteAccountMutation.isPending ? "Deleting..." : "Delete Permanently"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </TooltipProvider>
  );
}
