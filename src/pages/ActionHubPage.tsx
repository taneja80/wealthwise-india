import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { useDisplayCurrency } from "@/providers/currency";
import { RebalanceCalculator } from "@/components/RebalanceCalculator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  Info,
  Layers,
  Plus,
  Scale,
  Scissors,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

type HubTab = "checklist" | "ltcg" | "nri" | "rebalance";
const VALID_TABS = new Set<HubTab>(["checklist", "ltcg", "nri", "rebalance"]);

const PRIORITY_BADGE: Record<string, string> = {
  high: "bg-red-50 text-red-700 border-red-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};

const CATEGORY_LABEL: Record<string, string> = {
  tax: "Tax",
  nri: "Cross-Border / NRI",
  rebalance: "Rebalance",
  fees: "Fees & Folios",
  general: "General",
};

const SEVERITY_CARD: Record<string, string> = {
  critical: "border-red-300 bg-red-50/60",
  warning: "border-amber-300 bg-amber-50/50",
  info: "border-blue-200 bg-blue-50/40",
  ok: "border-emerald-200 bg-emerald-50/40",
};

export default function ActionHubPage() {
  useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as HubTab | null;
  const activeTab: HubTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : "checklist";

  const { format: formatDisplay, formatCompact: formatDisplayCompact, currency } =
    useDisplayCurrency();
  const { data: overview, isLoading } = trpc.intelligence.overview.useQuery();

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskCategory, setNewTaskCategory] = useState<
    "tax" | "nri" | "rebalance" | "fees" | "general"
  >("general");
  const [newTaskPriority, setNewTaskPriority] = useState<"high" | "medium" | "low">("medium");

  const toggleItem = trpc.intelligence.toggleChecklistItem.useMutation({
    onSuccess: () => {
      void utils.intelligence.overview.invalidate();
    },
    onError: (err) => {
      toast.error(err.message || "Could not update task");
    },
  });

  const addCustomTask = trpc.intelligence.addCustomTask.useMutation({
    onSuccess: () => {
      setNewTaskTitle("");
      void utils.intelligence.overview.invalidate();
      toast.success("Action item added");
    },
    onError: (err) => {
      toast.error(err.message || "Could not add task");
    },
  });

  const deleteCustomTask = trpc.intelligence.deleteCustomTask.useMutation({
    onSuccess: () => {
      void utils.intelligence.overview.invalidate();
      toast.success("Task removed");
    },
  });

  const handleTabChange = (next: string) => {
    if (VALID_TABS.has(next as HubTab)) {
      setSearchParams({ tab: next });
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    addCustomTask.mutate({
      title,
      category: newTaskCategory,
      priority: newTaskPriority,
    });
  };

  if (isLoading || !overview) {
    return (
      <div className="max-w-6xl mx-auto py-16 flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#d4a843] border-t-transparent" />
      </div>
    );
  }

  const { ltcgPlan, guardrails, smartChecklist, customTasks } = overview;
  const totalTasks = smartChecklist.length + customTasks.length;
  const doneTasks =
    smartChecklist.filter((t) => t.completed).length +
    customTasks.filter((t) => t.completed).length;
  const completionPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 100;
  const exemptionUsedPct = Math.min(
    100,
    Math.round((ltcgPlan.recommendedHarvestGainInr / ltcgPlan.annualExemptionLimitInr) * 100),
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-[#1a2744] flex items-center justify-center">
                <ClipboardCheck className="w-4 h-4 text-[#d4a843]" />
              </div>
              <h1 className="text-2xl font-bold text-[#0f1a2e]">
                Execution &amp; Tax Intelligence Hub
              </h1>
            </div>
            <p className="text-muted-foreground text-sm">
              India ₹1.25L LTCG harvesting, NRI/RNOR cross-border guardrails, periodic rebalance orders &amp; your action checklist.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">
              Residency: {overview.residencyStatus.toUpperCase()} ({overview.residenceCountry})
            </Badge>
            <Badge variant="outline">Display: {currency}</Badge>
          </div>
        </div>
      </motion.div>

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Checklist Progress</p>
            <p className="text-2xl font-bold text-[#0f1a2e]">
              {doneTasks} / {totalTasks}
            </p>
            <p className="text-xs text-muted-foreground">{completionPct}% completed</p>
          </CardContent>
        </Card>
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-emerald-800">₹1.25L LTCG Harvestable</p>
            <p className="text-2xl font-bold text-emerald-900">
              {formatDisplayCompact(ltcgPlan.recommendedHarvestGainInr)}
            </p>
            <p className="text-xs text-emerald-700">
              Saves ~{formatDisplay(ltcgPlan.estimatedTaxSavedInr)} LTCG tax
            </p>
          </CardContent>
        </Card>
        <Card
          className={
            guardrails.usEstateTax.exceedsThreshold
              ? "border-red-300 bg-red-50/50"
              : guardrails.usEstateTax.approachingThreshold
                ? "border-amber-300 bg-amber-50/50"
                : ""
          }
        >
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">US Estate Situs Exposure</p>
            <p className="text-2xl font-bold text-[#0f1a2e]">
              ${guardrails.usEstateTax.exposedValueUsd.toLocaleString("en-US")}
            </p>
            <p className="text-xs text-muted-foreground">
              {guardrails.usEstateTax.exceedsThreshold
                ? "Over $60,000 NRA exemption"
                : "Under $60,000 limit"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Repatriable Share</p>
            <p className="text-2xl font-bold text-[#1a2744]">
              {guardrails.repatriability.repatriablePct}%
            </p>
            <p className="text-xs text-muted-foreground">
              Max allocation drift: {overview.rebalance?.maxDriftBeforePct ?? 0}%
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="checklist" className="gap-1.5">
            <ClipboardCheck className="w-3.5 h-3.5" />
            Action Checklist ({Math.max(0, totalTasks - doneTasks)})
          </TabsTrigger>
          <TabsTrigger value="ltcg" className="gap-1.5">
            <Scissors className="w-3.5 h-3.5" />
            ₹1.25L LTCG &amp; Folios
          </TabsTrigger>
          <TabsTrigger value="nri" className="gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            NRI &amp; RNOR Guardrails
          </TabsTrigger>
          <TabsTrigger value="rebalance" className="gap-1.5">
            <Scale className="w-3.5 h-3.5" />
            Rebalance Orders
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Action Checklist */}
        <TabsContent value="checklist" className="space-y-4 mt-0">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#d4a843]" />
                Portfolio-Detected Actions
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Automatically surfaced from your holdings, cost basis, expense ratios, residency, and asset drift.
              </p>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {smartChecklist.length === 0 ? (
                <div className="p-6 text-center rounded-lg bg-emerald-50/50 border border-emerald-200 text-sm text-emerald-800">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                  All automated portfolio checks look clean!
                </div>
              ) : (
                smartChecklist.map((item) => (
                  <div
                    key={item.itemKey}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border transition-colors ${
                      item.completed ? "bg-muted/30 opacity-70" : "bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Checkbox
                        checked={item.completed}
                        onCheckedChange={(checked) =>
                          toggleItem.mutate({
                            itemKey: item.itemKey,
                            title: item.title,
                            category: item.category,
                            priority: item.priority,
                            completed: checked === true,
                          })
                        }
                        className="mt-0.5"
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-sm font-medium ${
                              item.completed ? "line-through text-muted-foreground" : "text-[#0f1a2e]"
                            }`}
                          >
                            {item.title}
                          </span>
                          <Badge variant="outline" className={`text-[10px] ${PRIORITY_BADGE[item.priority]}`}>
                            {item.priority}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {CATEGORY_LABEL[item.category] ?? item.category}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" asChild className="shrink-0">
                      <Link to={item.ctaPath}>
                        {item.ctaLabel}
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Link>
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Custom Tasks &amp; Annual Reminders</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddTask} className="grid sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-6">
                  <Label className="text-xs">New Action Item</Label>
                  <Input
                    className="h-9 mt-1"
                    placeholder="e.g., Submit Form 15G / Update KYC / Add spouse nominee"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Category</Label>
                  <Select
                    value={newTaskCategory}
                    onValueChange={(v) => setNewTaskCategory(v as typeof newTaskCategory)}
                  >
                    <SelectTrigger className="h-9 mt-1 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="general">General</SelectItem>
                      <SelectItem value="tax">Tax</SelectItem>
                      <SelectItem value="nri">NRI / Cross-Border</SelectItem>
                      <SelectItem value="rebalance">Rebalance</SelectItem>
                      <SelectItem value="fees">Fees</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Priority</Label>
                  <Select
                    value={newTaskPriority}
                    onValueChange={(v) => setNewTaskPriority(v as typeof newTaskPriority)}
                  >
                    <SelectTrigger className="h-9 mt-1 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Button
                    type="submit"
                    disabled={!newTaskTitle.trim() || addCustomTask.isPending}
                    className="w-full h-9 bg-[#1a2744] hover:bg-[#1a2744]/90"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Add Task
                  </Button>
                </div>
              </form>

              {customTasks.length > 0 && (
                <div className="space-y-2">
                  {customTasks.map((task) => (
                    <div
                      key={task.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-lg border ${
                        task.completed ? "bg-muted/30 opacity-70" : "bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={task.completed}
                          onCheckedChange={(checked) =>
                            toggleItem.mutate({
                              id: task.id,
                              completed: checked === true,
                            })
                          }
                        />
                        <span
                          className={`text-sm ${
                            task.completed ? "line-through text-muted-foreground" : "text-[#0f1a2e]"
                          }`}
                        >
                          {task.title}
                        </span>
                        <Badge variant="outline" className={`text-[10px] ${PRIORITY_BADGE[task.priority]}`}>
                          {task.priority}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {CATEGORY_LABEL[task.category] ?? task.category}
                        </Badge>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-red-600"
                        onClick={() => deleteCustomTask.mutate({ id: task.id })}
                        aria-label={`Delete ${task.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: ₹1.25L LTCG & Folio Consolidation */}
        <TabsContent value="ltcg" className="space-y-4 mt-0">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Scissors className="w-4 h-4 text-[#d4a843]" />
                    India ₹1.25L Annual Equity LTCG Harvesting Planner
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Realize up to ₹1,25,000/FY in long-term Indian equity gains at 0% tax and immediately re-buy to step up cost basis (12.5% LTCG saved).
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/assets">Update Cost Basis</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 rounded-lg bg-muted/40 border space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span>Exemption Utilization (₹1,25,000 / FY limit)</span>
                  <span>
                    {formatDisplay(ltcgPlan.recommendedHarvestGainInr)} /{" "}
                    {formatDisplay(ltcgPlan.annualExemptionLimitInr)} ({exemptionUsedPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${exemptionUsedPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-1">
                  <span>
                    Total Sell &amp; Re-buy: <strong>{formatDisplay(ltcgPlan.totalSellAndRebuyInr)}</strong>
                  </span>
                  <span>
                    Est. 12.5% Tax Saved: <strong className="text-emerald-700">{formatDisplay(ltcgPlan.estimatedTaxSavedInr)}</strong>
                  </span>
                  {ltcgPlan.missingCostBasisEquityCount > 0 && (
                    <span className="text-amber-700">
                      {ltcgPlan.missingCostBasisEquityCount} equity holding(s) missing cost basis
                    </span>
                  )}
                </div>
              </div>

              {ltcgPlan.candidates.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                  No profitable Indian equity holdings with cost basis tracked yet. Add invested amounts on{" "}
                  <Link to="/assets" className="text-[#d4a843] underline">
                    Holdings
                  </Link>{" "}
                  or import a MFCentral CSV.
                </div>
              ) : (
                <div className="overflow-x-auto border rounded-lg">
                  <Table>
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead>Instrument</TableHead>
                        <TableHead className="text-right">Current ({currency})</TableHead>
                        <TableHead className="text-right">Cost Basis</TableHead>
                        <TableHead className="text-right">Unrealized Gain</TableHead>
                        <TableHead className="text-right">Recommended Sell &amp; Re-Buy</TableHead>
                        <TableHead className="text-right">12.5% Tax Saved</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-xs">
                      {ltcgPlan.candidates.map((c) => (
                        <TableRow key={c.holdingId}>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{c.instrument}</span>
                              {c.isRegularOrHighFee && (
                                <Badge variant="outline" className="text-[10px] border-amber-300 bg-amber-50 text-amber-800">
                                  Switch Priority {c.terPercent ? `(${c.terPercent}% TER)` : ""}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">{formatDisplay(c.currentValueInr)}</TableCell>
                          <TableCell className="text-right">{formatDisplay(c.investedAmountInr)}</TableCell>
                          <TableCell className="text-right text-emerald-700 font-medium">
                            +{formatDisplay(c.unrealizedGainInr)} ({c.gainRatio}%)
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {c.recommendedSellInr > 0 ? formatDisplay(c.recommendedSellInr) : "—"}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-emerald-700">
                            {c.estimatedTaxSavedInr > 0 ? formatDisplay(c.estimatedTaxSavedInr) : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Folio Consolidation Findings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#d4a843]" />
                Folio Consolidation &amp; Regular-Plan Audit
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {ltcgPlan.consolidationFindings.length === 0 ? (
                <div className="p-4 rounded-lg bg-emerald-50/50 border border-emerald-200 text-xs text-emerald-800">
                  No regular-plan mutual funds, high-TER drags, or category overlap detected.
                </div>
              ) : (
                ltcgPlan.consolidationFindings.map((finding) => (
                  <div key={finding.id} className="p-3.5 rounded-lg border bg-amber-50/40 border-amber-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[#0f1a2e]">{finding.title}</span>
                      {finding.potentialAnnualSavingsInr > 0 && (
                        <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800">
                          Est. +{formatDisplay(finding.potentialAnnualSavingsInr)}/yr saved
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{finding.description}</p>
                    <p className="text-[11px] text-[#0f1a2e]/80">
                      Holdings: {finding.affectedInstruments.join(", ")}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: NRI & RNOR Guardrails */}
        <TabsContent value="nri" className="space-y-4 mt-0">
          <div className="space-y-3">
            {guardrails.guardrails.map((g) => (
              <Card key={g.id} className={SEVERITY_CARD[g.severity] ?? ""}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      {g.severity === "critical" ? (
                        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                      ) : g.severity === "warning" ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      ) : g.severity === "ok" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-blue-600 shrink-0" />
                      )}
                      <h3 className="font-semibold text-sm text-[#0f1a2e]">{g.title}</h3>
                    </div>
                    {g.metricLabel && <Badge variant="outline">{g.metricLabel}</Badge>}
                  </div>
                  <p className="text-xs text-[#0f1a2e]/90">{g.summary}</p>
                  <p className="text-xs text-muted-foreground">
                    <strong>Action:</strong> {g.actionHint}
                  </p>
                  {g.affectedHoldings.length > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      Affected: {g.affectedHoldings.join(", ")}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {guardrails.usEstateTax.exposedHoldings.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Direct US-Situs Securities Counted Toward $60K Limit</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5 text-xs">
                  {guardrails.usEstateTax.exposedHoldings.map((h) => (
                    <div key={h.id} className="flex justify-between py-1 border-b last:border-0">
                      <span className="font-medium">
                        {h.instrument} {h.ticker ? `(${h.ticker})` : ""}
                      </span>
                      <span className="font-semibold">${h.valueUsd.toLocaleString("en-US")}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tab 4: Rebalance Orders */}
        <TabsContent value="rebalance" className="mt-0">
          <RebalanceCalculator
            actualByClass={overview.actualByClass}
            initialTargetPctByClass={overview.targetPctByClass}
            hasGoalTargets={overview.hasGoalTargets}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
