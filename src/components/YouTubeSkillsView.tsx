import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Play, Sparkles, Terminal } from 'lucide-react';
import { apiFetch } from '../lib/apiClient.ts';
import { saveAgentRun } from '../lib/firestoreStore.ts';
import type { AgentRunDoc, VideoProjectDoc } from '../types/studio.ts';

export interface YouTubeSkillItem {
  id: string;
  name: string;
  command: string;
  summary: string;
  tamilAdaptation: string;
  inputPlaceholder: string;
  usesCloudAnalyzer: boolean;
}

interface YouTubeSkillsViewProps {
  skills: YouTubeSkillItem[];
  projects: VideoProjectDoc[];
  agentRuns: AgentRunDoc[];
  onRunSaved: (run: AgentRunDoc) => void;
}

export function YouTubeSkillsView({
  skills,
  projects,
  agentRuns,
  onRunSaved,
}: YouTubeSkillsViewProps) {
  const [selectedSkillId, setSelectedSkillId] = useState(skills[0]?.id || 'yt-script');
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || '');
  const [inputText, setInputText] = useState('');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    summary: string;
    actionItems: string[];
    analyzerResult?: Record<string, unknown>;
    structuredOutput: { deliverable?: string; mitAttribution?: string };
  } | null>(null);

  const activeSkill = skills.find((s) => s.id === selectedSkillId) || skills[0];

  const handleRunSkill = async () => {
    if (!activeSkill) return;
    if (!inputText.trim()) {
      setErrorMsg('Please enter input text, transcript, comments, or topic details to analyze.');
      return;
    }
    setRunning(true);
    setErrorMsg(null);
    try {
      const proj = projects.find((p) => p.id === selectedProjectId);
      const resp = await apiFetch<{
        skillId: string;
        summary: string;
        actionItems: string[];
        analyzerResult?: Record<string, unknown>;
        structuredOutput: { deliverable?: string; mitAttribution?: string };
      }>(`/api/skills/${activeSkill.id}/run`, {
        method: 'POST',
        body: JSON.stringify({
          input: inputText,
          projectContext: proj
            ? {
                title: proj.title,
                topic: proj.topic,
                category: proj.category,
                durationSec: proj.mergedDurationSec || proj.durationMinutes * 60,
              }
            : undefined,
        }),
      });

      setResult(resp);
      const saved = await saveAgentRun({
        projectId: proj?.id || '',
        skillId: activeSkill.id,
        title: `${activeSkill.command}: ${proj?.title || inputText.slice(0, 48)}`,
        outputSummary: resp.summary,
        payload: JSON.stringify(resp),
      });
      onRunSaved(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to execute YouTube agent skill');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-100">
            Eleven YouTube Agent Skills — @codewithzoro786
          </h1>
          <p className="text-xs text-slate-400">
            Cloud workflows & deterministic analyzers adapted from{' '}
            <a
              href="https://github.com/Jakeschincariol/youtube-agent-skill/tree/main/skills"
              target="_blank"
              rel="noreferrer"
              className="text-cyan-400 hover:underline font-mono"
            >
              Jakeschincariol/youtube-agent-skill
            </a>{' '}
            (MIT License) for Tamil technical education — zero local setup required.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 11 Skills Selector */}
        <aside className="lg:col-span-4 bg-[#0F172A] border border-slate-800/80 rounded-xl p-4 space-y-2">
          <h2 className="text-xs font-semibold text-slate-400 px-2 pb-1">
            Select Workflow ({skills.length})
          </h2>
          <div className="space-y-1">
            {skills.map((skill) => {
              const active = skill.id === selectedSkillId;
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => {
                    setSelectedSkillId(skill.id);
                    setResult(null);
                    setErrorMsg(null);
                  }}
                  className={`w-full px-3 py-2.5 rounded-lg text-left transition-colors border ${
                    active
                      ? 'bg-blue-600/15 border-blue-500/40 text-slate-100'
                      : 'border-transparent hover:bg-slate-800/60 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-cyan-300">{skill.command}</span>
                    {skill.usesCloudAnalyzer && (
                      <span className="text-[10px] text-slate-400 font-mono">Cloud Tool</span>
                    )}
                  </div>
                  <div className="text-xs font-medium mt-0.5 truncate">{skill.name}</div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Active Skill Runner & Saved Runs */}
        <div className="lg:col-span-8 space-y-5">
          {activeSkill && (
            <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    <h2 className="text-base font-display font-semibold text-slate-100">
                      {activeSkill.command} — {activeSkill.name}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-300">{activeSkill.summary}</p>
                  <p className="text-[11px] text-cyan-300/90">
                    Tamil Niche Adaptation: {activeSkill.tamilAdaptation}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 block">
                  <span className="text-slate-400">Bind Project Context (Optional)</span>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                  >
                    <option value="">None (Standalone Analysis)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="space-y-1.5 block text-xs">
                <span className="text-slate-400">Skill Input</span>
                <textarea
                  rows={5}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={activeSkill.inputPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100 font-tamil"
                />
              </label>

              {errorMsg && (
                <div className="bg-red-950/50 border border-red-500/40 rounded-lg p-3 flex items-center gap-2 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={running}
                  onClick={handleRunSkill}
                  className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-semibold text-white inline-flex items-center gap-2"
                >
                  {running ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  <span>Run {activeSkill.command}</span>
                </button>
              </div>

              {result && (
                <div className="pt-4 border-t border-slate-800 space-y-4 text-xs">
                  <div className="p-3.5 rounded-lg bg-slate-950 border border-emerald-500/30 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Primary Takeaway</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">{result.summary}</p>
                  </div>

                  {result.actionItems.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="font-semibold text-slate-200">Action Items</h3>
                      <ul className="space-y-1 text-slate-300">
                        {result.actionItems.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {result.analyzerResult && (
                    <div className="p-3 rounded-lg bg-[#050811] border border-slate-800 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-cyan-300 font-mono">
                        <Terminal className="w-3.5 h-3.5" />
                        <span>Cloud Deterministic Analyzer Output</span>
                      </div>
                      <pre className="text-[11px] text-slate-300 font-mono whitespace-pre-wrap overflow-x-auto">
                        {JSON.stringify(result.analyzerResult, null, 2)}
                      </pre>
                    </div>
                  )}

                  {result.structuredOutput?.deliverable && (
                    <div className="space-y-1.5">
                      <h3 className="font-semibold text-slate-200">Generated Deliverable</h3>
                      <pre className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                        {result.structuredOutput.deliverable}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Saved Skill Runs */}
          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Saved Skill Analyses
            </h3>
            {agentRuns.length === 0 ? (
              <p className="text-xs text-slate-400">No skill runs saved yet.</p>
            ) : (
              <div className="divide-y divide-slate-800/80 text-xs">
                {agentRuns.slice(0, 8).map((r) => (
                  <div key={r.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">{r.title}</span>
                      <span className="font-mono text-cyan-300">{r.skillId}</span>
                    </div>
                    <p className="text-slate-400 line-clamp-2">{r.outputSummary}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
