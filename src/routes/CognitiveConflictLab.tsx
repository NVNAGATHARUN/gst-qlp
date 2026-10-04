import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Brain,
  AlertTriangle,
  CheckCircle2,
  Play,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Layers,
  ShieldCheck,
  ChevronRight,
  HelpCircle,
  TrendingDown,
  Compass,
  Atom,
  Sliders,
  Check,
  Zap,
} from 'lucide-react';

import { Card, Badge } from '../components/UI';
import { simulateCircuit, evaluatePrediction, type CognitiveDeltaResponse } from '../api/quantum';
import { CANONICAL_CONFLICT_LABS } from '../api/conflictLabsData';
import { useQuantumSession } from '../providers/QuantumSessionProvider';
import type { NormalizedSimulationResult } from '../types/quantum';

export default function CognitiveConflictLab() {
  const { recordLabCompletion, recordCircuitRun } = useQuantumSession();
  const [selectedLabId, setSelectedLabId] = useState<string>('lab-m01-interference');
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);

  // Hypothesis & Prediction state
  const [predictionP0, setPredictionP0] = useState<number>(0.5); // student's predicted P(|0>)
  const [selectedHypothesisKey, setSelectedHypothesisKey] = useState<'naive' | 'quantum' | 'custom'>('naive');

  // Simulation & Delta state
  const [simResults, setSimResults] = useState<Record<number, NormalizedSimulationResult>>({});
  const [deltaEvaluations, setDeltaEvaluations] = useState<Record<number, CognitiveDeltaResponse>>({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasEvaluated, setHasEvaluated] = useState<boolean>(false);

  // Verification Challenge state
  const [challengePredictedP0, setChallengePredictedP0] = useState<number>(0.5);
  const [challengeResult, setChallengeResult] = useState<NormalizedSimulationResult | null>(null);
  const [challengeDelta, setChallengeDelta] = useState<CognitiveDeltaResponse | null>(null);
  const [challengeVerified, setChallengeVerified] = useState<boolean>(false);
  const [challengeLoading, setChallengeLoading] = useState<boolean>(false);

  const lab = CANONICAL_CONFLICT_LABS[selectedLabId] ?? CANONICAL_CONFLICT_LABS['lab-m01-interference'];

  // Set default naive prediction when switching lab
  useEffect(() => {
    setActiveStepIdx(0);
    setSimResults({});
    setDeltaEvaluations({});
    setHasEvaluated(false);
    setChallengeResult(null);
    setChallengeDelta(null);
    setChallengeVerified(false);

    if (selectedLabId === 'lab-m01-interference') {
      setSelectedHypothesisKey('naive');
      setPredictionP0(0.5);
    } else if (selectedLabId === 'lab-m02-no-signaling') {
      setSelectedHypothesisKey('naive');
      setPredictionP0(0.0);
    } else {
      setSelectedHypothesisKey('naive');
      setPredictionP0(0.5);
    }
  }, [selectedLabId]);

  // Run simulation and evaluate Cognitive Delta
  const handleTestHypothesis = async () => {
    setIsLoading(true);
    try {
      const stepData = lab.steps[activeStepIdx];
      const res = await simulateCircuit(stepData.circuit, 1024);
      setSimResults(prev => ({ ...prev, [activeStepIdx]: res }));
      recordCircuitRun(stepData.circuit);

      // Extract actual probabilities
      const actualP0 = res.probabilities['0'] ?? (res.probabilities['00'] ?? 0.5);
      const actualP1 = res.probabilities['1'] ?? (res.probabilities['11'] ?? 0.5);

      const predProbs: Record<string, number> = {
        '0': predictionP0,
        '1': Math.round((1.0 - predictionP0) * 100) / 100,
      };
      const actualProbs: Record<string, number> = {
        '0': actualP0,
        '1': actualP1,
      };

      const conceptKey =
        lab.misconceptionId === 'M01'
          ? 'superposition'
          : lab.misconceptionId === 'M02'
          ? 'no-signaling'
          : 'coherence';

      const evalRes = await evaluatePrediction({
        conceptKey,
        predictedProbabilities: predProbs,
        actualProbabilities: actualProbs,
      });

      setDeltaEvaluations(prev => ({ ...prev, [activeStepIdx]: evalRes }));
      setHasEvaluated(true);
    } catch (err) {
      console.error('Failed to run conflict step simulation', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Run Verification Challenge
  const handleVerifyChallenge = async () => {
    if (!lab.challengeCircuit) return;
    setChallengeLoading(true);
    try {
      const res = await simulateCircuit(lab.challengeCircuit, 1024);
      setChallengeResult(res);
      recordCircuitRun(lab.challengeCircuit);

      const actualP0 = res.probabilities['0'] ?? (res.probabilities['00'] ?? 0.0);
      const actualP1 = res.probabilities['1'] ?? (res.probabilities['11'] ?? 0.0);

      const evalRes = await evaluatePrediction({
        conceptKey: 'challenge',
        predictedProbabilities: {
          '0': challengePredictedP0,
          '1': Math.round((1 - challengePredictedP0) * 100) / 100,
        },
        actualProbabilities: { '0': actualP0, '1': actualP1 },
      });

      setChallengeDelta(evalRes);
      if (evalRes.cognitiveDelta <= 0.10) {
        setChallengeVerified(true);
        recordLabCompletion({
          labId: lab.labId,
          misconceptionId: lab.misconceptionId,
          title: lab.title,
          prediction: { '0': challengePredictedP0, '1': 1 - challengePredictedP0 },
          actual: { '0': actualP0, '1': actualP1 },
          tvd: evalRes.cognitiveDelta,
          resolved: true,
          evidence: `Verified via challenge circuit with Cognitive Delta TVD = ${evalRes.cognitiveDelta.toFixed(3)}. ${lab.verificationChallenge}`,
        });
      }
    } catch (err) {
      console.error('Failed to verify challenge circuit', err);
    } finally {
      setChallengeLoading(false);
    }
  };

  const currentStep = lab.steps[activeStepIdx];
  const currentSim = simResults[activeStepIdx];
  const currentEval = deltaEvaluations[activeStepIdx];

  return (
    <div className="flex flex-col gap-6 max-w-[1400px] mx-auto pb-12">
      {/* Top Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900/90 via-indigo-950/40 to-slate-900/90 border border-white/10 p-6 backdrop-blur-xl shadow-2xl">
        <div className="absolute -top-24 -left-24 w-72 h-72 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-cyan-400/30 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.25)]">
                <Brain className="w-5 h-5" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-orbitron font-extrabold tracking-wide bg-gradient-to-r from-cyan-300 via-indigo-200 to-purple-300 bg-clip-text text-transparent">
                Cognitive Conflict Laboratory
              </h1>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  Aer Simulator
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-purple-500/10 border border-purple-400/30 text-purple-300">
                  TVD Distance Metric
                </span>
              </div>
            </div>
            <p className="text-slate-400 text-xs sm:text-sm max-w-2xl leading-relaxed">
              Scientifically curated 90-second empirical experiments that detect and falsify flawed classical mental models through Qiskit quantum measurements.
            </p>
          </div>

          {/* Sleek Segmented Lab Selector Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full scrollbar-thin">
            {Object.entries(CANONICAL_CONFLICT_LABS).map(([id, item]) => {
              const isSelected = selectedLabId === id;
              return (
                <button
                  key={id}
                  onClick={() => setSelectedLabId(id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all duration-200 border flex items-center gap-2 cursor-pointer ${
                    isSelected
                      ? 'bg-gradient-to-r from-cyan-500/20 via-indigo-500/20 to-purple-500/20 border-cyan-400/60 text-cyan-200 shadow-[0_0_15px_rgba(6,182,212,0.25)] font-semibold'
                      : 'bg-slate-900/60 border-white/5 text-slate-400 hover:text-slate-200 hover:border-white/20 hover:bg-slate-800/60'
                  }`}
                >
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                      isSelected
                        ? 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/40'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.misconceptionId}
                  </span>
                  <span>{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Scientific Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Misconception Context & Stepper (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Target Misconception Diagnostic Card */}
          <div className="rounded-2xl bg-slate-900/70 backdrop-blur-xl border border-white/10 p-5 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-amber-500 via-rose-500 to-transparent" />

            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <span className="text-xs font-orbitron font-bold tracking-wider text-amber-400 uppercase">
                  Target Misconception
                </span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 border border-amber-500/30 text-amber-300">
                {lab.misconceptionId}
              </span>
            </div>

            <h2 className="text-sm font-bold text-white mb-3 font-orbitron leading-snug">
              {lab.title}
            </h2>

            {/* The Flawed Mental Model Callout */}
            <div className="rounded-xl bg-amber-950/25 border border-amber-500/25 p-3.5 mb-4 text-xs leading-relaxed text-amber-200/90 relative">
              <div className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <span>The Flawed Mental Model</span>
              </div>
              <p className="italic font-sans text-[12px] text-amber-100/90">
                "{lab.commonAssumption}"
              </p>
            </div>

            {/* Scientific Objective */}
            <div className="pt-3 border-t border-white/10">
              <div className="flex items-center gap-1.5 text-cyan-400 font-bold text-[11px] uppercase tracking-wider mb-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Scientific Falsification Objective</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-sans">
                {lab.subtitle}
              </p>
            </div>
          </div>

          {/* Stepper Navigation */}
          <div className="rounded-2xl bg-slate-900/70 backdrop-blur-xl border border-white/10 p-4 shadow-xl">
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="text-xs font-orbitron font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-indigo-400" />
                Laboratory Sequence
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                {Object.keys(simResults).length}/{lab.steps.length} Tested
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {lab.steps.map((step, sIdx) => {
                const isCurrent = activeStepIdx === sIdx;
                const hasResult = simResults[sIdx] !== undefined;
                return (
                  <button
                    key={sIdx}
                    onClick={() => {
                      setActiveStepIdx(sIdx);
                      setHasEvaluated(simResults[sIdx] !== undefined);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all duration-200 flex items-center justify-between cursor-pointer ${
                      isCurrent
                        ? 'bg-gradient-to-r from-indigo-500/20 to-cyan-500/15 border-cyan-400/60 shadow-[0_0_15px_rgba(6,182,212,0.15)] text-white'
                        : 'bg-slate-800/40 border-white/5 text-slate-400 hover:text-slate-200 hover:border-white/15 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-6 h-6 rounded-lg text-xs font-mono font-bold flex items-center justify-center flex-shrink-0 mt-0.5 ${
                          hasResult
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : isCurrent
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                            : 'bg-slate-800 text-slate-500 border border-white/5'
                        }`}
                      >
                        {sIdx + 1}
                      </div>
                      <div>
                        <div className="text-xs font-bold font-orbitron text-slate-100">
                          {step.title}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 font-mono line-clamp-1">
                          {step.instruction}
                        </div>
                      </div>
                    </div>
                    {hasResult ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 ml-2" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-600 flex-shrink-0 ml-2" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mastery Verification Challenge Card */}
          <div className="rounded-2xl bg-gradient-to-br from-indigo-950/50 via-purple-950/30 to-slate-900/80 backdrop-blur-xl border border-purple-500/30 p-5 shadow-xl relative overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-purple-300 font-orbitron font-bold text-xs uppercase tracking-wider">
                <div className="p-1 rounded-lg bg-purple-500/20 border border-purple-400/30">
                  <ShieldCheck className="w-4 h-4 text-purple-400" />
                </div>
                <span>Mastery Verification</span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 border border-purple-500/30 text-purple-300">
                Transfer Test
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed mb-4">
              {lab.verificationChallenge}
            </p>

            {/* Challenge Prediction Input */}
            <div className="flex flex-col gap-2.5 bg-black/40 p-3.5 rounded-xl border border-purple-500/25 mb-4">
              <div className="flex justify-between items-center text-[11px] font-mono">
                <span className="text-purple-300">Predict Challenge P(|0⟩):</span>
                <span className="text-white font-bold px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/30">
                  {(challengePredictedP0 * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={challengePredictedP0}
                onChange={e => setChallengePredictedP0(parseFloat(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-full appearance-none cursor-pointer accent-purple-400"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>0% |0⟩</span>
                <span>50% |0⟩</span>
                <span>100% |0⟩</span>
              </div>
            </div>

            <button
              onClick={handleVerifyChallenge}
              disabled={challengeLoading}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-orbitron font-bold tracking-wider shadow transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer ${
                challengeVerified
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                  : 'bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white shadow-[0_0_20px_rgba(147,51,234,0.3)]'
              }`}
            >
              {challengeLoading ? (
                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
              ) : challengeVerified ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Misconception Resolved ✓</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  <span>Verify Mental Model Mastery</span>
                </>
              )}
            </button>

            {challengeDelta && (
              <div
                className={`mt-3 p-2.5 rounded-lg border text-center text-[11px] font-mono ${
                  challengeVerified
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}
              >
                Cognitive Delta TVD: <strong>{challengeDelta.cognitiveDelta.toFixed(3)}</strong>{' '}
                {challengeVerified ? '(Target ≤ 0.10 Passed)' : '(Deviated from simulation)'}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Interactive Prediction & Qiskit Aer Execution (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* Active Step Panel */}
          <div className="rounded-2xl bg-slate-900/75 backdrop-blur-xl border border-white/10 p-6 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />

            {/* Step Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-white/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 uppercase tracking-widest">
                    Step {activeStepIdx + 1} of {lab.steps.length}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">Interactive Experiment</span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-white mt-1.5 font-orbitron">
                  {currentStep.title}
                </h3>
                <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 font-mono text-xs text-cyan-200">
                  <span className="text-slate-400">Circuit:</span>
                  <span className="font-semibold text-cyan-300">{currentStep.instruction}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-[11px] font-mono font-semibold bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                  Qiskit Aer 1024 Shots
                </span>
              </div>
            </div>

            {/* STAGE 1: HYPOTHESIS & PREDICTION SELECTION */}
            <div className="p-5 rounded-2xl bg-slate-800/40 border border-white/10 mb-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-orbitron font-bold text-cyan-300">
                  <HelpCircle className="w-4 h-4 text-cyan-400" />
                  <span>Stage 1: State Your Hypothesis (Before Simulation)</span>
                </div>
                <span className="text-[11px] text-slate-400">Select or customize your prediction</span>
              </div>

              {/* Hypothesis Selection Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHypothesisKey('naive');
                    setPredictionP0(activeStepIdx === 0 ? 0.5 : 0.5);
                  }}
                  className={`p-4 rounded-xl text-left border transition-all duration-200 cursor-pointer relative ${
                    selectedHypothesisKey === 'naive'
                      ? 'bg-amber-500/10 border-amber-500/60 shadow-[0_0_15px_rgba(245,158,11,0.15)] ring-1 ring-amber-500/30'
                      : 'bg-slate-900/50 border-white/5 text-slate-400 hover:text-slate-200 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-[10px] font-mono uppercase font-bold px-1.5 py-0.5 rounded ${
                        selectedHypothesisKey === 'naive'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      Classical Intuition
                    </span>
                    <div
                      className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                        selectedHypothesisKey === 'naive'
                          ? 'border-amber-400 bg-amber-400 text-black'
                          : 'border-slate-600'
                      }`}
                    >
                      {selectedHypothesisKey === 'naive' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>
                  <div className="text-xs font-bold font-orbitron text-slate-100">
                    Hypothesis A (Classical Model)
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1.5 leading-relaxed font-sans">
                    {activeStepIdx === 0
                      ? '50% |0⟩, 50% |1⟩ (Flipping coin twice creates 50/50 noise)'
                      : '50% |0⟩ (Phase shift has no effect on measurement)'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedHypothesisKey('quantum');
                    setPredictionP0(activeStepIdx === 0 ? 1.0 : 0.0);
                  }}
                  className={`p-4 rounded-xl text-left border transition-all duration-200 cursor-pointer relative ${
                    selectedHypothesisKey === 'quantum'
                      ? 'bg-cyan-500/10 border-cyan-400/60 shadow-[0_0_15px_rgba(6,182,212,0.15)] ring-1 ring-cyan-400/30'
                      : 'bg-slate-900/50 border-white/5 text-slate-400 hover:text-slate-200 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-[10px] font-mono uppercase font-bold px-1.5 py-0.5 rounded ${
                        selectedHypothesisKey === 'quantum'
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      Quantum Interference
                    </span>
                    <div
                      className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                        selectedHypothesisKey === 'quantum'
                          ? 'border-cyan-400 bg-cyan-400 text-black'
                          : 'border-slate-600'
                      }`}
                    >
                      {selectedHypothesisKey === 'quantum' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>
                  <div className="text-xs font-bold font-orbitron text-slate-100">
                    Hypothesis B (Interference Model)
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1.5 leading-relaxed font-sans">
                    {activeStepIdx === 0
                      ? '100% |0⟩ (Constructive amplitude interference restores ground state)'
                      : '100% |1⟩ (Phase flip turns constructive into destructive interference)'}
                  </div>
                </button>
              </div>

              {/* Slider for custom prediction */}
              <div className="flex flex-col gap-2 pt-3 border-t border-white/10">
                <div className="flex justify-between items-center text-xs font-mono">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                    Fine-tune Prediction:
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-bold">
                      {(predictionP0 * 100).toFixed(0)}% |0⟩
                    </span>
                    <span className="px-2 py-0.5 rounded bg-purple-500/15 border border-purple-400/30 text-purple-300 font-bold">
                      {((1 - predictionP0) * 100).toFixed(0)}% |1⟩
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={predictionP0}
                  onChange={e => {
                    setPredictionP0(parseFloat(e.target.value));
                    setSelectedHypothesisKey('custom');
                  }}
                  className="w-full h-2.5 bg-slate-800 rounded-full appearance-none cursor-pointer accent-cyan-400 transition-all"
                />
              </div>

              {/* Action Button: Run Experiment */}
              <button
                onClick={handleTestHypothesis}
                disabled={isLoading}
                className="w-full py-3.5 px-6 rounded-xl font-orbitron font-bold text-xs tracking-wider uppercase text-white shadow-xl transition-all duration-200 active:scale-[0.99] flex items-center justify-center gap-2.5 cursor-pointer bg-gradient-to-r from-cyan-500 via-indigo-600 to-purple-600 hover:from-cyan-400 hover:to-purple-500 shadow-[0_0_25px_rgba(99,102,241,0.35)]"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    <span>Executing on Qiskit Aer Kernel...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    <span>Run Experiment & Measure Cognitive Delta</span>
                  </>
                )}
              </button>
            </div>

            {/* STAGE 2 & 3: SIMULATION OUTCOME & COGNITIVE DELTA TVD */}
            {currentSim && currentEval && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                {/* Side-by-Side Comparison: Prediction vs Qiskit Aer Ground Truth */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Student Prediction */}
                  <div className="p-4 rounded-xl bg-slate-800/50 border border-white/10 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-orbitron font-bold text-slate-300 uppercase tracking-wider">
                          Your Prior Prediction
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">Hypothesis State</span>
                      </div>
                      <div className="space-y-3 font-mono text-xs">
                        <div>
                          <div className="flex justify-between text-slate-300 mb-1">
                            <span>|0⟩</span>
                            <span className="font-bold text-amber-300">{(predictionP0 * 100).toFixed(1)}%</span>
                          </div>
                          <div className="h-2.5 w-full bg-slate-900 rounded-full overflow-hidden border border-white/10">
                            <div
                              style={{ width: `${predictionP0 * 100}%` }}
                              className="h-full bg-amber-400 transition-all duration-500"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-slate-300 mb-1">
                            <span>|1⟩</span>
                            <span className="font-bold text-purple-300">{((1 - predictionP0) * 100).toFixed(1)}%</span>
                          </div>
                          <div className="h-2.5 w-full bg-slate-900 rounded-full overflow-hidden border border-white/10">
                            <div
                              style={{ width: `${(1 - predictionP0) * 100}%` }}
                              className="h-full bg-purple-400 transition-all duration-500"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Qiskit Aer Simulation Output */}
                  <div className="p-4 rounded-xl bg-slate-800/50 border border-white/10 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-orbitron font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Atom className="w-3.5 h-3.5 text-cyan-400" />
                          Qiskit Aer Ground Truth
                        </span>
                        <span className="text-[10px] font-mono text-cyan-400">1024 Shots</span>
                      </div>
                      <div className="space-y-3 font-mono text-xs">
                        {currentSim.statevector.map(sv => (
                          <div key={sv.basis}>
                            <div className="flex justify-between text-slate-300 mb-1">
                              <span>|{sv.basis}⟩</span>
                              <span className="text-cyan-300 font-bold">
                                {(sv.probability * 100).toFixed(1)}% ({currentSim.counts[sv.basis] ?? 0} shots)
                              </span>
                            </div>
                            <div className="h-2.5 w-full bg-slate-900 rounded-full overflow-hidden border border-white/10">
                              <div
                                style={{ width: `${sv.probability * 100}%` }}
                                className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-500"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cognitive Delta TVD Alert Box */}
                <div
                  className={`p-4 rounded-xl border flex flex-col gap-2.5 ${
                    currentEval.cognitiveDelta > 0.15
                      ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                      : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-orbitron font-bold text-xs">
                      {currentEval.cognitiveDelta > 0.15 ? (
                        <>
                          <div className="p-1 rounded-md bg-rose-500/20 text-rose-400">
                            <AlertTriangle className="w-4 h-4" />
                          </div>
                          <span className="text-rose-300">
                            Cognitive Conflict Triggered · Intuition Falsified
                          </span>
                        </>
                      ) : (
                        <>
                          <div className="p-1 rounded-md bg-emerald-500/20 text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                          <span className="text-emerald-300">
                            Quantum Intuition Confirmed · Model Matches Reality
                          </span>
                        </>
                      )}
                    </div>
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded bg-black/50 border border-white/10 self-start sm:self-auto">
                      Cognitive Delta TVD: {currentEval.cognitiveDelta.toFixed(3)}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed opacity-95 font-sans">
                    {currentEval.deltaSummary}
                  </p>

                  <div className="text-[11px] font-mono pt-2 border-t border-white/10 flex flex-wrap justify-between gap-2 text-slate-300">
                    <span>Mathematical Reality: <strong>{currentStep.expectedOutcome}</strong></span>
                    <span className="text-cyan-300">Hadamard Transformation Law</span>
                  </div>
                </div>

                {/* Pedagogical Takeaway */}
                <div className="p-4 rounded-xl bg-slate-800/40 border border-white/10 text-xs text-slate-300 leading-relaxed font-sans">
                  <div className="flex items-center gap-1.5 text-slate-100 font-orbitron font-bold text-[11px] uppercase tracking-wider mb-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Scientific Takeaway</span>
                  </div>
                  <p>{currentStep.pedagogicalTakeaway}</p>
                </div>

                {/* Step Progression */}
                {activeStepIdx < lab.steps.length - 1 && (
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => {
                        const nextIdx = activeStepIdx + 1;
                        setActiveStepIdx(nextIdx);
                        setHasEvaluated(false);
                      }}
                      className="px-5 py-2.5 rounded-xl font-orbitron text-xs font-bold tracking-wider text-white bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 shadow-[0_0_15px_rgba(99,102,241,0.3)] transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                    >
                      <span>Proceed to Step {activeStepIdx + 2}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

