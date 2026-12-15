import { useState } from "react";
import { Link, Navigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import { ArrowRight, Wallet, LogIn, UserPlus, Eye, EyeOff, KeyRound, ArrowLeft } from "lucide-react";
import { canStartGoogleOAuth, startGoogleOAuth } from "@/lib/google-oauth";

function GoogleGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function Login() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [googlePending, setGooglePending] = useState(false);

  const [forgotMode, setForgotMode] = useState<"idle" | "email" | "sent">("idle");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotMessage, setForgotMessage] = useState("");

  const oauthStatus = trpc.localAuth.oauthStatus.useQuery(undefined, {
    staleTime: 60_000,
    retry: false,
  });
  // Button only when both the Vite public client and the API can complete OAuth.
  const showGoogle = canStartGoogleOAuth() && oauthStatus.data?.google === true;

  const loginMutation = trpc.localAuth.login.useMutation({
    onSuccess: (data) => {
      setPassword("");
      if (data.success) {
        window.location.href = "/dashboard";
      } else {
        setError(data.error ?? "Login failed");
      }
    },
    onError: (err) => {
      setPassword("");
      setError(err.message);
    },
  });

  const registerMutation = trpc.localAuth.register.useMutation({
    onSuccess: (data) => {
      setPassword("");
      if (data.success) {
        window.location.href = "/profile-setup";
      } else {
        setError(data.error ?? "Registration failed");
      }
    },
    onError: (err) => {
      setPassword("");
      setError(err.message);
    },
  });

  const requestResetMutation = trpc.localAuth.requestPasswordReset.useMutation({
    onSuccess: (data) => {
      setForgotMode("sent");
      setForgotError("");
      setForgotMessage(data.message);
    },
    onError: (err) => setForgotError(err.message),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (mode === "login") {
      loginMutation.mutate({ email, password });
    } else {
      if (password.length < 8) {
        setError("Password must be at least 8 characters");
        return;
      }
      if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
        setError("Password must include uppercase, lowercase, a digit, and a special character");
        return;
      }
      registerMutation.mutate({ email, password, name: name || undefined });
    }
  };

  const isPending = loginMutation.isPending || registerMutation.isPending || googlePending;

  if (!authLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const exitForgotMode = () => {
    setForgotMode("idle");
    setForgotEmail("");
    setForgotError("");
    setForgotMessage("");
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setGooglePending(true);
    const result = await startGoogleOAuth();
    if (result.error) {
      setError(result.error);
      setGooglePending(false);
    }
    // On success the browser navigates away to Google / Supabase.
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
        <Link to="/" className="inline-flex items-center gap-2 text-white/60 hover:text-white mb-8 transition-colors text-sm">
          <ArrowRight className="w-4 h-4 rotate-180" />
          Back to Home
        </Link>

        <Card className="border-white/10 bg-white/95 backdrop-blur-xl shadow-2xl">
          <CardHeader className="text-center pb-4">
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#1a2744] to-[#2a3a5c] flex items-center justify-center mx-auto mb-4">
              {forgotMode !== "idle" ? (
                <KeyRound className="w-7 h-7 text-[#d4a843]" />
              ) : (
                <Wallet className="w-7 h-7 text-[#d4a843]" />
              )}
            </div>
            <CardTitle className="text-xl text-[#0f1a2e]">
              {forgotMode !== "idle" ? "Reset Password" : "Welcome to WealthWise"}
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {forgotMode === "email" && "Enter your email and we will send a reset link if an account exists"}
              {forgotMode === "sent" && "Check your inbox for the next step"}
              {forgotMode === "idle" && "Sign in to access your financial planning dashboard"}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {forgotMode === "email" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (forgotEmail) requestResetMutation.mutate({ email: forgotEmail });
                }}
                className="space-y-3"
              >
                <div className="space-y-2">
                  <Label>Email Address</Label>
                  <Input
                    type="email"
                    placeholder="you@example.com"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    required
                  />
                </div>
                {forgotError && <p className="text-xs text-red-500 bg-red-50 p-2 rounded-lg">{forgotError}</p>}
                <Button
                  type="submit"
                  className="w-full bg-[#1a2744] hover:bg-[#1a2744]/90"
                  disabled={requestResetMutation.isPending || !forgotEmail}
                >
                  {requestResetMutation.isPending ? "Sending..." : "Send reset link"}
                </Button>
                <button
                  type="button"
                  onClick={exitForgotMode}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mx-auto"
                >
                  <ArrowLeft className="w-3 h-3" /> Back to Sign In
                </button>
              </form>
            )}

            {forgotMode === "sent" && (
              <div className="space-y-3 text-center">
                <p className="text-sm text-muted-foreground">{forgotMessage}</p>
                <Button className="w-full bg-[#1a2744] hover:bg-[#1a2744]/90" onClick={exitForgotMode}>
                  Back to Sign In
                </Button>
              </div>
            )}

            {forgotMode === "idle" && (
              <>
                <Tabs value={mode} onValueChange={(v) => { setMode(v as "login" | "register"); setError(""); }}>
                  <TabsList className="w-full">
                    <TabsTrigger value="login" className="flex-1 gap-1">
                      <LogIn className="w-3.5 h-3.5" /> Sign In
                    </TabsTrigger>
                    <TabsTrigger value="register" className="flex-1 gap-1">
                      <UserPlus className="w-3.5 h-3.5" /> Get Started
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="login">
                    <form onSubmit={handleSubmit} className="space-y-3 mt-3">
                      <div className="space-y-2">
                        <Label htmlFor="login-email">Email</Label>
                        <Input
                          id="login-email"
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="login-password">Password</Label>
                          <button
                            type="button"
                            onClick={() => setForgotMode("email")}
                            className="text-xs text-[#d4a843] hover:text-[#b8923d] font-medium"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <Input
                            id="login-password"
                            type={showPassword ? "text" : "password"}
                            placeholder="Enter your password"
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
                      {error && <p className="text-xs text-red-500 bg-red-50 p-2 rounded-lg">{error}</p>}
                      <Button type="submit" disabled={isPending} className="w-full bg-[#1a2744] hover:bg-[#1a2744]/90">
                        {isPending ? "Signing in..." : "Sign In"}
                      </Button>
                    </form>
                  </TabsContent>

                  <TabsContent value="register">
                    <form onSubmit={handleSubmit} className="space-y-3 mt-3">
                      <div className="space-y-2">
                        <Label htmlFor="reg-name">Name (Optional)</Label>
                        <Input
                          id="reg-name"
                          placeholder="Your name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="reg-email">Email</Label>
                        <Input
                          id="reg-email"
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="reg-password">Password</Label>
                        <div className="relative">
                          <Input
                            id="reg-password"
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
                      {error && <p className="text-xs text-red-500 bg-red-50 p-2 rounded-lg">{error}</p>}
                      <Button type="submit" disabled={isPending} className="w-full bg-[#1a2744] hover:bg-[#1a2744]/90">
                        {isPending ? "Creating account..." : "Create Account"}
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>

                {showGoogle && (
                  <div className="space-y-3 pt-1">
                    <div className="relative flex items-center gap-3">
                      <div className="h-px flex-1 bg-border" />
                      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">or</span>
                      <div className="h-px flex-1 bg-border" />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full gap-2 border-[#1a2744]/20 hover:bg-[#1a2744]/5"
                      disabled={isPending}
                      onClick={() => void handleGoogleSignIn()}
                    >
                      <GoogleGlyph className="h-4 w-4" />
                      {googlePending ? "Redirecting to Google…" : "Continue with Google"}
                    </Button>
                  </div>
                )}

                <p className="text-xs text-muted-foreground text-center">
                  By signing in, you agree to our{" "}
                  <Link to="/terms" className="underline hover:text-foreground">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link to="/privacy" className="underline hover:text-foreground">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
