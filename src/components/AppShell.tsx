import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  ArrowUpRight,
  Atom,
  Award,
  BookOpen,
  ChartNoAxesCombined,
  ChevronRight,
  Code2,
  Compass,
  Cpu,
  FlaskConical,
  Globe2,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  Trophy,
  X,
} from "lucide-react";
import CommandPalette from "./CommandPalette";
import { useAuth } from "../providers/AuthProvider";
import { useRole } from "../providers/RoleProvider";
import { useFlashcards } from "../providers/FlashcardProvider";
import { useTheme } from "../providers/ThemeProvider";
import { useDialogFocus } from "../hooks/useDialogFocus";

const NAV_GROUPS: {
  heading: string;
  items: { to: string; label: string; icon: React.ElementType; end?: boolean; tag?: string }[];
}[] = [
  {
    heading: "WORKSPACE",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/learn", label: "Learning path", icon: BookOpen },
      { to: "/flashcards", label: "Flashcards", icon: Layers },
      { to: "/use-cases", label: "Use-Cases & NQM", icon: Globe2 },
    ],
  },
  {
    heading: "HANDS-ON LABS",
    items: [
      { to: "/experiments", label: "3D Virtual Labs", icon: FlaskConical, tag: "12" },
      { to: "/labs/studio", label: "Circuit studio", icon: Code2, tag: "LAB" },
      { to: "/qpu-runner", label: "IBM QPU Runner", icon: Cpu, tag: "BYO" },
      { to: "/explore", label: "Algorithm library", icon: Compass },
      { to: "/quantum-lens", label: "15 mK Cryostat", icon: Atom },
    ],
  },
  {
    heading: "MASTERY",
    items: [
      { to: "/challenges", label: "Challenges", icon: Trophy },
      { to: "/certificates", label: "Certificates", icon: Award },
      { to: "/progress", label: "My progress", icon: ChartNoAxesCombined },
    ],
  },
];

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items);

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [compact, setCompact] = useState(
    () => window.matchMedia("(max-width: 760px)").matches,
  );
  const sidebarRef = useRef<HTMLElement>(null);
  useDialogFocus(compact && mobileOpen, sidebarRef, () => setMobileOpen(false));
  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const change = () => {
      setCompact(media.matches);
      if (!media.matches) setMobileOpen(false);
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const { user, openAuthModal, logout } = useAuth();
  const { isInstructor } = useRole();
  const { dueCount, openQuickDrawer } = useFlashcards();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isImmersive =
    location.pathname.startsWith("/quantum-lens") ||
    location.pathname.startsWith("/quantum-hardware") ||
    location.pathname.startsWith("/explore/hardware");
  const current = [...FLAT_NAV]
    .sort((a, b) => b.to.length - a.to.length)
    .find((n) =>
      n.end ? n.to === location.pathname : location.pathname.startsWith(n.to),
    );
  const title =
    (isImmersive ? "15 mK Cryostat 3D" : undefined) ||
    (location.pathname.startsWith("/experiments/")
      ? "3D Lab Workbench"
      : undefined) ||
    (location.pathname === "/experiments" ? "3D Virtual Labs" : undefined) ||
    (location.pathname === "/flashcards" ? "Flashcards Studio" : undefined) ||
    (location.pathname.startsWith("/labs/guided/")
      ? "Guided experiment"
      : current?.label) ||
    (location.pathname.startsWith("/labs") ? "Quantum labs" : undefined) ||
    "Overview";
  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
    document.title = `${title} · Q-Immerse`;
  }, [location.pathname, title]);
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setMobileOpen(false);
        menuRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);
  const isStandalone =
    location.pathname === "/quantum-lens" ||
    location.pathname === "/quantum-lens/model" ||
    location.pathname === "/quantum-hardware";

  if (isStandalone) {
    return (
      <div className="w-screen h-screen overflow-hidden bg-[#06080e] select-none">
        {children}
      </div>
    );
  }

  return (
    <div className="ql-app">
      <div className="qi-aurora-bg" aria-hidden="true">
        <span className="qi-aurora-orb is-a" />
        <span className="qi-aurora-orb is-b" />
        <span className="qi-aurora-orb is-c" />
      </div>
      <a className="ql-skip" href="#main-content">
        Skip to content
      </a>
      <CommandPalette
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
      {mobileOpen && (
        <button
          className="ql-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        ref={sidebarRef}
        {...(compact && !mobileOpen ? { inert: "" } : {})}
        aria-hidden={compact && !mobileOpen ? true : undefined}
        className={`ql-sidebar ${mobileOpen ? "is-open" : ""}`}
        aria-label="Main navigation"
      >
        <Link to="/" className="ql-brand">
          <span className="ql-brand-mark">
            <Atom size={20} strokeWidth={1.8} />
          </span>
          <span>
            Q-<span className="ql-brand-light">Immerse</span>
            <small>QUANTUM LAB OS</small>
          </span>
        </Link>
        <button
          ref={closeRef}
          className="ql-mobile-close ql-icon-button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        >
          <X size={20} />
        </button>

        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <p className="ql-nav-label">{group.heading}</p>
            <nav className="ql-navigation">
              {group.items.map(({ to, label, icon: Icon, end, tag }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `ql-nav-link ${isActive ? "is-active" : ""}`
                  }
                >
                  <Icon size={17} strokeWidth={1.75} />
                  <span>{label}</span>
                  {to === "/flashcards" && dueCount > 0 ? (
                    <span className="ql-nav-tag is-due">{dueCount}</span>
                  ) : tag ? (
                    <span className="ql-nav-tag">{tag}</span>
                  ) : null}
                </NavLink>
              ))}
            </nav>
          </div>
        ))}

        <div className="ql-sidebar-bottom">
          <Link
            className="ql-nav-link"
            to={isInstructor ? "/instructor" : "/about"}
          >
            <GraduationCap size={17} />
            <span>
              {isInstructor ? "Instructor dashboard" : "About Q-Immerse"}
            </span>
            <ArrowUpRight size={13} className="ml-auto opacity-60" />
          </Link>
          <div className="ql-account">
            <span className="ql-avatar">
              {user?.full_name?.charAt(0).toUpperCase() || "Q"}
            </span>
            <button
              onClick={() => {
                if (!user) {
                  setMobileOpen(false);
                  openAuthModal("login");
                }
              }}
            >
              <strong>{user?.full_name || "Curious explorer"}</strong>
              <small>
                {user ? "Personal account" : "Sign in to save progress"}
              </small>
            </button>
            {user && (
              <button
                className="ql-icon-button ml-auto"
                aria-label="Sign out"
                onClick={logout}
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <div className="ql-main-shell">
        <header className="ql-topbar">
          <div className="ql-breadcrumb">
            <button
              ref={menuRef}
              className="ql-menu-toggle ql-icon-button"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span>Q-Immerse</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="ql-topbar-actions flex items-center gap-2">
            <span className="hidden xl:inline-flex items-center gap-2 text-[11px] font-mono text-slate-400 mr-1">
              <span className="qi-live-dot" />
              Aer · 15 mK
            </span>

            <button
              type="button"
              className="qi-theme-toggle"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} theme`}
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              <span className="hidden sm:inline">
                {theme === "dark" ? "Light" : "Dark"}
              </span>
            </button>

            <button
              type="button"
              className={`qi-topbar-chip ${dueCount > 0 ? "is-due" : ""}`}
              aria-label="Open quick flashcard review drawer"
              onClick={() => openQuickDrawer({ deckId: dueCount > 0 ? "due" : "all" })}
              title="Quick Flashcard Drill (Ctrl+Shift+F)"
            >
              <Layers size={14} />
              <span className="hidden sm:inline">
                {dueCount > 0 ? `${dueCount} due` : "Cards"}
              </span>
            </button>

            <button
              className="ql-search-trigger"
              aria-label="Search lessons, labs, and algorithms"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={14} />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden md:inline">Ctrl K</kbd>
            </button>

            <button
              className="ql-mentor-trigger"
              aria-label="Ask AI tutor"
              onClick={() =>
                window.dispatchEvent(new Event("quantum-lens:open-mentor"))
              }
            >
              <Sparkles size={14} />
              <span className="hidden sm:inline">Ask Aria</span>
            </button>
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className={`ql-main ${isImmersive ? "ql-main-immersive" : ""}`}
          style={
            isImmersive
              ? {
                  padding: 0,
                  maxWidth: "100%",
                  height: "calc(100vh - 60px)",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                }
              : undefined
          }
        >
          {children}
        </main>
        {!isImmersive && (
          <footer className="ql-footer">
            <span>Made for curious minds.</span>
            <span>
              Q-Immerse <span aria-hidden="true">/</span> Learn. Experiment.
              Understand.
            </span>
          </footer>
        )}
      </div>
      {!isImmersive && (
        <nav className="qi-mobile-nav" aria-label="Mobile navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `qi-mnav-item ${isActive ? "is-active" : ""}`}
          >
            <LayoutDashboard size={18} />
            <span>Home</span>
          </NavLink>
          <NavLink
            to="/experiments"
            className={({ isActive }) => `qi-mnav-item ${isActive ? "is-active" : ""}`}
          >
            <FlaskConical size={18} />
            <span>Labs</span>
          </NavLink>
          <NavLink
            to="/flashcards"
            className={({ isActive }) => `qi-mnav-item ${isActive ? "is-active" : ""}`}
          >
            <Layers size={18} />
            <span>Cards</span>
            {dueCount > 0 && (
              <span className="qi-mnav-badge">{dueCount > 99 ? "99+" : dueCount}</span>
            )}
          </NavLink>
          <NavLink
            to="/learn"
            className={({ isActive }) => `qi-mnav-item ${isActive ? "is-active" : ""}`}
          >
            <BookOpen size={18} />
            <span>Learn</span>
          </NavLink>
          <button
            type="button"
            className={`qi-mnav-item ${mobileOpen ? "is-active" : ""}`}
            aria-label="Open full menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={18} />
            <span>Menu</span>
          </button>
        </nav>
      )}
    </div>
  );
}
