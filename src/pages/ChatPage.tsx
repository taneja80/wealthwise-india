import { useState, useRef, useEffect, useMemo, type ReactNode } from "react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Bot,
  User,
  Sparkles,
  Loader2,
  Trash2,
  AlertCircle,
  Target,
  Wallet,
  Globe,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useDisplayCurrency } from "@/providers/currency";
import { toast } from "sonner";

/** Lightweight markdown: paragraphs, bold, bullets — no new dependency. */
function formatAdvisorText(text: string): ReactNode {
  const blocks = text.trim().split(/\n{2,}/);
  return blocks.map((block, bi) => {
    const lines = block.split("\n");
    const isList = lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l) || l.trim() === "");
    if (isList) {
      return (
        <ul key={bi} className="list-disc pl-4 space-y-1 my-1">
          {lines
            .filter((l) => l.trim())
            .map((line, li) => (
              <li key={li}>{formatInline(line.replace(/^\s*([-*•]|\d+\.)\s+/, ""))}</li>
            ))}
        </ul>
      );
    }
    return (
      <p key={bi} className={bi > 0 ? "mt-2" : undefined}>
        {lines.map((line, li) => (
          <span key={li}>
            {li > 0 && <br />}
            {formatInline(line)}
          </span>
        ))}
      </p>
    );
  });
}

function formatInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

const DEFAULT_SUGGESTIONS = [
  "How much should I save for retirement?",
  "What's a sensible SIP for my income?",
  "Should I use PPF, NPS, or both?",
  "How do I build an emergency fund?",
  "What's a good asset allocation for my age?",
  "How does inflation affect my goals?",
];

export default function ChatPage() {
  const { user } = useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();
  const [input, setInput] = useState("");
  const [pendingUserMsg, setPendingUserMsg] = useState<string | null>(null);
  const [ephemeralAssistant, setEphemeralAssistant] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: historyData, isLoading: historyLoading } = trpc.chat.getHistory.useQuery(
    {},
    { enabled: !!user },
  );
  const { currency } = useDisplayCurrency();
  const { data: userProfile } = trpc.profile.getUserProfile.useQuery(undefined, { enabled: !!user });
  const { data: financialProfile } = trpc.profile.getFinancialProfile.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: goals } = trpc.goals.list.useQuery(undefined, { enabled: !!user });
  const { data: intel } = trpc.intelligence.overview.useQuery(undefined, { enabled: !!user });

  const sendMessage = trpc.chat.send.useMutation({
    onSuccess: (data) => {
      setPendingUserMsg(null);
      setSendError(null);
      const looksUnavailable =
        /temporarily unable|configure GEMINI|AI_GATEWAY/i.test(data.response);
      if (looksUnavailable) {
        setEphemeralAssistant(data.response);
        setSendError(
          "Advisor couldn’t reach the AI service. Check GEMINI_API_KEY on Vercel, then try again.",
        );
      } else {
        setEphemeralAssistant(null);
      }
      utils.chat.getHistory.invalidate();
    },
    onError: (err) => {
      setPendingUserMsg(null);
      setSendError(err.message || "Message failed to send");
      toast.error(err.message || "Message failed to send");
    },
  });

  const clearChat = trpc.chat.clear.useMutation({
    onSuccess: () => {
      setClearOpen(false);
      setEphemeralAssistant(null);
      setPendingUserMsg(null);
      setSendError(null);
      utils.chat.getHistory.invalidate();
      toast.success("Conversation cleared");
    },
    onError: (err) => toast.error(err.message || "Could not clear chat"),
  });

  const suggestedQuestions = useMemo(() => {
    const personalized: string[] = [];
    const status = userProfile?.residencyStatus ?? "resident";
    if (status === "nri" || status === "rnor" || status === "oci") {
      personalized.push(
        `How does INR depreciation and ${status.toUpperCase()} status affect my retirement destinations?`,
      );
    }
    if (intel?.guardrails.usEstateTax.exposedValueUsd && intel.guardrails.usEstateTax.exposedValueUsd > 0) {
      personalized.push(
        "Should I move my US-situs ETFs to Irish UCITS before crossing the $60K estate tax limit?",
      );
    }
    if (intel && intel.ltcgPlan.recommendedHarvestGainInr > 0) {
      personalized.push("How should I execute my ₹1.25L tax-free LTCG harvest and fee cleanup this FY?");
    }
    if (goals && goals.length > 0) {
      const g = goals[0];
      personalized.push(`Am I on track for my "${g.name}" goal?`);
    }
    if (financialProfile) {
      personalized.push("How can I optimize my currency exposure, fee drag, and emergency fund?");
    }
    if (userProfile?.age) {
      personalized.push(`What's a sensible equity–debt mix for a ${userProfile.age}-year-old?`);
    }
    if (personalized.length === 0) return DEFAULT_SUGGESTIONS;
    return [...personalized, ...DEFAULT_SUGGESTIONS].slice(0, 6);
  }, [goals, financialProfile, userProfile, intel]);

  const setupIncomplete = !userProfile || !financialProfile;
  const needsGoals = !!userProfile && !!financialProfile && (!goals || goals.length === 0);

  const handleSend = (raw?: string) => {
    const message = (raw ?? input).trim();
    if (!message || sendMessage.isPending) return;
    setSendError(null);
    setEphemeralAssistant(null);
    setPendingUserMsg(message);
    setInput("");
    sendMessage.mutate({ message });
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [historyData, pendingUserMsg, ephemeralAssistant, sendMessage.isPending]);

  const allMessages = historyData?.messages ?? [];
  const showEmpty = allMessages.length === 0 && !historyLoading && !pendingUserMsg && !ephemeralAssistant;

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-120px)] lg:h-[calc(100vh-80px)] flex flex-col">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-4 flex items-start justify-between gap-3"
      >
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#d4a843] to-[#b8923d] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-[#0f1a2e]">AI Financial Advisor</h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Cross-border, tax-aware guidance grounded in your residency, currency exposure, cost basis, fee drag &amp; retirement destinations
          </p>
          {userProfile && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Badge variant="outline" className="text-[10px]">
                <Globe className="w-2.5 h-2.5 mr-1 text-[#d4a843]" />
                {(userProfile.residencyStatus ?? "resident").toUpperCase()} ({userProfile.residenceCountry ?? "IN"})
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                Currency: {currency}
              </Badge>
              {intel && intel.ltcgPlan.recommendedHarvestGainInr > 0 && (
                <Badge variant="outline" className="text-[10px] border-emerald-200 bg-emerald-50 text-emerald-800">
                  LTCG Harvest Context Ready
                </Badge>
              )}
            </div>
          )}
        </div>
        {allMessages.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setClearOpen(true)}
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
            Clear
          </Button>
        )}
      </motion.div>

      {setupIncomplete && (
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
          <div className="flex items-start gap-2 flex-1 min-w-0">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <p>
              Complete setup for sharper advice — the advisor works without it, but answers stay generic.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            {!userProfile && (
              <Button asChild size="sm" variant="outline" className="h-8 border-amber-300 bg-white">
                <Link to="/profile-setup">
                  <User className="w-3.5 h-3.5 mr-1" />
                  Profile
                </Link>
              </Button>
            )}
            {!financialProfile && (
              <Button asChild size="sm" variant="outline" className="h-8 border-amber-300 bg-white">
                <Link to="/financial-profile">
                  <Wallet className="w-3.5 h-3.5 mr-1" />
                  Finances
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}

      {needsGoals && (
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
          <div className="flex items-start gap-2 flex-1 min-w-0">
            <Target className="w-4 h-4 mt-0.5 shrink-0 text-[#d4a843]" />
            <p>Add a goal so the advisor can talk about your timelines and SIP gaps by name.</p>
          </div>
          <Button asChild size="sm" variant="outline" className="h-8 shrink-0">
            <Link to="/goals">Add goal</Link>
          </Button>
        </div>
      )}

      {sendError && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p>{sendError}</p>
            <p className="text-xs text-red-600/80 mt-0.5">
              Advisor is optional — you can keep planning with Goals, Cash Flow, and calculators.
            </p>
          </div>
          <button
            type="button"
            className="text-xs underline shrink-0"
            onClick={() => setSendError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <Card className="flex-1 flex flex-col overflow-hidden border-0 shadow-lg">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {showEmpty && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-10"
            >
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#1a2744] to-[#2a3a5c] flex items-center justify-center mx-auto mb-4">
                <Bot className="w-8 h-8 text-[#d4a843]" />
              </div>
              <h3 className="text-lg font-semibold text-[#0f1a2e] mb-2">
                Ask your AI advisor
              </h3>
              <p className="text-muted-foreground mb-6 max-w-md mx-auto text-sm">
                Tap a question to send it, or type your own. Answers use your WealthWise data when you’ve set it up.
              </p>
              <div className="grid sm:grid-cols-2 gap-2 max-w-lg mx-auto">
                {suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sendMessage.isPending}
                    onClick={() => handleSend(q)}
                    className="text-left p-3 rounded-xl bg-muted/50 hover:bg-[#d4a843]/10 hover:border-[#d4a843]/20 border border-border/30 transition-all text-sm disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          <AnimatePresence>
            {allMessages.map((msg, i) => (
              <motion.div
                key={msg.id ?? i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1a2744] to-[#2a3a5c] flex items-center justify-center flex-shrink-0 mt-1">
                    <Bot className="w-4 h-4 text-[#d4a843]" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-[#1a2744] text-white rounded-br-md"
                      : "bg-muted/60 text-foreground rounded-bl-md border border-border/30"
                  }`}
                >
                  {msg.role === "assistant" ? formatAdvisorText(msg.content) : msg.content}
                </div>
                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-full bg-[#d4a843]/20 flex items-center justify-center flex-shrink-0 mt-1">
                    <User className="w-4 h-4 text-[#d4a843]" />
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {pendingUserMsg && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex gap-3 justify-end"
            >
              <div className="max-w-[80%] rounded-2xl rounded-br-md px-4 py-3 text-sm leading-relaxed bg-[#1a2744] text-white opacity-90">
                {pendingUserMsg}
              </div>
              <div className="w-8 h-8 rounded-full bg-[#d4a843]/20 flex items-center justify-center flex-shrink-0 mt-1">
                <User className="w-4 h-4 text-[#d4a843]" />
              </div>
            </motion.div>
          )}

          {sendMessage.isPending && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1a2744] to-[#2a3a5c] flex items-center justify-center flex-shrink-0">
                <Bot className="w-4 h-4 text-[#d4a843]" />
              </div>
              <div className="bg-muted/60 rounded-2xl rounded-bl-md px-4 py-3 border border-border/30">
                <div className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#d4a843]" />
                  <span className="text-sm text-muted-foreground">Thinking with your plan…</span>
                </div>
              </div>
            </motion.div>
          )}

          {ephemeralAssistant && !sendMessage.isPending && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex gap-3"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1a2744] to-[#2a3a5c] flex items-center justify-center flex-shrink-0 mt-1">
                <Bot className="w-4 h-4 text-[#d4a843]" />
              </div>
              <div className="max-w-[80%] rounded-2xl rounded-bl-md px-4 py-3 text-sm leading-relaxed bg-amber-50 text-amber-900 border border-amber-200">
                {formatAdvisorText(ephemeralAssistant)}
              </div>
            </motion.div>
          )}

          {!showEmpty && allMessages.length > 0 && !sendMessage.isPending && (
            <div className="flex flex-wrap gap-2 pt-1">
              {suggestedQuestions.slice(0, 3).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="text-xs px-2.5 py-1.5 rounded-full border border-border/60 bg-white hover:border-[#d4a843]/40 hover:bg-[#d4a843]/5 text-muted-foreground transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 border-t border-border/50 bg-white">
          <div className="flex gap-3">
            <Input
              ref={inputRef}
              placeholder="Ask about investments, taxes, goals…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              className="flex-1"
              disabled={sendMessage.isPending}
            />
            <Button
              onClick={() => handleSend()}
              disabled={sendMessage.isPending || !input.trim()}
              className="bg-[#1a2744] hover:bg-[#1a2744]/90"
              aria-label="Send message"
            >
              {sendMessage.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2 text-center">
            Educational only — consult a SEBI-registered advisor for personalized advice.
          </p>
        </div>
      </Card>

      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear this conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              All advisor messages for your account will be deleted. You can start a new chat anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => clearChat.mutate()}
            >
              {clearChat.isPending ? "Clearing..." : "Clear chat"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
