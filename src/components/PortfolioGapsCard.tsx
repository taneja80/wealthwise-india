import { Link } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  PieChart,
  Search,
  Landmark,
  AlertCircle,
} from "lucide-react";
import { useDisplayCurrency } from "@/providers/currency";
import { cn } from "@/lib/utils";

const assetClassLabels: Record<string, string> = {
  equity: "Equity / Mutual Funds",
  debt: "Debt / FD / PPF",
  gold: "Gold",
  real_estate: "Real Estate",
  liquid: "Liquid / Savings",
  international: "International Equity",
};

export type PortfolioGapAction = {
  assetClass: string;
  targetPct: number;
  actualPct: number;
  diffPct: number;
  amountToMove: number;
  action: "increase" | "decrease" | "ok";
  mfSearchPath: string | null;
  mfHintLabel: string | null;
  holdingsPath: string;
  primaryCta: "search_funds" | "review_holdings";
};

type PortfolioGapsCardProps = {
  ready: boolean;
  reason: "no_targets" | "no_holdings" | "no_value" | null;
  actions: PortfolioGapAction[];
  totalAbsDiffPct?: number;
  /** Compact summary for Holdings; full detail on Allocation */
  variant?: "full" | "compact";
  className?: string;
};

/**
 * Actionable target-vs-actual allocation gaps with CTAs into Funds / Holdings.
 */
export function PortfolioGapsCard({
  ready,
  reason,
  actions,
  totalAbsDiffPct = 0,
  variant = "full",
  className,
}: PortfolioGapsCardProps) {
  const { format } = useDisplayCurrency();
  if (!ready) {
    if (reason === "no_holdings") {
      return (
        <Card className={cn("border-dashed border-2 border-[#d4a843]/30", className)}>
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-[#0f1a2e] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#d4a843]" />
                Import holdings to compare
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
                Target allocation is ready — add your portfolio to see gaps vs actuals.
              </p>
            </div>
            <Button asChild className="bg-[#1a2744] hover:bg-[#1a2744]/90 shrink-0">
              <Link to="/import">Import portfolio</Link>
            </Button>
          </CardContent>
        </Card>
      );
    }
    if (reason === "no_targets") {
      return (
        <Card className={cn("border-dashed border-2", className)}>
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-[#0f1a2e]">Create goals for a target mix</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Goal timelines drive equity vs debt recommendations — then we compare to holdings.
              </p>
            </div>
            <Button asChild variant="outline" className="shrink-0">
              <Link to="/goals">Open Goals</Link>
            </Button>
          </CardContent>
        </Card>
      );
    }
    return null;
  }

  if (actions.length === 0) {
    return (
      <Card className={cn("border-emerald-200 bg-emerald-50/40", className)}>
        <CardContent className="p-5 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <p className="font-semibold text-emerald-800">Portfolio matches your target mix</p>
            <p className="text-sm text-emerald-700/80">
              Actual holdings are within ~3% of goal-based allocation across asset classes.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const increases = actions.filter((a) => a.action === "increase");
  const decreases = actions.filter((a) => a.action === "decrease");

  return (
    <Card className={cn("border-[#d4a843]/25", className)}>
      <CardHeader className="pb-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <PieChart className="w-4 h-4 text-[#d4a843]" />
            Allocation gaps
          </CardTitle>
          <span className="text-xs text-muted-foreground">
            ~{totalAbsDiffPct}% total drift · {actions.length} class
            {actions.length === 1 ? "" : "es"} off target
          </span>
        </div>
        {variant === "compact" && (
          <p className="text-sm text-muted-foreground">
            Move money toward underweight classes — search funds or trim overweight holdings.
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {actions.map((gap) => (
          <div
            key={gap.assetClass}
            className={cn(
              "rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center gap-3",
              gap.action === "increase"
                ? "bg-emerald-50/60 border-emerald-200/80"
                : "bg-amber-50/60 border-amber-200/80",
            )}
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-0">
              {gap.action === "increase" ? (
                <ArrowUpRight className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              ) : (
                <ArrowDownRight className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-sm text-[#0f1a2e]">
                  {assetClassLabels[gap.assetClass] ?? gap.assetClass}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Actual {gap.actualPct}% · Target {gap.targetPct}% ·{" "}
                  {gap.action === "increase" ? "Add" : "Trim"} ~
                  {format(gap.amountToMove)}
                </p>
                {gap.action === "increase" && gap.mfHintLabel && variant === "full" && (
                  <p className="text-xs text-emerald-700 mt-1">
                    Suggested: browse {gap.mfHintLabel}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {gap.primaryCta === "search_funds" && gap.mfSearchPath && (
                <Button asChild size="sm" className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                  <Link to={gap.mfSearchPath}>
                    <Search className="w-3.5 h-3.5 mr-1.5" />
                    Find funds
                  </Link>
                </Button>
              )}
              {gap.primaryCta === "review_holdings" && (
                <Button asChild size="sm" variant="outline">
                  <Link to={gap.holdingsPath}>
                    <Landmark className="w-3.5 h-3.5 mr-1.5" />
                    Review holdings
                  </Link>
                </Button>
              )}
            </div>
          </div>
        ))}

        {variant === "compact" && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button asChild variant="outline" size="sm">
              <Link to="/allocation">
                Full allocation view
              </Link>
            </Button>
            {increases.length > 0 && increases[0].mfSearchPath && (
              <Button asChild size="sm" className="bg-[#1a2744] hover:bg-[#1a2744]/90">
                <Link to={increases[0].mfSearchPath}>
                  Fill largest gap
                </Link>
              </Button>
            )}
            {decreases.length > 0 && increases.length === 0 && (
              <Button asChild size="sm" variant="outline">
                <Link to="/assets">Review overweight</Link>
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
