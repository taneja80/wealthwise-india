import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { lazy, Suspense, type ReactNode } from "react";
import { AppLayout } from "./components/Navigation";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { useAuth } from "./hooks/useAuth";
import { TermsPage, PrivacyPage } from "./pages/LegalPages";

const Home = lazy(() => import("./pages/Home"));
const Login = lazy(() => import("./pages/Login"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ProfileSetup = lazy(() => import("./pages/ProfileSetup"));
const FinancialProfile = lazy(() => import("./pages/FinancialProfile"));
const GoalsPage = lazy(() => import("./pages/GoalsPage"));
const CashFlowPage = lazy(() => import("./pages/CashFlowPage"));
const AllocationPage = lazy(() => import("./pages/AllocationPage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const TaxPage = lazy(() => import("./pages/TaxPage"));
const AssetPage = lazy(() => import("./pages/AssetPage"));
const RetirementPage = lazy(() => import("./pages/RetirementPage"));
const ImportPage = lazy(() => import("./pages/ImportPage"));
const SIPCalculatorPage = lazy(() => import("./pages/SIPCalculatorPage"));
const EMICalculatorPage = lazy(() => import("./pages/EMICalculatorPage"));
const CurrencyPage = lazy(() => import("./pages/CurrencyPage"));
const MFSearchPage = lazy(() => import("./pages/MFSearchPage"));
const WhatIfPage = lazy(() => import("./pages/WhatIfPage"));
const RecurringPage = lazy(() => import("./pages/RecurringPage"));
const FamilyPage = lazy(() => import("./pages/FamilyPage"));
const ExpensesPage = lazy(() => import("./pages/ExpensesPage"));
const ActionHubPage = lazy(() => import("./pages/ActionHubPage"));
const AccountSecurityPage = lazy(() => import("./pages/AccountSecurityPage"));

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#d4a843] border-t-transparent" />
    </div>
  );
}

function withSuspense(element: ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#d4a843] border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

const router = createBrowserRouter([
  { path: "/", element: withSuspense(<Home />) },
  { path: "/login", element: withSuspense(<Login />) },
  { path: "/auth/callback", element: withSuspense(<AuthCallback />) },
  { path: "/reset-password", element: withSuspense(<ResetPassword />) },
  { path: "/terms", element: <TermsPage /> },
  { path: "/privacy", element: <PrivacyPage /> },
  {
    element: <AppLayout />,
    children: [
      { path: "/dashboard", element: withSuspense(<ProtectedRoute><Dashboard /></ProtectedRoute>) },
      { path: "/profile-setup", element: withSuspense(<ProtectedRoute><ProfileSetup /></ProtectedRoute>) },
      { path: "/financial-profile", element: withSuspense(<ProtectedRoute><FinancialProfile /></ProtectedRoute>) },
      { path: "/goals", element: withSuspense(<ProtectedRoute><GoalsPage /></ProtectedRoute>) },
      { path: "/cash-flow", element: withSuspense(<ProtectedRoute><CashFlowPage /></ProtectedRoute>) },
      { path: "/allocation", element: withSuspense(<ProtectedRoute><AllocationPage /></ProtectedRoute>) },
      { path: "/advisor", element: withSuspense(<ProtectedRoute><ChatPage /></ProtectedRoute>) },
      { path: "/tax-planning", element: withSuspense(<ProtectedRoute><TaxPage /></ProtectedRoute>) },
      { path: "/assets", element: withSuspense(<ProtectedRoute><AssetPage /></ProtectedRoute>) },
      { path: "/retirement", element: withSuspense(<ProtectedRoute><RetirementPage /></ProtectedRoute>) },
      { path: "/import", element: withSuspense(<ProtectedRoute><ImportPage /></ProtectedRoute>) },
      { path: "/sip-calculator", element: withSuspense(<ProtectedRoute><SIPCalculatorPage /></ProtectedRoute>) },
      { path: "/emi-calculator", element: withSuspense(<ProtectedRoute><EMICalculatorPage /></ProtectedRoute>) },
      { path: "/currency", element: withSuspense(<ProtectedRoute><CurrencyPage /></ProtectedRoute>) },
      { path: "/mf-search", element: withSuspense(<ProtectedRoute><MFSearchPage /></ProtectedRoute>) },
      { path: "/what-if", element: withSuspense(<ProtectedRoute><WhatIfPage /></ProtectedRoute>) },
      { path: "/recurring", element: withSuspense(<ProtectedRoute><RecurringPage /></ProtectedRoute>) },
      { path: "/family", element: withSuspense(<ProtectedRoute><FamilyPage /></ProtectedRoute>) },
      { path: "/expenses", element: withSuspense(<ProtectedRoute><ExpensesPage /></ProtectedRoute>) },
      { path: "/action-hub", element: withSuspense(<ProtectedRoute><ActionHubPage /></ProtectedRoute>) },
      { path: "/account-security", element: withSuspense(<ProtectedRoute><AccountSecurityPage /></ProtectedRoute>) },
    ],
  },
  { path: "*", element: withSuspense(<NotFound />) },
]);

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  );
}
