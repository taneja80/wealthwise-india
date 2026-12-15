import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { COUNTRIES, COUNTRY_LABELS } from "@contracts/constants";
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
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileJson,
  KeyRound,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";

type SecTab = "security" | "backup" | "nominees";
const VALID_TABS = new Set<SecTab>(["security", "backup", "nominees"]);

const ACCOUNT_MAP_TYPES = [
  "Brokerage / Demat",
  "Mutual Funds",
  "NRE / NRO Bank",
  "Offshore Bank",
  "EPF / PPF / NPS / MPF",
  "Term / Health Insurance",
  "Property / Real Estate",
  "Will / Trust Vault",
  "Other",
];

type BackupPreview = {
  version: 1;
  app: "wealthwise-india";
  exportedAt?: string;
  backup: {
    userProfile?: unknown;
    financialProfile?: unknown;
    goals?: unknown[];
    assetHoldings?: unknown[];
    recurringTransactions?: unknown[];
    familyMembers?: unknown[];
    expenseBreakdown?: unknown[];
    netWorthSnapshots?: unknown[];
    nomineeRegistry?: unknown[];
  };
};

export default function AccountSecurityPage() {
  const { user } = useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as SecTab | null;
  const activeTab: SecTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : "security";

  const { data: me } = trpc.localAuth.me.useQuery(undefined, { enabled: !!user });
  const { data: nominees = [], isLoading: nomineesLoading } = trpc.account.listNominees.useQuery(
    undefined,
    { enabled: !!user },
  );

  // ---- Change Password state ----
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteText, setDeleteText] = useState("");

  const changePasswordMut = trpc.localAuth.changePassword.useMutation({
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      void utils.localAuth.me.invalidate();
      toast.success(res.message);
    },
    onError: (err) => toast.error(err.message || "Could not update password"),
  });

  const deleteAccountMut = trpc.account.deleteAccount.useMutation({
    onSuccess: () => {
      toast.success("Account deleted");
      void utils.localAuth.me.invalidate();
      navigate("/");
    },
    onError: (err) => toast.error(err.message || "Could not delete account"),
  });

  // ---- JSON Backup & Restore state ----
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null);
  const [backupFileName, setBackupFileName] = useState<string>("");
  const [confirmRestore, setConfirmRestore] = useState(false);

  const exportBackupQuery = trpc.account.exportJsonBackup.useQuery(undefined, {
    enabled: false,
  });

  const restoreBackupMut = trpc.account.restoreJsonBackup.useMutation({
    onSuccess: async (res) => {
      await utils.invalidate();
      setBackupPreview(null);
      setBackupFileName("");
      setConfirmRestore(false);
      toast.success(
        `Restored ${res.counts.holdings} holding(s), ${res.counts.goals} goal(s), and ${res.counts.nominees} nominee record(s).`,
      );
    },
    onError: (err) => toast.error(err.message || "Backup restore failed"),
  });

  // ---- Nominee Registry state ----
  const [editingNomineeId, setEditingNomineeId] = useState<number | null>(null);
  const [nomForm, setNomForm] = useState({
    institution: "",
    accountType: "Brokerage / Demat",
    country: "IN",
    nomineeName: "",
    relationship: "",
    nomineeSharePct: 100,
    contactOrNotes: "",
    verifiedAt: "",
  });

  const upsertNomineeMut = trpc.account.upsertNominee.useMutation({
    onSuccess: () => {
      setEditingNomineeId(null);
      setNomForm({
        institution: "",
        accountType: "Brokerage / Demat",
        country: "IN",
        nomineeName: "",
        relationship: "",
        nomineeSharePct: 100,
        contactOrNotes: "",
        verifiedAt: "",
      });
      void utils.account.listNominees.invalidate();
      toast.success(editingNomineeId ? "Nominee entry updated" : "Nominee entry added");
    },
    onError: (err) => toast.error(err.message || "Could not save nominee entry"),
  });

  const deleteNomineeMut = trpc.account.deleteNominee.useMutation({
    onSuccess: () => {
      void utils.account.listNominees.invalidate();
      toast.success("Nominee entry removed");
    },
    onError: (err) => toast.error(err.message || "Could not remove nominee entry"),
  });

  const handleTabChange = (next: string) => {
    if (VALID_TABS.has(next as SecTab)) {
      setSearchParams({ tab: next });
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match");
      return;
    }
    changePasswordMut.mutate({
      currentPassword: me?.hasPassword ? currentPassword : undefined,
      newPassword,
    });
  };

  const handleDownloadBackup = async () => {
    const res = await exportBackupQuery.refetch();
    if (!res.data) {
      toast.error("Could not generate backup");
      return;
    }
    const { filename, ...portable } = res.data;
    const blob = new Blob([JSON.stringify(portable, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded ${filename}`);
  };

  const handleBackupFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? "")) as BackupPreview;
        if (parsed?.version !== 1 || parsed?.app !== "wealthwise-india" || !parsed.backup) {
          toast.error("Invalid WealthWise JSON backup file");
          return;
        }
        setBackupPreview(parsed);
        setBackupFileName(file.name);
        setConfirmRestore(false);
      } catch {
        toast.error("Could not parse JSON file");
      }
    };
    reader.readAsText(file);
  };

  const handleSaveNominee = (e: React.FormEvent) => {
    e.preventDefault();
    upsertNomineeMut.mutate({
      id: editingNomineeId ?? undefined,
      institution: nomForm.institution,
      accountType: nomForm.accountType,
      country: nomForm.country,
      nomineeName: nomForm.nomineeName,
      relationship: nomForm.relationship || undefined,
      nomineeSharePct: Number(nomForm.nomineeSharePct) || 100,
      contactOrNotes: nomForm.contactOrNotes || undefined,
      verifiedAt: nomForm.verifiedAt || undefined,
    });
  };

  const startEditNominee = (entry: (typeof nominees)[number]) => {
    setEditingNomineeId(entry.id);
    setNomForm({
      institution: entry.institution,
      accountType: entry.accountType,
      country: entry.country,
      nomineeName: entry.nomineeName,
      relationship: entry.relationship ?? "",
      nomineeSharePct: entry.nomineeSharePct,
      contactOrNotes: entry.contactOrNotes ?? "",
      verifiedAt: entry.verifiedAt ?? "",
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-[#1a2744] flex items-center justify-center">
                <KeyRound className="w-4 h-4 text-[#d4a843]" />
              </div>
              <h1 className="text-2xl font-bold text-[#0f1a2e]">
                Account Security, Portability &amp; Estate Map
              </h1>
            </div>
            <p className="text-muted-foreground text-sm">
              Manage your password, download or restore portable JSON backups, and maintain a non-sensitive nominee registry.
            </p>
          </div>
          {me && (
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline">{me.email}</Badge>
              {me.hasPassword && <Badge variant="outline">Password Enabled</Badge>}
              {me.hasGoogleLink && <Badge variant="outline">Google Linked</Badge>}
            </div>
          )}
        </div>
      </motion.div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList>
          <TabsTrigger value="security" className="gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Password &amp; Security
          </TabsTrigger>
          <TabsTrigger value="backup" className="gap-1.5">
            <FileJson className="w-3.5 h-3.5" />
            JSON Backup &amp; Restore
          </TabsTrigger>
          <TabsTrigger value="nominees" className="gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Estate &amp; Nominee Registry ({nominees.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Password & Account Security */}
        <TabsContent value="security" className="space-y-4 mt-0">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">
                {me?.hasPassword ? "Change Password" : "Set Account Password"}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Updating your password immediately invalidates any older sessions on other devices while keeping this browser signed in.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
                {me?.hasPassword && (
                  <div className="space-y-1.5">
                    <Label htmlFor="curr-pwd">Current Password</Label>
                    <Input
                      id="curr-pwd"
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="new-pwd">New Password</Label>
                  <Input
                    id="new-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    At least 8 characters with uppercase, lowercase, number, and symbol.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="conf-pwd">Confirm New Password</Label>
                  <Input
                    id="conf-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={changePasswordMut.isPending}
                  className="bg-[#1a2744] hover:bg-[#1a2744]/90"
                >
                  {changePasswordMut.isPending
                    ? "Updating..."
                    : me?.hasPassword
                      ? "Update Password"
                      : "Set Password"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-red-200 bg-red-50/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-red-700 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4" />
                Delete Account &amp; All Data
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Permanently erase your account, holdings, goals, plans, and nominee registry. Download a JSON backup first if you may return later.
              </p>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Input
                placeholder='Type "DELETE" to confirm'
                className="max-w-xs h-9 bg-white"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
              />
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteText !== "DELETE" || deleteAccountMut.isPending}
                onClick={() => deleteAccountMut.mutate({ confirmation: "DELETE" })}
              >
                {deleteAccountMut.isPending ? "Deleting..." : "Permanently Delete Account"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: JSON Backup & Restore */}
        <TabsContent value="backup" className="space-y-4 mt-0">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Download className="w-4 h-4 text-[#d4a843]" />
                  Export Portable JSON Backup
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-muted-foreground">
                <p>
                  Downloads a self-contained `.json` snapshot of your User Profile (residency &amp; currency), Financial Profile, Goals, Holdings, Tax settings, Multi-Location Retirement model, Expenses, Recurring items, Snapshots, Checklist, and Nominee Registry.
                </p>
                <Button
                  onClick={handleDownloadBackup}
                  disabled={exportBackupQuery.isFetching}
                  className="bg-[#1a2744] hover:bg-[#1a2744]/90"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  {exportBackupQuery.isFetching ? "Preparing Backup..." : "Download Full JSON Backup"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#d4a843]" />
                  Restore from JSON Backup
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-muted-foreground">
                <p>
                  Select a previously exported `wealthwise-backup-*.json` file to preview its contents and restore your workspace cleanly across accounts or environments.
                </p>
                <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-md border bg-white hover:bg-muted/50 text-[#0f1a2e]">
                  <Upload className="w-3.5 h-3.5" />
                  Select Backup .json File
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={handleBackupFileSelect}
                  />
                </label>
              </CardContent>
            </Card>
          </div>

          {backupPreview && (
            <Card className="border-[#d4a843]/40 bg-amber-50/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Ready to Restore: {backupFileName}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded bg-white border">
                    <div className="text-muted-foreground">Holdings</div>
                    <div className="font-bold text-sm">
                      {backupPreview.backup.assetHoldings?.length ?? 0}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-white border">
                    <div className="text-muted-foreground">Goals</div>
                    <div className="font-bold text-sm">
                      {backupPreview.backup.goals?.length ?? 0}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-white border">
                    <div className="text-muted-foreground">Nominees</div>
                    <div className="font-bold text-sm">
                      {backupPreview.backup.nomineeRegistry?.length ?? 0}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-white border">
                    <div className="text-muted-foreground">Snapshots &amp; Txns</div>
                    <div className="font-bold text-sm">
                      {(backupPreview.backup.netWorthSnapshots?.length ?? 0) +
                        (backupPreview.backup.recurringTransactions?.length ?? 0)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Checkbox
                    id="confirm-restore"
                    checked={confirmRestore}
                    onCheckedChange={(v) => setConfirmRestore(v === true)}
                  />
                  <Label htmlFor="confirm-restore" className="text-xs text-[#0f1a2e]">
                    I understand restoring will replace my current portfolio, plans, and nominee data on this account.
                  </Label>
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={!confirmRestore || restoreBackupMut.isPending}
                    onClick={() => restoreBackupMut.mutate(backupPreview as never)}
                    className="bg-[#1a2744] hover:bg-[#1a2744]/90"
                  >
                    {restoreBackupMut.isPending ? "Restoring..." : "Restore Backup Now"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setBackupPreview(null);
                      setBackupFileName("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tab 3: Estate & Nominee Registry */}
        <TabsContent value="nominees" className="space-y-4 mt-0">
          <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50/60 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Zero-Secrets Policy:</strong> Never enter bank/demat account numbers, card numbers, PINs, or passwords here. Store only the institution, account type, nominee name, share %, and where physical documents or RM contacts live.
            </div>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">
                {editingNomineeId ? "Edit Nominee Record" : "Add Institution & Nominee Record"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveNominee} className="grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4 space-y-1">
                  <Label className="text-xs">Institution / Platform</Label>
                  <Input
                    className="h-9"
                    placeholder="e.g., Interactive Brokers HK / HDFC / EPFO"
                    value={nomForm.institution}
                    onChange={(e) => setNomForm({ ...nomForm, institution: e.target.value })}
                    required
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <Label className="text-xs">Account Type</Label>
                  <Select
                    value={nomForm.accountType}
                    onValueChange={(v) => setNomForm({ ...nomForm, accountType: v })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_MAP_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Country</Label>
                  <Select
                    value={nomForm.country}
                    onValueChange={(v) => setNomForm({ ...nomForm, country: v })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <Label className="text-xs">Nominee Name</Label>
                  <Input
                    className="h-9"
                    placeholder="Full name"
                    value={nomForm.nomineeName}
                    onChange={(e) => setNomForm({ ...nomForm, nomineeName: e.target.value })}
                    required
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <Label className="text-xs">Relationship</Label>
                  <Input
                    className="h-9"
                    placeholder="Spouse / Child / Parent"
                    value={nomForm.relationship}
                    onChange={(e) => setNomForm({ ...nomForm, relationship: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Share %</Label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    className="h-9"
                    value={nomForm.nomineeSharePct}
                    onChange={(e) =>
                      setNomForm({
                        ...nomForm,
                        nomineeSharePct: Math.min(100, Math.max(1, Number(e.target.value) || 100)),
                      })
                    }
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">Verified Date</Label>
                  <Input
                    type="date"
                    className="h-9 text-xs"
                    value={nomForm.verifiedAt}
                    onChange={(e) => setNomForm({ ...nomForm, verifiedAt: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-5 space-y-1">
                  <Label className="text-xs">RM Contact / Document Location Notes</Label>
                  <Input
                    className="h-9"
                    placeholder="e.g., Joint JTWROS; policy folder in home safe (no account #)"
                    value={nomForm.contactOrNotes}
                    onChange={(e) => setNomForm({ ...nomForm, contactOrNotes: e.target.value })}
                  />
                </div>

                <div className="sm:col-span-12 flex gap-2">
                  <Button
                    type="submit"
                    disabled={upsertNomineeMut.isPending}
                    className="bg-[#1a2744] hover:bg-[#1a2744]/90"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    {editingNomineeId ? "Save Changes" : "Add to Registry"}
                  </Button>
                  {editingNomineeId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditingNomineeId(null);
                        setNomForm({
                          institution: "",
                          accountType: "Brokerage / Demat",
                          country: "IN",
                          nomineeName: "",
                          relationship: "",
                          nomineeSharePct: 100,
                          contactOrNotes: "",
                          verifiedAt: "",
                        });
                      }}
                    >
                      Cancel Edit
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          {nomineesLoading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">Loading registry...</div>
          ) : nominees.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No nominee records yet. Map each bank, broker, insurance policy, and retirement account above so family members know where everything lives.
              </CardContent>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {nominees.map((entry) => (
                <Card key={entry.id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-sm text-[#0f1a2e]">{entry.institution}</h3>
                        <div className="flex flex-wrap gap-1 mt-1">
                          <Badge variant="outline" className="text-[10px]">
                            {entry.accountType}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {COUNTRY_LABELS[entry.country] ?? entry.country}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => startEditNominee(entry)}
                          aria-label={`Edit ${entry.institution}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-red-600"
                          onClick={() => deleteNomineeMut.mutate({ id: entry.id })}
                          aria-label={`Delete ${entry.institution}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="text-xs space-y-1 pt-1 border-t">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Nominee:</span>
                        <span className="font-medium text-[#0f1a2e]">
                          {entry.nomineeName}
                          {entry.relationship ? ` (${entry.relationship})` : ""} · {entry.nomineeSharePct}%
                        </span>
                      </div>
                      {entry.verifiedAt && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Verified:</span>
                          <span>{entry.verifiedAt}</span>
                        </div>
                      )}
                      {entry.contactOrNotes && (
                        <p className="text-[11px] text-muted-foreground pt-1">
                          {entry.contactOrNotes}
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
