/**
 * QuantumHardwarePage.tsx — Q-Immerse Interactive 3D Quantum Computer Studio
 *
 * Top-tier obsidian-glass digital twin explorer for the 10-stage superconducting
 * dilution refrigerator (300 K Room Temp Flange -> <10 mK QPU Chip):
 *  - Full-chandelier hero framing on load & Reset (never cropped to top plate)
 *  - Live clickable 3D stage callout labels (CSS2DRenderer)
 *  - Interactive left vertical Thermal Ladder (300 K -> 50 K -> 4 K -> 0.8 K -> 100 mK -> 10 mK)
 *  - Unified non-overlapping bottom dock: Camera Presets, Explode slider, Shields,
 *    Auto-Rotate, Color Legend, Reset, Fullscreen
 *  - Prominent Trace Signal button with Chase/Macro/Hero/Free POV Director HUD
 *  - Sleek dark obsidian right-hand inspector with Isolate, Prev/Next, Ask Aria & FSRS Flashcards
 */

import React, { useState, useCallback, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Shield,
  Sparkles,
  Tag,
  X,
  Zap,
} from "lucide-react";
import CryostatScene, {
  type CameraPreset,
  type ShieldMode,
  type SignalPovMode,
} from "../components/CryostatScene";
import {
  HARDWARE_COMPONENTS,
  COMPONENT_ALIASES,
} from "../lib/hardware-components";
import { SIGNAL_FLOW_STEPS } from "../lib/signal-flow";
import { useFlashcards } from "../providers/FlashcardProvider";

const THERMAL_LADDER: { id: string; temp: string; label: string; color: string }[] = [
  { id: "room-temperature-flange", temp: "300 K", label: "Top Flange", color: "#f87171" },
  { id: "50k-flange", temp: "50 K", label: "50 K Shield", color: "#fb923c" },
  { id: "4k-flange", temp: "4 K", label: "HEMT / 4 K", color: "#facc15" },
  { id: "still-flange", temp: "0.8 K", label: "Still Stage", color: "#4ade80" },
  { id: "cold-plate", temp: "100 mK", label: "Cold Plate", color: "#22d3ee" },
  { id: "mixing-chamber-flange", temp: "<10 mK", label: "Mixing Cham.", color: "#38bdf8" },
  { id: "experimental-space", temp: "<10 mK", label: "QPU Chip", color: "#a78bfa" },
];

const CAMERA_PRESETS: { id: CameraPreset; label: string; title: string }[] = [
  { id: "home", label: "Full", title: "Full chandelier view" },
  { id: "top", label: "Top", title: "300 K feedthrough flange" },
  { id: "isometric", label: "Iso", title: "Isometric overview" },
  { id: "bottom", label: "Under", title: "Underside attenuators & QPU" },
];

export default function QuantumHardwarePage() {
  const { openQuickDrawer } = useFlashcards();
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768
  );

  // Start at NULL so the camera frames the entire gleaming chandelier from 300 K to 10 mK!
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("home");
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [shieldsOpen, setShieldsOpen] = useState(true);
  const [shieldMode, setShieldMode] = useState<ShieldMode>("cutaway");
  const [activeTab, setActiveTab] = useState<"description" | "components">("description");
  const [panelOpen, setPanelOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1024
  );
  const [hiddenIds] = useState<Set<string>>(new Set());
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [showLabels, setShowLabels] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 768
  );
  const [autoRotate, setAutoRotate] = useState(false);
  const [isolated, setIsolated] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    name: string;
    temp?: string;
  } | null>(null);

  // Signal Tracing state
  const [signalTracingActive, setSignalTracingActive] = useState(false);
  const [signalStepIndex, setSignalStepIndex] = useState(0);
  const [signalProgress, setSignalProgress] = useState(0);
  const [signalPlaying, setSignalPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 1.5 | 2>(1);
  const [signalPovMode, setSignalPovMode] = useState<SignalPovMode>("chase");

  const signalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const signalProgressRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const canonicalSelectedId = selectedId
    ? COMPONENT_ALIASES[selectedId] ?? selectedId
    : null;
  const currentComponent = canonicalSelectedId
    ? HARDWARE_COMPONENTS.find((c) => c.id === canonicalSelectedId) ?? null
    : null;
  const currentCompIndex = canonicalSelectedId
    ? HARDWARE_COMPONENTS.findIndex((c) => c.id === canonicalSelectedId)
    : -1;

  const filteredComponents = searchQuery.trim()
    ? HARDWARE_COMPONENTS.filter((c) =>
        `${c.name} ${c.shortName} ${c.temperature ?? ""} ${c.category}`
          .toLowerCase()
          .includes(searchQuery.toLowerCase())
      )
    : HARDWARE_COMPONENTS;

  const handleSelectComponent = useCallback(
    (id: string) => {
      const canonical = COMPONENT_ALIASES[id] ?? id;
      setSelectedId(canonical);
      setIsolated(false);
      setActiveTab("description");
      if (!isMobile) setPanelOpen(true);
      if (canonical === "vacuum-enclosure-and-radiation-shields") {
        setShieldsOpen(false);
        setShieldMode("cutaway");
      } else {
        setShieldsOpen(true);
      }
    },
    [isMobile]
  );

  const handlePrevComponent = useCallback(() => {
    const idx =
      currentCompIndex <= 0 ? HARDWARE_COMPONENTS.length - 1 : currentCompIndex - 1;
    handleSelectComponent(HARDWARE_COMPONENTS[idx].id);
  }, [currentCompIndex, handleSelectComponent]);

  const handleNextComponent = useCallback(() => {
    const idx =
      currentCompIndex < 0 || currentCompIndex >= HARDWARE_COMPONENTS.length - 1
        ? 0
        : currentCompIndex + 1;
    handleSelectComponent(HARDWARE_COMPONENTS[idx].id);
  }, [currentCompIndex, handleSelectComponent]);

  const jumpPreset = useCallback((preset: CameraPreset) => {
    setSignalTracingActive(false);
    setSignalPlaying(false);
    setSelectedId(null);
    setIsolated(false);
    setCameraPreset(preset);
    setPresetTrigger((n) => n + 1);
  }, []);

  const resetView = useCallback(() => {
    setSelectedId(null);
    setIsolated(false);
    setExplodeFactor(0);
    setShieldsOpen(true);
    setAutoRotate(false);
    setSignalTracingActive(false);
    setSignalPlaying(false);
    setCameraPreset("home");
    setPresetTrigger((n) => n + 1);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Signal tracing playback loop
  useEffect(() => {
    if (!signalTracingActive || !signalPlaying) {
      if (signalTimerRef.current) clearInterval(signalTimerRef.current);
      return;
    }
    const stepDurationMs = 2500 / playbackSpeed;
    const tickMs = 25;
    const increment = tickMs / stepDurationMs;

    signalTimerRef.current = setInterval(() => {
      signalProgressRef.current += increment;
      if (signalProgressRef.current >= 1) {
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

  const activeSignalStep = signalTracingActive
    ? SIGNAL_FLOW_STEPS[signalStepIndex] ?? null
    : null;

  const toggleSignalTrace = () => {
    if (signalTracingActive) {
      setSignalTracingActive(false);
      setSignalPlaying(false);
      setSelectedId(null);
      setCameraPreset("home");
      setPresetTrigger((n) => n + 1);
    } else {
      setSignalTracingActive(true);
      setSignalPlaying(true);
      setSignalStepIndex(0);
      setSignalProgress(0);
      signalProgressRef.current = 0;
      setSignalPovMode("chase");
      setExplodeFactor(0);
      setShieldsOpen(true);
      setPanelOpen(false);
    }
  };

  const askAriaAboutStage = () => {
    const prompt = currentComponent
      ? `Explain the physical role of the ${currentComponent.name} (${currentComponent.temperature ?? "cryostat"}) in a superconducting quantum computer and why students should care.`
      : "Give me a clear beginner walkthrough of how a 15 mK superconducting dilution refrigerator cools a quantum chip from 300 K down to 10 mK.";
    window.dispatchEvent(new CustomEvent("ql:open-aria", { detail: { prompt } }));
  };

  const renderInspectorBody = () => (
    <div
      className="flex-1 flex flex-col min-h-0 text-slate-100 overflow-hidden"
      style={{ background: "rgba(9, 13, 22, 0.94)" }}
    >
      {/* Header Tabs */}
      <div
        className="flex items-center gap-1.5 p-2.5 flex-shrink-0"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
      >
        <button
          type="button"
          onClick={() => setActiveTab("description")}
          className="flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold tracking-wide transition-all cursor-pointer"
          style={
            activeTab === "description"
              ? {
                  background: "rgba(34,211,238,0.14)",
                  color: "#67e8f9",
                  border: "1px solid rgba(34,211,238,0.34)",
                }
              : {
                  background: "transparent",
                  color: "#94a3b8",
                  border: "1px solid transparent",
                }
          }
        >
          {currentComponent ? "Stage Details" : "Overview"}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("components")}
          className="flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold tracking-wide transition-all cursor-pointer"
          style={
            activeTab === "components"
              ? {
                  background: "rgba(34,211,238,0.14)",
                  color: "#67e8f9",
                  border: "1px solid rgba(34,211,238,0.34)",
                }
              : {
                  background: "transparent",
                  color: "#94a3b8",
                  border: "1px solid transparent",
                }
          }
        >
          All Stages ({HARDWARE_COMPONENTS.length})
        </button>
        <button
          type="button"
          onClick={() => setPanelOpen(false)}
          aria-label="Close inspector"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
        >
          <X size={15} />
        </button>
      </div>

      {/* Tab 1: Overview or Selected Stage Details */}
      {activeTab === "description" && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!currentComponent ? (
            <>
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-cyan-400 mb-1">
                  Superconducting Dilution Refrigerator
                </p>
                <h2 className="text-lg font-bold text-white leading-tight">
                  From 300 K Room Temp to a 10 mK Quantum Chip
                </h2>
              </div>
              <p className="text-[12.5px] text-slate-300 leading-relaxed">
                This 3D digital twin mirrors a real superconducting quantum computer chandelier. Click any glowing <strong className="text-white">3D stage label</strong>, any row in the <strong className="text-white">left temperature ladder</strong>, or any gold plate directly to zoom in and explore how it works.
              </p>

              <div
                className="rounded-xl p-3 space-y-2"
                style={{
                  background: "rgba(255,255,255,0.035)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <div className="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">
                  Quick Guide
                </div>
                <div className="text-[12px] text-slate-300 space-y-1.5">
                  <div>• <strong className="text-white">Drag</strong> to orbit 360° · <strong className="text-white">Scroll</strong> to zoom in</div>
                  <div>• Click <strong className="text-cyan-300">Trace Signal</strong> to watch a 5 GHz microwave pulse travel down to the qubits and back</div>
                  <div>• Slide <strong className="text-cyan-300">Explode</strong> to separate all plates vertically</div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={toggleSignalTrace}
                  className="w-full py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all"
                  style={{
                    background: "#22d3ee",
                    color: "#031318",
                  }}
                >
                  <Zap size={14} /> Start Guided Signal Trace
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectComponent("experimental-space")}
                  className="w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer text-slate-200 hover:text-white transition-all"
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.1)",
                  }}
                >
                  Jump to 10 mK QPU Chip <ChevronRight size={14} />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 pb-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <div>
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-cyan-400">
                    {currentComponent.category} · Stage {currentCompIndex + 1}/{HARDWARE_COMPONENTS.length}
                  </span>
                  <h2 className="text-[17px] font-bold text-white leading-snug mt-0.5">
                    {currentComponent.name}
                  </h2>
                </div>
                {currentComponent.temperature && (
                  <span
                    className="px-2 py-0.5 rounded-md font-mono text-[10.5px] font-bold flex-shrink-0"
                    style={{
                      background: "rgba(34,211,238,0.12)",
                      color: "#67e8f9",
                      border: "1px solid rgba(34,211,238,0.28)",
                    }}
                  >
                    {currentComponent.temperature}
                  </span>
                )}
              </div>

              {/* Action row: Isolate, Prev/Next */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevComponent}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
                  title="Previous stage"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={handleNextComponent}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
                  title="Next stage"
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsolated((v) => !v)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border cursor-pointer transition-colors"
                  style={
                    isolated
                      ? {
                          background: "rgba(245,158,11,0.15)",
                          borderColor: "rgba(245,158,11,0.4)",
                          color: "#fde68a",
                        }
                      : {
                          background: "rgba(255,255,255,0.04)",
                          borderColor: "rgba(255,255,255,0.1)",
                          color: "#cbd5e1",
                        }
                  }
                >
                  {isolated ? <Eye size={13} /> : <EyeOff size={13} />}
                  {isolated ? "Show Full Fridge" : "Isolate Part"}
                </button>
              </div>

              <div className="text-[12.5px] text-slate-300 leading-relaxed space-y-2.5">
                {currentComponent.fullDescription.split("\n\n").map((p, i) => (
                  <p key={i} className="m-0">{p}</p>
                ))}
              </div>

              <div
                className="rounded-xl p-3 space-y-2.5 text-[11.5px]"
                style={{
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.07)",
                }}
              >
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400">
                  Key Specs
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-mono">Primary Role</span>
                  <span className="text-slate-200">{currentComponent.purpose}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-mono">Why It Matters</span>
                  <span className="text-slate-200">{currentComponent.whyItMatters}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-mono">Materials</span>
                  <span className="text-slate-300 font-mono text-[10.5px]">{currentComponent.material}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={askAriaAboutStage}
                  className="flex-1 py-2 px-3 rounded-lg text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    background: "rgba(34,211,238,0.12)",
                    border: "1px solid rgba(34,211,238,0.3)",
                    color: "#a5f3fc",
                  }}
                >
                  <Sparkles size={13} /> Ask Aria
                </button>
                <button
                  type="button"
                  onClick={() => openQuickDrawer({ deckId: "m08-real-systems", title: "08 · Cryostat & Hardware" })}
                  className="flex-1 py-2 px-3 rounded-lg text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    color: "#e2e8f0",
                  }}
                >
                  <Layers size={13} /> Flip Cards
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab 2: All 10 Stages List */}
      {activeTab === "components" && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="p-2.5 flex-shrink-0" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            <div
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg"
              style={{
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.09)",
              }}
            >
              <Search size={13} className="text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stage or temp…"
                className="flex-1 bg-transparent text-xs text-white outline-none placeholder:text-slate-500"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredComponents.map((comp) => {
              const isSel = comp.id === canonicalSelectedId;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => handleSelectComponent(comp.id)}
                  className="w-full text-left p-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  style={
                    isSel
                      ? {
                          background: "rgba(34,211,238,0.12)",
                          border: "1px solid rgba(34,211,238,0.34)",
                        }
                      : {
                          background: "transparent",
                          border: "1px solid transparent",
                        }
                  }
                >
                  <div className="min-w-0">
                    <div className={`text-xs font-semibold truncate ${isSel ? "text-cyan-200" : "text-slate-200"}`}>
                      {comp.shortName}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                      {comp.category} · {comp.shortDescription}
                    </div>
                  </div>
                  {comp.temperature && (
                    <span className="font-mono text-[10px] text-cyan-300 px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/20 flex-shrink-0">
                      {comp.temperature}
                    </span>
                  )}
                </button>
              );
            })}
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
        background:
          "radial-gradient(ellipse 68% 65% at 40% 48%, #101724 0%, #070a10 68%, #04060a 100%)",
      }}
    >
      {/* ── Sleek Obsidian Top Bar ─────────────────────────────────────────── */}
      <header className="absolute top-3 left-3 right-3 sm:left-5 sm:right-5 z-30 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            style={{
              background: "rgba(9,13,22,0.86)",
              border: "1px solid rgba(255,255,255,0.1)",
              backdropFilter: "blur(14px)",
            }}
          >
            <ArrowLeft size={14} />
            <span className="hidden sm:inline">Home</span>
          </Link>
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl"
            style={{
              background: "rgba(9,13,22,0.86)",
              border: "1px solid rgba(255,255,255,0.1)",
              backdropFilter: "blur(14px)",
            }}
          >
            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            <span className="text-xs font-bold tracking-wide text-white">Q-Immerse 3D</span>
            <span className="hidden md:inline text-[11px] font-mono text-slate-400 border-l border-white/10 pl-2">
              {activeSignalStep
                ? `Signal Trace · Step ${signalStepIndex + 1}/${SIGNAL_FLOW_STEPS.length} · ${activeSignalStep.temperature}`
                : currentComponent
                  ? `${currentComponent.shortName} · ${currentComponent.temperature ?? ""}`
                  : "Full Chandelier · 300 K → <10 mK"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={toggleSignalTrace}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all"
            style={
              signalTracingActive
                ? {
                    background: "#22d3ee",
                    color: "#031318",
                    border: "1px solid rgba(165,243,252,0.6)",
                  }
                : {
                    background: "rgba(34,211,238,0.12)",
                    color: "#67e8f9",
                    border: "1px solid rgba(34,211,238,0.34)",
                    backdropFilter: "blur(14px)",
                  }
            }
          >
            <Zap size={13} />
            <span>{signalTracingActive ? "Stop Trace" : "Trace Signal"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            style={
              showLabels
                ? {
                    background: "rgba(255,255,255,0.1)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.2)",
                    backdropFilter: "blur(14px)",
                  }
                : {
                    background: "rgba(9,13,22,0.82)",
                    color: "#94a3b8",
                    border: "1px solid rgba(255,255,255,0.1)",
                    backdropFilter: "blur(14px)",
                  }
            }
            title="Toggle 3D stage callout labels"
          >
            <Tag size={13} />
            <span className="hidden lg:inline">Labels</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openQuickDrawer({
                deckId: "m08-real-systems",
                title: "08 · Cryostat & Hardware",
              })
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
            style={{
              background: "rgba(9,13,22,0.84)",
              border: "1px solid rgba(255,255,255,0.1)",
              backdropFilter: "blur(14px)",
            }}
            title="Open hardware flashcards"
          >
            <Layers size={13} className="text-cyan-300" />
            <span className="hidden lg:inline">Cards</span>
          </button>

          <button
            type="button"
            onClick={askAriaAboutStage}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-cyan-200 hover:text-white cursor-pointer"
            style={{
              background: "rgba(9,13,22,0.84)",
              border: "1px solid rgba(34,211,238,0.25)",
              backdropFilter: "blur(14px)",
            }}
          >
            <Sparkles size={13} className="text-cyan-300" />
            <span>Ask Aria</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            style={
              panelOpen
                ? {
                    background: "rgba(255,255,255,0.12)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.22)",
                    backdropFilter: "blur(14px)",
                  }
                : {
                    background: "rgba(9,13,22,0.86)",
                    color: "#cbd5e1",
                    border: "1px solid rgba(255,255,255,0.1)",
                    backdropFilter: "blur(14px)",
                  }
            }
          >
            <Info size={13} />
            <span className="hidden sm:inline">{panelOpen ? "Hide Guide" : "Guide"}</span>
          </button>
        </div>
      </header>

      {/* ── Left Vertical Thermal Stage Ladder (Desktop) ───────────────────── */}
      {!signalTracingActive && (
        <nav
          aria-label="Thermal stage ladder"
          className="hidden md:flex flex-col gap-1 absolute left-5 top-1/2 -translate-y-1/2 z-20 p-2 rounded-2xl pointer-events-auto"
          style={{
            background: "rgba(9,13,22,0.82)",
            border: "1px solid rgba(255,255,255,0.09)",
            backdropFilter: "blur(16px)",
          }}
        >
          <div className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-slate-500 px-2 pb-1">
            Thermal Stack
          </div>
          {THERMAL_LADDER.map((st) => {
            const active = canonicalSelectedId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => handleSelectComponent(st.id)}
                className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-xl text-left transition-all cursor-pointer"
                style={
                  active
                    ? {
                        background: "rgba(255,255,255,0.1)",
                        border: `1px solid ${st.color}88`,
                      }
                    : {
                        background: "transparent",
                        border: "1px solid transparent",
                      }
                }
              >
                <span className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ background: st.color, boxShadow: active ? `0 0 8px ${st.color}` : "none" }}
                  />
                  <span className={`text-[11px] font-medium ${active ? "text-white" : "text-slate-300"}`}>
                    {st.label}
                  </span>
                </span>
                <span
                  className="font-mono text-[10px] font-bold"
                  style={{ color: st.color }}
                >
                  {st.temp}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={resetView}
            className="mt-1 pt-1.5 text-[10px] font-mono text-slate-400 hover:text-cyan-300 cursor-pointer flex items-center justify-center gap-1"
            style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}
          >
            <RotateCcw size={10} /> View All
          </button>
        </nav>
      )}

      {/* ── Main 3D WebGL Canvas ───────────────────────────────────────────── */}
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
          cameraPreset={cameraPreset}
          presetTrigger={presetTrigger}
          panelOpen={panelOpen}
          shieldsOpen={shieldsOpen}
          shieldMode={shieldMode}
          onSelectComponent={handleSelectComponent}
          onHover={setTooltip}
          onResetViewRequest={resetView}
        />
      </div>

      {/* ── Hover Tooltip (Desktop) ────────────────────────────────────────── */}
      {tooltip && !isMobile && (
        <div
          className="fixed z-50 pointer-events-none transform -translate-y-full px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-2"
          style={{
            left: `${tooltip.x + 10}px`,
            top: `${tooltip.y - 8}px`,
            background: "rgba(9,13,22,0.92)",
            border: "1px solid rgba(34,211,238,0.34)",
            backdropFilter: "blur(10px)",
          }}
        >
          <span className="font-semibold text-white">{tooltip.name}</span>
          {tooltip.temp && (
            <span className="font-mono text-[10px] text-cyan-300">{tooltip.temp}</span>
          )}
        </div>
      )}

      {/* ── Sleek Obsidian Right-Hand Inspector Panel (Desktop) ────────────── */}
      {!isMobile && panelOpen && (
        <aside
          className="absolute top-[58px] right-5 bottom-[74px] z-30 rounded-2xl overflow-hidden flex flex-col pointer-events-auto shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          style={{
            width: "352px",
            border: "1px solid rgba(255,255,255,0.1)",
            backdropFilter: "blur(20px)",
          }}
        >
          {renderInspectorBody()}
        </aside>
      )}

      {/* ── Mobile Bottom Sheet Inspector ──────────────────────────────────── */}
      {isMobile && panelOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end pointer-events-auto">
          <div onClick={() => setPanelOpen(false)} className="fixed inset-0 bg-black/65 backdrop-blur-sm" />
          <div
            className="relative z-10 w-full max-h-[75vh] rounded-t-3xl flex flex-col overflow-hidden"
            style={{ borderTop: "1px solid rgba(255,255,255,0.12)" }}
          >
            {renderInspectorBody()}
          </div>
        </div>
      )}

      {/* ── Signal Tracing Telemetry HUD ───────────────────────────────────── */}
      {signalTracingActive && activeSignalStep && (
        <div
          className="absolute top-[60px] left-3 right-3 sm:left-5 sm:right-auto z-40 rounded-2xl p-4 pointer-events-auto shadow-[0_20px_56px_rgba(0,0,0,0.8)]"
          style={{
            width: isMobile ? "auto" : "390px",
            background: "rgba(9,13,22,0.94)",
            border: "1px solid rgba(34,211,238,0.34)",
            backdropFilter: "blur(20px)",
          }}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-mono font-bold text-cyan-300 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              Step {signalStepIndex + 1}/{SIGNAL_FLOW_STEPS.length} · {activeSignalStep.phaseLabel}
            </span>
            <button
              type="button"
              onClick={toggleSignalTrace}
              className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="font-bold text-sm text-white truncate">{activeSignalStep.title}</h3>
            <span className="font-mono text-[10px] font-bold text-cyan-300 px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/25 flex-shrink-0">
              {activeSignalStep.temperature}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed mb-3">{activeSignalStep.summary}</p>

          <div className="grid grid-cols-4 gap-1 mb-3">
            {(["chase", "macro", "hero", "free"] as SignalPovMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSignalPovMode(m)}
                className="py-1 rounded-lg text-[10.5px] font-semibold capitalize cursor-pointer transition-all"
                style={
                  signalPovMode === m
                    ? { background: "#22d3ee", color: "#031318" }
                    : { background: "rgba(255,255,255,0.05)", color: "#cbd5e1" }
                }
              >
                {m}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5 mb-3 text-[10.5px]">
            <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.07]">
              <span className="text-slate-400 block text-[9px] font-mono">FREQ</span>
              <span className="font-mono font-bold text-white">{activeSignalStep.frequency.split(" ")[0]} GHz</span>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.07]">
              <span className="text-slate-400 block text-[9px] font-mono">POWER</span>
              <span className="font-mono font-bold text-cyan-300 truncate block">{activeSignalStep.powerLevel}</span>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.07]">
              <span className="text-slate-400 block text-[9px] font-mono">STAGE</span>
              <span className="font-mono font-bold text-amber-300">{activeSignalStep.temperature}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSignalPlaying((p) => !p)}
                className="px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                style={{ background: "#22d3ee", color: "#031318" }}
              >
                {signalPlaying ? <Pause size={12} /> : <Play size={12} />}
                {signalPlaying ? "Pause" : "Play"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSignalStepIndex((p) => Math.max(0, p - 1));
                  setSignalProgress(0);
                  signalProgressRef.current = 0;
                }}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSignalStepIndex((p) => Math.min(SIGNAL_FLOW_STEPS.length - 1, p + 1));
                  setSignalProgress(0);
                  signalProgressRef.current = 0;
                }}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
              >
                <ChevronRight size={13} />
              </button>
            </div>
            <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-lg border border-white/10">
              {([0.5, 1, 1.5, 2] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer"
                  style={
                    playbackSpeed === spd
                      ? { background: "#22d3ee", color: "#031318" }
                      : { color: "#94a3b8" }
                  }
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Color Legend Popover (Optional toggle) ─────────────────────────── */}
      {showLegend && (
        <div
          className="absolute bottom-[74px] right-5 z-40 rounded-2xl p-3.5 text-xs space-y-2 pointer-events-auto shadow-2xl"
          style={{
            width: "240px",
            background: "rgba(9,13,22,0.95)",
            border: "1px solid rgba(255,255,255,0.12)",
            backdropFilter: "blur(18px)",
          }}
        >
          <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
            <span>Hardware Legend</span>
            <button type="button" onClick={() => setShowLegend(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X size={12} />
            </button>
          </div>
          <div className="flex items-center gap-2 text-slate-200"><span className="w-3 h-1 rounded-full bg-[#ebb129]" /> Gold plates: OFHC thermal stages</div>
          <div className="flex items-center gap-2 text-slate-200"><span className="w-3 h-1 rounded-full bg-[#0284c7]" /> Blue coax: RF microwave drive</div>
          <div className="flex items-center gap-2 text-slate-200"><span className="w-3 h-1 rounded-full bg-[#cc5e29]" /> Copper: Heat exchangers & readout</div>
          <div className="flex items-center gap-2 text-slate-200"><span className="w-3 h-1 rounded-full bg-[#cbd5e1]" /> Silver: DC / flux bias & supports</div>
        </div>
      )}

      {/* ── Unified Non-Overlapping Bottom Control Dock ────────────────────── */}
      <footer className="absolute bottom-3 left-3 right-3 sm:left-5 sm:right-5 z-30 flex items-center justify-center pointer-events-none">
        <div
          className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-2xl shadow-[0_16px_48px_rgba(0,0,0,0.65)] max-w-full overflow-x-auto"
          style={{
            background: "rgba(9,13,22,0.92)",
            border: "1px solid rgba(255,255,255,0.1)",
            backdropFilter: "blur(20px)",
          }}
        >
          {/* Camera Presets */}
          <div className="flex items-center gap-1 pr-2 border-r border-white/10">
            {CAMERA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.title}
                onClick={() => jumpPreset(p.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                style={
                  cameraPreset === p.id && !selectedId
                    ? { background: "rgba(34,211,238,0.18)", color: "#67e8f9", border: "1px solid rgba(34,211,238,0.35)" }
                    : { background: "transparent", color: "#94a3b8", border: "1px solid transparent" }
                }
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Inline Explode Slider */}
          <div className="hidden sm:flex items-center gap-2 pr-2 border-r border-white/10">
            <span className="text-[10.5px] font-mono text-slate-400">Explode</span>
            <input
              aria-label="Explode cryostat stages"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={explodeFactor}
              onChange={(e) => setExplodeFactor(parseFloat(e.target.value))}
              className="w-20 lg:w-28 accent-cyan-400 cursor-pointer"
            />
            <span className="text-[10.5px] font-mono font-bold text-cyan-300 w-8">
              {Math.round(explodeFactor * 100)}%
            </span>
          </div>

          {/* Shields Toggle */}
          <button
            type="button"
            onClick={() => {
              if (shieldsOpen) {
                setShieldsOpen(false);
                setShieldMode("cutaway");
              } else if (shieldMode === "cutaway") {
                setShieldMode("closed");
              } else {
                setShieldsOpen(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap border"
            style={
              !shieldsOpen
                ? { background: "rgba(34,211,238,0.14)", borderColor: "rgba(34,211,238,0.35)", color: "#67e8f9" }
                : { background: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.09)", color: "#cbd5e1" }
            }
            title="Cycle: Chandelier → Cutaway → Full Enclosure"
          >
            <Shield size={12} />
            <span>{shieldsOpen ? "Shields Off" : shieldMode === "cutaway" ? "Cutaway" : "Closed"}</span>
          </button>

          {/* Auto-Rotate */}
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="p-1.5 rounded-lg border cursor-pointer transition-colors"
            style={
              autoRotate
                ? { background: "rgba(34,211,238,0.15)", borderColor: "rgba(34,211,238,0.35)", color: "#67e8f9" }
                : { background: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.09)", color: "#94a3b8" }
            }
            title="Toggle auto-rotate"
            aria-label="Toggle auto-rotate"
          >
            <RotateCw size={14} />
          </button>

          {/* Color Legend */}
          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            className="p-1.5 rounded-lg border cursor-pointer transition-colors"
            style={
              showLegend
                ? { background: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.22)", color: "#fff" }
                : { background: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.09)", color: "#94a3b8" }
            }
            title="Hardware color legend"
            aria-label="Hardware color legend"
          >
            <Compass size={14} />
          </button>

          {/* Reset Camera */}
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
            title="Reset camera to full chandelier"
            aria-label="Reset View"
          >
            <RotateCcw size={14} />
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </footer>

      {/* Subtle desktop interaction hint */}
      {!signalTracingActive && (
        <div className="hidden xl:block absolute bottom-[72px] left-5 z-20 pointer-events-none text-[10px] font-mono text-slate-500">
          Drag to orbit · Scroll to zoom · Click any stage or label
        </div>
      )}
    </div>
  );
}
