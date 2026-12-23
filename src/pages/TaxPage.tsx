import { useState, useEffect, useDeferredValue } from "react";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { motion } from "framer-motion";
import {
  Calculator,
  Info,
  Lightbulb,
  TrendingDown,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  Wallet,
  Sparkles,
  MessageSquare,
} from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { useDisplayCurrency } from "@/providers/currency";
import { Link } from "react-router";
import { toast } from "sonner";
import { TaxJourney } from "@/components/TaxJourney";
import type { TaxStepId } from "@/lib/nav";
import { cn } from "@/lib/utils";

type Regime = "old" | "new";

type TaxForm = {
  regime: Regime;
  section80c: number;
  section80dSelf: number;
  section80dParents: number;
  section80ccd1b: number;
  section24b: number;
  section80e: number;
  section80g: number;
  hraExemption: number;
  ltaClaimed: boolean;
  hasNps: boolean;
  hasPpf: boolean;
  hasEpf: boolean;
  hasHealthInsurance: boolean;
  parentsSeniorCitizen: boolean;
};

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

function scrollToSection(id: TaxStepId) {
  const el = document.getElementById(`tax-${id}`);
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function RegimeCard({
  title,
  taxPayable,
  taxableIncome,
  deductions,
  effectiveRate,
  marginalRate,
  rebateApplied,
  isRecommended,
  isChosen,
  onChoose,
  usdEquivalent,
}: {
  title: string;
  taxPayable: number;
  taxableIncome: number;
  deductions: number;
  effectiveRate: string;
  marginalRate: number;
  rebateApplied: boolean;
  isRecommended: boolean;
  isChosen: boolean;
  onChoose: () => void;
  usdEquivalent?: string | null;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-4 space-y-3 transition-shadow",
        isRecommended
          ? "border-emerald-300 bg-emerald-50/60 shadow-sm"
          : "border-border/50 bg-muted/20",
        isChosen && "ring-2 ring-[#d4a843]/40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[#0f1a2e]">{title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Taxable {formatCurrency(taxableIncome)} · deductions {formatCurrency(deductions)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {isRecommended && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
              Recommended
            </span>
          )}
          {isChosen && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#d4a843] bg-[#d4a843]/15 px-1.5 py-0.5 rounded">
              Your pick
            </span>
          )}
        </div>
      </div>
      <div>
        <p className="text-2xl font-bold text-[#0f1a2e]">{formatCurrency(taxPayable)}</p>
        {usdEquivalent && (
          <p className="text-xs text-muted-foreground mt-0.5">≈ {usdEquivalent}</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        <span>Effective {effectiveRate}%</span>
        <span className="text-right">Marginal {(marginalRate * 100).toFixed(0)}%</span>
        {rebateApplied && (
          <span className="col-span-2 text-emerald-700">Section 87A rebate applied — tax nil</span>
        )}
      </div>
      {!isChosen && (
        <Button size="sm" variant="outline" className="w-full text-xs h-8" onClick={onChoose}>
          Use this regime
        </Button>
      )}
    </div>
  );
}

export default function TaxPage() {
  useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const { currency: displayCurrency, format: formatDisplay } = useDisplayCurrency();
  const [annualIncomeOverrideInput, setAnnualIncomeOverrideInput] = useState("");
  const parsedOverride =
    annualIncomeOverrideInput.trim() !== "" &&
    Number.isFinite(Number(annualIncomeOverrideInput)) &&
    Number(annualIncomeOverrideInput) >= 0
      ? Number(annualIncomeOverrideInput)
      : null;

  const { data: savedCalculation } = trpc.tax.calculate.useQuery(
    parsedOverride !== null ? { annualIncomeOverride: parsedOverride } : undefined,
  );
  const { data: profile } = trpc.tax.getProfile.useQuery();
  const { data: financialProfile, isLoading: fpLoading } =
    trpc.profile.getFinancialProfile.useQuery();

  const [activeStep, setActiveStep] = useState<TaxStepId>("income");
  const [form, setForm] = useState<TaxForm>({
    regime: "old",
    section80c: 0,
    section80dSelf: 0,
    section80dParents: 0,
    section80ccd1b: 0,
    section24b: 0,
    section80e: 0,
    section80g: 0,
    hraExemption: 0,
    ltaClaimed: false,
    hasNps: false,
    hasPpf: false,
    hasEpf: false,
    hasHealthInsurance: false,
    parentsSeniorCitizen: false,
  });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!profile || hydrated) return;

    const frameId = requestAnimationFrame(() => {
      setForm({
        regime: (profile.regime ?? "old") as Regime,
        section80c: Number(profile.section80c ?? 0),
        section80dSelf: Number(profile.section80dSelf ?? 0),
        section80dParents: Number(profile.section80dParents ?? 0),
        section80ccd1b: Number(profile.section80ccd1b ?? 0),
        section24b: Number(profile.section24b ?? 0),
        section80e: Number(profile.section80e ?? 0),
        section80g: Number(profile.section80g ?? 0),
        hraExemption: Number(profile.hraExemption ?? 0),
        ltaClaimed: profile.ltaClaimed ?? false,
        hasNps: profile.hasNps ?? false,
        hasPpf: profile.hasPpf ?? false,
        hasEpf: profile.hasEpf ?? false,
        hasHealthInsurance: profile.hasHealthInsurance ?? false,
        parentsSeniorCitizen: profile.parentsSeniorCitizen ?? false,
      });
      setHydrated(true);
    });

    return () => cancelAnimationFrame(frameId);
  }, [profile, hydrated]);

  const deferredForm = useDeferredValue(form);
  const hasFinancialProfile = Boolean(financialProfile);

  const { data: liveCalculation, isFetching: previewFetching } = trpc.tax.preview.useQuery(
    {
      regime: deferredForm.regime,
      section80c: deferredForm.section80c,
      section80dSelf: deferredForm.section80dSelf,
      section80dParents: deferredForm.section80dParents,
      section80ccd1b: deferredForm.section80ccd1b,
      section24b: deferredForm.section24b,
      hraExemption: deferredForm.hraExemption,
      hasNps: deferredForm.hasNps,
      hasPpf: deferredForm.hasPpf,
      hasHealthInsurance: deferredForm.hasHealthInsurance,
      parentsSeniorCitizen: deferredForm.parentsSeniorCitizen,
      section80e: deferredForm.section80e,
      section80g: deferredForm.section80g,
      ltaClaimed: deferredForm.ltaClaimed,
      hasEpf: deferredForm.hasEpf,
      annualIncomeOverride: parsedOverride,
    },
    {
      enabled: hasFinancialProfile,
      placeholderData: (prev) => prev,
    },
  );

  const calculation = liveCalculation ?? savedCalculation ?? null;
  const incomeContext = calculation?.incomeContext;
  const annualIncome =
    incomeContext?.effectiveAnnualIncome ?? Number(financialProfile?.monthlyIncome ?? 0) * 12;
  const isNriOrOci =
    incomeContext?.residencyStatus === "nri" ||
    incomeContext?.residencyStatus === "oci" ||
    incomeContext?.source === "india_inr_items";

  const saveProfile = trpc.tax.saveProfile.useMutation({
    onSuccess: () => {
      utils.tax.getProfile.invalidate();
      utils.tax.calculate.invalidate();
      toast.success("Tax profile saved");
      setActiveStep("act");
      scrollToSection("act");
    },
    onError: (err) => {
      toast.error(err.message || "Could not save tax profile");
    },
  });

  const handleSave = () => {
    saveProfile.mutate({
      regime: form.regime,
      section80c: form.section80c,
      section80dSelf: form.section80dSelf,
      section80dParents: form.section80dParents,
      section80ccd1b: form.section80ccd1b,
      section24b: form.section24b,
      hraExemption: form.hraExemption,
      hasNps: form.hasNps,
      hasPpf: form.hasPpf,
      hasHealthInsurance: form.hasHealthInsurance,
      parentsSeniorCitizen: form.parentsSeniorCitizen,
      section80e: form.section80e,
      section80g: form.section80g,
      ltaClaimed: form.ltaClaimed,
      hasEpf: form.hasEpf,
    });
  };

  const applyAction = (
    apply?:
      | { type: "regime"; value: Regime }
      | { type: "fill80c"; value: number }
      | { type: "fillNps"; value: number },
  ) => {
    if (!apply) return;
    if (apply.type === "regime") {
      setForm((prev) => ({ ...prev, regime: apply.value }));
      toast.message(`Switched draft to ${apply.value} regime — save to keep it`);
      setActiveStep("compare");
      scrollToSection("compare");
      return;
    }
    if (apply.type === "fill80c") {
      setForm((prev) => ({ ...prev, section80c: apply.value }));
      toast.message("Filled Section 80C to the ₹1.5L limit");
      setActiveStep("deductions");
      scrollToSection("deductions");
      return;
    }
    if (apply.type === "fillNps") {
      setForm((prev) => ({
        ...prev,
        hasNps: true,
        section80ccd1b: apply.value,
      }));
      toast.message("Filled NPS 80CCD(1B) to ₹50K");
      setActiveStep("deductions");
      scrollToSection("deductions");
    }
  };

  const selectStep = (step: TaxStepId) => {
    setActiveStep(step);
    scrollToSection(step);
  };

  const deductionsFilled =
    form.section80c > 0 ||
    form.section80dSelf > 0 ||
    form.section80dParents > 0 ||
    form.section80ccd1b > 0 ||
    form.section24b > 0 ||
    form.section80e > 0 ||
    form.section80g > 0 ||
    form.hraExemption > 0 ||
    form.ltaClaimed;

  const completed: Partial<Record<TaxStepId, boolean>> = {
    income: hasFinancialProfile && annualIncome > 0,
    deductions: deductionsFilled || Boolean(profile),
    compare: Boolean(calculation),
    act: Boolean(profile) && form.regime === calculation?.recommendedRegime,
  };

  const unused80c = calculation?.unused80c ?? Math.max(150_000 - form.section80c, 0);
  const showInvestTips =
    Boolean(calculation) &&
    unused80c > 0 &&
    (form.regime === "old" || calculation?.recommendedRegime === "old");

  if (fpLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-[#d4a843] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!hasFinancialProfile) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 rounded-lg bg-[#1a2744] flex items-center justify-center">
              <Calculator className="w-4 h-4 text-[#d4a843]" />
            </div>
            <h1 className="text-2xl font-bold text-[#0f1a2e]">Tax Planning</h1>
          </div>
          <p className="text-muted-foreground">
            Compare old vs new regime once your income is on file.
          </p>
        </motion.div>
        <Card className="border-[#d4a843]/30 bg-gradient-to-r from-[#d4a843]/5 to-transparent">
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3 flex-1">
              <div className="w-10 h-10 rounded-full bg-[#d4a843]/10 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-[#d4a843]" />
              </div>
              <div>
                <h3 className="font-semibold text-[#0f1a2e]">Add income first</h3>
                <p className="text-sm text-muted-foreground">
                  Tax uses annual income from Financial Profile (monthly × 12). Set that up, then come
                  back for regime comparison.
                </p>
              </div>
            </div>
            <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90 shrink-0">
              <Link to="/financial-profile">
                Open Financial Profile
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="max-w-6xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-lg bg-[#1a2744] flex items-center justify-center">
                  <Calculator className="w-4 h-4 text-[#d4a843]" />
                </div>
                <h1 className="text-2xl font-bold text-[#0f1a2e]">Tax Planning</h1>
              </div>
              <p className="text-muted-foreground">
                Guided FY 2025-26 workflow — income, deductions, regime pick, then clear next steps
              </p>
            </div>
            {previewFetching && (
              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#d4a843]" />
                Updating live comparison…
              </span>
            )}
          </div>
          <TaxJourney active={activeStep} completed={completed} onSelect={selectStep} />
        </motion.div>

        {/* Step 1 — Income */}
        <motion.section
          id="tax-income"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="scroll-mt-24"
        >
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#d4a843]" />
                1. Income baseline
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Pulled from Financial Profile so tax stays continuous with your plan inputs.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {isNriOrOci && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
                  <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <p className="font-medium">
                      Indian Income Tax is calculated strictly in INR (₹) on India-sourced income.
                    </p>
                    <p>
                      {incomeContext?.source === "india_inr_items"
                        ? `Defaulting to your INR-denominated income items (${formatCurrency(incomeContext.defaultAnnualIncome)}/yr), excluding foreign-currency income (global total ${formatCurrency(incomeContext.totalGlobalAnnualIncome)}/yr).`
                        : "Enter an override below if only part of your income is taxable in India."}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-3 rounded-xl bg-muted/40">
                  <p className="text-xs text-muted-foreground">Default annual (INR)</p>
                  <p className="text-lg font-semibold text-[#0f1a2e]">
                    {formatCurrency(incomeContext?.defaultAnnualIncome ?? annualIncome)}
                  </p>
                  {displayCurrency === "USD" && (
                    <p className="text-xs text-muted-foreground">
                      ≈ {formatDisplay(incomeContext?.defaultAnnualIncome ?? annualIncome)}
                    </p>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-muted/40 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="tax-annual-override" className="text-xs text-muted-foreground">
                      India-Taxable Annual Income (₹)
                    </Label>
                    {parsedOverride !== null && (
                      <button
                        type="button"
                        onClick={() => setAnnualIncomeOverrideInput("")}
                        className="text-[11px] text-[#d4a843] hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <Input
                    id="tax-annual-override"
                    type="number"
                    min={0}
                    placeholder={String(Math.round(incomeContext?.defaultAnnualIncome ?? annualIncome))}
                    value={annualIncomeOverrideInput}
                    onChange={(e) => setAnnualIncomeOverrideInput(e.target.value)}
                    className="h-8 text-sm bg-white"
                  />
                </div>
                <div className="flex items-center">
                  <Button variant="outline" asChild className="w-full sm:w-auto">
                    <Link to="/financial-profile">
                      Update income
                      <ExternalLink className="w-3.5 h-3.5 ml-2" />
                    </Link>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.section>

        {calculation && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Best regime tax</p>
                <p className="text-xl font-bold text-emerald-600">
                  {formatCurrency(
                    calculation.recommendedRegime === "old"
                      ? calculation.oldRegime.taxPayable
                      : calculation.newRegime.taxPayable,
                  )}
                </p>
                {displayCurrency === "USD" && (
                  <p className="text-xs text-muted-foreground">
                    ≈{" "}
                    {formatDisplay(
                      calculation.recommendedRegime === "old"
                        ? calculation.oldRegime.taxPayable
                        : calculation.newRegime.taxPayable,
                    )}
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">You save by choosing best</p>
                <p className="text-xl font-bold text-[#d4a843]">
                  {formatCurrency(calculation.savingsPotential)}
                </p>
                {displayCurrency === "USD" && (
                  <p className="text-xs text-muted-foreground">
                    ≈ {formatDisplay(calculation.savingsPotential)}
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Effective rate (best)</p>
                <p className="text-xl font-bold text-[#0f1a2e]">
                  {calculation.recommendedRegime === "old"
                    ? calculation.oldRegime.effectiveRate
                    : calculation.newRegime.effectiveRate}
                  %
                </p>
              </CardContent>
            </Card>
            <Card className="border-[#d4a843]/20 bg-[#d4a843]/5">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Unused 80C room</p>
                <p className="text-xl font-bold text-[#d4a843]">{formatCurrency(calculation.unused80c)}</p>
              </CardContent>
            </Card>
          </motion.div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Step 2 — Deductions */}
          <motion.section
            id="tax-deductions"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-2 space-y-4 scroll-mt-24"
          >
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-[#d4a843]" />
                  2. Deductions & exemptions
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Enter what you claim under the old regime. Comparison always runs both regimes live.
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  {(["old", "new"] as const).map((regime) => (
                    <button
                      key={regime}
                      type="button"
                      onClick={() => {
                        setForm({ ...form, regime });
                        setActiveStep("compare");
                      }}
                      className={cn(
                        "rounded-xl border p-3 text-left transition-colors",
                        form.regime === regime
                          ? "border-[#d4a843] bg-[#d4a843]/10 ring-1 ring-[#d4a843]/20"
                          : "border-border/50 hover:bg-muted/40",
                      )}
                    >
                      <p className="text-sm font-semibold text-[#0f1a2e] capitalize">{regime} regime</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {regime === "old"
                          ? "Higher rates · keeps 80C / 80D / HRA"
                          : "Lower rates · most deductions disallowed"}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <TooltipLabel
                      label="Section 80C (₹)"
                      tip="ELSS, PPF, LIC, NSC, Tuition fees, Home loan principal. Max ₹1,50,000"
                    />
                    <Input
                      type="number"
                      value={form.section80c}
                      onChange={(e) => {
                        setForm({ ...form, section80c: Number(e.target.value) });
                        setActiveStep("deductions");
                      }}
                      placeholder="1,50,000"
                    />
                    <p className="text-xs text-muted-foreground">
                      Max {formatCurrency(150000)} · used {formatCurrency(form.section80c)}
                      {form.section80c < 150000 && (
                        <button
                          type="button"
                          className="ml-2 text-[#d4a843] font-medium hover:underline"
                          onClick={() => applyAction({ type: "fill80c", value: 150000 })}
                        >
                          Use full limit
                        </button>
                      )}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <TooltipLabel
                      label="Section 80D - Self (₹)"
                      tip="Health insurance premium for self & family. Max ₹25,000 (₹50,000 if senior citizen)"
                    />
                    <Input
                      type="number"
                      value={form.section80dSelf}
                      onChange={(e) => setForm({ ...form, section80dSelf: Number(e.target.value) })}
                      placeholder="25,000"
                    />
                  </div>
                  <div className="space-y-2">
                    <TooltipLabel
                      label="Section 80D - Parents (₹)"
                      tip="Health insurance for parents. Max ₹25,000 (₹50,000 if senior citizen parents)"
                    />
                    <Input
                      type="number"
                      value={form.section80dParents}
                      onChange={(e) =>
                        setForm({ ...form, section80dParents: Number(e.target.value) })
                      }
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <TooltipLabel
                      label="Section 80CCD(1B) - NPS (₹)"
                      tip="Additional NPS contribution. Max ₹50,000 over and above 80C"
                    />
                    <Input
                      type="number"
                      value={form.section80ccd1b}
                      onChange={(e) => setForm({ ...form, section80ccd1b: Number(e.target.value) })}
                      placeholder="50,000"
                    />
                    {form.section80ccd1b < 50000 && (
                      <button
                        type="button"
                        className="text-xs text-[#d4a843] font-medium hover:underline"
                        onClick={() => applyAction({ type: "fillNps", value: 50000 })}
                      >
                        Use full ₹50K NPS
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    <TooltipLabel
                      label="Section 24(b) - Home Loan (₹)"
                      tip="Interest on home loan for self-occupied property. Max ₹2,00,000"
                    />
                    <Input
                      type="number"
                      value={form.section24b}
                      onChange={(e) => setForm({ ...form, section24b: Number(e.target.value) })}
                      placeholder="2,00,000"
                    />
                  </div>
                  <div className="space-y-2">
                    <TooltipLabel
                      label="HRA Exemption (₹)"
                      tip="House Rent Allowance exemption based on salary, rent paid, and city of residence"
                    />
                    <Input
                      type="number"
                      value={form.hraExemption}
                      onChange={(e) => setForm({ ...form, hraExemption: Number(e.target.value) })}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <TooltipLabel
                      label="Section 80E - Education Loan (₹)"
                      tip="Interest paid on an education loan (no upper cap under old regime)"
                    />
                    <Input
                      type="number"
                      value={form.section80e}
                      onChange={(e) => setForm({ ...form, section80e: Number(e.target.value) })}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <TooltipLabel
                      label="Section 80G - Donations (₹)"
                      tip="Eligible charitable donations deductible under Section 80G"
                    />
                    <Input
                      type="number"
                      value={form.section80g}
                      onChange={(e) => setForm({ ...form, section80g: Number(e.target.value) })}
                      placeholder="0"
                    />
                  </div>
                </div>

                {form.regime === "new" && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-sm text-blue-800">
                    New regime ignores most of these deductions in the tax calc — we still keep them so you
                    can flip back to old and see the tradeoff instantly.
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  {[
                    {
                      key: "hasNps" as const,
                      label: "Have NPS?",
                      tip: "National Pension System — additional ₹50K under 80CCD(1B)",
                    },
                    {
                      key: "hasHealthInsurance" as const,
                      label: "Health insurance?",
                      tip: "Needed to claim Section 80D",
                    },
                    {
                      key: "parentsSeniorCitizen" as const,
                      label: "Senior citizen parents?",
                      tip: "Raises parents 80D cap to ₹50,000",
                    },
                    {
                      key: "hasPpf" as const,
                      label: "Have PPF?",
                      tip: "Public Provident Fund — qualifies for 80C (EEE)",
                    },
                    {
                      key: "hasEpf" as const,
                      label: "Have EPF?",
                      tip: "Employees' Provident Fund — qualifies for 80C",
                    },
                    {
                      key: "ltaClaimed" as const,
                      label: "Claiming LTA?",
                      tip: "Leave Travel Allowance exemption under old regime",
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                    >
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="text-sm cursor-help">{item.label}</span>
                        </TooltipTrigger>
                        <TooltipContent className="text-xs">{item.tip}</TooltipContent>
                      </Tooltip>
                      <Switch
                        checked={form[item.key]}
                        onCheckedChange={(v) => setForm({ ...form, [item.key]: v })}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    onClick={() => {
                      setActiveStep("compare");
                      scrollToSection("compare");
                    }}
                    variant="outline"
                    className="flex-1"
                  >
                    Review comparison
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                  <Button
                    onClick={handleSave}
                    disabled={saveProfile.isPending}
                    className="flex-1 bg-[#1a2744] hover:bg-[#1a2744]/90"
                  >
                    {saveProfile.isPending ? "Saving…" : "Save tax profile"}
                    <CheckCircle2 className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.section>

          {/* Step 3 — Compare */}
          <motion.aside
            id="tax-compare"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="space-y-4 scroll-mt-24"
          >
            {calculation ? (
              <>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <TrendingDown className="w-4 h-4 text-emerald-500" />
                      3. Regime comparison
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      Live draft — save when the pick looks right.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <RegimeCard
                      title="Old regime"
                      taxPayable={calculation.oldRegime.taxPayable}
                      taxableIncome={calculation.oldRegime.taxableIncome}
                      deductions={calculation.oldRegime.deductions}
                      effectiveRate={calculation.oldRegime.effectiveRate}
                      marginalRate={calculation.oldRegime.marginalRate}
                      rebateApplied={calculation.oldRegime.rebateApplied}
                      isRecommended={calculation.recommendedRegime === "old"}
                      isChosen={form.regime === "old"}
                      onChoose={() => applyAction({ type: "regime", value: "old" })}
                      usdEquivalent={
                        displayCurrency === "USD"
                          ? formatDisplay(calculation.oldRegime.taxPayable)
                          : null
                      }
                    />
                    <RegimeCard
                      title="New regime"
                      taxPayable={calculation.newRegime.taxPayable}
                      taxableIncome={calculation.newRegime.taxableIncome}
                      deductions={calculation.newRegime.deductions}
                      effectiveRate={calculation.newRegime.effectiveRate}
                      marginalRate={calculation.newRegime.marginalRate}
                      rebateApplied={calculation.newRegime.rebateApplied}
                      isRecommended={calculation.recommendedRegime === "new"}
                      isChosen={form.regime === "new"}
                      onChoose={() => applyAction({ type: "regime", value: "new" })}
                      usdEquivalent={
                        displayCurrency === "USD"
                          ? formatDisplay(calculation.newRegime.taxPayable)
                          : null
                      }
                    />
                    <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                      <span className="text-sm font-medium text-emerald-700">
                        Gap between regimes
                      </span>
                      <span className="font-bold text-emerald-600">
                        {formatCurrency(calculation.savingsPotential)}
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Info className="w-4 h-4 text-[#d4a843]" />
                      Slabs FY 2025-26
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-xs">
                      <p className="font-medium text-sm">Old regime</p>
                      <div className="grid grid-cols-2 gap-1">
                        <span className="text-muted-foreground">0 – ₹2.5L</span>
                        <span>Nil</span>
                        <span className="text-muted-foreground">₹2.5L – ₹5L</span>
                        <span>5%</span>
                        <span className="text-muted-foreground">₹5L – ₹10L</span>
                        <span>20%</span>
                        <span className="text-muted-foreground">Above ₹10L</span>
                        <span>30%</span>
                      </div>
                      <p className="font-medium text-sm mt-3">New regime (Budget 2025)</p>
                      <div className="grid grid-cols-2 gap-1">
                        <span className="text-muted-foreground">0 – ₹4L</span>
                        <span>Nil</span>
                        <span className="text-muted-foreground">₹4L – ₹8L</span>
                        <span>5%</span>
                        <span className="text-muted-foreground">₹8L – ₹12L</span>
                        <span>10%</span>
                        <span className="text-muted-foreground">₹12L – ₹16L</span>
                        <span>15%</span>
                        <span className="text-muted-foreground">₹16L – ₹20L</span>
                        <span>20%</span>
                        <span className="text-muted-foreground">₹20L – ₹24L</span>
                        <span>25%</span>
                        <span className="text-muted-foreground">Above ₹24L</span>
                        <span>30%</span>
                      </div>
                      <p className="text-muted-foreground mt-2">+ 4% Health & Education Cess</p>
                      <p className="text-muted-foreground">
                        New regime: no tax up to ₹12L taxable income (Section 87A)
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : (
              <Card>
                <CardContent className="p-6 text-sm text-muted-foreground">
                  Enter deductions to see a live old vs new comparison.
                </CardContent>
              </Card>
            )}
          </motion.aside>
        </div>

        {/* Step 4 — Act */}
        <motion.section
          id="tax-act"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="scroll-mt-24 space-y-4"
        >
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[#d4a843]" />
                4. Actionable next steps
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Prioritised from your draft — one-click fills where it helps, then save.
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {(calculation?.nextSteps ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Adjust deductions above to unlock tailored tips.
                </p>
              )}
              {(calculation?.nextSteps ?? []).map((step) => (
                <div
                  key={step.id}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border",
                    step.priority === "high"
                      ? "border-[#d4a843]/40 bg-[#d4a843]/5"
                      : "border-border/40 bg-muted/20",
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <p className="text-sm font-semibold text-[#0f1a2e]">{step.title}</p>
                      {step.priority === "high" && (
                        <span className="text-[10px] uppercase tracking-wide font-semibold text-[#d4a843]">
                          Priority
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{step.detail}</p>
                    {typeof step.potentialSaving === "number" && step.potentialSaving > 0 && (
                      <p className="text-xs text-emerald-700 mt-1">
                        Potential save ≈ {formatCurrency(step.potentialSaving)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {step.apply && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => applyAction(step.apply)}
                      >
                        {step.ctaLabel ?? "Apply"}
                      </Button>
                    )}
                    {step.href && (
                      <Button size="sm" variant="outline" className="h-8 text-xs" asChild>
                        <Link to={step.href}>
                          {step.href === "/advisor" ? (
                            <>
                              <MessageSquare className="w-3 h-3 mr-1" />
                              Open Advisor
                            </>
                          ) : step.href === "/mf-search" ? (
                            <>
                              Browse ELSS
                              <ExternalLink className="w-3 h-3 ml-1" />
                            </>
                          ) : (
                            <>
                              Open
                              <ExternalLink className="w-3 h-3 ml-1" />
                            </>
                          )}
                        </Link>
                      </Button>
                    )}
                    {step.id === "health-insurance" && !form.hasHealthInsurance && (
                      <Button
                        size="sm"
                        className="h-8 text-xs bg-[#1a2744] hover:bg-[#1a2744]/90"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, hasHealthInsurance: true }));
                          toast.message("Marked health insurance — enter 80D amounts above");
                          setActiveStep("deductions");
                          scrollToSection("deductions");
                        }}
                      >
                        Mark as insured
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <Button
                  onClick={handleSave}
                  disabled={saveProfile.isPending}
                  className="bg-[#1a2744] hover:bg-[#1a2744]/90"
                >
                  {saveProfile.isPending ? "Saving…" : "Save & lock this plan"}
                </Button>
                {calculation && form.regime !== calculation.recommendedRegime && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      applyAction({ type: "regime", value: calculation.recommendedRegime });
                    }}
                  >
                    Apply recommended ({calculation.recommendedRegime})
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {showInvestTips && (
            <Card className="border-[#d4a843]/30 bg-gradient-to-r from-[#d4a843]/5 to-transparent">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-[#d4a843]" />
                  Where to park unused 80C
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  You have {formatCurrency(unused80c)} left under the 80C cap.
                </p>
              </CardHeader>
              <CardContent>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    {
                      name: "ELSS Mutual Funds",
                      section: "80C",
                      returns: "10-15%",
                      lockIn: "3 years",
                      description:
                        "Lowest lock-in among 80C options. Equity-linked, best for long-term wealth.",
                      action: "Search ELSS",
                      link: "/mf-search",
                      highlight: true,
                    },
                    {
                      name: "PPF",
                      section: "80C",
                      returns: "7.1%",
                      lockIn: "15 years",
                      description: "Tax-free returns (EEE). Government-backed. Max ₹1.5L/year.",
                      action: null,
                      link: null,
                      highlight: !form.hasPpf,
                    },
                    {
                      name: "NPS (Tier-I)",
                      section: "80CCD(1B)",
                      returns: "8-12%",
                      lockIn: "Till 60",
                      description: "Extra ₹50K over 80C. Market-linked with equity exposure.",
                      action: "Fill NPS",
                      link: null,
                      highlight: !form.hasNps || form.section80ccd1b < 50000,
                      onAction: () => applyAction({ type: "fillNps", value: 50000 }),
                    },
                    {
                      name: "5-Year Tax Saver FD",
                      section: "80C",
                      returns: "6.5-7.5%",
                      lockIn: "5 years",
                      description: "Fixed returns, no market risk. Interest is taxable.",
                      action: null,
                      link: null,
                      highlight: false,
                    },
                    {
                      name: "SSY",
                      section: "80C",
                      returns: "8.2%",
                      lockIn: "21 years",
                      description: "For a girl child. EEE status. Max ₹1.5L/year.",
                      action: null,
                      link: null,
                      highlight: false,
                    },
                    {
                      name: "Health Insurance",
                      section: "80D",
                      returns: "Risk cover",
                      lockIn: "Annual",
                      description: form.hasHealthInsurance
                        ? "Already marked — consider top-ups for higher cover."
                        : "₹25K–₹50K deduction plus family protection.",
                      action: form.hasHealthInsurance ? null : "Mark insured",
                      link: null,
                      highlight: !form.hasHealthInsurance,
                      onAction: () => {
                        setForm((prev) => ({ ...prev, hasHealthInsurance: true }));
                        toast.message("Marked health insurance");
                      },
                    },
                  ].map((inv) => (
                    <div
                      key={inv.name}
                      className={cn(
                        "p-3 rounded-xl border",
                        inv.highlight
                          ? "border-[#d4a843]/40 bg-[#d4a843]/5"
                          : "border-border/30 bg-muted/30",
                      )}
                    >
                      <div className="flex items-start justify-between mb-1">
                        <h4 className="text-sm font-semibold text-[#0f1a2e]">{inv.name}</h4>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                          {inv.section}
                        </span>
                      </div>
                      <div className="flex gap-3 text-xs text-muted-foreground mb-2">
                        <span>
                          Returns: <strong className="text-emerald-600">{inv.returns}</strong>
                        </span>
                        <span>
                          Lock-in: <strong>{inv.lockIn}</strong>
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">{inv.description}</p>
                      {inv.link && inv.action && (
                        <Link to={inv.link}>
                          <Button size="sm" variant="outline" className="w-full text-xs h-7">
                            {inv.action}
                            <ExternalLink className="w-3 h-3 ml-1" />
                          </Button>
                        </Link>
                      )}
                      {!inv.link && inv.action && inv.onAction && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full text-xs h-7"
                          onClick={inv.onAction}
                        >
                          {inv.action}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-[#1a2744]/20 bg-[#1a2744]/5">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0f1a2e]">
                  Capital Gains &amp; Cross-Border NRI Execution Tools
                </h3>
                <p className="text-xs text-muted-foreground">
                  Compute your India ₹1.25L/yr LTCG tax-free harvest plan, folio cleanup, US estate tax ($60K) &amp; RNOR compliance in Action Hub.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button variant="outline" size="sm" asChild>
                  <Link to="/action-hub?tab=ltcg">
                    ₹1.25L LTCG Harvesting
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </Button>
                <Button size="sm" className="bg-[#1a2744] hover:bg-[#1a2744]/90" asChild>
                  <Link to="/action-hub?tab=nri">
                    NRI &amp; RNOR Guardrails
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.section>
      </div>
    </TooltipProvider>
  );
}
