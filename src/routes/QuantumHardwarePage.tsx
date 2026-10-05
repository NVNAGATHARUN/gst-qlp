/**
 * QuantumHardwarePage.tsx
 * QuantumLens Interactive 3D Model & Quantum Hardware Atlas
 *
 * Recreates the exact visual layout, mechanics, styling, and educational depth
 * of the official Bluefors LDsl interactive 3D model (ldsl-system.bluefors.com):
 * - Top-left iconic "QUANTUMLENS 3d computer model" branding
 * - Top-right "Dilution Cryostat Architecture" header & quick 300K flange focus
 * - Bottom-left "< BACK" link navigation
 * - Bottom-right viewport action icons (Camera Reset & Fullscreen toggle)
 * - Floating right-hand informational card with dual pill tabs:
 *     [Components] (orange #c85a17 active pill)
 *     [Description] (Bluefors blue #0066cc active pill)
 *     Collapse/Expand toggle so the 3D model is never obscured
 * - Pure white description card with verbatim Bluefors LDsl descriptions and orange scrollbar
 * - Interactive 10-stage component list with live 3D camera focusing and Bluefors blue highlighting
 * - Advanced features:
 *     * Exploded view slider (0–100%)
 *     * Cinematic Quantum Signal Tracing with Dynamic Chase Cam & Real-Time Telemetry HUD
 *     * POV Director: Dynamic Chase Cam, Stage Macro, Hero Wide, Free Orbit
 *     * Full Room Temperature Flange reference view matching ldsl-system.bluefors.com/room-temperature-flange
 */

import React, { useState, useCallback, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import CryostatScene, { type SignalPovMode, type ShieldMode } from "../components/CryostatScene";
import {
  HARDWARE_COMPONENTS,
  COMPONENT_ALIASES,
} from "../lib/hardware-components";
import { SIGNAL_FLOW_STEPS } from "../lib/signal-flow";

export default function QuantumHardwarePage() {
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);
  const [selectedId, setSelectedId] = useState<string>("room-temperature-flange");
  const [shieldsOpen, setShieldsOpen] = useState(true);
  const [shieldMode, setShieldMode] = useState<ShieldMode>("cutaway");
  const [activeTab, setActiveTab] = useState<"components" | "description">("description");
  // Default collapsed on mobile so the 3D model is immediately visible & interactive
  const [cardCollapsed, setCardCollapsed] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);
  const [hiddenIds] = useState<Set<string>>(new Set());
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [showLabels] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [isolated, setIsolated] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showToolsDrawer, setShowToolsDrawer] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [tooltip, setTooltip] = useState<{ x: number; y: number; name: string; temp?: string } | null>(null);

  // Signal Tracing state
  const [signalTracingActive, setSignalTracingActive] = useState(false);
  const [signalStepIndex, setSignalStepIndex] = useState(0);
  const [signalProgress, setSignalProgress] = useState(0);
  const [signalPlaying, setSignalPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 1.5 | 2>(1);
  const [signalPovMode, setSignalPovMode] = useState<SignalPovMode>("chase");

  const signalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const signalProgressRef = useRef(0);
  const tourRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [tourRunning, setTourRunning] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Resize listener for mobile viewport
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Resolved selected component
  const canonicalSelectedId = COMPONENT_ALIASES[selectedId] ?? selectedId;
  const currentComponent = HARDWARE_COMPONENTS.find((c) => c.id === canonicalSelectedId) || HARDWARE_COMPONENTS[0];
  const currentCompIndex = HARDWARE_COMPONENTS.findIndex((c) => c.id === canonicalSelectedId);

  // Next / Prev stage navigation
  const handlePrevComponent = useCallback(() => {
    const prevIdx = currentCompIndex <= 0 ? HARDWARE_COMPONENTS.length - 1 : currentCompIndex - 1;
    const target = HARDWARE_COMPONENTS[prevIdx];
    setSelectedId(target.id);
    if (target.id === "vacuum-enclosure-and-radiation-shields") {
      setShieldsOpen(false);
      setShieldMode("cutaway");
    } else {
      setShieldsOpen(true);
    }
  }, [currentCompIndex]);

  const handleNextComponent = useCallback(() => {
    const nextIdx = currentCompIndex >= HARDWARE_COMPONENTS.length - 1 ? 0 : currentCompIndex + 1;
    const target = HARDWARE_COMPONENTS[nextIdx];
    setSelectedId(target.id);
    if (target.id === "vacuum-enclosure-and-radiation-shields") {
      setShieldsOpen(false);
      setShieldMode("cutaway");
    } else {
      setShieldsOpen(true);
    }
  }, [currentCompIndex]);

  // Filtered components for the "Components" tab
  const filteredComponents = searchQuery.trim()
    ? HARDWARE_COMPONENTS.filter(
        (c) =>
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.shortName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.temperature?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : HARDWARE_COMPONENTS;

  /* Handle manual selection */
  const handleSelectComponent = useCallback((id: string) => {
    const canonical = COMPONENT_ALIASES[id] ?? id;
    setSelectedId(canonical);
    setIsolated(false);
    setActiveTab("description");
    if (!isMobile) {
      setCardCollapsed(false); // auto-expand card on desktop
    }
    if (canonical === "vacuum-enclosure-and-radiation-shields") {
      setShieldsOpen(false);
      setShieldMode("cutaway");
    } else {
      setShieldsOpen(true);
    }
    if (tourRunning && tourRef.current) {
      clearInterval(tourRef.current);
      setTourRunning(false);
    }
  }, [tourRunning, isMobile]);

  /* Reset View */
  const resetView = useCallback(() => {
    setSelectedId("room-temperature-flange");
    setActiveTab("description");
    setIsolated(false);
    setExplodeFactor(0);
    setShieldsOpen(true);
    if (tourRunning && tourRef.current) {
      clearInterval(tourRef.current);
      setTourRunning(false);
    }
    if (signalTracingActive) {
      setSignalTracingActive(false);
      setSignalPlaying(false);
    }
  }, [tourRunning, signalTracingActive]);

  /* Toggle Shields */
  const toggleShields = useCallback(() => {
    setShieldsOpen((prev) => !prev);
  }, []);

  /* Focus specifically on Room Temperature Flange (Bluefors reference) */
  const focusRoomTempFlange = useCallback(() => {
    handleSelectComponent("room-temperature-flange");
  }, [handleSelectComponent]);

  /* Toggle Fullscreen */
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  /* Explode Tour */
  const startTour = useCallback(() => {
    if (tourRunning) {
      if (tourRef.current) clearInterval(tourRef.current);
      setTourRunning(false);
      return;
    }
    setTourRunning(true);
    let current = 0;
    const steps = 180;
    const duration = 6000;
    const interval = duration / steps;
    tourRef.current = setInterval(() => {
      current += 1;
      const t = current / steps;
      const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      setExplodeFactor(eased);
      if (current >= steps) {
        if (tourRef.current) clearInterval(tourRef.current);
        setTourRunning(false);
        setExplodeFactor(1);
      }
    }, interval);
  }, [tourRunning]);

  /* Quick Explode Toggle */
  const toggleExplodeQuick = useCallback(() => {
    setExplodeFactor((prev) => (prev > 0.1 ? 0 : 0.85));
  }, []);

  /* Signal tracing animation loop */
  useEffect(() => {
    if (!signalTracingActive || !signalPlaying) {
      if (signalTimerRef.current) clearInterval(signalTimerRef.current);
      return;
    }
    const stepDurationMs = 2400 / playbackSpeed;
    const tickMs = 25;
    const increment = tickMs / stepDurationMs;

    signalTimerRef.current = setInterval(() => {
      signalProgressRef.current += increment;
      if (signalProgressRef.current >= 1.0) {
        signalProgressRef.current = 0;
        setSignalStepIndex((prev) => {
          const next = prev + 1;
          if (next >= SIGNAL_FLOW_STEPS.length) {
            setSignalPlaying(false);
            return 0;
          }
          const nextComp = SIGNAL_FLOW_STEPS[next].componentId;
          setSelectedId(COMPONENT_ALIASES[nextComp] ?? nextComp);
          return next;
        });
      }
      setSignalProgress(signalProgressRef.current);
    }, tickMs);

    return () => {
      if (signalTimerRef.current) clearInterval(signalTimerRef.current);
    };
  }, [signalPlaying, signalTracingActive, playbackSpeed]);

  const activeSignalStep = signalTracingActive ? SIGNAL_FLOW_STEPS[signalStepIndex] ?? null : null;

  /* Shared Component Details & List Content */
  const renderCardBody = (isMobileSheet: boolean) => (
    <div className="flex-1 flex flex-col min-h-0 bg-white text-slate-800 overflow-hidden">
      {/* Top Dual Pill Tabs */}
      <div className="flex items-center bg-[#f1f2f4] p-1.5 border-b border-[#e2e4e8] select-none gap-1.5 flex-shrink-0">
        <button
          onClick={() => setActiveTab("components")}
          className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
            activeTab === "components"
              ? "bg-[#c85a17] text-white shadow-sm"
              : "text-slate-600 hover:text-black hover:bg-black/5"
          }`}
        >
          Components ({HARDWARE_COMPONENTS.length})
        </button>
        <button
          onClick={() => setActiveTab("description")}
          className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
            activeTab === "description"
              ? "bg-[#0066cc] text-white shadow-sm"
              : "text-slate-600 hover:text-black hover:bg-black/5"
          }`}
        >
          Description
        </button>
        <button
          onClick={() => setCardCollapsed(true)}
          title="Close panel"
          className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-black/5 flex items-center justify-center transition-colors flex-shrink-0"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Tab 1: Components List */}
      {activeTab === "components" && (
        <div className="flex-1 flex flex-col min-h-0 bg-white text-slate-800 overflow-hidden">
          {/* Search filter */}
          <div className="p-3 border-b border-slate-150 flex-shrink-0">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search stages, temperatures..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-[#0066cc] text-slate-900 placeholder:text-slate-400"
            />
          </div>

          {/* Scrollable list of components */}
          <div
            className="flex-1 overflow-y-auto divide-y divide-slate-100 overscroll-contain pb-6"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: "#c85a17 #f1f2f4",
            }}
          >
            {filteredComponents.map((comp) => {
              const isSelected = comp.id === canonicalSelectedId;
              return (
                <button
                  key={comp.id}
                  onClick={() => {
                    handleSelectComponent(comp.id);
                    if (isMobileSheet) {
                      setActiveTab("description");
                    }
                  }}
                  className={`w-full text-left p-3.5 transition-colors flex items-center justify-between group cursor-pointer ${
                    isSelected
                      ? "bg-[#eef6ff] border-l-4 border-[#0066cc]"
                      : "hover:bg-slate-50 active:bg-slate-100"
                  }`}
                >
                  <div className="pr-3">
                    <div
                      className={`text-xs font-bold tracking-tight transition-colors ${
                        isSelected ? "text-[#0066cc]" : "text-slate-800 group-hover:text-black"
                      }`}
                    >
                      {comp.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {comp.shortDescription}
                    </div>
                  </div>
                  {comp.temperature && (
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded whitespace-nowrap flex-shrink-0 ${
                        isSelected
                          ? "bg-[#0066cc] text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {comp.temperature}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Verbatim Description */}
      {activeTab === "description" && currentComponent && (
        <div
          className="flex-1 overflow-y-auto p-4 sm:p-5 md:p-6 bg-white text-slate-800 overscroll-contain pb-8"
          style={{
            scrollbarWidth: "thin",
            scrollbarColor: "#c85a17 #f1f2f4",
          }}
        >
          {/* Header with Title and Bluefors Blue Underline */}
          <div className="border-b-2 border-[#0066cc] pb-3 mb-4 flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0066cc] block">
                {currentComponent.category} Stage
              </span>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-tight">
                {currentComponent.name}
              </h2>
            </div>
            {currentComponent.temperature && (
              <span className="px-2.5 py-1 rounded bg-[#0066cc]/10 text-[#0066cc] font-mono text-xs font-bold border border-[#0066cc]/20 flex-shrink-0">
                {currentComponent.temperature}
              </span>
            )}
          </div>

          {/* Verbatim Bluefors Description Paragraphs */}
          <div className="text-[12.5px] sm:text-[13px] text-slate-700 leading-relaxed space-y-3 mb-5 font-normal">
            {currentComponent.fullDescription.split("\n\n").map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>

          {/* Technical Specifications Matrix */}
          <div className="bg-[#f8f9fa] rounded-xl p-3.5 sm:p-4 border border-slate-200 text-xs space-y-2 mb-4">
            <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5 uppercase text-[10px] tracking-wider text-[#c85a17]">
              Technical Specification
            </div>
            <div>
              <span className="font-bold text-slate-600 block text-[10.5px]">Primary Role:</span>
              <span className="text-slate-800">{currentComponent.purpose}</span>
            </div>
            <div>
              <span className="font-bold text-slate-600 block text-[10.5px]">Quantum Connection:</span>
              <span className="text-slate-800">{currentComponent.quantumConnection}</span>
            </div>
            <div>
              <span className="font-bold text-slate-600 block text-[10.5px]">Cryogenic Materials:</span>
              <span className="text-slate-800 font-mono text-[11px]">{currentComponent.material}</span>
            </div>
            <div>
              <span className="font-bold text-slate-600 block text-[10.5px]">Location in Stack:</span>
              <span className="text-slate-800">{currentComponent.location}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={containerRef}
      className="relative w-full h-screen overflow-hidden select-none text-white font-sans touch-manipulation"
      style={{
        background: "radial-gradient(ellipse at 42% 50%, #15181d 0%, #0e1013 70%, #070809 100%)",
      }}
    >
      {/* ── Top Bar ── */}
      <div className="absolute top-3 sm:top-4 left-3 sm:left-6 right-3 sm:right-6 z-30 flex items-center justify-between pointer-events-none">
        {/* Brand */}
        <div className="flex items-center gap-2 pointer-events-auto bg-[#14171c]/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 shadow-lg">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-[#00c2ff] inline-block shadow-[0_0_10px_rgba(0,194,255,0.7)]" />
          <span className="text-white text-xs sm:text-base font-black tracking-[0.14em] uppercase flex items-center gap-1.5">
            QUANTUMLENS
            <span className="text-[#00c2ff] text-[10px] sm:text-[11px] font-semibold tracking-normal lowercase border-l border-slate-700 pl-1.5 font-mono hidden sm:inline">
              3d dilution model
            </span>
          </span>
        </div>

        {/* Top-Right Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          {/* Quick Flange Focus */}
          <button
            onClick={focusRoomTempFlange}
            title="Focus on Room Temperature Flange (ldsl-system.bluefors.com reference)"
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-[#14171c]/90 hover:bg-[#1e2329] border border-cyan-500/40 hover:border-cyan-400 text-xs font-semibold text-cyan-300 transition-all shadow-lg active:scale-95 cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="hidden sm:inline">Room Temp Flange (~300 K)</span>
            <span className="sm:hidden font-mono text-[11px]">300K</span>
          </button>

          {/* Ask Aria AI Co-pilot Button */}
          <button
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("ql:open-aria", {
                  detail: {
                    prompt: `Explain the physical role of the ${currentComponent.name} at ${currentComponent.temperature} in a superconducting dilution refrigerator.`,
                  },
                })
              );
            }}
            title="Ask Aria AI Co-pilot about Quantum Hardware & Cryogenics"
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-950 to-purple-950 hover:from-indigo-900 hover:to-purple-900 border border-indigo-400/50 hover:border-indigo-300 text-xs font-bold text-indigo-200 hover:text-white transition-all shadow-lg active:scale-95 cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
            <span className="hidden sm:inline">Ask Aria</span>
            <span className="sm:hidden">Aria</span>
          </button>

          {/* Toggle Component Specs Button (Desktop & Mobile) */}
          <button
            onClick={() => setCardCollapsed((prev) => !prev)}
            title={cardCollapsed ? "Show Component Details" : "Hide Component Details"}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-lg active:scale-95 cursor-pointer border ${
              !cardCollapsed
                ? "bg-[#0066cc] text-white border-blue-400 shadow-[0_0_15px_rgba(0,102,204,0.4)]"
                : "bg-[#14171c]/90 hover:bg-[#1e2329] text-slate-300 border-white/10 hover:text-white"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#00c2ff]" />
            <span className="hidden sm:inline">{cardCollapsed ? "Component Specs" : "Hide Specs"}</span>
            <span className="sm:hidden">Specs</span>
          </button>
        </div>
      </div>

      {/* ── Mobile Touch Hint Banner ── */}
      <div className="md:hidden absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-mono text-slate-300 flex items-center gap-1.5 whitespace-nowrap shadow-lg">
        <span>👆 1-finger rotate · ✌️ 2-finger zoom</span>
      </div>

      {/* ── Main 3D Interactive Canvas ── */}
      <div className="absolute inset-0 z-0">
        <CryostatScene
          selectedId={selectedId}
          hiddenIds={hiddenIds}
          explodeFactor={explodeFactor}
          showLabels={showLabels}
          autoRotate={autoRotate}
          isolated={isolated}
          activeSignalStep={activeSignalStep}
          signalProgress={signalProgress}
          signalPovMode={signalPovMode}
          shieldsOpen={shieldsOpen}
          shieldMode={shieldMode}
          onSelectComponent={handleSelectComponent}
          onHover={setTooltip}
          onResetViewRequest={resetView}
        />
      </div>

      {/* ── Hover Tooltip (Desktop) ── */}
      {tooltip && !isMobile && (
        <div
          className="fixed z-50 pointer-events-none transform -translate-y-full px-3 py-1.5 rounded-md bg-[#111317]/95 text-white text-xs border border-white/20 shadow-2xl backdrop-blur-md transition-opacity duration-75 flex items-center gap-2"
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#0066cc]" />
          <span className="font-semibold tracking-wide">{tooltip.name}</span>
          {tooltip.temp && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-950/80 text-cyan-300 border border-cyan-800/60">
              {tooltip.temp}
            </span>
          )}
        </div>
      )}

      {/* ── Desktop Floating Right-Hand Card (Docked safely above bottom dock: stops at bottom-20) ── */}
      <div className="hidden md:block">
        {!cardCollapsed && (
          <div
            className="absolute top-[64px] right-6 bottom-20 z-30 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col pointer-events-auto border border-black/15 transition-all duration-300"
            style={{
              width: "380px",
              maxWidth: "calc(100vw - 36px)",
              maxHeight: "calc(100vh - 160px)",
              backgroundColor: "#ffffff",
            }}
          >
            {renderCardBody(false)}
          </div>
        )}
      </div>

      {/* ── Mobile Bottom Sheet Drawer (When Card is Open on Mobile) ── */}
      {isMobile && !cardCollapsed && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end pointer-events-auto">
          {/* Dimmed Backdrop Dismissal */}
          <div
            onClick={() => setCardCollapsed(true)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
          />

          {/* Bottom Sheet Card */}
          <div className="relative z-10 w-full max-h-[80vh] bg-white text-slate-900 rounded-t-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300">
            {/* Drag Handle */}
            <div className="w-12 h-1 bg-slate-300 rounded-full mx-auto my-2.5 flex-shrink-0" />
            {renderCardBody(true)}
          </div>
        </div>
      )}

      {/* ── Advanced Tools Drawer Popover (Docked safely above bottom bar at bottom-20) ── */}
      {showToolsDrawer && (
        <div className="absolute bottom-20 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-auto z-40 bg-[#1a1d22]/98 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl p-3.5 sm:px-6 sm:py-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-5 text-xs pointer-events-auto">
          {/* Mobile title + close header */}
          <div className="flex sm:hidden items-center justify-between pb-1 border-b border-white/10">
            <span className="font-bold text-slate-200">Tools & Simulation</span>
            <button
              onClick={() => setShowToolsDrawer(false)}
              className="w-5 h-5 rounded-full bg-white/10 text-slate-300 flex items-center justify-center text-xs"
              title="Close Tools"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-start gap-3">
            <span className="font-semibold text-slate-300">Exploded View:</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={explodeFactor}
              onChange={(e) => setExplodeFactor(parseFloat(e.target.value))}
              className="flex-1 sm:w-32 accent-cyan-400 cursor-pointer"
            />
            <span className="font-mono text-cyan-400 w-10 text-right">
              {Math.round(explodeFactor * 100)}%
            </span>
            <button
              onClick={startTour}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-all cursor-pointer ${
                tourRunning
                  ? "bg-amber-600 text-white"
                  : "bg-[#2b3036] hover:bg-[#373d45] text-slate-200"
              }`}
            >
              {tourRunning ? "Pause" : "Auto"}
            </button>
          </div>

          <div className="w-px h-6 bg-white/15 hidden sm:block" />

          {/* Radiation Shields & Cans Controls */}
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <span className="font-semibold text-slate-300">Shields:</span>
            <button
              onClick={toggleShields}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-all cursor-pointer ${
                shieldsOpen
                  ? "bg-amber-600/80 hover:bg-amber-600 text-white"
                  : "bg-cyan-600/80 hover:bg-cyan-600 text-white"
              }`}
            >
              {shieldsOpen ? "🛡️ Lowered (Chandelier)" : "🛡️ Raised (Shields Up)"}
            </button>
            {!shieldsOpen && (
              <button
                onClick={() => setShieldMode((m) => (m === "cutaway" ? "closed" : "cutaway"))}
                className="px-2 py-1 rounded-lg text-[10px] font-mono bg-cyan-950 text-cyan-300 border border-cyan-800 hover:bg-cyan-900 cursor-pointer"
              >
                {shieldMode === "cutaway" ? "Cutaway View" : "Full Enclosure"}
              </button>
            )}
          </div>

          <div className="w-px h-6 bg-white/15 hidden sm:block" />

          <div className="flex items-center justify-between sm:justify-start gap-3">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-300">
              <input
                type="checkbox"
                checked={autoRotate}
                onChange={(e) => setAutoRotate(e.target.checked)}
                className="accent-cyan-400"
              />
              Auto Rotate
            </label>

            <button
              onClick={() => {
                if (signalTracingActive) {
                  setSignalTracingActive(false);
                  setSignalPlaying(false);
                } else {
                  setSignalTracingActive(true);
                  setSignalPlaying(true);
                  setSignalStepIndex(0);
                  setSignalPovMode("chase");
                  setCardCollapsed(true); // Close card to provide full view of signal flow
                  setShowToolsDrawer(false);
                }
              }}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs tracking-wide transition-all flex items-center gap-1.5 cursor-pointer ${
                signalTracingActive
                  ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/30"
                  : "bg-[#2b3036] hover:bg-[#373d45] text-cyan-400"
              }`}
            >
              <span>⚡</span>
              {signalTracingActive ? "Stop Signal" : "Play Signal Trace"}
            </button>

            {/* Desktop dismiss button */}
            <button
              onClick={() => setShowToolsDrawer(false)}
              title="Close Tools Drawer"
              className="hidden sm:flex w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white items-center justify-center text-xs transition-colors cursor-pointer ml-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ── Cinematic Flight Telemetry HUD & POV Director Overlay ── */}
      {signalTracingActive && activeSignalStep && (
        <div
          className="absolute top-14 left-3 right-3 sm:top-[68px] sm:left-6 sm:right-auto z-40 bg-[#14171c]/95 backdrop-blur-xl border border-cyan-500/40 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.9)] p-4 sm:p-5 pointer-events-auto border-l-4 border-l-cyan-400"
          style={{ width: isMobile ? "auto" : "400px", maxWidth: "calc(100vw - 24px)" }}
        >
          {/* Header & Close */}
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping inline-block" />
              <span className="text-[10px] sm:text-[11px] font-black text-cyan-300 uppercase tracking-widest truncate">
                Step {signalStepIndex + 1}/{SIGNAL_FLOW_STEPS.length} · {activeSignalStep.phaseLabel}
              </span>
            </div>
            <button
              onClick={() => {
                setSignalTracingActive(false);
                setSignalPlaying(false);
              }}
              className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center text-xs leading-none transition-all cursor-pointer"
            >
              ✕
            </button>
          </div>

          <h3 className="font-black text-sm sm:text-base text-white mb-1 tracking-tight flex items-center justify-between gap-2">
            <span className="truncate">{activeSignalStep.title}</span>
            <span className="text-[10px] sm:text-xs font-mono font-bold text-cyan-400 px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-700/50 flex-shrink-0">
              {activeSignalStep.temperature}
            </span>
          </h3>

          <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed mb-3 font-normal line-clamp-2 sm:line-clamp-none">
            {activeSignalStep.summary}
          </p>

          {/* 🎬 POV Director Controls */}
          <div className="mb-3 p-2 rounded-xl bg-black/40 border border-white/10 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              <span>Cinematic POV Director</span>
              <span className="text-cyan-400 font-mono">{signalPovMode.toUpperCase()}</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                { id: "chase", label: "Chase" },
                { id: "macro", label: "Macro" },
                { id: "hero", label: "Hero" },
                { id: "free", label: "Free" },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSignalPovMode(m.id as SignalPovMode)}
                  className={`py-1 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all text-center cursor-pointer ${
                    signalPovMode === m.id
                      ? "bg-cyan-500 text-black shadow-md shadow-cyan-500/30"
                      : "bg-white/5 hover:bg-white/10 text-slate-300"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Real-time Physical Telemetry Badges */}
          <div className="grid grid-cols-3 gap-1.5 mb-3 text-[10px] sm:text-[11px]">
            <div className="p-1.5 sm:p-2 rounded-lg bg-black/30 border border-white/5 flex flex-col">
              <span className="text-slate-400 text-[9px]">Noise:</span>
              <span className="font-mono font-bold text-amber-300 truncate">
                {signalStepIndex < 2 ? "1,300 phot" : signalStepIndex < 4 ? "0.02 phot" : "< 10⁻⁵ phot"}
              </span>
            </div>
            <div className="p-1.5 sm:p-2 rounded-lg bg-black/30 border border-white/5 flex flex-col">
              <span className="text-slate-400 text-[9px]">Attenuation:</span>
              <span className="font-mono font-bold text-cyan-300 truncate">
                {signalStepIndex === 0 ? "0 dB" : signalStepIndex === 1 ? "-20 dB" : signalStepIndex < 4 ? "-50 dB" : "+40 dB"}
              </span>
            </div>
            <div className="p-1.5 sm:p-2 rounded-lg bg-black/30 border border-white/5 flex flex-col">
              <span className="text-slate-400 text-[9px]">State:</span>
              <span className="font-mono font-bold text-purple-300 truncate">
                {signalStepIndex < 3 ? "|0⟩" : signalStepIndex === 3 ? "|+⟩" : "|1⟩"}
              </span>
            </div>
          </div>

          {/* Transport Controls & Playback Speed */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSignalPlaying((p) => !p)}
                className="px-2.5 py-1 bg-cyan-500 hover:bg-cyan-400 text-black rounded-lg font-black tracking-wide shadow-md active:scale-95 cursor-pointer text-xs"
              >
                {signalPlaying ? "Pause" : "Play"}
              </button>
              <button
                onClick={() => {
                  setSignalStepIndex((prev) => Math.max(0, prev - 1));
                  setSignalProgress(0);
                  signalProgressRef.current = 0;
                }}
                className="px-2 py-1 bg-[#25292e] text-slate-200 rounded-lg hover:bg-[#2d3238] font-semibold text-xs cursor-pointer"
              >
                ◀
              </button>
              <button
                onClick={() => {
                  setSignalStepIndex((prev) => Math.min(SIGNAL_FLOW_STEPS.length - 1, prev + 1));
                  setSignalProgress(0);
                  signalProgressRef.current = 0;
                }}
                className="px-2 py-1 bg-[#25292e] text-slate-200 rounded-lg hover:bg-[#2d3238] font-semibold text-xs cursor-pointer"
              >
                ▶
              </button>
            </div>

            <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/5">
              {([0.5, 1, 1.5, 2] as const).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold transition-all cursor-pointer ${
                    playbackSpeed === spd
                      ? "bg-cyan-500 text-black"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── UNIFIED NON-OVERLAPPING BOTTOM DOCK ── */}
      <div className="absolute bottom-3 sm:bottom-4 left-3 sm:left-6 right-3 sm:right-6 z-30 flex items-center justify-between pointer-events-none gap-1.5 sm:gap-2">
        {/* Left: "< Back" Link */}
        <div className="pointer-events-auto flex-shrink-0">
          <Link
            to="/"
            className="text-white hover:text-[#00c2ff] text-xs sm:text-sm font-black tracking-widest uppercase transition-colors flex items-center gap-1 sm:gap-1.5 drop-shadow-md bg-[#16181b]/90 backdrop-blur-md px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-white/10 hover:border-[#00c2ff]/40 shadow-lg cursor-pointer"
          >
            <span className="text-base leading-none">‹</span>
            <span>Back</span>
          </Link>
        </div>

        {/* Center: Stage Cycler & Status Indicator */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 bg-[#14171c]/95 backdrop-blur-xl border border-white/15 px-2 sm:px-3 py-1.5 rounded-2xl shadow-2xl max-w-[46vw] sm:max-w-none">
          <button
            onClick={handlePrevComponent}
            aria-label="Previous component stage"
            title="Previous Stage"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/5 hover:bg-white/15 active:bg-white/20 flex items-center justify-center text-slate-300 text-sm font-bold flex-shrink-0 cursor-pointer transition-colors"
          >
            ‹
          </button>

          <div
            onClick={() => {
              setActiveTab("description");
              setCardCollapsed((p) => !p);
            }}
            className="flex items-center gap-1.5 sm:gap-2 cursor-pointer px-1 min-w-0"
            title="Click to view stage technical details"
          >
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse flex-shrink-0" />
            <span className="text-xs font-bold text-white truncate max-w-[85px] sm:max-w-[200px]">
              {currentComponent.name}
            </span>
            {currentComponent.temperature && (
              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 flex-shrink-0">
                {currentComponent.temperature}
              </span>
            )}
          </div>

          <button
            onClick={handleNextComponent}
            aria-label="Next component stage"
            title="Next Stage"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/5 hover:bg-white/15 active:bg-white/20 flex items-center justify-center text-slate-300 text-sm font-bold flex-shrink-0 cursor-pointer transition-colors"
          >
            ›
          </button>
        </div>

        {/* Right: 3D Camera, Fullscreen & Tools */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 flex-shrink-0">
          {/* Quick Explode View Toggle */}
          <button
            onClick={toggleExplodeQuick}
            title="Quick Explode View (0% ↔ 85%)"
            className="hidden sm:flex px-3 h-9 rounded-xl bg-[#1e2227]/90 hover:bg-[#2a3036] text-cyan-300 items-center justify-center font-mono text-xs font-bold border border-cyan-500/30 shadow-lg active:scale-95 cursor-pointer transition-colors"
          >
            {explodeFactor > 0.1 ? "Collapse" : "Explode"}
          </button>

          {/* Quick Shields View Toggle */}
          <button
            onClick={toggleShields}
            title={shieldsOpen ? "Raise Vacuum Enclosure & Shields" : "Lower Shields to View Interior Chandelier"}
            className={`hidden sm:flex px-3 h-9 rounded-xl items-center justify-center font-mono text-xs font-bold border shadow-lg active:scale-95 cursor-pointer transition-colors gap-1.5 ${
              shieldsOpen
                ? "bg-[#1e2227]/90 hover:bg-[#2a3036] text-amber-300 border-amber-500/30"
                : "bg-cyan-950/80 hover:bg-cyan-900 border-cyan-500/40 text-cyan-300"
            }`}
          >
            <span>{shieldsOpen ? "🛡️ Shields Down" : "🛡️ Shields Up"}</span>
          </button>

          {/* Reset Camera View */}
          <button
            onClick={resetView}
            title="Reset Camera View to Home"
            className="w-8 sm:w-10 h-8 sm:h-10 rounded-xl bg-[#1e2227]/90 hover:bg-[#2a3036] text-white flex items-center justify-center transition-all border border-white/10 shadow-lg active:scale-95 cursor-pointer"
            aria-label="Reset View"
          >
            <svg className="w-4 sm:w-5 h-4 sm:h-5 fill-none stroke-current" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            className="w-8 sm:w-10 h-8 sm:h-10 rounded-xl bg-[#1e2227]/90 hover:bg-[#2a3036] text-white flex items-center justify-center transition-all border border-white/10 shadow-lg active:scale-95 cursor-pointer"
            aria-label="Toggle Fullscreen"
          >
            <svg className="w-4 sm:w-5 h-4 sm:h-5 fill-none stroke-current" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          </button>

          {/* Tools Button */}
          <button
            onClick={() => setShowToolsDrawer((prev) => !prev)}
            title="Advanced Tools (Exploded View & Signal Tracing)"
            className={`h-8 sm:h-10 px-2 sm:px-3 rounded-xl text-xs font-bold tracking-wide flex items-center gap-1.5 transition-all border shadow-lg cursor-pointer ${
              showToolsDrawer
                ? "bg-cyan-600 border-cyan-400 text-white"
                : "bg-[#1e2227]/90 border-white/10 text-slate-300 hover:text-white hover:bg-[#2a3036]"
            }`}
          >
            <span>Tools</span>
            <svg className={`w-3 h-3 transition-transform ${showToolsDrawer ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
