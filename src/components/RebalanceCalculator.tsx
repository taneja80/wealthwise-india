import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useDisplayCurrency } from "@/providers/currency";
import { computeRebalanceOrders, type RebalanceMode } from "@contracts/portfolio-intelligence";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowRight, RotateCcw, Scale, Search } from "lucide-react";

const ASSET_LABELS: Record<string, string> = {
  equity: "Equity / MFs",
  debt: "Debt / PPF / Bonds",
  international: "International Equity",
  gold: "Gold",
  liquid: "Liquid / Cash",
  real_estate: "Real Estate",
};

const MF_SEARCH_CLASS: Record<string, string> = {
  equity: "/mf-search?q=Nifty+50+Index+Direct",
  debt: "/mf-search?q=Short+Duration+Debt+Direct",
  gold: "/mf-search?q=Gold+ETF",
  liquid: "/mf-search?q=Liquid+Fund+Direct",
  international: "/mf-search?q=Nasdaq+Global+Index",
};

export function RebalanceCalculator({
  actualByClass,
  initialTargetPctByClass,
  hasGoalTargets,
}: {
  actualByClass: Record<string, number>;
  initialTargetPctByClass: Record<string, number>;
  hasGoalTargets: boolean;
}) {
  const { currency, rates, format: formatDisplay, formatCompact: formatDisplayCompact } =
    useDisplayCurrency();

  const [newCashDisplay, setNewCashDisplay] = useState<number>(0);
  const [mode, setMode] = useState<RebalanceMode>("buy_only");
  const [driftThresholdPct, setDriftThresholdPct] = useState<number>(5);
  const [targetPctMap, setTargetPctMap] = useState<Record<string, number>>(() => ({
    equity: initialTargetPctByClass.equity ?? 0,
    debt: initialTargetPctByClass.debt ?? 0,
    international: initialTargetPctByClass.international ?? 0,
    gold: initialTargetPctByClass.gold ?? 0,
    liquid: initialTargetPctByClass.liquid ?? 0,
    real_estate: initialTargetPctByClass.real_estate ?? 0,
  }));

  const inrPerDisplayUnit = currency === "INR" ? 1 : (rates[currency] ?? 1);
  const newCashInr = Math.max(0, newCashDisplay) * inrPerDisplayUnit;

  const plan = useMemo(
    () =>
      computeRebalanceOrders({
        actualByClass,
        targetPctByClass: targetPctMap,
        newCashInr,
        mode,
        driftThresholdPct,
      }),
    [actualByClass, targetPctMap, newCashInr, mode, driftThresholdPct],
  );

  const targetSum = Object.values(targetPctMap).reduce((s, v) => s + Math.max(0, v), 0);

  const resetTargets = () => {
    setTargetPctMap({
      equity: initialTargetPctByClass.equity ?? 0,
      debt: initialTargetPctByClass.debt ?? 0,
      international: initialTargetPctByClass.international ?? 0,
      gold: initialTargetPctByClass.gold ?? 0,
      liquid: initialTargetPctByClass.liquid ?? 0,
      real_estate: initialTargetPctByClass.real_estate ?? 0,
    });
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#d4a843]" />
              Periodic Rebalance &amp; Buy-Order Generator
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {hasGoalTargets
                ? "Target mix seeded from your Goal Allocations."
                : "Using default balanced 55/20/15/5/5 target (customize below or generate goal allocations)."}{" "}
              In <strong>Buy-Only</strong> mode, fresh cash closes underweight gaps with zero capital gains tax.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={resetTargets}>
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            Reset Targets
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid sm:grid-cols-4 gap-3 items-end p-3.5 rounded-lg bg-muted/40 border">
          <div>
            <Label className="text-xs">Fresh Cash to Deploy ({currency})</Label>
            <Input
              type="number"
              min={0}
              className="h-9 mt-1"
              value={newCashDisplay}
              onChange={(e) => setNewCashDisplay(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>

          <div>
            <Label className="text-xs">Rebalance Mode</Label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-muted mt-1 h-9 items-center">
              <button
                type="button"
                onClick={() => setMode("buy_only")}
                className={`py-1 rounded text-xs font-medium transition-colors ${
                  mode === "buy_only"
                    ? "bg-white text-[#0f1a2e] shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Buy-Only
              </button>
              <button
                type="button"
                onClick={() => setMode("full")}
                className={`py-1 rounded text-xs font-medium transition-colors ${
                  mode === "full"
                    ? "bg-white text-[#0f1a2e] shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Full Trim/Buy
              </button>
            </div>
          </div>

          <div>
            <Label className="text-xs">Drift Band Threshold (%)</Label>
            <Input
              type="number"
              min={1}
              max={20}
              className="h-9 mt-1"
              value={driftThresholdPct}
              onChange={(e) =>
                setDriftThresholdPct(Math.min(20, Math.max(1, Number(e.target.value) || 5)))
              }
            />
          </div>

          <div className="p-2 rounded bg-white border text-xs">
            <div className="text-muted-foreground">Max Drift</div>
            <div className="font-semibold text-[#0f1a2e] flex items-center gap-1.5">
              <span>{plan.maxDriftBeforePct}%</span>
              <ArrowRight className="w-3 h-3 text-muted-foreground" />
              <span className={plan.maxDriftAfterPct <= driftThresholdPct ? "text-emerald-600" : "text-amber-600"}>
                {plan.maxDriftAfterPct}%
              </span>
            </div>
          </div>
        </div>

        {/* Target Weights Strip */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">
              Target Weights (auto-normalized to 100%)
            </span>
            <Badge variant="outline" className="text-[10px]">
              Sum: {targetSum.toFixed(0)}%
            </Badge>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {Object.keys(ASSET_LABELS).map((cls) => (
              <div key={cls} className="space-y-1">
                <Label className="text-[10px] text-muted-foreground truncate block">
                  {ASSET_LABELS[cls]}
                </Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  className="h-7 text-xs"
                  value={targetPctMap[cls] ?? 0}
                  onChange={(e) =>
                    setTargetPctMap((prev) => ({
                      ...prev,
                      [cls]: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* Orders Table */}
        {plan.rows.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
            Add holdings first to compute buy/trim rebalance orders.
          </div>
        ) : (
          <div className="overflow-x-auto border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>Asset Class</TableHead>
                  <TableHead className="text-right">Current ({currency})</TableHead>
                  <TableHead className="text-right">Actual %</TableHead>
                  <TableHead className="text-right">Target %</TableHead>
                  <TableHead className="text-right">Drift</TableHead>
                  <TableHead className="text-right">Order ({currency})</TableHead>
                  <TableHead className="text-right">After %</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs">
                {plan.rows.map((row) => (
                  <TableRow key={row.assetClass}>
                    <TableCell className="font-medium">
                      {ASSET_LABELS[row.assetClass] ?? row.assetClass}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatDisplayCompact(row.currentValueInr)}
                    </TableCell>
                    <TableCell className="text-right">{row.currentPct}%</TableCell>
                    <TableCell className="text-right">{row.targetPct}%</TableCell>
                    <TableCell
                      className={`text-right font-medium ${
                        Math.abs(row.driftBeforePct) >= driftThresholdPct
                          ? row.driftBeforePct > 0
                            ? "text-amber-600"
                            : "text-blue-600"
                          : "text-muted-foreground"
                      }`}
                    >
                      {row.driftBeforePct > 0 ? "+" : ""}
                      {row.driftBeforePct}%
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {row.action === "buy" && (
                        <span className="text-emerald-700">+{formatDisplay(row.orderAmountInr)}</span>
                      )}
                      {row.action === "trim" && (
                        <span className="text-red-600">-{formatDisplay(row.orderAmountInr)}</span>
                      )}
                      {row.action === "hold" && <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-right">{row.afterPct}%</TableCell>
                    <TableCell className="text-right">
                      {row.action === "buy" ? (
                        <Button variant="outline" size="sm" className="h-6 text-[10px] px-2" asChild>
                          <Link to={MF_SEARCH_CLASS[row.assetClass] ?? "/assets"}>
                            <Search className="w-2.5 h-2.5 mr-1" />
                            Buy Order
                          </Link>
                        </Button>
                      ) : row.action === "trim" ? (
                        <Button variant="outline" size="sm" className="h-6 text-[10px] px-2" asChild>
                          <Link to="/assets">Trim</Link>
                        </Button>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          On Track
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
