import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Target,
  TrendingUp,
  PieChart,
  MessageSquare,
  User,
  Calculator,
  Landmark,
  Shield,
  Upload,
  Banknote,
  Globe,
  BarChart3,
  GitCompareArrows,
  CalendarClock,
  Users,
  Coins,
  WalletCards,
  ClipboardCheck,
  KeyRound,
} from "lucide-react";

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  description?: string;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

/**
 * Grouped navigation — mirrors the customer journey:
 * Overview → Plan → Portfolio → Tools → Account
 */
export const navGroups: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        label: "Dashboard",
        path: "/dashboard",
        icon: LayoutDashboard,
        description: "Health score, insights, and next steps",
      },
    ],
  },
  {
    id: "plan",
    label: "Plan",
    items: [
      {
        label: "Goals",
        path: "/goals",
        icon: Target,
        description: "Track SIPs and goal progress",
      },
      {
        label: "Cash Flow",
        path: "/cash-flow",
        icon: TrendingUp,
        description: "30-year income and savings forecast",
      },
      {
        label: "Retirement",
        path: "/retirement",
        icon: Shield,
        description: "Corpus and SIP needed to retire",
      },
      {
        label: "Tax Planning",
        path: "/tax-planning",
        icon: Calculator,
        description: "Guided old vs new regime workflow",
      },
      {
        label: "Action Hub",
        path: "/action-hub",
        icon: ClipboardCheck,
        description: "LTCG harvesting, NRI guardrails & checklist",
      },
    ],
  },
  {
    id: "portfolio",
    label: "Portfolio",
    items: [
      {
        label: "Import",
        path: "/import",
        icon: Upload,
        description: "Paste CAS or broker statements",
      },
      {
        label: "Holdings",
        path: "/assets",
        icon: Landmark,
        description: "Review imported investments",
      },
      {
        label: "Allocation",
        path: "/allocation",
        icon: PieChart,
        description: "Target mix vs actual holdings",
      },
      {
        label: "MF Search",
        path: "/mf-search",
        icon: BarChart3,
        description: "Search Indian mutual funds",
      },
      {
        label: "Expenses",
        path: "/expenses",
        icon: Coins,
        description: "Monthly category spend",
      },
      {
        label: "Recurring",
        path: "/recurring",
        icon: CalendarClock,
        description: "SIPs, EMIs, and subscriptions",
      },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    items: [
      {
        label: "SIP Calculator",
        path: "/sip-calculator",
        icon: TrendingUp,
        description: "Project SIP growth",
      },
      {
        label: "EMI Calculator",
        path: "/emi-calculator",
        icon: Banknote,
        description: "Loan EMI and amortization",
      },
      {
        label: "What-If",
        path: "/what-if",
        icon: GitCompareArrows,
        description: "Compare planning scenarios",
      },
      {
        label: "Currency",
        path: "/currency",
        icon: Globe,
        description: "Convert FX to INR",
      },
      {
        label: "Advisor",
        path: "/advisor",
        icon: MessageSquare,
        description: "Ask Gemini about your plan",
      },
    ],
  },
  {
    id: "account",
    label: "Account",
    items: [
      {
        label: "Profile",
        path: "/profile-setup",
        icon: User,
        description: "Age, family, city",
      },
      {
        label: "Financial Profile",
        path: "/financial-profile",
        icon: WalletCards,
        description: "Income, expenses, assets",
      },
      {
        label: "Family",
        path: "/family",
        icon: Users,
        description: "Household members",
      },
      {
        label: "Security & Backup",
        path: "/account-security",
        icon: KeyRound,
        description: "Password, JSON backup & nominee map",
      },
    ],
  },
];

export const flatNavItems: NavItem[] = navGroups.flatMap((g) => g.items);

export const setupSteps = [
  {
    step: 1,
    label: "Set Up Profile",
    description: "Age, profession, family details",
    path: "/profile-setup",
  },
  {
    step: 2,
    label: "Financial Details",
    description: "Income, expenses, assets & liabilities",
    path: "/financial-profile",
  },
  {
    step: 3,
    label: "Create First Goal",
    description: "Retirement, home, education, etc.",
    path: "/goals",
  },
] as const;

/** Import → Holdings → Align → Funds — portfolio / MF journey */
export const portfolioSteps = [
  {
    id: "import",
    label: "Import",
    description: "Paste CAS / CSV holdings",
    path: "/import",
  },
  {
    id: "holdings",
    label: "Holdings",
    description: "Review values, SIPs & returns",
    path: "/assets",
  },
  {
    id: "align",
    label: "Align",
    description: "Target mix vs actuals",
    path: "/allocation",
  },
  {
    id: "funds",
    label: "Funds",
    description: "Find MFs to fill gaps",
    path: "/mf-search",
  },
] as const;

export type PortfolioStepId = (typeof portfolioSteps)[number]["id"];

/**
 * In-page Tax Planning journey — Income → Deductions → Compare → Act.
 * Paths are section anchors on `/tax-planning`.
 */
export const taxSteps = [
  {
    id: "income",
    label: "Income",
    description: "From Financial Profile",
  },
  {
    id: "deductions",
    label: "Deductions",
    description: "80C, 80D, NPS, HRA",
  },
  {
    id: "compare",
    label: "Compare",
    description: "Old vs new regime",
  },
  {
    id: "act",
    label: "Next steps",
    description: "Save & act on tips",
  },
] as const;

export type TaxStepId = (typeof taxSteps)[number]["id"];

/**
 * Cross-page Plan journey — Goals → Cash Flow → Retirement.
 * Complements in-page Tax / Portfolio steppers.
 */
export const planSteps = [
  {
    id: "goals",
    label: "Goals",
    description: "SIPs and timelines",
    path: "/goals",
  },
  {
    id: "cash-flow",
    label: "Cash Flow",
    description: "30-year forecast",
    path: "/cash-flow",
  },
  {
    id: "retirement",
    label: "Retirement",
    description: "Corpus & SIP needed",
    path: "/retirement",
  },
] as const;

export type PlanStepId = (typeof planSteps)[number]["id"];
