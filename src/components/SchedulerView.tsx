import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CheckSquare,
  List,
  Pause,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import {
  createScheduledJob,
  logApprovalAudit,
  updateProject,
  updateScheduledJob,
} from '../lib/firestoreStore.ts';
import type { ScheduledJobDoc, VideoProjectDoc } from '../types/studio.ts';

interface SchedulerViewProps {
  projects: VideoProjectDoc[];
  jobs: ScheduledJobDoc[];
  onRefresh: () => Promise<void>;
}

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Singapore',
];

export function SchedulerView({
  projects,
  jobs,
  onRefresh,
}: SchedulerViewProps) {
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  // Batch Scheduler State
  const approvedReadyProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          p.scriptApproved &&
          p.videoMerged &&
          p.videoPreviewed &&
          p.metadataGenerated &&
          p.status !== 'published',
      ),
    [projects],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchStartDate, setBatchStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [batchTime, setBatchTime] = useState('19:00');
  const [batchVisibility, setBatchVisibility] = useState<'private' | 'unlisted' | 'public'>(
    'public',
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draggingJobId, setDraggingJobId] = useState<string | null>(null);

  // Calendar 14-day grid starting today
  const calendarDays = useMemo(() => {
    const days: string[] = [];
    const base = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      days.push(d.toISOString().slice(0, 10));
    }
    return days;
  }, []);

  const toggleProjectSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBatchSchedule = async () => {
    if (!selectedIds.length) {
      setErrorMsg('Select at least one approved video to batch schedule.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const [hh, mm] = batchTime.split(':').map(Number);
      for (let i = 0; i < selectedIds.length; i++) {
        const proj = approvedReadyProjects.find((p) => p.id === selectedIds[i]);
        if (!proj) continue;
        const targetDate = new Date(`${batchStartDate}T00:00:00`);
        targetDate.setDate(targetDate.getDate() + i);
        targetDate.setHours(hh || 19, mm || 0, 0, 0);
        const iso = targetDate.toISOString();

        await createScheduledJob({
          projectId: proj.id,
          projectTitle: proj.title,
          scheduledFor: iso,
          timezone,
          visibility: batchVisibility,
          madeForKids: Boolean(proj.madeForKids),
          playlistId: proj.playlistId || '',
          status: 'scheduled',
          retryCount: 0,
          youtubePublishAtSynced: false,
        });
        await updateProject(proj.id, {
          finalApproved: true,
          currentStep: 12,
          status: 'scheduled',
          publishStatus: 'scheduled',
          scheduledAt: iso,
          timezone,
        });
        await logApprovalAudit(proj.id, 'Planned in Firestore Publishing Calendar', 12, iso);
      }
      setSelectedIds([]);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch scheduling failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDropOnDay = async (dayStr: string) => {
    if (!draggingJobId) return;
    const job = jobs.find((j) => j.id === draggingJobId);
    setDraggingJobId(null);
    if (!job || job.status === 'published') return;
    const oldDate = new Date(job.scheduledFor);
    const nextDate = new Date(`${dayStr}T00:00:00`);
    nextDate.setHours(oldDate.getHours(), oldDate.getMinutes(), 0, 0);
    await updateScheduledJob(job.id, { scheduledFor: nextDate.toISOString() });
    await onRefresh();
  };

  const handleUpdateTime = async (job: ScheduledJobDoc, newIsoLocal: string) => {
    if (!newIsoLocal) return;
    await updateScheduledJob(job.id, { scheduledFor: new Date(newIsoLocal).toISOString() });
    await onRefresh();
  };

  const handleJobAction = async (
    job: ScheduledJobDoc,
    action: 'pause' | 'resume' | 'cancel' | 'retry',
  ) => {
    if (action === 'pause') {
      await updateScheduledJob(job.id, { status: 'paused' });
    } else if (action === 'resume') {
      await updateScheduledJob(job.id, { status: 'scheduled' });
    } else if (action === 'cancel') {
      await updateScheduledJob(job.id, { status: 'cancelled' });
    } else if (action === 'retry') {
      await updateScheduledJob(job.id, {
        status: 'scheduled',
        retryCount: (job.retryCount || 0) + 1,
        lastError: '',
      });
    }
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-100">
            Publishing Scheduler & Batch Release Calendar
          </h1>
          <p className="text-xs text-slate-400">
            Queue approved Tamil educational videos in advance. Drag cards between dates or edit
            exact release times.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 font-mono"
            aria-label="Timezone"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                viewMode === 'calendar' ? 'bg-blue-600 text-white' : 'text-slate-400'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>
        </div>
      </div>

      {/* Firestore Calendar & YouTube publishAt Transparency Banner */}
      <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-start gap-3">
          <CalendarClock className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-slate-100">
              Cloud Firestore Release Calendar &amp; YouTube <span className="font-mono">publishAt</span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Schedule records are saved persistently in Cloud Firestore. Items marked{' '}
              <span className="text-emerald-400 font-medium">YouTube publishAt Synced</span> are
              already uploaded as Private and go live automatically on YouTube&apos;s servers even
              when your browser is closed. Items marked{' '}
              <span className="text-amber-300 font-medium">Firestore Planned Only</span> do not
              auto-upload when the browser is closed — open the project in YouTube Metadata &amp;
              Publishing with YouTube OAuth connected to upload with <span className="font-mono">publishAt</span>.
            </p>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="bg-red-950/50 border border-red-500/40 rounded-xl p-4 flex items-center gap-3 text-sm text-red-200">
          <AlertCircle className="w-5 h-5 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Batch Scheduler Panel */}
      <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-semibold text-slate-100">
            Batch Schedule Approved Videos
          </h2>
          <span className="text-slate-400 tabular-nums">
            {approvedReadyProjects.length} fully approved project(s) eligible
          </span>
        </div>

        {approvedReadyProjects.length === 0 ? (
          <p className="text-slate-400">
            Only projects that have completed Script Approval, Video Merge, Preview Approval, and
            Metadata generation can enter the scheduler.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-6 space-y-2 max-h-40 overflow-y-auto pr-1">
              {approvedReadyProjects.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProjectSelect(p.id)}
                    className={`w-full px-3 py-2 rounded-lg border text-left flex items-center gap-2.5 ${
                      checked
                        ? 'bg-blue-600/15 border-blue-500/50 text-slate-100'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-cyan-400 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate font-medium">{p.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="space-y-1 block">
                <span className="text-slate-400">First Day</span>
                <input
                  type="date"
                  value={batchStartDate}
                  onChange={(e) => setBatchStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-slate-400">Daily Time</span>
                <input
                  type="time"
                  value={batchTime}
                  onChange={(e) => setBatchTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-slate-400">Visibility</span>
                <select
                  value={batchVisibility}
                  onChange={(e) =>
                    setBatchVisibility(e.target.value as 'private' | 'unlisted' | 'public')
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="private">Private</option>
                </select>
              </label>
              <button
                type="button"
                disabled={busy || selectedIds.length === 0}
                onClick={handleBatchSchedule}
                className="col-span-2 sm:col-span-3 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-semibold inline-flex items-center justify-center gap-2"
              >
                <CalendarClock className="w-4 h-4" />
                <span>Schedule {selectedIds.length} Selected Video(s) Consecutively</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Calendar or List View */}
      {viewMode === 'calendar' ? (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {calendarDays.map((dayStr) => {
            const dayJobs = jobs.filter(
              (j) =>
                j.status !== 'cancelled' &&
                new Date(j.scheduledFor).toISOString().slice(0, 10) === dayStr,
            );
            const label = new Date(`${dayStr}T00:00:00`).toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            });
            return (
              <div
                key={dayStr}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void handleDropOnDay(dayStr)}
                className="min-h-[160px] bg-[#0F172A] border border-slate-800/80 rounded-xl p-3 flex flex-col gap-2"
              >
                <div className="text-xs font-mono font-semibold text-slate-300 border-b border-slate-800 pb-1.5">
                  {label}
                </div>
                {dayJobs.map((job) => (
                  <div
                    key={job.id}
                    draggable={job.status !== 'published'}
                    onDragStart={() => setDraggingJobId(job.id)}
                    className="p-2 rounded-lg bg-slate-950 border border-slate-700/80 text-[11px] space-y-1 cursor-grab"
                  >
                    <p className="font-medium text-slate-100 line-clamp-2">{job.projectTitle}</p>
                    <p className="font-mono text-cyan-300 tabular-nums">
                      {new Date(job.scheduledFor).toLocaleTimeString('en-IN', {
                        timeZone: job.timezone || timezone,
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    <div
                      className={`text-[10px] font-medium ${
                        job.youtubePublishAtSynced ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {job.youtubePublishAtSynced
                        ? 'YouTube publishAt Synced (Runs with browser closed)'
                        : 'Firestore Planned Only (Manual upload required)'}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span className="capitalize">{job.status}</span>
                      <div className="flex items-center gap-1">
                        {job.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => handleJobAction(job, 'pause')}
                            title="Pause"
                          >
                            <Pause className="w-3 h-3" />
                          </button>
                        )}
                        {job.status === 'paused' && (
                          <button
                            type="button"
                            onClick={() => handleJobAction(job, 'resume')}
                            title="Resume"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleJobAction(job, 'cancel')}
                          title="Cancel"
                        >
                          <Trash2 className="w-3 h-3 text-red-400" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </section>
      ) : (
        <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Video Title</th>
                  <th className="py-3 px-4 font-medium">Scheduled Time</th>
                  <th className="py-3 px-4 font-medium">Visibility</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {jobs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No scheduled jobs yet.
                    </td>
                  </tr>
                ) : (
                  jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-slate-900/40">
                      <td className="py-3 px-4 font-medium text-slate-100">
                        <div>{job.projectTitle}</div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            job.youtubePublishAtSynced ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {job.youtubePublishAtSynced
                            ? 'YouTube publishAt Synced (Runs with browser closed)'
                            : 'Firestore Planned Only (Manual upload required)'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-300">
                        <input
                          type="datetime-local"
                          defaultValue={new Date(job.scheduledFor).toISOString().slice(0, 16)}
                          onBlur={(e) => void handleUpdateTime(job, e.target.value)}
                          className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px]"
                        />
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-300">{job.visibility}</td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            job.status === 'failed'
                              ? 'text-red-400'
                              : job.status === 'published'
                              ? 'text-emerald-400'
                              : 'text-cyan-300'
                          }
                        >
                          {job.status}
                        </span>
                        {job.lastError && (
                          <p className="text-[11px] text-red-300 mt-0.5">{job.lastError}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {job.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => handleJobAction(job, 'pause')}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700"
                          >
                            Pause
                          </button>
                        )}
                        {job.status === 'paused' && (
                          <button
                            type="button"
                            onClick={() => handleJobAction(job, 'resume')}
                            className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white"
                          >
                            Resume
                          </button>
                        )}
                        {job.status === 'failed' && (
                          <button
                            type="button"
                            onClick={() => handleJobAction(job, 'retry')}
                            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white inline-flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}
                        {job.status !== 'published' && job.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleJobAction(job, 'cancel')}
                            className="px-2.5 py-1 rounded border border-slate-700 text-red-300 hover:bg-red-950/40"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
