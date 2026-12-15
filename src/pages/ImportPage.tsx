import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PortfolioJourney } from "@/components/PortfolioJourney";
import { motion } from "framer-motion";
import {
  Upload,
  FileText,
  CheckCircle2,
  Trash2,
  ArrowRight,
  Landmark,
} from "lucide-react";
import { formatCurrency, formatMoney } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

const ASSET_CLASS_VALUES = ["equity", "debt", "gold", "real_estate", "liquid", "international"] as const;
const TAX_TREATMENT_VALUES = [
  "equity_ltcg",
  "debt_interest",
  "debt_ltcg",
  "gold_ltcg",
  "real_estate_ltcg",
  "tax_free",
  "epf_tax_deferred",
] as const;

const assetClassNames: Record<string, string> = {
  equity: "Equity",
  debt: "Debt",
  gold: "Gold",
  real_estate: "Real Estate",
  liquid: "Liquid",
  international: "International",
};

const ASSET_CLASS_DEFAULTS: Record<AssetClass, { expectedReturn: number; taxTreatment: TaxTreatment; riskScore: number }> = {
  equity: { expectedReturn: 12, taxTreatment: "equity_ltcg", riskScore: 6 },
  debt: { expectedReturn: 7, taxTreatment: "debt_ltcg", riskScore: 3 },
  gold: { expectedReturn: 8, taxTreatment: "gold_ltcg", riskScore: 5 },
  real_estate: { expectedReturn: 10, taxTreatment: "real_estate_ltcg", riskScore: 5 },
  liquid: { expectedReturn: 4, taxTreatment: "debt_interest", riskScore: 1 },
  international: { expectedReturn: 11, taxTreatment: "debt_ltcg", riskScore: 7 },
};

type AssetClass = (typeof ASSET_CLASS_VALUES)[number];
type TaxTreatment = (typeof TAX_TREATMENT_VALUES)[number];

const isAssetClass = (value: string): value is AssetClass => ASSET_CLASS_VALUES.includes(value as AssetClass);
const isTaxTreatment = (value: string): value is TaxTreatment => TAX_TREATMENT_VALUES.includes(value as TaxTreatment);

const SAMPLE_CAS = `Scheme Name,Current Value,Monthly SIP
SBI Bluechip Fund - Growth,125000,5000
HDFC Mid-Cap Opportunities - Growth,85000,3000
ICICI Prudential Liquid Fund,50000,0
Axis Gold ETF,30000,1000
Motilal Oswal Nasdaq 100 FOF,45000,2000
HDFC Short Term Debt Fund,60000,0`;

const SAMPLE_IBKR = `Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Quantity,Mult,Cost Price,Cost Basis,Close Price,Value,Unrealized P/L
Open Positions,Data,Summary,Stocks,USD,VWRA,850,1,115.0,97750,145.5,123675,25925
Open Positions,Data,Summary,Stocks,USD,CSPX,120,1,460.0,55200,595.0,71400,16200
Open Positions,Data,Summary,Stocks,HKD,2800.HK,4000,1,19.5,78000,21.5,86000,8000`;

const SAMPLE_MFCENTRAL = `Scheme Name,Platform,Units,Invested Value,Current Value,Monthly SIP,TER
"Parag Parikh Flexi Cap Fund Direct Growth",Kuvera,1420.5,"8,50,000","12,40,000",25000,0.63%
"HDFC Mid-Cap Opportunities Direct Growth",MFCentral,2100,"4,20,000","6,15,000",15000,0.78%
"SBI Bluechip Fund Regular Growth",MFCentral,1800,"3,50,000","4,30,000",0,1.62%`;

type AccountType = "resident" | "nre" | "nro" | "offshore" | "pension";
const VALID_ACCOUNTS = new Set<AccountType>(["resident", "nre", "nro", "offshore", "pension"]);

type ParsedHolding = {
  instrument: string;
  currentValue: number;
  nativeCurrentValue?: number;
  investedAmount?: number;
  nativeInvestedAmount?: number;
  monthlySip: number;
  assetClass: string;
  taxTreatment: string;
  expectedReturn: number;
  riskScore: number;
  currency?: string;
  platform?: string;
  country?: string;
  accountType?: string;
  units?: number;
  ticker?: string;
  terPercent?: number;
  detectedFormat?: string;
};

export default function ImportPage() {
  useAuth({ redirectOnUnauthenticated: true });
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  const { data: existingHoldings } = trpc.asset.listHoldings.useQuery();
  const existingCount = existingHoldings?.length ?? 0;

  const [rawText, setRawText] = useState("");
  const [format, setFormat] = useState<"auto" | "ibkr" | "mfcentral" | "cas">("auto");
  const [preview, setPreview] = useState<ParsedHolding[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  const [step, setStep] = useState<"paste" | "preview" | "done">("paste");

  const parseMutation = trpc.import.parseCAS.useMutation({
    onSuccess: (data) => {
      if (data.length === 0) {
        toast.error("No holdings found. Check the format and try again.");
        return;
      }
      setPreview(data);
      setStep("preview");
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const importMutation = trpc.import.bulkImport.useMutation({
    onSuccess: (data) => {
      toast.success(`${data.imported} holdings imported to your portfolio.`);
      setImportedCount(data.imported);
      setStep("done");
      utils.asset.listHoldings.invalidate();
      utils.asset.portfolioAnalytics.invalidate();
      utils.asset.projectByAssetClass.invalidate();
      utils.asset.portfolioHealth.invalidate();
      utils.asset.getEfficientFrontier.invalidate();
      utils.allocation.compareToHoldings.invalidate();
      utils.goals.trackProgress.invalidate();
      utils.intelligence.overview.invalidate();
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const handleParse = () => {
    if (!rawText.trim()) return;
    parseMutation.mutate({ text: rawText, format });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
        toast.success(`Loaded ${file.name}`);
      }
    };
    reader.readAsText(file);
  };

  const handleImport = () => {
    importMutation.mutate({
      holdings: preview.map((h) => ({
        instrument: h.instrument,
        currentValue: h.currentValue,
        nativeCurrentValue: h.nativeCurrentValue,
        investedAmount: h.investedAmount,
        nativeInvestedAmount: h.nativeInvestedAmount,
        monthlySip: h.monthlySip,
        assetClass: isAssetClass(h.assetClass) ? h.assetClass : "equity",
        expectedReturn: h.expectedReturn,
        riskScore: h.riskScore,
        taxTreatment: isTaxTreatment(h.taxTreatment) ? h.taxTreatment : "equity_ltcg",
        currency: h.currency,
        platform: h.platform,
        country: h.country,
        accountType: VALID_ACCOUNTS.has(h.accountType as AccountType)
          ? (h.accountType as AccountType)
          : undefined,
        units: h.units,
        ticker: h.ticker,
        terPercent: h.terPercent,
      })),
      replaceExisting,
    });
  };

  const removeRow = (index: number) => {
    setPreview((prev) => prev.filter((_, i) => i !== index));
  };

  const updateRow = (index: number, field: string, value: string) => {
    setPreview((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        if (field === "assetClass" && isAssetClass(value)) {
          const defaults = ASSET_CLASS_DEFAULTS[value];
          return {
            ...row,
            assetClass: value,
            expectedReturn: defaults.expectedReturn,
            taxTreatment: defaults.taxTreatment,
            riskScore: defaults.riskScore,
          };
        }
        return { ...row, [field]: value };
      }),
    );
  };

  const resetImport = () => {
    setStep("paste");
    setRawText("");
    setPreview([]);
    setImportedCount(0);
    setReplaceExisting(false);
  };

  const totalValue = preview.reduce((sum, h) => sum + h.currentValue, 0);
  const totalSip = preview.reduce((sum, h) => sum + h.monthlySip, 0);
  const hasHoldings = existingCount > 0 || step === "done";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0f1a2e] flex items-center gap-2">
              <Upload className="w-6 h-6 text-[#d4a843]" />
              Import Portfolio
            </h1>
            <p className="text-muted-foreground mt-1">
              Paste your CAS or broker CSV — then review everything in Holdings
            </p>
          </div>
          {existingCount > 0 && step !== "done" && (
            <Button variant="outline" asChild className="shrink-0">
              <Link to="/assets">
                <Landmark className="w-4 h-4 mr-1.5" />
                View {existingCount} holding{existingCount === 1 ? "" : "s"}
              </Link>
            </Button>
          )}
        </div>
      </motion.div>

      <PortfolioJourney active="import" hasHoldings={hasHoldings} />

      {step === "paste" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Paste Holdings Data
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg bg-muted/50 p-4 text-sm space-y-2">
                <p className="font-medium">Supported formats:</p>
                <ul className="list-disc list-inside text-muted-foreground space-y-1">
                  <li><strong>IBKR Activity Statement CSV</strong> — Open Positions section (auto-detects currency, cost basis &amp; UCITS vs US situs)</li>
                  <li><strong>MFCentral / CAMS / Kuvera CSV</strong> — Includes Invested Value, Units, Platform, TER% &amp; Monthly SIP</li>
                  <li><strong>CDSL CAS / Simple list</strong> — Copy-paste statement lines or <code>Scheme Name - ₹1,25,000</code></li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Label className="text-xs text-muted-foreground">Statement Format</Label>
                  <Select value={format} onValueChange={(v) => setFormat(v as typeof format)}>
                    <SelectTrigger className="w-52 h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto-Detect Format</SelectItem>
                      <SelectItem value="ibkr">IBKR Activity CSV</SelectItem>
                      <SelectItem value="mfcentral">MFCentral / CAMS / Kuvera CSV</SelectItem>
                      <SelectItem value="cas">CDSL CAS / Simple List</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border hover:bg-muted/50">
                  <Upload className="w-3.5 h-3.5" />
                  Upload .csv / .txt
                  <input
                    type="file"
                    accept=".csv,.txt,text/csv,text/plain"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>

              <div>
                <Label htmlFor="cas-text">Holdings Data</Label>
                <Textarea
                  id="cas-text"
                  placeholder="Paste your IBKR CSV, MFCentral CSV, or CAS text here..."
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  rows={12}
                  className="mt-1 font-mono text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleParse} disabled={!rawText.trim() || parseMutation.isPending}>
                  {parseMutation.isPending ? "Parsing..." : "Parse & Preview"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setRawText(SAMPLE_CAS)}>
                  CAS Sample
                </Button>
                <Button variant="outline" size="sm" onClick={() => setRawText(SAMPLE_IBKR)}>
                  IBKR Sample
                </Button>
                <Button variant="outline" size="sm" onClick={() => setRawText(SAMPLE_MFCENTRAL)}>
                  MFCentral Sample
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {step === "preview" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <CardTitle className="text-lg">
                  Preview ({preview.length} holdings — Total: {formatCurrency(totalValue)})
                </CardTitle>
                <Button variant="ghost" size="sm" onClick={() => setStep("paste")}>
                  ← Back
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[200px]">Instrument</TableHead>
                      <TableHead>Asset Class</TableHead>
                      <TableHead>Platform &amp; Region</TableHead>
                      <TableHead className="text-right">Cost Basis</TableHead>
                      <TableHead className="text-right">Value (INR / Native)</TableHead>
                      <TableHead className="text-right">Monthly SIP</TableHead>
                      <TableHead className="text-right">Exp. Return</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.map((row, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium text-sm">
                          <div>{row.instrument}</div>
                          {row.terPercent !== undefined && (
                            <span className="text-[10px] text-muted-foreground">TER {row.terPercent}%</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={row.assetClass}
                            onValueChange={(v) => updateRow(i, "assetClass", v)}
                          >
                            <SelectTrigger className="w-[140px] h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(assetClassNames).map(([k, v]) => (
                                <SelectItem key={k} value={k}>{v}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="flex flex-wrap gap-1">
                            {row.platform && <Badge variant="outline">{row.platform}</Badge>}
                            {row.country && (
                              <Badge variant="outline">
                                {row.country} · {(row.accountType ?? "resident").toUpperCase()}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {row.investedAmount !== undefined ? (
                            <div>
                              <div>{formatCurrency(row.investedAmount)}</div>
                              {row.currency && row.currency !== "INR" && row.nativeInvestedAmount !== undefined && (
                                <div className="text-[10px] text-muted-foreground">
                                  {formatMoney(row.nativeInvestedAmount, row.currency)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div>{formatCurrency(row.currentValue)}</div>
                          {row.currency && row.currency !== "INR" && row.nativeCurrentValue !== undefined && (
                            <div className="text-[10px] text-muted-foreground">
                              {formatMoney(row.nativeCurrentValue, row.currency)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(row.monthlySip)}</TableCell>
                        <TableCell className="text-right">{row.expectedReturn}%</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeRow(i)}>
                            <Trash2 className="w-3.5 h-3.5 text-red-500" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/30 font-semibold">
                      <TableCell>Total</TableCell>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell className="text-right">{formatCurrency(totalValue)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(totalSip)}/mo</TableCell>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-6 pt-4 border-t">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="replace"
                    checked={replaceExisting}
                    onCheckedChange={(v) => setReplaceExisting(v === true)}
                  />
                  <Label htmlFor="replace" className="text-sm">
                    Replace all existing holdings
                    {existingCount > 0 ? ` (${existingCount} now)` : ""}
                  </Label>
                </div>
                <Button onClick={handleImport} disabled={preview.length === 0 || importMutation.isPending}>
                  {importMutation.isPending
                    ? "Importing..."
                    : `Import ${preview.length} Holdings`}
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {step === "done" && (
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
          <Card className="text-center py-10 border-[#d4a843]/20">
            <CardContent className="space-y-4">
              <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
              <h2 className="text-xl font-bold text-[#0f1a2e]">Import complete</h2>
              <p className="text-muted-foreground max-w-md mx-auto">
                {importedCount > 0
                  ? `${importedCount} holding${importedCount === 1 ? "" : "s"} added. Next: review Holdings, then Align target vs actuals.`
                  : "Your portfolio has been updated. Next: review Holdings, then Align gaps."}
              </p>
              <div className="flex flex-wrap justify-center gap-3 mt-2">
                <Button variant="outline" onClick={resetImport}>
                  Import more
                </Button>
                <Button
                  className="bg-[#1a2744] hover:bg-[#1a2744]/90"
                  onClick={() => navigate("/assets")}
                >
                  View Holdings
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
                <Button variant="outline" onClick={() => navigate("/allocation")}>
                  Align allocation
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
}
