import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PortfolioJourney } from "@/components/PortfolioJourney";
import { PortfolioGapsCard } from "@/components/PortfolioGapsCard";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Landmark,
  Plus,
  Pencil,
  Trash2,
  TrendingUp,
  BarChart3,
  Target,
  RefreshCw,
  Search,
  CheckCircle2,
  Upload,
  ArrowRight,
  PieChart,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  Legend,
  ScatterChart,
  Scatter,
  Cell,
} from "recharts";
import { formatCurrency, formatCompact } from "@/lib/format";

const assetClassColors: Record<string, string> = {
  equity: "#1a2744",
  debt: "#d4a843",
  gold: "#f59e0b",
  real_estate: "#10b981",
  liquid: "#3b82f6",
  international: "#8b5cf6",
};

const assetClassNames: Record<string, string> = {
  equity: "Equity / Mutual Funds",
  debt: "Debt / FD / PPF",
  gold: "Gold / ETFs",
  real_estate: "Real Estate / REITs",
  liquid: "Liquid / Savings",
  international: "International Equity",
};

const taxTreatmentLabels: Record<string, string> = {
  equity_ltcg: "Equity LTCG (12.5% > ₹1.25L)",
  debt_interest: "Interest Income (Slab)",
  debt_ltcg: "Debt Fund Gains (Slab Rate)",
  gold_ltcg: "Gold LTCG (12.5%)",
  real_estate_ltcg: "RE LTCG (12.5% / 20% indexed)",
  tax_free: "Tax Free",
  epf_tax_deferred: "EPF (Tax Deferred)",
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload) return null;
  return (
    <div className="bg-white p-3 rounded-lg shadow-lg border border-border/50 text-sm">
      <p className="font-medium mb-1">Year {label}</p>
      {payload.map((entry: any, i: number) => (
        <p key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium">{formatCurrency(entry.value)}</span>
        </p>
      ))}
    </div>
  );
};

export default function AssetPage() {
  useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const { data: holdings } = trpc.asset.listHoldings.useQuery();
  const { data: projections } = trpc.asset.projectByAssetClass.useQuery();
  const { data: frontier } = trpc.asset.getEfficientFrontier.useQuery();
  const { data: gapReport } = trpc.allocation.compareToHoldings.useQuery();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [refreshAllStatus, setRefreshAllStatus] = useState<null | { updated: number; errors: string[] }>(null);
  const [refreshPriceStatus, setRefreshPriceStatus] = useState<null | { updated: number; errors: string[] }>(null);
  const [schemeSearch, setSchemeSearch] = useState("");
  const [schemeSearchTerm, setSchemeSearchTerm] = useState("");
  const [tickerSearch, setTickerSearch] = useState("");
  const [tickerSearchTerm, setTickerSearchTerm] = useState("");
  const [form, setForm] = useState<{
    assetClass: "equity" | "debt" | "gold" | "real_estate" | "liquid" | "international";
    instrument: string;
    currentValue: string;
    monthlySip: string;
    expectedReturn: string;
    taxTreatment: "equity_ltcg" | "debt_interest" | "debt_ltcg" | "gold_ltcg" | "real_estate_ltcg" | "tax_free" | "epf_tax_deferred";
    schemeCode: string;
    units: string;
    ticker: string;
  }>({
    assetClass: "equity",
    instrument: "",
    currentValue: "",
    monthlySip: "",
    expectedReturn: "12",
    taxTreatment: "equity_ltcg",
    schemeCode: "",
    units: "",
    ticker: "",
  });

  const resetForm = () => {
    setEditingId(null);
    setSchemeSearch("");
    setSchemeSearchTerm("");
    setTickerSearch("");
    setTickerSearchTerm("");
    setForm({ assetClass: "equity", instrument: "", currentValue: "", monthlySip: "", expectedReturn: "12", taxTreatment: "equity_ltcg", schemeCode: "", units: "", ticker: "" });
  };

  const invalidateHoldingsViews = () => {
    utils.asset.listHoldings.invalidate();
    utils.asset.projectByAssetClass.invalidate();
    utils.asset.getEfficientFrontier.invalidate();
    utils.allocation.compareToHoldings.invalidate();
  };

  const createHolding = trpc.asset.createHolding.useMutation({
    onSuccess: () => {
      toast.success("Holding added");
      invalidateHoldingsViews();
      setDialogOpen(false);
      resetForm();
    },
    onError: (e) => toast.error(e.message),
  });

  const updateHolding = trpc.asset.updateHolding.useMutation({
    onSuccess: () => {
      toast.success("Holding updated");
      invalidateHoldingsViews();
      setDialogOpen(false);
      resetForm();
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteHolding = trpc.asset.deleteHolding.useMutation({
    onSuccess: () => {
      toast.success("Holding removed");
      setDeletingId(null);
      invalidateHoldingsViews();
    },
    onError: (e) => {
      setDeletingId(null);
      toast.error(e.message);
    },
  });

  const refreshNAV = trpc.asset.refreshNAV.useMutation({
    onSuccess: (data) => {
      toast.success(`NAV updated to ₹${data.nav}`);
      invalidateHoldingsViews();
    },
    onError: (e) => toast.error(e.message),
  });

  const refreshAllNAV = trpc.asset.refreshAllNAV.useMutation({
    onSuccess: (data) => {
      invalidateHoldingsViews();
      setRefreshAllStatus({ updated: data.updated, errors: data.errors });
      setTimeout(() => setRefreshAllStatus(null), 5000);
    },
    onError: (e) => toast.error(e.message),
  });

  const refreshPrice = trpc.asset.refreshPrice.useMutation({
    onSuccess: (data) => {
      toast.success(`Live price updated (₹${data.priceInr})`);
      invalidateHoldingsViews();
    },
    onError: (e) => toast.error(e.message),
  });

  const refreshPrices = trpc.asset.refreshPrices.useMutation({
    onSuccess: (data) => {
      invalidateHoldingsViews();
      setRefreshPriceStatus({ updated: data.updated, errors: data.errors });
      setTimeout(() => setRefreshPriceStatus(null), 5000);
    },
    onError: (e) => toast.error(e.message),
  });

  const refreshingAll = refreshAllNAV.isPending || refreshPrices.isPending;
  const handleRefreshAll = () => {
    refreshAllNAV.mutate();
    refreshPrices.mutate();
  };
  const refreshErrorCount =
    (refreshAllStatus?.errors.length ?? 0) + (refreshPriceStatus?.errors.length ?? 0);

  const { data: tickerResults } = trpc.asset.searchTicker.useQuery(
    { query: tickerSearchTerm },
    { enabled: tickerSearchTerm.length >= 2 },
  );

  const { data: schemeResults } = trpc.mf.search.useQuery(
    { query: schemeSearchTerm, limit: 8 },
    { enabled: schemeSearchTerm.length >= 2 },
  );

  const totalValue = holdings?.reduce((s, h) => s + Number(h.currentValue), 0) ?? 0;
  const totalSip = holdings?.reduce((s, h) => s + Number(h.monthlySip), 0) ?? 0;

  // Build chart data from projections
  const chartDataMap: Record<number, Record<string, number>> = {};
  projections?.projections.forEach(p => {
    if (!chartDataMap[p.year]) chartDataMap[p.year] = { year: p.year };
    chartDataMap[p.year][p.assetClass] = p.projectedValue;
  });
  const chartData = Object.values(chartDataMap).sort((a: any, b: any) => a.year - b.year);

  const hasHoldings = (holdings?.length ?? 0) > 0;

  return (
    <TooltipProvider delayDuration={300}>
      <div className="max-w-6xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#1a2744] flex items-center justify-center">
              <Landmark className="w-4 h-4 text-[#d4a843]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#0f1a2e]">Holdings</h1>
              <p className="text-muted-foreground text-sm">
                Review imported investments, project growth, and optimize with CAPM
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(refreshAllStatus || refreshPriceStatus) && (
              <span className="text-xs text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {[
                  refreshAllStatus && `${refreshAllStatus.updated} NAVs`,
                  refreshPriceStatus && `${refreshPriceStatus.updated} live prices`,
                ].filter(Boolean).join(" + ")} updated
                {refreshErrorCount > 0 && ` · ${refreshErrorCount} failed`}
              </span>
            )}
            {hasHoldings && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRefreshAll}
                    disabled={refreshingAll}
                    className="gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingAll ? "animate-spin" : ""}`} />
                    {refreshingAll ? "Refreshing..." : "Refresh Valuations"}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs max-w-xs">
                  Updates every linked holding: latest NAV from AMFI for mutual funds, live market price for stocks & ETFs (foreign prices converted to INR)
                </TooltipContent>
              </Tooltip>
            )}
            <Button variant="outline" size="sm" asChild className="gap-1.5">
              <Link to="/import">
                <Upload className="w-3.5 h-3.5" />
                Import
              </Link>
            </Button>
            {hasHoldings && (
              <Button variant="outline" size="sm" asChild className="gap-1.5">
                <Link to="/allocation">
                  <PieChart className="w-3.5 h-3.5" />
                  Align
                </Link>
              </Button>
            )}
            <Dialog
              open={dialogOpen}
              onOpenChange={(open) => {
                setDialogOpen(open);
                if (!open) resetForm();
              }}
            >
            <DialogTrigger asChild>
              <Button className="bg-[#1a2744] hover:bg-[#1a2744]/90" onClick={resetForm}>
                <Plus className="w-4 h-4 mr-1" /> Add Holding
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingId !== null ? "Edit Investment Holding" : "Add Investment Holding"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 pt-2">
                <div className="space-y-2">
                  <Label>Asset Class</Label>
                  <Select
                    value={form.assetClass}
                    onValueChange={(v) => setForm({ ...form, assetClass: v as typeof form.assetClass })}
                    disabled={editingId !== null}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(assetClassNames).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* MF Scheme Search — for all mutual-fund-eligible classes */}
                {form.assetClass !== "real_estate" && (
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Search className="w-3 h-3" />
                      Search Mutual Fund Scheme <span className="text-muted-foreground font-normal">(optional — for auto NAV)</span>
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        placeholder="e.g., Mirae Asset Large Cap"
                        value={schemeSearch}
                        onChange={(e) => setSchemeSearch(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") setSchemeSearchTerm(schemeSearch); }}
                      />
                      <Button type="button" variant="outline" size="sm" onClick={() => setSchemeSearchTerm(schemeSearch)}>
                        <Search className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                    {schemeResults && schemeResults.length > 0 && !form.schemeCode && (
                      <div className="border rounded-lg overflow-hidden divide-y max-h-48 overflow-y-auto">
                        {schemeResults.map((s) => (
                          <button
                            key={s.schemeCode}
                            type="button"
                            onClick={() => {
                              setForm({
                                ...form,
                                instrument: form.instrument || s.schemeName,
                                schemeCode: s.schemeCode,
                              });
                              setSchemeSearch(s.schemeName);
                              setSchemeSearchTerm("");
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-muted/50 transition-colors"
                          >
                            <p className="font-medium text-[#0f1a2e] truncate">{s.schemeName}</p>
                            <p className="text-muted-foreground">NAV: ₹{s.nav} · {s.date} · Code: {s.schemeCode}</p>
                          </button>
                        ))}
                      </div>
                    )}
                    {form.schemeCode && (
                      <div className="flex items-center gap-2 px-2 py-1.5 bg-emerald-50 rounded-lg text-xs text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Linked to scheme <strong>{form.schemeCode}</strong> — NAV will auto-refresh</span>
                        <button type="button" onClick={() => { setForm({ ...form, schemeCode: "", units: "" }); setSchemeSearch(""); }} className="ml-auto text-emerald-600 hover:text-emerald-800 underline">Remove</button>
                      </div>
                    )}
                  </div>
                )}

                {/* Stock/ETF Ticker Search — for exchange-traded classes */}
                {(form.assetClass === "equity" || form.assetClass === "international" || form.assetClass === "gold") && (
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Search className="w-3 h-3" />
                      Search Stock / ETF Ticker <span className="text-muted-foreground font-normal">(optional — for live price)</span>
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        placeholder="e.g., Reliance, AAPL, Gold BeES"
                        value={tickerSearch}
                        onChange={(e) => setTickerSearch(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") setTickerSearchTerm(tickerSearch); }}
                      />
                      <Button type="button" variant="outline" size="sm" onClick={() => setTickerSearchTerm(tickerSearch)}>
                        <Search className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                    {tickerResults && tickerResults.length > 0 && !form.ticker && (
                      <div className="border rounded-lg overflow-hidden divide-y max-h-48 overflow-y-auto">
                        {tickerResults.map((t) => (
                          <button
                            key={t.symbol}
                            type="button"
                            onClick={() => {
                              setForm({
                                ...form,
                                instrument: form.instrument || t.name,
                                ticker: t.symbol,
                              });
                              setTickerSearch(t.name);
                              setTickerSearchTerm("");
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-muted/50 transition-colors"
                          >
                            <p className="font-medium text-[#0f1a2e] truncate">{t.name}</p>
                            <p className="text-muted-foreground">{t.symbol} · {t.exchange} · {t.quoteType}</p>
                          </button>
                        ))}
                      </div>
                    )}
                    {form.ticker && (
                      <div className="flex items-center gap-2 px-2 py-1.5 bg-emerald-50 rounded-lg text-xs text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Linked to ticker <strong>{form.ticker}</strong> — value will track the live market price</span>
                        <button type="button" onClick={() => { setForm({ ...form, ticker: "", units: form.schemeCode ? form.units : "" }); setTickerSearch(""); }} className="ml-auto text-emerald-600 hover:text-emerald-800 underline">Remove</button>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <Label>Instrument Name</Label>
                  <Input placeholder="e.g., Nifty 50 Index Fund" value={form.instrument} onChange={(e) => setForm({ ...form, instrument: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Current Value (₹)</Label>
                    <Input type="number" placeholder="1,00,000" value={form.currentValue} onChange={(e) => setForm({ ...form, currentValue: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Monthly SIP (₹)</Label>
                    <Input type="number" placeholder="10,000" value={form.monthlySip} onChange={(e) => setForm({ ...form, monthlySip: e.target.value })} />
                  </div>
                </div>

                {/* Units — shown when scheme code or ticker is linked */}
                {(form.schemeCode || form.ticker) && (
                  <div className="space-y-2">
                    <Label>Units / shares held</Label>
                    <Input
                      type="number"
                      step="0.0001"
                      placeholder="e.g., 523.456"
                      value={form.units}
                      onChange={(e) => setForm({ ...form, units: e.target.value })}
                    />
                    <p className="text-xs text-muted-foreground">
                      {form.ticker
                        ? "Number of shares/units you hold. Current Value will be auto-calculated as Units × Live Price on refresh."
                        : "From your CAS statement. Current Value will be auto-calculated as Units × Latest NAV on refresh."}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Expected Return (%)</Label>
                    <Input type="number" placeholder="12" value={form.expectedReturn} onChange={(e) => setForm({ ...form, expectedReturn: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Tax Treatment</Label>
                    <Select
                      value={form.taxTreatment}
                      onValueChange={(v) => setForm({ ...form, taxTreatment: v as typeof form.taxTreatment })}
                      disabled={editingId !== null}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(taxTreatmentLabels).map(([k, v]) => (
                          <SelectItem key={k} value={k}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button
                  onClick={() => {
                    if (editingId !== null) {
                      updateHolding.mutate({
                        id: editingId,
                        instrument: form.instrument,
                        currentValue: Number(form.currentValue),
                        monthlySip: Number(form.monthlySip) || 0,
                        expectedReturn: Number(form.expectedReturn),
                        schemeCode: form.schemeCode || null,
                        units: form.units ? Number(form.units) : null,
                        ticker: form.ticker || null,
                      });
                    } else {
                      createHolding.mutate({
                        assetClass: form.assetClass,
                        instrument: form.instrument,
                        currentValue: Number(form.currentValue),
                        monthlySip: Number(form.monthlySip) || 0,
                        expectedReturn: Number(form.expectedReturn),
                        taxTreatment: form.taxTreatment,
                        schemeCode: form.schemeCode || undefined,
                        units: form.units ? Number(form.units) : undefined,
                        ticker: form.ticker || undefined,
                      });
                    }
                  }}
                  disabled={createHolding.isPending || updateHolding.isPending || !form.instrument || !form.currentValue}
                  className="w-full bg-[#1a2744]"
                >
                  {editingId !== null
                    ? updateHolding.isPending ? "Saving..." : "Save Changes"
                    : createHolding.isPending ? "Adding..." : "Add Holding"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          </div>
        </motion.div>

        <PortfolioJourney active="holdings" hasHoldings={hasHoldings} />

        {hasHoldings && gapReport && (
          <PortfolioGapsCard
            ready={gapReport.ready}
            reason={gapReport.reason}
            actions={gapReport.actions}
            totalAbsDiffPct={gapReport.comparison?.totalAbsDiffPct}
            variant="compact"
          />
        )}

        {/* Summary Stats */}
        <div className="grid sm:grid-cols-3 gap-4">
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Holdings</p>
            <p className="text-2xl font-bold text-[#0f1a2e]">{formatCurrency(totalValue)}</p>
            <p className="text-xs text-muted-foreground">{holdings?.length ?? 0} instruments</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Monthly SIP</p>
            <p className="text-2xl font-bold text-[#0f1a2e]">{formatCurrency(totalSip)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Optimal Portfolio Return</p>
            <p className="text-2xl font-bold text-[#d4a843]">{projections?.optimalPortfolio.expectedReturn ?? 0}%</p>
            <p className="text-xs text-muted-foreground">Risk: {projections?.optimalPortfolio.volatility ?? 0}%</p>
          </CardContent></Card>
        </div>

        <Tabs defaultValue="holdings">
          <TabsList>
            <TabsTrigger value="holdings">Holdings</TabsTrigger>
            <TabsTrigger value="projections">Projections</TabsTrigger>
            <TabsTrigger value="frontier">Efficient Frontier</TabsTrigger>
            <TabsTrigger value="optimal">Optimal Allocation</TabsTrigger>
          </TabsList>

          <TabsContent value="holdings" className="space-y-4 mt-4">
            {!holdings || holdings.length === 0 ? (
              <Card className="border-dashed border-2 border-[#d4a843]/30">
                <CardContent className="p-8 text-center space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-[#d4a843]/10 flex items-center justify-center mx-auto">
                    <Upload className="w-6 h-6 text-[#d4a843]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#0f1a2e]">Put your money in</h3>
                    <p className="text-muted-foreground text-sm mt-1 max-w-md mx-auto">
                      Import a CAS or broker CSV to fill Holdings in one step — or add a single instrument manually.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                      <Link to="/import">
                        Import portfolio
                        <ArrowRight className="w-4 h-4 ml-1.5" />
                      </Link>
                    </Button>
                    <Button variant="outline" onClick={() => setDialogOpen(true)}>
                      <Plus className="w-4 h-4 mr-1" />
                      Add manually
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {holdings.map((h) => (
                  <Card key={h.id} className="hover:shadow-md transition-all">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: assetClassColors[h.assetClass] }} />
                          <span className="text-xs font-medium text-muted-foreground">{assetClassNames[h.assetClass]}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {h.schemeCode && h.units && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  disabled={refreshNAV.isPending}
                                  onClick={() => refreshNAV.mutate({ id: h.id })}
                                >
                                  <RefreshCw className={`w-3 h-3 text-[#d4a843] ${refreshNAV.isPending ? "animate-spin" : ""}`} />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="text-xs">
                                Refresh NAV from AMFI
                              </TooltipContent>
                            </Tooltip>
                          )}
                          {h.ticker && h.units && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  disabled={refreshPrice.isPending}
                                  onClick={() => refreshPrice.mutate({ id: h.id })}
                                >
                                  <RefreshCw className={`w-3 h-3 text-blue-500 ${refreshPrice.isPending ? "animate-spin" : ""}`} />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="text-xs">
                                Refresh live market price ({h.ticker})
                              </TooltipContent>
                            </Tooltip>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            aria-label={`Edit ${h.instrument}`}
                            onClick={() => {
                              setEditingId(h.id);
                              setSchemeSearch(h.schemeCode ? h.instrument : "");
                              setSchemeSearchTerm("");
                              setTickerSearch(h.ticker ?? "");
                              setTickerSearchTerm("");
                              setForm({
                                assetClass: h.assetClass as typeof form.assetClass,
                                instrument: h.instrument,
                                currentValue: String(Number(h.currentValue)),
                                monthlySip: String(Number(h.monthlySip ?? 0)),
                                expectedReturn: String(Number(h.expectedReturn ?? 12)),
                                taxTreatment: (h.taxTreatment ?? "equity_ltcg") as typeof form.taxTreatment,
                                schemeCode: h.schemeCode ?? "",
                                units: h.units ? String(Number(h.units)) : "",
                                ticker: h.ticker ?? "",
                              });
                              setDialogOpen(true);
                            }}
                          >
                            <Pencil className="w-3 h-3 text-muted-foreground" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            aria-label={`Delete ${h.instrument}`}
                            onClick={() => setDeletingId(h.id)}
                          >
                            <Trash2 className="w-3 h-3 text-red-400" />
                          </Button>
                        </div>
                      </div>
                      <p className="font-semibold text-sm mb-1">{h.instrument}</p>
                      <p className="text-lg font-bold text-[#0f1a2e]">{formatCurrency(h.currentValue)}</p>
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-muted-foreground">
                        {Number(h.monthlySip) > 0 && <span>SIP: {formatCurrency(h.monthlySip)}/mo</span>}
                        <span className="text-emerald-600">{h.expectedReturn}% return</span>
                      </div>
                      {h.schemeCode && (
                        <div className="mt-2 pt-2 border-t border-border/40 flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">
                            {h.units ? `${Number(h.units).toLocaleString("en-IN", { maximumFractionDigits: 3 })} units` : ""}
                            {h.schemeCode && <span className="ml-1 text-[#d4a843]">· #{h.schemeCode}</span>}
                          </span>
                          {h.navDate && <span className="text-muted-foreground/70">NAV: {h.navDate}</span>}
                        </div>
                      )}
                      {h.ticker && (
                        <div className="mt-2 pt-2 border-t border-border/40 flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">
                            {h.units ? `${Number(h.units).toLocaleString("en-IN", { maximumFractionDigits: 3 })} × ` : ""}
                            <span className="text-blue-600 font-medium">{h.ticker}</span>
                            {h.lastPrice && (
                              <span className="ml-1">
                                @ {h.priceCurrency && h.priceCurrency !== "INR" ? `${h.priceCurrency} ` : "₹"}
                                {Number(h.lastPrice).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                              </span>
                            )}
                          </span>
                          {h.priceDate && <span className="text-muted-foreground/70">as of {h.priceDate}</span>}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="projections" className="mt-4">
            {chartData.length > 0 ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#d4a843]" />
                    Asset Class Projections
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData.slice(0, 20)}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={(v) => formatCompact(v)} />
                        <ReTooltip content={<CustomTooltip />} />
                        <Legend />
                        {projections?.assetClasses.map((ac) => (
                          <Area key={ac.class} type="monotone" dataKey={ac.class} name={ac.name}
                            stroke={assetClassColors[ac.class]} fill={assetClassColors[ac.class]} fillOpacity={0.1} strokeWidth={2} />
                        ))}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="border-dashed">
                <CardContent className="p-8 text-center space-y-3">
                  <p className="font-medium text-[#0f1a2e]">Projections need your Profile &amp; Holdings</p>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Complete your Personal and Financial Profile so we know your age and planning horizon, then add at least one holding.
                  </p>
                  <div className="flex justify-center gap-2">
                    <Button variant="outline" size="sm" asChild><Link to="/profile-setup">Profile Setup</Link></Button>
                    <Button variant="outline" size="sm" asChild><Link to="/financial-profile">Financial Profile</Link></Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="frontier" className="mt-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#d4a843]" />
                  Efficient Frontier (Risk vs Return)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="volatility" name="Volatility (%)" stroke="#94a3b8" fontSize={12} label={{ value: "Risk (Volatility %)", position: "insideBottom", offset: -5, fontSize: 12 }} />
                      <YAxis dataKey="return" name="Return (%)" stroke="#94a3b8" fontSize={12} label={{ value: "Expected Return %", angle: -90, position: "insideLeft", fontSize: 12 }} />
                      <ReTooltip formatter={(value: any, name: any) => [`${value}%`, name]} />
                      <Scatter data={frontier ?? []} fill="#d4a843">
                        {(frontier ?? []).map((entry: any, index: number) => (
                          <Cell key={index} fill={entry.risk === "high" ? "#ef4444" : entry.risk === "medium" ? "#d4a843" : "#10b981"} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex items-center justify-center gap-4 mt-3 text-xs">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Low Risk</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#d4a843]" /> Medium Risk</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> High Risk</span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="optimal" className="mt-4">
            {projections ? (
              <div className="grid lg:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Target className="w-4 h-4 text-[#d4a843]" />
                      Optimal Portfolio
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-muted/50 rounded-lg"><p className="text-xs text-muted-foreground">Expected Return</p><p className="text-lg font-bold text-emerald-600">{projections.optimalPortfolio.expectedReturn}%</p></div>
                      <div className="p-3 bg-muted/50 rounded-lg"><p className="text-xs text-muted-foreground">Volatility</p><p className="text-lg font-bold text-[#d4a843]">{projections.optimalPortfolio.volatility}%</p></div>
                      <div className="p-3 bg-muted/50 rounded-lg"><p className="text-xs text-muted-foreground">Sharpe Ratio</p><p className="text-lg font-bold text-blue-600">{projections.optimalPortfolio.sharpeRatio}</p></div>
                      <div className="p-3 bg-muted/50 rounded-lg"><p className="text-xs text-muted-foreground">Risk Profile</p><p className="text-lg font-bold capitalize text-purple-600">{projections.optimalPortfolio.riskTolerance}</p></div>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Recommended Weights</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {projections.assetClasses.map((ac) => {
                        const optimal = projections.optimalPortfolio.weights[ac.class] ?? 0;
                        return (
                          <div key={ac.class} className="flex items-center gap-3">
                            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: assetClassColors[ac.class] }} />
                            <span className="text-sm flex-1">{ac.name}</span>
                            <div className="w-32 h-2 bg-muted rounded-full overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${optimal}%`, backgroundColor: assetClassColors[ac.class] }} />
                            </div>
                            <span className="text-sm font-semibold w-10 text-right">{optimal}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card className="border-dashed">
                <CardContent className="p-8 text-center space-y-3">
                  <p className="font-medium text-[#0f1a2e]">Complete your Profile to view Optimal Allocation</p>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Your age and financial baseline determine your risk capacity and recommended portfolio weights.
                  </p>
                  <div className="flex justify-center gap-2">
                    <Button variant="outline" size="sm" asChild><Link to="/profile-setup">Profile Setup</Link></Button>
                    <Button variant="outline" size="sm" asChild><Link to="/financial-profile">Financial Profile</Link></Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>

        <AlertDialog open={deletingId !== null} onOpenChange={(open) => { if (!open) setDeletingId(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete holding?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently remove this holding from your portfolio.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-600 hover:bg-red-700"
                onClick={() => {
                  if (deletingId !== null) deleteHolding.mutate({ id: deletingId });
                }}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
  );
}
