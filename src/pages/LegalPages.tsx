import { Link } from "react-router";
import { ArrowLeft, ShieldCheck, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function LegalShell({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof FileText;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f8f9fc] py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-[#0f1a2e] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>

        <Card>
          <CardHeader>
            <CardTitle className="text-2xl text-[#0f1a2e] flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#1a2744] flex items-center justify-center">
                <Icon className="w-4 h-4 text-[#d4a843]" />
              </div>
              {title}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-slate-700 leading-relaxed">
            {children}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms of Service" icon={FileText}>
      <p className="text-xs text-muted-foreground">Effective: December 2026</p>
      <p>
        WealthWise India provides personal financial planning, projection, and educational analysis
        tools designed for Indian households.
      </p>
      <h2 className="font-semibold text-[#0f1a2e] text-base pt-2">1. Educational Purpose Only</h2>
      <p>
        All calculations, tax estimates, asset allocation models, AI advisor responses, and
        retirement projections are for informational and educational purposes only. WealthWise India
        is not a SEBI-registered investment advisor, tax consultant, or fiduciary. Consult a
        qualified professional before making investment or tax decisions.
      </p>
      <h2 className="font-semibold text-[#0f1a2e] text-base pt-2">2. User Responsibility</h2>
      <p>
        You are responsible for the accuracy of the financial data you enter and for safeguarding
        your login credentials. Projections depend on assumptions (returns, inflation, tax slabs)
        that may differ from actual market or regulatory outcomes.
      </p>
      <h2 className="font-semibold text-[#0f1a2e] text-base pt-2">3. Market Data &amp; Availability</h2>
      <p>
        Mutual fund NAVs, equity quotes, and currency rates come from third-party public feeds and
        may experience delays or temporary unavailability.
      </p>
    </LegalShell>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy" icon={ShieldCheck}>
      <p className="text-xs text-muted-foreground">Effective: December 2026</p>
      <p>
        Your privacy matters. This policy explains what information WealthWise India stores and how
        you can control it.
      </p>
      <h2 className="font-semibold text-[#0f1a2e] text-base pt-2">1. Data We Collect</h2>
      <p>
        We store your account email, display name, authentication identifier (hashed password or
        optional Google OAuth link via Supabase Auth), and the financial profile, goals, holdings,
        tax preferences, and planning inputs you choose to save.
      </p>
      <h2 className="font-semibold text-[#0f1a2e] text-base pt-2">2. How Your Data Is Used</h2>
      <p>
        Your data is used strictly to compute your financial projections, dashboard insights, and
        optional AI advisor replies (when an LLM provider is configured). We do not sell or share
        your personal financial records for advertising.
      </p>
      <h2 className="font-semibold text-[#0f1a2e] text-base pt-2">3. Data Portability &amp; Deletion</h2>
      <p>
        You can export your stored data to CSV at any time from the Dashboard, or permanently delete
        your account and all associated financial records.
      </p>
    </LegalShell>
  );
}
