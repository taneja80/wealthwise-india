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
  Globe,
  ShieldAlert,
  Building2,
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
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
  COUNTRIES,
  SUPPORTED_CURRENCIES,
  resolveAssetClassLabel,
  type CoreAssetClass,
} from "@contracts/constants";
import { useDisplayCurrency } from "@/providers/currency";
import { AssetClassSelect } from "@/components/AssetClassSelect";

const assetClassColors: Record<string, string> = {
  equity: "#1a2744",
  debt: "#d4a843",
  gold: "#f59e0b",
  real_estate: "#10b981",
  liquid: "#3b82f6",
  international: "#8b5cf6",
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

const CustomTooltip = ({
  active,
  payload,
  label,
  formatVal,
}: {
  active?: boolean;
  payload?: Array<{ color?: string; name?: string; value?: number }>;
  label?: string | number;
  formatVal: (v: number) => string;
}) => {
  if (!active || !payload) return null;
  return (
    <div className="bg-white p-3 rounded-lg shadow-lg border border-border/50 text-sm">
      <p className="font-medium mb-1">Year {label}</p>
      {payload.map((entry, i) => (
        <p key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium">{formatVal(Number(entry.value ?? 0))}</span>
        </p>
      ))}
    </div>
  );
};

export default function AssetPage() {
  useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const {
    currency: displayCurrency,
    format,
    formatCompact: formatDispCompact,
    formatNative,
    convert,
  } = useDisplayCurrency();
  const { data: holdings } = trpc.asset.listHoldings.useQuery();
  const { data: analytics } = trpc.asset.portfolioAnalytics.useQuery();
  const { data: projections } = trpc.asset.projectByAssetClass.useQuery();
  const { data: frontier } = trpc.asset.getEfficientFrontier.useQuery();
  const { data: gapReport } = trpc.allocation.compareToHoldings.useQuery();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [refreshAllStatus, setRefreshAllStatus] = useState<null | { updated: number; errors: string[] }>(null);
  const [refreshPriceStatus, setRefreshPriceStatus] = useState<null | { updated: number; errors: string[] }>(null);
  const [refreshFxStatus, setRefreshFxStatus] = useState<null | { updated: number; errors: string[] }>(null);
  const [schemeSearch, setSchemeSearch] = useState("");
  const [schemeSearchTerm, setSchemeSearchTerm] = useState("");
  const [tickerSearch, setTickerSearch] = useState("");
  const [tickerSearchTerm, setTickerSearchTerm] = useState("");
  const [form, setForm] = useState<{
    assetClass: CoreAssetClass;
    assetClassLabel: string;
    instrument: string;
    currentValue: string;
    investedAmount: string;
    monthlySip: string;
    expectedReturn: string;
    taxTreatment: "equity_ltcg" | "debt_interest" | "debt_ltcg" | "gold_ltcg" | "real_estate_ltcg" | "tax_free" | "epf_tax_deferred";
    schemeCode: string;
    units: string;
    ticker: string;
    currency: string;
    platform: string;
    country: string;
    accountType: "resident" | "nre" | "nro" | "offshore" | "pension";
    terPercent: string;
  }>({
    assetClass: "equity",
    assetClassLabel: resolveAssetClassLabel("equity"),
    instrument: "",
    currentValue: "",
    investedAmount: "",
    monthlySip: "",
    expectedReturn: "12",
    taxTreatment: "equity_ltcg",
    schemeCode: "",
    units: "",
    ticker: "",
    currency: "INR",
    platform: "",
    country: "IN",
    accountType: "resident",
    terPercent: "",
  });

  const resetForm = () => {
    setEditingId(null);
    setSchemeSearch("");
    setSchemeSearchTerm("");
    setTickerSearch("");
    setTickerSearchTerm("");
    setForm({
      assetClass: "equity",
      assetClassLabel: resolveAssetClassLabel("equity"),
      instrument: "",
      currentValue: "",
      investedAmount: "",
      monthlySip: "",
      expectedReturn: "12",
      taxTreatment: "equity_ltcg",
      schemeCode: "",
      units: "",
      ticker: "",
      currency: "INR",
      platform: "",
      country: "IN",
      accountType: "resident",
      terPercent: "",
    });
  };

  const invalidateHoldingsViews = () => {
    utils.asset.listHoldings.invalidate();
    utils.asset.portfolioAnalytics.invalidate();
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

  const refreshHoldingsFx = trpc.asset.refreshHoldingsFx.useMutation({
    onSuccess: (data) => {
      invalidateHoldingsViews();
      setRefreshFxStatus({ updated: data.updated, errors: data.errors });
      setTimeout(() => setRefreshFxStatus(null), 5000);
    },
    onError: (e) => toast.error(e.message),
  });

  const refreshingAll =
    refreshAllNAV.isPending || refreshPrices.isPending || refreshHoldingsFx.isPending;
  const handleRefreshAll = () => {
    refreshAllNAV.mutate();
    refreshPrices.mutate();
    refreshHoldingsFx.mutate();
  };
  const refreshErrorCount =
    (refreshAllStatus?.errors.length ?? 0) +
    (refreshPriceStatus?.errors.length ?? 0) +
    (refreshFxStatus?.errors.length ?? 0);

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
            {(refreshAllStatus || refreshPriceStatus || refreshFxStatus) && (
              <span className="text-xs text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {[
                  refreshAllStatus && `${refreshAllStatus.updated} NAVs`,
                  refreshPriceStatus && `${refreshPriceStatus.updated} live prices`,
                  refreshFxStatus && `${refreshFxStatus.updated} FX`,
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
                  Updates every linked holding: latest NAV from AMFI for mutual funds, live market price for stocks &amp; ETFs, and FX rates for non-INR holdings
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
                  <AssetClassSelect
                    key={editingId ?? "new"}
                    assetClass={form.assetClass}
                    assetClassLabel={form.assetClassLabel}
                    onChange={(next) => {
                      setForm((prev) => ({
                        ...prev,
                        assetClass: next.assetClass,
                        assetClassLabel: next.assetClassLabel,
                        ...(editingId === null && next.defaultReturn !== undefined
                          ? { expectedReturn: String(next.defaultReturn) }
                          : {}),
                        ...(editingId === null && next.defaultTax !== undefined
                          ? { taxTreatment: next.defaultTax }
                          : {}),
                      }));
                    }}
                  />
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
                  <Input placeholder="e.g., Nifty 50 Index Fund or SPDR MSCI World (SWRD)" value={form.instrument} onChange={(e) => setForm({ ...form, instrument: e.target.value })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Currency</Label>
                    <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <SelectItem key={c.code} value={c.code}>{c.code}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Country</Label>
                    <Select value={form.country} onValueChange={(v) => setForm({ ...form, country: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {COUNTRIES.map((c) => (
                          <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Account Wrapper</Label>
                    <Select
                      value={form.accountType}
                      onValueChange={(v) => setForm({ ...form, accountType: v as typeof form.accountType })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {ACCOUNT_TYPES.map((a) => (
                          <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Current Value ({form.currency})</Label>
                    <Input type="number" placeholder="1,00,000" value={form.currentValue} onChange={(e) => setForm({ ...form, currentValue: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Invested / Cost Basis ({form.currency})</Label>
                    <Input type="number" placeholder="Optional" value={form.investedAmount} onChange={(e) => setForm({ ...form, investedAmount: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Platform / Broker</Label>
                    <Input placeholder="e.g., IBKR, MFCentral, Endowus" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Monthly SIP ({form.currency})</Label>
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

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-2">
                    <Label className="text-xs">Expected Return (%)</Label>
                    <Input type="number" placeholder="12" value={form.expectedReturn} onChange={(e) => setForm({ ...form, expectedReturn: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">TER / Fee (% p.a.)</Label>
                    <Input type="number" step="0.01" placeholder="0.15" value={form.terPercent} onChange={(e) => setForm({ ...form, terPercent: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">Tax Treatment</Label>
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
                    const nativeVal = Number(form.currentValue);
                    const nativeInv = form.investedAmount !== "" ? Number(form.investedAmount) : null;
                    const nativeSipVal = form.monthlySip !== "" ? Number(form.monthlySip) : 0;
                    const terVal = form.terPercent !== "" ? Number(form.terPercent) : null;
                    const labelVal = form.assetClassLabel.trim() || resolveAssetClassLabel(form.assetClass);
                    if (editingId !== null) {
                      updateHolding.mutate({
                        id: editingId,
                        assetClass: form.assetClass,
                        assetClassLabel: labelVal,
                        instrument: form.instrument,
                        currency: form.currency,
                        nativeCurrentValue: nativeVal,
                        nativeInvestedAmount: nativeInv,
                        nativeMonthlySip: nativeSipVal,
                        expectedReturn: Number(form.expectedReturn),
                        schemeCode: form.schemeCode || null,
                        units: form.units ? Number(form.units) : null,
                        ticker: form.ticker || null,
                        platform: form.platform || null,
                        country: form.country,
                        accountType: form.accountType,
                        terPercent: terVal,
                      });
                    } else {
                      createHolding.mutate({
                        assetClass: form.assetClass,
                        assetClassLabel: labelVal,
                        instrument: form.instrument,
                        currency: form.currency,
                        nativeCurrentValue: nativeVal,
                        nativeInvestedAmount: nativeInv,
                        nativeMonthlySip: nativeSipVal,
                        monthlySip: 0,
                        expectedReturn: Number(form.expectedReturn),
                        taxTreatment: form.taxTreatment,
                        schemeCode: form.schemeCode || undefined,
                        units: form.units ? Number(form.units) : undefined,
                        ticker: form.ticker || undefined,
                        platform: form.platform || null,
                        country: form.country,
                        accountType: form.accountType,
                        terPercent: terVal,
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
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Holdings ({displayCurrency})</p>
            <p className="text-2xl font-bold text-[#0f1a2e]">{format(totalValue)}</p>
            <p className="text-xs text-muted-foreground">{holdings?.length ?? 0} instruments</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Unrealized P&amp;L</p>
            {analytics && analytics.summary.totalInvestedInr > 0 ? (
              <>
                <p className={`text-2xl font-bold ${analytics.summary.unrealizedGainInr >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                  {analytics.summary.unrealizedGainInr >= 0 ? "+" : ""}
                  {format(analytics.summary.unrealizedGainInr)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {analytics.summary.unrealizedGainPct >= 0 ? "+" : ""}
                  {analytics.summary.unrealizedGainPct}% · {analytics.summary.costBasisCoveragePct}% tracked
                </p>
              </>
            ) : (
              <>
                <p className="text-2xl font-bold text-muted-foreground">—</p>
                <p className="text-xs text-muted-foreground">Add cost basis on holdings to track P&amp;L</p>
              </>
            )}
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Monthly SIP</p>
            <p className="text-2xl font-bold text-[#0f1a2e]">{format(totalSip)}</p>
            <p className="text-xs text-muted-foreground">Optimal return: {projections?.optimalPortfolio.expectedReturn ?? 0}%</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Weighted TER &amp; 10Y Fee Drag</p>
            {analytics?.fees.weightedTerPct != null ? (
              <>
                <p className={`text-2xl font-bold ${analytics.fees.weightedTerPct >= 1 ? "text-amber-600" : "text-[#0f1a2e]"}`}>
                  {analytics.fees.weightedTerPct}% p.a.
                </p>
                <p className="text-xs text-muted-foreground">
                  ~{formatDispCompact(analytics.fees.tenYearFeeDragInr)} 10y drag vs {analytics.fees.benchmarkTerPct}%
                </p>
              </>
            ) : (
              <>
                <p className="text-2xl font-bold text-muted-foreground">—</p>
                <p className="text-xs text-muted-foreground">Add TER % on holdings to measure fees</p>
              </>
            )}
          </CardContent></Card>
        </div>

        <Tabs defaultValue="holdings">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="holdings">Holdings</TabsTrigger>
            <TabsTrigger value="exposure">Exposure &amp; Fees</TabsTrigger>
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
                          <span className="text-xs font-medium text-muted-foreground">
                            {resolveAssetClassLabel(h.assetClass, h.assetClassLabel)}
                          </span>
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
                              const hCurrency = (h.currency ?? "INR").toUpperCase();
                              const nativeVal = h.nativeCurrentValue ?? h.currentValue;
                              const nativeInv = h.nativeInvestedAmount ?? h.investedAmount;
                              const rawSip = Number(h.monthlySip ?? 0);
                              const nativeSip =
                                h.nativeMonthlySip != null
                                  ? Number(h.nativeMonthlySip)
                                  : hCurrency !== "INR" && rawSip > 0
                                    ? Math.round(convert(rawSip, "INR", hCurrency) * 100) / 100
                                    : rawSip;
                              setForm({
                                assetClass: h.assetClass as CoreAssetClass,
                                assetClassLabel: resolveAssetClassLabel(h.assetClass, h.assetClassLabel),
                                instrument: h.instrument,
                                currentValue: String(Number(nativeVal)),
                                investedAmount: nativeInv != null ? String(Number(nativeInv)) : "",
                                monthlySip: String(nativeSip),
                                expectedReturn: String(Number(h.expectedReturn ?? 12)),
                                taxTreatment: (h.taxTreatment ?? "equity_ltcg") as typeof form.taxTreatment,
                                schemeCode: h.schemeCode ?? "",
                                units: h.units ? String(Number(h.units)) : "",
                                ticker: h.ticker ?? "",
                                currency: hCurrency,
                                platform: h.platform ?? "",
                                country: (h.country ?? "IN").toUpperCase(),
                                accountType: (h.accountType ?? "resident") as typeof form.accountType,
                                terPercent: h.terPercent != null ? String(Number(h.terPercent)) : "",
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
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <p className="text-lg font-bold text-[#0f1a2e]">{format(h.currentValue)}</p>
                        {(h.currency ?? "INR").toUpperCase() !== displayCurrency && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                            {formatNative(h.nativeCurrentValue ?? h.currentValue, h.currency ?? "INR")}
                          </span>
                        )}
                      </div>
                      {h.investedAmount != null && Number(h.investedAmount) > 0 && (() => {
                        const inv = Number(h.investedAmount);
                        const cur = Number(h.currentValue);
                        const gain = cur - inv;
                        const gainPct = Math.round((gain / inv) * 1000) / 10;
                        return (
                          <p className={`text-xs font-medium mt-1 ${gain >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                            P&amp;L: {gain >= 0 ? "+" : ""}{format(gain)} ({gainPct >= 0 ? "+" : ""}{gainPct}%)
                          </p>
                        );
                      })()}
                      <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-muted-foreground">
                        {Number(h.monthlySip) > 0 && (
                          <span>
                            SIP: {format(h.monthlySip)}/mo
                            {(h.currency ?? "INR").toUpperCase() !== displayCurrency && h.nativeMonthlySip != null && (
                              <span className="ml-1 text-[10px] text-muted-foreground/80">
                                ({formatNative(h.nativeMonthlySip, h.currency ?? "INR")})
                              </span>
                            )}
                          </span>
                        )}
                        <span className="text-emerald-600">{h.expectedReturn}% return</span>
                        {h.platform && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{h.platform}</span>
                        )}
                        {h.accountType && h.accountType !== "resident" && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 uppercase">{h.accountType}</span>
                        )}
                        {h.terPercent != null && (
                          <span className={`px-1.5 py-0.5 rounded ${Number(h.terPercent) >= 1 ? "bg-amber-50 text-amber-700 font-medium" : "bg-muted text-muted-foreground"}`}>
                            TER {Number(h.terPercent).toFixed(2)}%
                          </span>
                        )}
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

          <TabsContent value="exposure" className="mt-4 space-y-4">
            {!analytics || analytics.summary.totalValueInr === 0 ? (
              <Card className="border-dashed">
                <CardContent className="p-8 text-center space-y-2">
                  <p className="font-medium text-[#0f1a2e]">No holdings yet to analyze</p>
                  <p className="text-sm text-muted-foreground">
                    Add holdings with currency, platform, country, cost basis, and TER to see global exposure and fee drag.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Globe className="w-4 h-4 text-[#d4a843]" />
                        Currency Exposure ({analytics.foreignCurrencyPct}% foreign)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {analytics.byCurrency.map((item) => (
                        <div key={item.currency} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#0f1a2e]">
                              {item.currency} ({item.count})
                            </span>
                            <span className="text-muted-foreground">
                              {formatDispCompact(item.valueInr)} · {item.pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-[#1a2744]" style={{ width: `${Math.min(100, item.pct)}%` }} />
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#d4a843]" />
                        Jurisdiction &amp; Repatriability
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2.5 rounded-lg bg-emerald-50">
                          <p className="text-[11px] text-emerald-700">Repatriable (NRE/Offshore)</p>
                          <p className="text-sm font-bold text-emerald-800">{analytics.repatriability.repatriablePct}%</p>
                          <p className="text-[11px] text-emerald-700">{formatDispCompact(analytics.repatriability.repatriableInr)}</p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-blue-50">
                          <p className="text-[11px] text-blue-700">India Domestic</p>
                          <p className="text-sm font-bold text-blue-800">{analytics.repatriability.indiaDomesticPct}%</p>
                          <p className="text-[11px] text-blue-700">{formatDispCompact(analytics.repatriability.indiaDomesticInr)}</p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-amber-50">
                          <p className="text-[11px] text-amber-700">Locked Pension</p>
                          <p className="text-sm font-bold text-amber-800">{analytics.repatriability.lockedPensionPct}%</p>
                          <p className="text-[11px] text-amber-700">{formatDispCompact(analytics.repatriability.lockedPensionInr)}</p>
                        </div>
                      </div>
                      <div className="space-y-2 pt-1 border-t">
                        {analytics.byCountry.map((c) => (
                          <div key={c.country} className="flex items-center justify-between text-xs">
                            <span className="font-medium">{c.label} ({c.count})</span>
                            <span className="text-muted-foreground">{formatDispCompact(c.valueInr)} · {c.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Platforms &amp; Wrappers</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {analytics.byPlatform.map((p) => (
                        <div key={p.platform} className="flex items-center justify-between text-sm py-1.5 border-b last:border-0">
                          <div>
                            <p className="font-medium text-[#0f1a2e]">{p.platform}</p>
                            <p className="text-xs text-muted-foreground">
                              {p.count} holding{p.count === 1 ? "" : "s"}
                              {p.weightedTerPct != null ? ` · Avg TER ${p.weightedTerPct}%` : ""}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold">{format(p.valueInr)}</p>
                            <p className="text-xs text-muted-foreground">{p.pct}%</p>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-600" />
                        Fee Drag &amp; High-TER Alerts
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {analytics.fees.weightedTerPct != null ? (
                        <>
                          <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-muted/50 text-center">
                            <div>
                              <p className="text-[11px] text-muted-foreground">Weighted TER</p>
                              <p className="text-base font-bold">{analytics.fees.weightedTerPct}%</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-muted-foreground">Annual Fee</p>
                              <p className="text-base font-bold">{format(analytics.fees.annualFeeInr)}</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-muted-foreground">10Y Drag vs 0.15%</p>
                              <p className="text-base font-bold text-amber-600">{formatDispCompact(analytics.fees.tenYearFeeDragInr)}</p>
                            </div>
                          </div>
                          {analytics.fees.highFeeHoldings.length > 0 ? (
                            <div className="space-y-2">
                              <p className="text-xs font-medium text-amber-700">
                                Holdings with TER &ge; 1.0% (consider low-cost Direct / UCITS index ETFs):
                              </p>
                              {analytics.fees.highFeeHoldings.map((hf) => (
                                <div key={hf.id} className="flex items-center justify-between text-xs p-2 rounded bg-amber-50/70 border border-amber-200">
                                  <div className="min-w-0 pr-2">
                                    <p className="font-medium text-[#0f1a2e] truncate">{hf.instrument}</p>
                                    {hf.platform && <p className="text-muted-foreground">{hf.platform}</p>}
                                  </div>
                                  <div className="text-right shrink-0">
                                    <p className="font-semibold text-amber-700">{hf.terPercent}% TER</p>
                                    <p className="text-muted-foreground">{format(hf.annualFeeInr)}/yr</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
                              No high-fee holdings (&ge; 1.0% TER) detected.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Add TER (%) to your holdings via Edit to measure annual fee drag and identify expensive retail funds.
                        </p>
                      )}
                      {ACCOUNT_TYPE_LABELS[analytics.byAccountType[0]?.accountType ?? "resident"] && (
                        <p className="text-[11px] text-muted-foreground">
                          Top wrapper: {analytics.byAccountType[0]?.label} ({analytics.byAccountType[0]?.pct}%)
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </>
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
                        <YAxis stroke="#94a3b8" fontSize={12} tickFormatter={(v) => formatDispCompact(v)} />
                        <ReTooltip content={<CustomTooltip formatVal={format} />} />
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
