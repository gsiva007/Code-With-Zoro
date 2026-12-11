import { useMemo, useState } from 'react';
import { ExternalLink, FolderOpen, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { deleteProject } from '../lib/firestoreStore.ts';
import type { AuditLogDoc, NavSection, VideoProjectDoc } from '../types/studio.ts';

interface ProjectsAndHistoryViewProps {
  mode: 'projects' | 'history';
  projects: VideoProjectDoc[];
  auditLogs: AuditLogDoc[];
  onOpenProject: (project: VideoProjectDoc, targetNav: NavSection) => void;
  onRefresh: () => Promise<void>;
}

export function ProjectsAndHistoryView({
  mode,
  projects,
  auditLogs,
  onOpenProject,
  onRefresh,
}: ProjectsAndHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      const matchesText =
        !searchQuery.trim() ||
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      return matchesText && matchesStatus;
    });
  }, [projects, searchQuery, statusFilter]);

  const handleDelete = async (id: string) => {
    await deleteProject(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-100">
            {mode === 'projects' ? 'Video Production Projects' : 'Publishing History & Audit Logs'}
          </h1>
          <p className="text-xs text-slate-400">
            Every script, ZORO prompt, uploaded clip, merged MP4, and YouTube approval is persisted
            automatically. Resume from your last completed step anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topic or category..."
              className="pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="script_generated">Script Generated</option>
            <option value="script_approved">Script Approved</option>
            <option value="scenes_ready">Scenes Ready</option>
            <option value="merged">Merged</option>
            <option value="metadata_ready">Metadata Ready</option>
            <option value="scheduled">Scheduled</option>
            <option value="published">Published</option>
          </select>
        </div>
      </div>

      {/* Projects Table */}
      <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Project / Topic</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">AI & Voice</th>
                <th className="py-3 px-4 font-medium">Stage</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No matching projects found.
                  </td>
                </tr>
              ) : (
                filtered.map((proj) => {
                  const resumeTarget: NavSection =
                    proj.currentStep >= 9
                      ? 'metadata'
                      : proj.currentStep >= 6
                      ? 'editor'
                      : 'create';
                  return (
                    <tr key={proj.id} className="hover:bg-slate-900/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-100">{proj.title}</div>
                        <div className="text-[11px] font-mono text-slate-500">{proj.id}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        {proj.category} · {proj.subcategory}
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        {proj.aiProvider} · {proj.voiceId}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-cyan-300">
                        {proj.currentStep}/12
                      </td>
                      <td className="py-3 px-4">
                        <span className="capitalize text-slate-200">
                          {proj.status.replace(/_/g, ' ')}
                        </span>
                        {proj.youtubeUrl && (
                          <a
                            href={proj.youtubeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 inline-flex items-center gap-1 text-emerald-400 hover:underline"
                          >
                            <span>Watch</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenProject(proj, resumeTarget)}
                          className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>Resume</span>
                        </button>
                        {proj.status !== 'published' && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(proj.id)}
                            className="p-1.5 rounded bg-slate-800 hover:bg-red-900/50 text-slate-400 hover:text-red-300"
                            title="Delete project"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Approval Audit Trail */}
      <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-display font-semibold text-slate-100">
            Approval & Publishing Audit Log
          </h2>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-400">No approval audit records yet.</p>
        ) : (
          <div className="divide-y divide-slate-800/80 text-xs">
            {auditLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono text-cyan-300 mr-2">Step {log.step}</span>
                  <span className="text-slate-100 font-medium">{log.action}</span>
                  {log.details && <span className="text-slate-400 ml-2">· {log.details}</span>}
                </div>
                <span className="font-mono text-[11px] text-slate-500 shrink-0">
                  {log.projectId}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
