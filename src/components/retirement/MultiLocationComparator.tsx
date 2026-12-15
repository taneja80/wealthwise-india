import { useMemo, useState } from "react";
import { trpc } from "@/providers/trpc";
import { useDisplayCurrency } from "@/providers/currency";
import { SUPPORTED_CURRENCIES } from "@contracts/constants";
import {
  DEFAULT_RETIREMENT_RESERVES,
  getDefaultDestinations,
  projectInrPerUnit,
  RETIREMENT_DESTINATION_PRESETS,
  runMultiLocationRetirementPlan,
  type ContributionPlanConfig,
  type ContributionStream,
  type ReserveCategory,
  type RetirementDestination,
  type RetirementReserve,
} from "@contracts/retirement-planner";
import { formatMoney, formatMoneyCompact } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  Coins,
  Globe,
  Layers,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";

type ServerMultiLocationPlan = {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
  residenceCountry: string;
  inrRates: Record<string, number>;
  isCustomized: boolean;
  holdingsSplit: {
    existingInrAssetsInr: number;
    existingForeignAssetsInr: number;
    weightedInrReturnPct: number;
    weightedForeignReturnPct: number;
  };
  suggestedStreams: ContributionStream[];
  carveOutReserves: RetirementReserve[];
  contributionPlan: ContributionPlanConfig;
  destinationScenarios: RetirementDestination[];
};

const RESERVE_CATEGORY_LABELS: Record<ReserveCategory, string> = {
  medical: "Medical / Care",
  education: "Education / Family",
  housing: "Housing",
  relocation: "Relocation",
  legacy: "Legacy",
  other: "Other",
};

const DEST_COLORS = ["#1a2744", "#d4a843", "#10b981", "#6366f1"];

function statusBadgeMeta(status: "thriving" | "sustainable" | "stretched", depletedAge: number | null) {
  if (status === "thriving") {
    return {
      label: "Thriving",
      className: "bg-emerald-100 text-emerald-800 border-emerald-200",
    };
  }
  if (status === "sustainable") {
    return {
      label: "Sustainable",
      className: "bg-blue-100 text-blue-800 border-blue-200",
    };
  }
  return {
    label: depletedAge ? `Depletes Age ${depletedAge}` : "Stretched",
    className: "bg-red-100 text-red-800 border-red-200",
  };
}

export function MultiLocationComparator({
  initialData,
  retirementAge,
  lifeExpectancy,
}: {
  initialData: ServerMultiLocationPlan;
  retirementAge: number;
  lifeExpectancy: number;
}) {
  const utils = trpc.useUtils();
  const { currency, fromINR, formatCompact: formatDisplayCompact } = useDisplayCurrency();

  const [contributionPlan, setContributionPlan] = useState<ContributionPlanConfig>(
    () => initialData.contributionPlan,
  );
  const [reserves, setReserves] = useState<RetirementReserve[]>(
    () => initialData.carveOutReserves,
  );
  const [destinations, setDestinations] = useState<RetirementDestination[]>(
    () => initialData.destinationScenarios,
  );
  const [isDirty, setIsDirty] = useState(false);

  const savePlan = trpc.retirement.saveMultiLocationPlan.useMutation({
    onSuccess: () => {
      setIsDirty(false);
      void utils.retirement.getMultiLocationPlan.invalidate();
      toast.success("Multi-location retirement plan saved");
    },
    onError: (err) => {
      toast.error(err.message || "Failed to save multi-location plan");
    },
  });

  const planResult = useMemo(
    () =>
      runMultiLocationRetirementPlan({
        currentAge: initialData.currentAge,
        retirementAge,
        lifeExpectancy,
        existingInrAssetsInr: initialData.holdingsSplit.existingInrAssetsInr,
        existingForeignAssetsInr: initialData.holdingsSplit.existingForeignAssetsInr,
        inrRates: initialData.inrRates,
        contributionPlan,
        reserves,
        destinations,
      }),
    [initialData, retirementAge, lifeExpectancy, contributionPlan, reserves, destinations],
  );

  const yearsToRetirement = planResult.accumulation.yearsToRetirement;
  const usdToday = projectInrPerUnit("USD", 0, initialData.inrRates, contributionPlan.inrDepreciationPct);
  const usdAtRetire = projectInrPerUnit(
    "USD",
    yearsToRetirement,
    initialData.inrRates,
    contributionPlan.inrDepreciationPct,
  );

  const accumulationChartData = useMemo(
    () =>
      planResult.accumulation.yearlySeries.map((pt) => ({
        age: pt.age,
        inrBucket: Math.round(fromINR(pt.inrAssetsInr)),
        foreignBucket: Math.round(fromINR(pt.foreignAssetsInr)),
      })),
    [planResult.accumulation.yearlySeries, fromINR],
  );

  const drawdownChartData = useMemo(() => {
    const firstSeries = planResult.destinations[0]?.yearlySeries ?? [];
    return firstSeries.map((pt, idx) => {
      const row: Record<string, number> = { age: pt.age };
      planResult.destinations.forEach((d, dIdx) => {
        const point = d.yearlySeries[idx];
        row[`dest_${dIdx}`] = Math.round(fromINR(point?.endingRealTodayInr ?? 0));
      });
      return row;
    });
  }, [planResult.destinations, fromINR]);

  const handleSave = () => {
    savePlan.mutate({
      retirementAge,
      lifeExpectancy,
      carveOutReserves: reserves,
      contributionPlan,
      destinationScenarios: destinations,
    });
  };

  const handleResetDefaults = () => {
    setContributionPlan({
      inrDepreciationPct: 3.5,
      existingInrReturnPct: initialData.holdingsSplit.weightedInrReturnPct,
      existingForeignReturnPct: initialData.holdingsSplit.weightedForeignReturnPct,
      streams: initialData.suggestedStreams,
    });
    setReserves(DEFAULT_RETIREMENT_RESERVES.map((r) => ({ ...r })));
    setDestinations(getDefaultDestinations(initialData.residenceCountry));
    setIsDirty(true);
    toast.info("Reset to default assumptions — click Save to persist");
  };

  const handleSyncHoldings = () => {
    if (initialData.suggestedStreams.length === 0) {
      toast.info("No active SIPs found in your Holdings yet");
      return;
    }
    setContributionPlan((prev) => ({
      ...prev,
      existingInrReturnPct: initialData.holdingsSplit.weightedInrReturnPct,
      existingForeignReturnPct: initialData.holdingsSplit.weightedForeignReturnPct,
      streams: initialData.suggestedStreams,
    }));
    setIsDirty(true);
    toast.success(`Synced ${initialData.suggestedStreams.length} stream(s) from your Holdings`);
  };

  const addStream = () => {
    if (contributionPlan.streams.length >= 12) return;
    setContributionPlan((prev) => ({
      ...prev,
      streams: [
        ...prev.streams,
        {
          id: `stream-${Date.now()}`,
          name: "New Contribution Stream",
          currency: "USD",
          monthlyAmount: 1000,
          annualStepUpPct: 5,
          expectedReturnPct: 8.5,
        },
      ],
    }));
    setIsDirty(true);
  };

  const updateStream = (id: string, patch: Partial<ContributionStream>) => {
    setContributionPlan((prev) => ({
      ...prev,
      streams: prev.streams.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    setIsDirty(true);
  };

  const removeStream = (id: string) => {
    setContributionPlan((prev) => ({
      ...prev,
      streams: prev.streams.filter((s) => s.id !== id),
    }));
    setIsDirty(true);
  };

  const addReserve = () => {
    if (reserves.length >= 12) return;
    setReserves((prev) => [
      ...prev,
      {
        id: `res-${Date.now()}`,
        name: "Custom Reserve",
        category: "other",
        amountInr: 1000000,
        inflateToRetirement: true,
        inflationRatePct: 6,
      },
    ]);
    setIsDirty(true);
  };

  const updateReserve = (id: string, patch: Partial<RetirementReserve>) => {
    setReserves((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setIsDirty(true);
  };

  const removeReserve = (id: string) => {
    setReserves((prev) => prev.filter((r) => r.id !== id));
    setIsDirty(true);
  };

  const addDestinationPreset = (presetKey: string) => {
    if (destinations.length >= 4) {
      toast.info("Maximum 4 destinations can be compared side by side");
      return;
    }
    const preset = RETIREMENT_DESTINATION_PRESETS[presetKey];
    if (!preset) return;
    setDestinations((prev) => [
      ...prev,
      { ...preset, id: `${preset.id}-${Date.now().toString().slice(-4)}` },
    ]);
    setIsDirty(true);
  };

  const updateDestination = (id: string, patch: Partial<RetirementDestination>) => {
    setDestinations((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    setIsDirty(true);
  };

  const removeDestination = (id: string) => {
    if (destinations.length <= 1) return;
    setDestinations((prev) => prev.filter((d) => d.id !== id));
    setIsDirty(true);
  };

  const { accumulation, buckets } = planResult;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <Card className="border-[#d4a843]/30 bg-gradient-to-r from-[#1a2744]/5 via-[#d4a843]/5 to-transparent">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1a2744] flex items-center justify-center shrink-0 mt-0.5">
              <Globe className="w-4 h-4 text-[#d4a843]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-semibold text-[#0f1a2e]">
                  Cross-Border Accumulation, 3-Bucket Reserves & Destination Comparator
                </h2>
                {isDirty && (
                  <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
                    Unsaved changes
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Live FX depreciation modeling, ring-fenced medical/milestone reserves, and side-by-side
                retirement drawdown across up to 4 countries ({currency} display).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleResetDefaults}>
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              Defaults
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={savePlan.isPending}
              className="bg-[#1a2744] hover:bg-[#1a2744]/90"
            >
              <Save className="w-3.5 h-3.5 mr-1.5" />
              {savePlan.isPending ? "Saving..." : "Save Multi-Location Plan"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Section 1: Accumulation & FX Depreciation Studio */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#d4a843]" />
              1. Multi-Currency Accumulation & FX Drift ({yearsToRetirement} yrs to age {retirementAge})
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-normal">
                1 USD: ₹{usdToday.toFixed(1)} today → ₹{usdAtRetire.toFixed(1)} at age {retirementAge}
              </Badge>
              <Button variant="outline" size="sm" onClick={handleSyncHoldings}>
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                Sync from Holdings
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-muted/40 border space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Annual INR Depreciation</Label>
                <span className="text-sm font-bold text-[#1a2744]">
                  {contributionPlan.inrDepreciationPct.toFixed(1)}% / yr
                </span>
              </div>
              <Slider
                value={[contributionPlan.inrDepreciationPct]}
                min={0}
                max={8}
                step={0.5}
                onValueChange={([v]) => {
                  setContributionPlan((prev) => ({ ...prev, inrDepreciationPct: v }));
                  setIsDirty(true);
                }}
              />
              <p className="text-[11px] text-muted-foreground">
                Discounts INR corpus & returns into hard currency over {yearsToRetirement} years.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Existing INR Return % ({formatDisplayCompact(initialData.holdingsSplit.existingInrAssetsInr)})
                  </Label>
                  <Input
                    type="number"
                    step="0.5"
                    className="h-8 text-sm"
                    value={contributionPlan.existingInrReturnPct}
                    onChange={(e) => {
                      setContributionPlan((prev) => ({
                        ...prev,
                        existingInrReturnPct: Number(e.target.value) || 0,
                      }));
                      setIsDirty(true);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">
                    Existing Foreign % ({formatDisplayCompact(initialData.holdingsSplit.existingForeignAssetsInr)})
                  </Label>
                  <Input
                    type="number"
                    step="0.5"
                    className="h-8 text-sm"
                    value={contributionPlan.existingForeignReturnPct}
                    onChange={(e) => {
                      setContributionPlan((prev) => ({
                        ...prev,
                        existingForeignReturnPct: Number(e.target.value) || 0,
                      }));
                      setIsDirty(true);
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 grid sm:grid-cols-3 gap-3">
              <Card className="bg-[#1a2744] text-white border-0">
                <CardContent className="p-4 space-y-1">
                  <p className="text-xs text-white/70">Projected Corpus at {retirementAge}</p>
                  <p className="text-2xl font-bold text-[#d4a843]">
                    {formatDisplayCompact(accumulation.projectedCorpusAtRetirementInr)}
                  </p>
                  <p className="text-xs text-white/80">
                    ${accumulation.projectedCorpusAtRetirementUsd.toLocaleString("en-US")} USD equiv.
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 space-y-1">
                  <p className="text-xs text-muted-foreground">Currency Split at Retirement</p>
                  <p className="text-lg font-bold text-[#0f1a2e]">
                    {accumulation.foreignShareAtRetirementPct}% Hard / {accumulation.inrShareAtRetirementPct}% INR
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Existing + stepped-up contributions
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 space-y-1">
                  <p className="text-xs text-muted-foreground">Future Contributions</p>
                  <p className="text-lg font-bold text-emerald-700">
                    {formatDisplayCompact(accumulation.totalContributedInr)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Across {contributionPlan.streams.length} active stream(s)
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Contribution Streams Editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0f1a2e]">
                Multi-Platform Step-Up Contribution Streams
              </h3>
              <Button variant="outline" size="sm" onClick={addStream} disabled={contributionPlan.streams.length >= 12}>
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add Stream
              </Button>
            </div>

            {contributionPlan.streams.length === 0 ? (
              <div className="text-xs text-muted-foreground p-4 border border-dashed rounded-lg text-center">
                No ongoing contribution streams configured. Click <strong>Add Stream</strong> or{" "}
                <strong>Sync from Holdings</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {contributionPlan.streams.map((stream) => {
                  const summary = accumulation.streamSummaries.find((s) => s.id === stream.id);
                  return (
                    <div
                      key={stream.id}
                      className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border bg-white"
                    >
                      <div className="col-span-2 sm:col-span-3">
                        <Label className="text-[10px] text-muted-foreground">Platform / Stream</Label>
                        <Input
                          className="h-8 text-xs"
                          value={stream.name}
                          onChange={(e) => updateStream(stream.id, { name: e.target.value })}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Label className="text-[10px] text-muted-foreground">Currency</Label>
                        <Select
                          value={stream.currency}
                          onValueChange={(v) => updateStream(stream.id, { currency: v })}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SUPPORTED_CURRENCIES.map((c) => (
                              <SelectItem key={c.code} value={c.code}>
                                {c.code}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-2">
                        <Label className="text-[10px] text-muted-foreground">Monthly ({stream.currency})</Label>
                        <Input
                          type="number"
                          className="h-8 text-xs"
                          value={stream.monthlyAmount}
                          onChange={(e) =>
                            updateStream(stream.id, { monthlyAmount: Math.max(0, Number(e.target.value) || 0) })
                          }
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <Label className="text-[10px] text-muted-foreground">Step-Up %</Label>
                        <Input
                          type="number"
                          className="h-8 text-xs"
                          value={stream.annualStepUpPct}
                          onChange={(e) =>
                            updateStream(stream.id, { annualStepUpPct: Number(e.target.value) || 0 })
                          }
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <Label className="text-[10px] text-muted-foreground">Return %</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-8 text-xs"
                          value={stream.expectedReturnPct}
                          onChange={(e) =>
                            updateStream(stream.id, { expectedReturnPct: Math.max(0, Number(e.target.value) || 0) })
                          }
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-2 text-right">
                        <p className="text-[10px] text-muted-foreground">
                          Hard CAGR: {summary?.hardCurrencyCagrPct ?? stream.expectedReturnPct}%
                        </p>
                        <p className="text-xs font-semibold text-[#0f1a2e]">
                          {formatMoneyCompact(summary?.projectedNative ?? 0, stream.currency)}
                        </p>
                      </div>
                      <div className="flex justify-end sm:col-span-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-red-600"
                          onClick={() => removeStream(stream.id)}
                          aria-label={`Remove ${stream.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Stacked Accumulation Chart */}
          {accumulationChartData.length > 0 && (
            <div className="h-64 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={accumulationChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="age" stroke="#94a3b8" fontSize={12} />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickFormatter={(v) => formatMoneyCompact(v, currency)}
                  />
                  <ReTooltip
                    formatter={(val, name) => [
                      formatMoney(Number(val ?? 0), currency),
                      String(name ?? ""),
                    ]}
                    labelFormatter={(age) => `Age ${age}`}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="inrBucket"
                    name={`INR Assets (${currency})`}
                    stackId="1"
                    stroke="#d4a843"
                    fill="#d4a843"
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="foreignBucket"
                    name={`Foreign / Hard-Currency (${currency})`}
                    stackId="1"
                    stroke="#1a2744"
                    fill="#1a2744"
                    fillOpacity={0.45}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 2: 3-Bucket Corpus Allocation & Carve-Out Reserves */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#d4a843]" />
              2. 3-Bucket Corpus Allocation & Carve-Out Reserves
            </CardTitle>
            <Button variant="outline" size="sm" onClick={addReserve} disabled={reserves.length >= 12}>
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add Reserve
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 3-Bucket Visual Cards */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-lg border bg-amber-50/50 border-amber-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-amber-900">Bucket 1 · Carve-Out Reserves</span>
                <Badge variant="outline" className="border-amber-300 text-amber-900">
                  {buckets.reservesPct}%
                </Badge>
              </div>
              <p className="text-xl font-bold text-amber-950">
                {formatDisplayCompact(buckets.totalReservesAtRetirementInr)}
              </p>
              <p className="text-[11px] text-amber-800">
                Ring-fenced at age {retirementAge} for medical, milestones & relocation
              </p>
            </div>

            <div className="p-4 rounded-lg border bg-blue-50/50 border-blue-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-blue-900">Bucket 2 · 2-Yr Cash Runway</span>
                <Badge variant="outline" className="border-blue-300 text-blue-900">
                  {planResult.twoYearCashRunwayPct}%
                </Badge>
              </div>
              <p className="text-xl font-bold text-blue-950">
                {formatDisplayCompact(planResult.twoYearCashRunwayInr)}
              </p>
              <p className="text-[11px] text-blue-800">
                Sized to {planResult.destinations[0]?.destination.name ?? "primary destination"} (24 mo buffer)
              </p>
            </div>

            <div className="p-4 rounded-lg border bg-emerald-50/50 border-emerald-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-900">Bucket 3 · Core Income Engine</span>
                <Badge variant="outline" className="border-emerald-300 text-emerald-900">
                  {planResult.longTermGrowthEnginePct}%
                </Badge>
              </div>
              <p className="text-xl font-bold text-emerald-950">
                {formatDisplayCompact(planResult.longTermGrowthEngineInr)}
              </p>
              <p className="text-[11px] text-emerald-800">
                Total Core Corpus: {formatDisplayCompact(buckets.coreCorpusAtRetirementInr)}
              </p>
            </div>
          </div>

          {buckets.reserveShortfallInr > 0 && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              Projected corpus is {formatDisplayCompact(buckets.reserveShortfallInr)} short of total
              carve-out reserves at age {retirementAge}. Core retirement drawdown starts at 0.
            </div>
          )}

          {/* Reserve Rows */}
          <div className="space-y-2">
            {reserves.map((res) => {
              const outcome = buckets.reservesBreakdown.find((b) => b.id === res.id);
              return (
                <div
                  key={res.id}
                  className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border bg-white"
                >
                  <div className="col-span-2 sm:col-span-3">
                    <Label className="text-[10px] text-muted-foreground">Reserve Name</Label>
                    <Input
                      className="h-8 text-xs"
                      value={res.name}
                      onChange={(e) => updateReserve(res.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label className="text-[10px] text-muted-foreground">Category</Label>
                    <Select
                      value={res.category}
                      onValueChange={(v) =>
                        updateReserve(res.id, { category: v as ReserveCategory })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(RESERVE_CATEGORY_LABELS).map(([k, lbl]) => (
                          <SelectItem key={k} value={k}>
                            {lbl}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label className="text-[10px] text-muted-foreground">Today (INR)</Label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
                      value={res.amountInr}
                      onChange={(e) =>
                        updateReserve(res.id, { amountInr: Math.max(0, Number(e.target.value) || 0) })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-2 pt-3">
                    <Switch
                      checked={res.inflateToRetirement}
                      onCheckedChange={(checked) =>
                        updateReserve(res.id, { inflateToRetirement: checked })
                      }
                    />
                    <span className="text-xs text-muted-foreground">Inflate</span>
                  </div>
                  <div className="sm:col-span-1">
                    <Label className="text-[10px] text-muted-foreground">CPI %</Label>
                    <Input
                      type="number"
                      step="0.5"
                      disabled={!res.inflateToRetirement}
                      className="h-8 text-xs"
                      value={res.inflationRatePct}
                      onChange={(e) =>
                        updateReserve(res.id, {
                          inflationRatePct: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-1 text-right">
                    <p className="text-[10px] text-muted-foreground">At {retirementAge}</p>
                    <p className="text-xs font-semibold text-[#0f1a2e]">
                      {formatDisplayCompact(outcome?.amountAtRetirementInr ?? 0)}
                    </p>
                  </div>
                  <div className="flex justify-end sm:col-span-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-red-600"
                      onClick={() => removeReserve(res.id)}
                      aria-label={`Remove ${res.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section 3: Side-by-Side Destination Comparator */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#d4a843]" />
                3. Side-by-Side Destination Drawdown Comparator ({destinations.length}/4)
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Compare local lifestyle cost, housing mode, tax rate, safe withdrawal rate & real
                purchasing power through age {lifeExpectancy}.
              </p>
            </div>
            <Select onValueChange={addDestinationPreset} value="">
              <SelectTrigger className="w-56 h-8 text-xs">
                <SelectValue placeholder="+ Add Country Preset..." />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(RETIREMENT_DESTINATION_PRESETS).map(([key, preset]) => (
                  <SelectItem key={key} value={key}>
                    {preset.name} ({preset.currency})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Destination Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {planResult.destinations.map((sim, idx) => {
              const { destination: d } = sim;
              const badge = statusBadgeMeta(sim.status, sim.depletedAge);
              const accentColor = DEST_COLORS[idx % DEST_COLORS.length];

              return (
                <Card key={d.id} className="border-t-4" style={{ borderTopColor: accentColor }}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0 flex-1">
                        <Input
                          className="h-7 text-sm font-semibold px-2"
                          value={d.name}
                          onChange={(e) => updateDestination(d.id, { name: e.target.value })}
                        />
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className="text-[10px]">
                            <Coins className="w-2.5 h-2.5 mr-1" />
                            {d.currency} · FX ₹{sim.fxAtRetirementInrPerLocal.toFixed(1)}
                          </Badge>
                          <Badge variant="outline" className={`text-[10px] ${badge.className}`}>
                            {badge.label}
                          </Badge>
                          {sim.yieldCoveragePct >= 100 && (
                            <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                              <Sparkles className="w-2.5 h-2.5 mr-1" />
                              100%+ Yield Funded
                            </Badge>
                          )}
                        </div>
                      </div>
                      {destinations.length > 1 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-red-600 shrink-0"
                          onClick={() => removeDestination(d.id)}
                          aria-label={`Remove ${d.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 text-xs">
                    {/* Owned vs Renting Segmented Toggle */}
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-muted">
                      <button
                        type="button"
                        onClick={() => updateDestination(d.id, { housingMode: "owned" })}
                        className={`py-1 rounded text-xs font-medium transition-colors ${
                          d.housingMode === "owned"
                            ? "bg-white text-[#0f1a2e] shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Owned Home
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDestination(d.id, { housingMode: "renting" })}
                        className={`py-1 rounded text-xs font-medium transition-colors ${
                          d.housingMode === "renting"
                            ? "bg-white text-[#0f1a2e] shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Renting
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">
                          Living / mo ({d.currency})
                        </Label>
                        <Input
                          type="number"
                          className="h-7 text-xs"
                          value={d.monthlyLivingBudget}
                          onChange={(e) =>
                            updateDestination(d.id, {
                              monthlyLivingBudget: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">
                          Rent / mo ({d.currency})
                        </Label>
                        <Input
                          type="number"
                          disabled={d.housingMode === "owned"}
                          className="h-7 text-xs"
                          value={d.monthlyRentBudget}
                          onChange={(e) =>
                            updateDestination(d.id, {
                              monthlyRentBudget: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Local CPI %</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-7 text-xs"
                          value={d.localInflationPct}
                          onChange={(e) =>
                            updateDestination(d.id, {
                              localInflationPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Effective Tax %</Label>
                        <Input
                          type="number"
                          step="0.5"
                          className="h-7 text-xs"
                          value={d.effectiveTaxRatePct}
                          onChange={(e) =>
                            updateDestination(d.id, {
                              effectiveTaxRatePct: Math.min(60, Math.max(0, Number(e.target.value) || 0)),
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Yield %</Label>
                        <Input
                          type="number"
                          step="0.2"
                          className="h-7 text-xs"
                          value={d.portfolioYieldPct}
                          onChange={(e) =>
                            updateDestination(d.id, {
                              portfolioYieldPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Cap Growth %</Label>
                        <Input
                          type="number"
                          step="0.2"
                          className="h-7 text-xs"
                          value={d.capitalGrowthPct}
                          onChange={(e) =>
                            updateDestination(d.id, {
                              capitalGrowthPct: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <Label className="text-[10px] text-muted-foreground">
                        Local Pension / Rental / Other Income / mo ({d.currency})
                      </Label>
                      <Input
                        type="number"
                        className="h-7 text-xs"
                        value={d.monthlyOtherIncome}
                        onChange={(e) =>
                          updateDestination(d.id, {
                            monthlyOtherIncome: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </div>

                    {/* Results Summary Strip */}
                    <div className="p-2.5 rounded-lg bg-muted/40 border space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Core Corpus at {retirementAge}:</span>
                        <span className="font-semibold">
                          {formatMoneyCompact(sim.startingCoreLocal, d.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Yr-1 Spend / mo:</span>
                        <span className="font-semibold">
                          {formatMoney(sim.year1MonthlyGrossSpendLocal, d.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Initial SWR / Yield Cover:</span>
                        <span className="font-semibold">
                          {sim.initialSwrPct}% SWR · {sim.yieldCoveragePct}% Yield
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Real Legacy (Age {lifeExpectancy}):</span>
                        <span className="font-semibold text-[#0f1a2e]">
                          {formatMoneyCompact(sim.endingRealTodayLocal, d.currency)} (
                          {formatDisplayCompact(sim.endingRealTodayInr)})
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Real Purchasing Power Trajectory Chart */}
          {drawdownChartData.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#0f1a2e] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Inflation-Adjusted Core Corpus Trajectory (Today's Purchasing Power in {currency})
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={drawdownChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="age" stroke="#94a3b8" fontSize={12} />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickFormatter={(v) => formatMoneyCompact(v, currency)}
                    />
                    <ReTooltip
                      formatter={(val, name) => [
                        formatMoney(Number(val ?? 0), currency),
                        String(name ?? ""),
                      ]}
                      labelFormatter={(age) => `Age ${age}`}
                    />
                    <Legend />
                    {planResult.destinations.map((sim, idx) => (
                      <Line
                        key={sim.destination.id}
                        type="monotone"
                        dataKey={`dest_${idx}`}
                        name={sim.destination.name}
                        stroke={DEST_COLORS[idx % DEST_COLORS.length]}
                        strokeWidth={2.5}
                        dot={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Side-by-Side Comparison Summary Table */}
          <div className="overflow-x-auto border rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="text-left p-2.5 font-medium">Destination</th>
                  <th className="text-left p-2.5 font-medium">Mode</th>
                  <th className="text-right p-2.5 font-medium">Yr-1 Monthly Spend</th>
                  <th className="text-right p-2.5 font-medium">Initial SWR</th>
                  <th className="text-right p-2.5 font-medium">Yield Coverage</th>
                  <th className="text-right p-2.5 font-medium">Runway</th>
                  <th className="text-right p-2.5 font-medium">Real Legacy ({currency})</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {planResult.destinations.map((sim) => {
                  const badge = statusBadgeMeta(sim.status, sim.depletedAge);
                  return (
                    <tr key={sim.destination.id} className="hover:bg-muted/20">
                      <td className="p-2.5 font-medium text-[#0f1a2e]">
                        {sim.destination.name} ({sim.destination.currency})
                      </td>
                      <td className="p-2.5 capitalize text-muted-foreground">
                        {sim.destination.housingMode}
                      </td>
                      <td className="p-2.5 text-right">
                        {formatMoney(sim.year1MonthlyGrossSpendLocal, sim.destination.currency)}
                      </td>
                      <td className="p-2.5 text-right font-medium">{sim.initialSwrPct}%</td>
                      <td className="p-2.5 text-right">{sim.yieldCoveragePct}%</td>
                      <td className="p-2.5 text-right">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-medium ${badge.className}`}>
                          {sim.depletedAge === null ? (
                            <>
                              <CheckCircle2 className="w-2.5 h-2.5 mr-1" />
                              Full {sim.yearsFunded} yrs
                            </>
                          ) : (
                            badge.label
                          )}
                        </span>
                      </td>
                      <td className="p-2.5 text-right font-semibold">
                        {formatDisplayCompact(sim.endingRealTodayInr)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
