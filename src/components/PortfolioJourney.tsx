import { Link } from "react-router";
import { CheckCircle2, Upload, Landmark, PieChart, BarChart3 } from "lucide-react";
import { portfolioSteps, type PortfolioStepId } from "@/lib/nav";
import { cn } from "@/lib/utils";

type PortfolioJourneyProps = {
  active: PortfolioStepId;
  hasHoldings?: boolean;
  hasGaps?: boolean;
  className?: string;
};

const stepIcons: Record<PortfolioStepId, typeof Upload> = {
  import: Upload,
  holdings: Landmark,
  align: PieChart,
  funds: BarChart3,
};

function isStepDone(
  stepId: PortfolioStepId,
  active: PortfolioStepId,
  hasHoldings: boolean,
): boolean {
  const order: PortfolioStepId[] = ["import", "holdings", "align", "funds"];
  const activeIdx = order.indexOf(active);
  const stepIdx = order.indexOf(stepId);
  if (stepId === "import") return hasHoldings;
  if (stepId === "holdings") return hasHoldings && activeIdx > stepIdx;
  if (stepId === "align") return hasHoldings && activeIdx > stepIdx;
  return false;
}

/**
 * Compact Import → Holdings → Align → Funds path indicator.
 */
export function PortfolioJourney({
  active,
  hasHoldings = false,
  className,
}: PortfolioJourneyProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[#d4a843]/25 bg-gradient-to-r from-[#d4a843]/8 via-transparent to-[#1a2744]/5 px-4 py-3",
        className,
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground mb-2.5">
        Portfolio path
      </p>
      <ol className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-0">
        {portfolioSteps.map((step, index) => {
          const isActive = step.id === active;
          const isDone = isStepDone(step.id, active, hasHoldings);
          const Icon = stepIcons[step.id];

          return (
            <li key={step.id} className="flex items-center flex-1 min-w-0">
              {index > 0 && (
                <div
                  className={cn(
                    "hidden sm:block h-px w-4 mx-1.5 shrink-0",
                    hasHoldings || index <= 1 ? "bg-[#d4a843]/50" : "bg-border",
                  )}
                  aria-hidden
                />
              )}
              <Link
                to={step.path}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-2 transition-colors min-w-0 flex-1",
                  isActive
                    ? "bg-white/80 shadow-sm ring-1 ring-[#d4a843]/25"
                    : "hover:bg-white/50",
                )}
              >
                <span
                  className={cn(
                    "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
                    isActive
                      ? "bg-[#1a2744] text-[#d4a843]"
                      : isDone
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {isDone && !isActive ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "text-sm font-semibold truncate",
                        isActive ? "text-[#0f1a2e]" : "text-muted-foreground",
                      )}
                    >
                      {step.label}
                    </span>
                    {isActive && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#d4a843]">
                        Here
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground block truncate">
                    {step.description}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
