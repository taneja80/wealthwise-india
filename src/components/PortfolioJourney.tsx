import { Link } from "react-router";
import { CheckCircle2, Upload, Landmark } from "lucide-react";
import { portfolioSteps, type PortfolioStepId } from "@/lib/nav";
import { cn } from "@/lib/utils";

type PortfolioJourneyProps = {
  active: PortfolioStepId;
  hasHoldings?: boolean;
  className?: string;
};

/**
 * Compact Import → Holdings path indicator shared by portfolio pages.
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
          const isDone = step.id === "import" && hasHoldings;
          const Icon = step.id === "import" ? Upload : Landmark;

          return (
            <li key={step.id} className="flex items-center flex-1 min-w-0">
              {index > 0 && (
                <div
                  className={cn(
                    "hidden sm:block h-px w-6 mx-2 shrink-0",
                    hasHoldings || active === "holdings" ? "bg-[#d4a843]/50" : "bg-border",
                  )}
                  aria-hidden
                />
              )}
              <Link
                to={step.path}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors min-w-0 flex-1",
                  isActive
                    ? "bg-white/80 shadow-sm ring-1 ring-[#d4a843]/25"
                    : "hover:bg-white/50",
                )}
              >
                <span
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                    isActive
                      ? "bg-[#1a2744] text-[#d4a843]"
                      : isDone
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {isDone && !isActive ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Icon className="w-4 h-4" />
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
