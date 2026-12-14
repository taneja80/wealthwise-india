import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, KeyRound } from "lucide-react";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = useMemo(() => params.get("token")?.trim() ?? "", [params]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");

  const confirmMutation = trpc.localAuth.confirmPasswordReset.useMutation({
    onSuccess: (data) => {
      setPassword("");
      setConfirm("");
      if (data.success) {
        setDoneMessage(data.message);
        setError("");
      } else {
        setError(data.error ?? "Reset failed");
      }
    },
    onError: (err) => {
      setPassword("");
      setConfirm("");
      setError(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!token) {
      setError("This reset link is missing a token. Request a new one from the sign-in page.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      setError("Password must include uppercase, lowercase, a digit, and a special character");
      return;
    }
    confirmMutation.mutate({ token, newPassword: password });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0f1a2e] via-[#1a2744] to-[#0f1a2e] relative overflow-hidden">
      <div className="absolute top-0 left-0 w-96 h-96 bg-[#d4a843]/10 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#d4a843]/10 rounded-full blur-3xl translate-x-1/2 translate-y-1/2" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md px-4"
      >
        <Link to="/login" className="inline-flex items-center gap-2 text-white/60 hover:text-white mb-8 transition-colors text-sm">
          <ArrowRight className="w-4 h-4 rotate-180" />
          Back to Sign In
        </Link>

        <Card className="border-white/10 bg-white/95 backdrop-blur-xl shadow-2xl">
          <CardHeader className="text-center pb-4">
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#1a2744] to-[#2a3a5c] flex items-center justify-center mx-auto mb-4">
              <KeyRound className="w-7 h-7 text-[#d4a843]" />
            </div>
            <CardTitle className="text-xl text-[#0f1a2e]">Choose a new password</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {doneMessage ? "You can sign in with your new password" : "Use the link from your email to continue"}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {doneMessage ? (
              <div className="space-y-3 text-center">
                <p className="text-sm text-emerald-600 font-medium">{doneMessage}</p>
                <Button asChild className="w-full bg-[#1a2744] hover:bg-[#1a2744]/90">
                  <Link to="/login">Sign In</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                {!token && (
                  <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded-lg">
                    No reset token found in this link. Request a new password reset from the sign-in page.
                  </p>
                )}
                <div className="space-y-2">
                  <Label htmlFor="new-password">New password</Label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Min 8 chars, A-z, 0-9, special"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Confirm password</Label>
                  <Input
                    id="confirm-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Re-enter your new password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                  />
                </div>
                {error && <p className="text-xs text-red-500 bg-red-50 p-2 rounded-lg">{error}</p>}
                <Button
                  type="submit"
                  disabled={confirmMutation.isPending || !token}
                  className="w-full bg-[#1a2744] hover:bg-[#1a2744]/90"
                >
                  {confirmMutation.isPending ? "Updating..." : "Update password"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
