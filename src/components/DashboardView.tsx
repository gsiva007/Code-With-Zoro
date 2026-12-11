import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Cpu,
  Plus,
  Youtube,
} from 'lucide-react';
import type {
  NavSection,
  ScheduledJobDoc,
  UserProfileDoc,
  VideoProjectDoc,
} from '../types/studio.ts';

export interface ProviderSummaryItem {
  id: string;
  name: string;
  model: string;
  configured: boolean;
  freeTier: boolean;
  statusText: string;
  costWarning: string;
}

interface DashboardViewProps {
  projects: VideoProjectDoc[];
  scheduledJobs: ScheduledJobDoc[];
  providers: ProviderSummaryItem[];
  profile: UserProfileDoc | null;
  youtubeConnected: boolean;
  youtubeHasUploadScope: boolean;
  youtubeMatchesTarget: boolean;
  onConnectYouTube: () => void;
  onDisconnectYouTube: () => void;
  onCreateNew: () => void;
  onOpenProject: (project: VideoProjectDoc, targetNav?: NavSection) => void;
  onNavigate: (nav: NavSection) => void;
}

export function DashboardView({
  projects,
  scheduledJobs,
  providers,
  profile,
  youtubeConnected,
  youtubeHasUploadScope,
  youtubeMatchesTarget,
  onConnectYouTube,
  onDisconnectYouTube,
  onCreateNew,
  onOpenProject,
  onNavigate,
}: DashboardViewProps) {
  const totalVideos = projects.length;
  const scriptsGenerated = projects.filter((p) => p.currentStep >= 1 && p.status !== 'draft').length;
  const awaitingApproval = projects.filter(
    (p) => !p.finalApproved && p.status !== 'published' && p.status !== 'scheduled',
  ).length;
  const readyToPublish = projects.filter((p) => p.finalApproved && p.publishStatus === 'none').length;
  const scheduledCount = scheduledJobs.filter((j) => j.status === 'scheduled').length;
  const publishedCount = projects.filter((p) => p.status === 'published').length;

  const pendingProjects = projects.filter((p) => !p.finalApproved && p.status !== 'published').slice(0, 5);
  const upcomingJobs = scheduledJobs.filter((j) => j.status === 'scheduled' || j.status === 'failed').slice(0, 5);

  const stats = [
    { label: 'Total Videos Created', value: totalVideos },
    { label: 'Scripts Generated', value: scriptsGenerated },
    { label: 'Videos Awaiting Approval', value: awaitingApproval },
    { label: 'Videos Ready to Publish', value: readyToPublish },
    { label: 'Scheduled Videos', value: scheduledCount },
    { label: 'Published Videos', value: publishedCount },
  ];

  return (
    <div className="space-y-8">
      {/* Hero / Create New Video Banner */}
      <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-100 text-balance">
            Tamil Software Engineering & Interview Prep Studio
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Produce character-consistent ZORO animated lessons backed by Firebase Auth &amp;
            Firestore, Gemini AI &amp; Tamil TTS, in-browser FFmpeg.wasm video merging, and
            YouTube Data API v3 publishing to{' '}
            <span className="font-mono text-cyan-300">@codewithzoro786</span>.
          </p>
        </div>
        <div className="shrink-0">
          <button
            type="button"
            onClick={onCreateNew}
            className="px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Video</span>
          </button>
        </div>
      </section>

      {/* 6 Studio KPIs */}
      <section aria-label="Production statistics" className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between gap-2"
          >
            <span className="text-xs text-slate-400">{s.label}</span>
            <span className="text-2xl font-display font-bold text-slate-100 tabular-nums">
              {s.value}
            </span>
          </div>
        ))}
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Recent Projects & Pending Approvals */}
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-display font-semibold text-slate-100">
                Recent Projects
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="py-10 text-center space-y-3 border border-dashed border-slate-800 rounded-lg">
                <Clapperboard className="w-8 h-8 text-slate-500 mx-auto" />
                <p className="text-sm text-slate-300">No video projects yet.</p>
                <p className="text-xs text-slate-400">
                  Start your first C#, OOP, .NET, SQL, System Design, or Azure Tamil lesson.
                </p>
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors"
                >
                  Create First Video Project
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {projects.slice(0, 5).map((proj) => (
                  <div
                    key={proj.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-900/40 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium text-slate-100 truncate">{proj.title}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span>{proj.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.subcategory}</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-cyan-300">
                          Step {proj.currentStep}/12
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-slate-300 capitalize">
                        {proj.status.replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj, 'create')}
                        className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
                      >
                        Resume
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-display font-semibold text-slate-100">
                Pending Approvals
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {pendingProjects.length} awaiting sign-off
              </span>
            </div>

            {pendingProjects.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                All active projects have completed approval gates.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {pendingProjects.map((proj) => (
                  <div key={proj.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{proj.title}</p>
                      <p className="text-xs text-slate-400">
                        {!proj.scriptApproved
                          ? 'Needs Script Approval (Step 3)'
                          : !proj.scenesValidated
                          ? 'Needs Scene Validation (Step 6)'
                          : !proj.videoPreviewed
                          ? 'Needs Full Video Preview (Step 8)'
                          : !proj.thumbnailApproved
                          ? 'Needs Thumbnail Approval (Step 10)'
                          : 'Ready for Final Upload Approval (Step 11)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenProject(
                          proj,
                          !proj.scriptApproved || !proj.scenesValidated
                            ? 'create'
                            : !proj.videoPreviewed
                            ? 'editor'
                            : 'metadata',
                        )
                      }
                      className="px-3 py-1.5 rounded-md border border-blue-500/40 text-cyan-300 hover:bg-blue-600/15 text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      Review Stage
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: YouTube Connection, Upcoming Schedule, AI Provider Status */}
        <div className="space-y-6">
          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-display font-semibold text-slate-100">
                YouTube Connection
              </h2>
              <Youtube className="w-4 h-4 text-red-400" />
            </div>

            {youtubeConnected ? (
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <p className="text-slate-400">Channel Name</p>
                  <p className="text-sm font-medium text-slate-100">
                    {profile?.youtubeChannelTitle || 'Verified Google Channel'}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-slate-400">Handle</p>
                    <p className="font-mono text-cyan-300 truncate">
                      {profile?.youtubeChannelHandle || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Channel ID</p>
                    <p className="font-mono text-slate-200 truncate">
                      {profile?.youtubeChannelId || 'N/A'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2 pt-1">
                  {youtubeMatchesTarget && youtubeHasUploadScope ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="text-emerald-300">
                        Verified @codewithzoro786 with YouTube upload permissions.
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span className="text-amber-300">
                        {!youtubeHasUploadScope
                          ? 'Login active, but YouTube upload scope is missing. Reconnect with upload consent.'
                          : 'Connected channel does not match @codewithzoro786.'}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onConnectYouTube}
                    className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors"
                  >
                    Reconnect
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnectYouTube}
                    className="px-3 py-1.5 rounded-md border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-300 transition-colors"
                  >
                    Disconnect
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-300">
                <p className="leading-relaxed">
                  Connect Google OAuth 2.0 with YouTube Data API v3 upload permissions to verify{' '}
                  <span className="font-mono text-cyan-300">@codewithzoro786</span> before publishing.
                </p>
                <button
                  type="button"
                  onClick={onConnectYouTube}
                  className="w-full px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                >
                  Connect @codewithzoro786
                </button>
              </div>
            )}
          </section>

          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-display font-semibold text-slate-100">
                Upcoming Scheduled Videos
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs text-cyan-400 hover:text-cyan-300"
              >
                Calendar
              </button>
            </div>

            {upcomingJobs.length === 0 ? (
              <div className="py-4 text-xs text-slate-400 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-slate-500 shrink-0" />
                <span>No videos scheduled yet. Approve a final video to queue it.</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 text-xs">
                {upcomingJobs.map((job) => (
                  <div key={job.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-slate-100 font-medium truncate">{job.projectTitle}</p>
                      <p className="text-slate-400 font-mono tabular-nums">
                        {new Date(job.scheduledFor).toLocaleString('en-IN', {
                          timeZone: job.timezone || 'Asia/Kolkata',
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>
                    <span
                      className={
                        job.status === 'failed' ? 'text-red-400 font-medium' : 'text-cyan-300'
                      }
                    >
                      {job.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-display font-semibold text-slate-100">
                AI Provider Status
              </h2>
              <Cpu className="w-4 h-4 text-cyan-400" />
            </div>

            <div className="divide-y divide-slate-800/80 text-xs">
              {providers.map((p) => (
                <div key={p.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-100">{p.name}</span>
                    <span className={p.freeTier ? 'text-emerald-400' : 'text-amber-400'}>
                      {p.freeTier ? 'Cloud Free-Tier' : 'Paid Cloud API'}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    {p.model} · {p.statusText}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
