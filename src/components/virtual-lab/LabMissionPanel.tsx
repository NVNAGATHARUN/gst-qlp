import React, { useState, useEffect } from 'react';
import { CheckCircle2, Circle, Trophy } from 'lucide-react';

export interface LabMission {
  id: string;
  title: string;
  hint: string;
  done: boolean;
}

interface LabMissionPanelProps {
  labId: string;
  missions: LabMission[];
}

function loadSaved(labId: string): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(`qimmerse:missions:${labId}`);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export default function LabMissionPanel({ labId, missions }: LabMissionPanelProps) {
  const [unlocked, setUnlocked] = useState<Record<string, boolean>>(() => loadSaved(labId));

  useEffect(() => {
    let changed = false;
    const next = { ...unlocked };
    for (const m of missions) {
      if (m.done && !next[m.id]) {
        next[m.id] = true;
        changed = true;
      }
    }
    if (changed) {
      setUnlocked(next);
      try {
        window.localStorage.setItem(`qimmerse:missions:${labId}`, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  }, [labId, missions, unlocked]);

  const completedCount = missions.filter((m) => unlocked[m.id] || m.done).length;

  return (
    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
          <Trophy size={12} /> Interactive Missions
        </span>
        <span className="font-mono text-[10px] font-bold text-emerald-300">
          {completedCount} / {missions.length}
        </span>
      </div>

      <div className="space-y-1.5">
        {missions.map((m) => {
          const isDone = Boolean(unlocked[m.id] || m.done);
          return (
            <div
              key={m.id}
              className={`flex items-start gap-2 rounded-lg p-2 border text-[11px] transition-colors ${
                isDone
                  ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-100'
                  : 'bg-slate-950/60 border-slate-800 text-slate-300'
              }`}
            >
              {isDone ? (
                <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle size={14} className="text-slate-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold leading-snug">{m.title}</div>
                {!isDone && <div className="text-[10px] text-slate-400 mt-0.5">{m.hint}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
