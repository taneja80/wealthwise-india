import { Link, useLocation, useNavigate, Outlet } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Menu,
  LogOut,
  Wallet,
  ChevronRight,
  Search,
  Globe,
} from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { navGroups } from "@/lib/nav";
import { useDisplayCurrency } from "@/providers/currency";
import { CALCULATION_BASE_CURRENCIES } from "@contracts/constants";

function NavLinkList({
  onNavigate,
  compact = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const location = useLocation();

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      {navGroups.map((group) => (
        <div key={group.id}>
          <p className="px-4 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? "bg-[#d4a843]/20 text-[#d4a843]"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Navigation() {
  const { user, isAuthenticated, logout } = useAuth();
  const { currency, setCurrency } = useDisplayCurrency();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const isLanding = location.pathname === "/";

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCmdOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const handleNav = useCallback((path: string) => {
    navigate(path);
    setCmdOpen(false);
    setMobileOpen(false);
  }, [navigate]);

  if (isLanding) {
    return (
      <motion.nav
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-xl border-b border-border/50"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#1a2744] to-[#d4a843] flex items-center justify-center">
                <Wallet className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-xl text-[#1a2744]">WealthWise</span>
            </Link>
            <div className="hidden md:flex items-center gap-6">
              <a href="#features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                Features
              </a>
              <a href="#how-it-works" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                How It Works
              </a>
              {isAuthenticated ? (
                <Button
                  onClick={() => navigate("/dashboard")}
                  className="bg-[#1a2744] hover:bg-[#1a2744]/90 text-white"
                >
                  Dashboard
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              ) : (
                <Button
                  onClick={() => navigate("/login")}
                  className="bg-[#1a2744] hover:bg-[#1a2744]/90 text-white"
                >
                  Get Started
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              )}
            </div>
            <div className="md:hidden">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Open menu">
                    <Menu className="w-5 h-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-64">
                  <div className="flex flex-col gap-4 mt-8">
                    <a
                      href="#features"
                      onClick={() => setMobileOpen(false)}
                      className="text-sm font-medium text-foreground hover:text-[#d4a843] px-2 py-1"
                    >
                      Features
                    </a>
                    <a
                      href="#how-it-works"
                      onClick={() => setMobileOpen(false)}
                      className="text-sm font-medium text-foreground hover:text-[#d4a843] px-2 py-1"
                    >
                      How It Works
                    </a>
                    <Button
                      onClick={() => handleNav(isAuthenticated ? "/dashboard" : "/login")}
                      className="bg-[#1a2744] hover:bg-[#1a2744]/90 text-white w-full mt-2"
                    >
                      {isAuthenticated ? "Dashboard" : "Get Started"}
                      <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </motion.nav>
    );
  }

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 h-screen fixed left-0 top-0 bg-[#0f1a2e] text-white z-50">
        <div className="p-6 pb-3">
          <Link to="/dashboard" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#d4a843] to-[#b8923d] flex items-center justify-center">
              <Wallet className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-lg text-white block leading-tight">WealthWise</span>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">India</span>
            </div>
          </Link>
        </div>

        <div className="flex-1 px-3 py-2 overflow-y-auto">
          <NavLinkList />
        </div>

        <div className="p-4 border-t border-white/10 space-y-1">
          <div className="flex items-center gap-2 px-3 py-1.5 mb-1">
            <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-xs text-slate-400">Calc Base</span>
            <div
              role="group"
              aria-label="Calculation currency"
              className="ml-auto inline-flex rounded-md border border-white/15 bg-white/5 p-0.5"
            >
              {CALCULATION_BASE_CURRENCIES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                    currency === code
                      ? "bg-[#d4a843] text-[#0f1a2e]"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {code === "INR" ? "₹ INR" : "$ USD"}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => setCmdOpen(true)}
            className="flex items-center gap-3 w-full px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="flex-1 text-left">Quick Navigate</span>
            <kbd className="text-[10px] px-1.5 py-0.5 rounded border border-white/20 bg-white/5">Ctrl+K</kbd>
          </button>

          {isAuthenticated && user && (
            <div className="flex items-center gap-3 px-2 py-2">
              {user.avatar && (
                <img src={user.avatar} alt="" className="w-8 h-8 rounded-full" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{user.name || "Investor"}</p>
                <p className="text-xs text-slate-400 truncate">{user.email}</p>
              </div>
            </div>
          )}
          <Button
            variant="ghost"
            className="w-full justify-start text-slate-400 hover:text-white hover:bg-white/5"
            onClick={logout}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-[#0f1a2e] text-white border-b border-white/10">
        <div className="flex items-center justify-between h-14 px-4">
          <Link to="/dashboard" className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#d4a843]" />
            <span className="font-bold text-sm">WealthWise</span>
          </Link>
          <div className="flex items-center gap-1">
            <div
              role="group"
              aria-label="Calculation currency"
              className="inline-flex rounded-md border border-white/15 bg-white/5 p-0.5 mr-1"
            >
              {CALCULATION_BASE_CURRENCIES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`px-1.5 py-0.5 text-[10px] font-medium rounded transition-colors ${
                    currency === code
                      ? "bg-[#d4a843] text-[#0f1a2e]"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="icon" className="text-white" onClick={() => setCmdOpen(true)}>
              <Search className="w-4 h-4" />
            </Button>
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="text-white">
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 bg-[#0f1a2e] border-white/10 overflow-y-auto">
                <div className="flex flex-col gap-1 mt-6 pb-8">
                  <NavLinkList onNavigate={() => setMobileOpen(false)} compact />
                  <div className="mt-4 pt-4 border-t border-white/10">
                    <Button
                      variant="ghost"
                      className="w-full justify-start text-slate-400 hover:text-white"
                      onClick={() => {
                        setMobileOpen(false);
                        logout();
                      }}
                    >
                      <LogOut className="w-4 h-4 mr-2" />
                      Sign Out
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>

      {/* Command Palette — grouped by journey */}
      <CommandDialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <CommandInput placeholder="Search pages and tools..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {navGroups.map((group) => (
            <CommandGroup key={group.id} heading={group.label}>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.path}
                    value={`${item.label} ${item.description ?? ""} ${group.label}`}
                    onSelect={() => handleNav(item.path)}
                    className="flex items-center gap-2"
                  >
                    <Icon className="w-4 h-4" />
                    <div className="min-w-0">
                      <p className="text-sm">{item.label}</p>
                      {item.description && (
                        <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                      )}
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}

export function AppLayout() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <main className="lg:ml-64 pt-14 lg:pt-0 min-h-screen">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="p-4 lg:p-8"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
