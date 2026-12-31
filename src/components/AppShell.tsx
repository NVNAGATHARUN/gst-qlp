import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Atom,
  Award,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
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

const PRIMARY_NAV = [
  { to: "/experiments", label: "3D Labs" },
  { to: "/learn", label: "Learn" },
  { to: "/labs/studio", label: "Studio" },
  { to: "/flashcards", label: "Cards", isCards: true },
  { to: "/quantum-lens", label: "Cryostat" },
];

const MORE_NAV = [
  { to: "/explore", label: "Algorithm library", tag: "9", icon: Compass },
  { to: "/use-cases", label: "Use-Cases & NQM", tag: "AP", icon: Globe2 },
  { to: "/qpu-runner", label: "IBM QPU Runner", tag: "BYO", icon: Cpu },
  { to: "/challenges", label: "Challenges", tag: "5", icon: Trophy },
  { to: "/certificates", label: "Certificates", tag: "", icon: Award },
  { to: "/progress", label: "My progress", tag: "", icon: ChartNoAxesCombined },
];

const SHEET_GROUPS = [
  {
    heading: "EXPLORE",
    items: [
      { to: "/", label: "Home", icon: LayoutDashboard, end: true },
      { to: "/experiments", label: "12 Studio 3D Labs", icon: FlaskConical },
      { to: "/quantum-lens", label: "15 mK Cryostat 3D", icon: Atom },
      { to: "/labs/studio", label: "Circuit Studio", icon: Code2 },
      { to: "/explore", label: "Algorithm Library", icon: Compass },
    ],
  },
  {
    heading: "LEARN & RETAIN",
    items: [
      { to: "/learn", label: "Learning Path", icon: BookOpen },
      { to: "/flashcards", label: "Flashcards Studio", icon: Layers },
      { to: "/challenges", label: "Challenges", icon: Trophy },
      { to: "/use-cases", label: "Use-Cases & NQM", icon: Globe2 },
      { to: "/qpu-runner", label: "IBM QPU Runner", icon: Cpu },
    ],
  },
  {
    heading: "MASTERY",
    items: [
      { to: "/progress", label: "My Progress", icon: ChartNoAxesCombined },
      { to: "/certificates", label: "Certificates", icon: Award },
    ],
  },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);

  useDialogFocus(mobileOpen, sheetRef, () => setMobileOpen(false));

  const { user, openAuthModal, logout } = useAuth();
  const { isInstructor } = useRole();
  const { dueCount } = useFlashcards();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const isHome = location.pathname === "/";
  const isImmersive =
    location.pathname.startsWith("/quantum-lens") ||
    location.pathname.startsWith("/quantum-hardware") ||
    location.pathname.startsWith("/explore/hardware");
  const isStandalone =
    location.pathname === "/quantum-lens" ||
    location.pathname === "/quantum-lens/model" ||
    location.pathname === "/quantum-hardware";

  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setMoreOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (isStandalone) {
    return (
      <div className="w-screen h-screen overflow-hidden bg-[#06080e] select-none">
        {children}
      </div>
    );
  }

  return (
    <div className="qs-shell">
      <div className="qs-shell-bg" aria-hidden="true" />
      <a className="ql-skip" href="#main-content">
        Skip to content
      </a>

      <CommandPalette isOpen={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Sleek Floating Pill Top Navigation Bar */}
      <div className="qs-header-wrap">
        <header className="qs-nav" aria-label="Main navigation">
          <Link to="/" className="qs-brand">
            <span className="qs-brand-mark">
              <Atom size={17} strokeWidth={2} />
            </span>
            <span>Q-Immerse</span>
          </Link>

          <nav className="qs-nav-links" aria-label="Primary links">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `qs-nav-link ${isActive ? "is-active" : ""}`
                }
              >
                <span>{item.label}</span>
                {item.isCards && dueCount > 0 && (
                  <span className="qs-nav-dot">{dueCount > 99 ? "99+" : dueCount}</span>
                )}
              </NavLink>
            ))}

            <div className="qs-more-wrap" ref={moreRef}>
              <button
                type="button"
                className={`qs-nav-link ${moreOpen ? "is-active" : ""}`}
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
              >
                <span>More</span>
                <ChevronDown
                  size={13}
                  style={{
                    transform: moreOpen ? "rotate(180deg)" : "none",
                    transition: "transform 0.18s ease",
                  }}
                />
              </button>

              {moreOpen && (
                <div className="qs-more-menu" role="menu">
                  {MORE_NAV.map(({ to, label, tag, icon: Icon }) => (
                    <Link
                      key={to}
                      to={to}
                      className="qs-more-item"
                      role="menuitem"
                      onClick={() => setMoreOpen(false)}
                    >
                      <Icon size={15} />
                      <span>{label}</span>
                      {tag && <small>{tag}</small>}
                    </Link>
                  ))}
                  <div style={{ height: 1, background: "var(--qs-line)", margin: "4px 6px" }} />
                  <Link
                    to={isInstructor ? "/instructor" : "/about"}
                    className="qs-more-item"
                    role="menuitem"
                    onClick={() => setMoreOpen(false)}
                  >
                    <GraduationCap size={15} />
                    <span>{isInstructor ? "Instructor hub" : "About Q-Immerse"}</span>
                  </Link>
                </div>
              )}
            </div>
          </nav>

          <div className="qs-nav-actions">
            <button
              type="button"
              className="qs-icon-btn"
              aria-label="Search lessons, labs, and algorithms"
              title="Search (Ctrl+K)"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={15} />
            </button>

            <button
              type="button"
              className="qs-icon-btn"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <button
              type="button"
              className="qs-aria-pill"
              aria-label="Ask AI tutor"
              onClick={() =>
                window.dispatchEvent(new Event("quantum-lens:open-mentor"))
              }
            >
              <Sparkles size={14} />
              <span>Ask Aria</span>
            </button>

            <button
              type="button"
              className="qs-user-btn"
              onClick={() => {
                if (!user) openAuthModal("login");
              }}
            >
              <span className="qs-user-avatar">
                {user?.full_name?.charAt(0).toUpperCase() || "Q"}
              </span>
              <span className="qs-user-label">
                {user ? user.full_name.split(" ")[0] : "Curious explorer"}
              </span>
            </button>
          </div>
        </header>
      </div>

      {/* Mobile / Full Slide-Over Menu Sheet */}
      {mobileOpen && (
        <>
          <button
            className="qs-sheet-backdrop"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <aside ref={sheetRef} className="qs-sheet" aria-label="Full navigation menu">
            <div className="qs-sheet-head">
              <span className="qs-brand">
                <span className="qs-brand-mark">
                  <Atom size={16} />
                </span>
                Q-Immerse
              </span>
              <button
                type="button"
                className="qs-icon-btn"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            {SHEET_GROUPS.map((group) => (
              <div key={group.heading} className="qs-sheet-group">
                <p>{group.heading}</p>
                {group.items.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `qs-sheet-link ${isActive ? "is-active" : ""}`
                    }
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            ))}

            <div style={{ marginTop: "auto", paddingTop: 12, borderTop: "1px solid var(--qs-line)", display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                className="qs-user-btn"
                style={{ display: "inline-flex", flex: 1, justifyContent: "flex-start" }}
                onClick={() => {
                  setMobileOpen(false);
                  if (!user) openAuthModal("login");
                }}
              >
                <span className="qs-user-avatar">
                  {user?.full_name?.charAt(0).toUpperCase() || "Q"}
                </span>
                <span>{user ? user.full_name : "Curious explorer"}</span>
              </button>
              {user && (
                <button
                  type="button"
                  className="qs-icon-btn"
                  aria-label="Sign out"
                  onClick={logout}
                >
                  <LogOut size={15} />
                </button>
              )}
            </div>
          </aside>
        </>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className={`qs-main ${isHome ? "is-home" : ""} ${isImmersive ? "is-immersive" : ""}`}
      >
        {children}
      </main>

      {!isImmersive && (
        <footer className="qs-footer">
          <span>Q-Immerse · Interactive Quantum Physics Studio</span>
          <span>Exact math engine · AI explains · Built for curious minds</span>
        </footer>
      )}

      {/* Native Frosted Mobile Bottom Tab Bar */}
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
