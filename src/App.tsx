import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Clapperboard, Loader2 } from 'lucide-react';
import { CreateVideoStudio, type ProviderDetailClient, type VoicePresetClient } from './components/CreateVideoStudio.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ProjectsAndHistoryView } from './components/ProjectsAndHistoryView.tsx';
import { SchedulerView } from './components/SchedulerView.tsx';
import { SettingsAndCostView } from './components/SettingsAndCostView.tsx';
import { StudioShell } from './components/StudioShell.tsx';
import { VideoEditorView, type BgMusicTrack } from './components/VideoEditorView.tsx';
import { YouTubeMetadataView } from './components/YouTubeMetadataView.tsx';
import { YouTubeSkillsView, type YouTubeSkillItem } from './components/YouTubeSkillsView.tsx';
import { apiFetch } from './lib/apiClient.ts';
import {
  auth,
  authorizeYouTubeChannel,
  clearYouTubeAccessToken,
  getYouTubeAccessToken,
  signInStudio,
  signOutStudio,
} from './lib/firebase.ts';
import {
  listAgentRuns,
  listAuditLogs,
  listCustomTopics,
  listProjects,
  listProviderUsage,
  listScheduledJobs,
  loadUserProfile,
  upsertUserProfile,
} from './lib/firestoreStore.ts';
import {
  ZORO_REFERENCE_SHEET_PATH,
  type AgentRunDoc,
  type AuditLogDoc,
  type CustomTopicDoc,
  type NavSection,
  type ProviderUsageDoc,
  type ScheduledJobDoc,
  type UserProfileDoc,
  type VideoProjectDoc,
} from './types/studio.ts';

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [projects, setProjects] = useState<VideoProjectDoc[]>([]);
  const [activeProject, setActiveProject] = useState<VideoProjectDoc | null>(null);
  const [scheduledJobs, setScheduledJobs] = useState<ScheduledJobDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [agentRuns, setAgentRuns] = useState<AgentRunDoc[]>([]);
  const [usageLogs, setUsageLogs] = useState<ProviderUsageDoc[]>([]);
  const [customTopics, setCustomTopics] = useState<CustomTopicDoc[]>([]);

  const [providers, setProviders] = useState<ProviderDetailClient[]>([]);
  const [voices, setVoices] = useState<VoicePresetClient[]>([]);
  const [bgMusicTracks, setBgMusicTracks] = useState<BgMusicTrack[]>([]);
  const [skills, setSkills] = useState<YouTubeSkillItem[]>([]);

  // YouTube OAuth state
  const [youtubeConnected, setYoutubeConnected] = useState(false);
  const [youtubeHasUploadScope, setYoutubeHasUploadScope] = useState(false);
  const [youtubeMatchesTarget, setYoutubeMatchesTarget] = useState(false);
  const [playlists, setPlaylists] = useState<Array<{ id: string; title: string }>>([]);

  const hydrateStudio = useCallback(async (currentUser: User) => {
    try {
      await upsertUserProfile({
        displayName: currentUser.displayName || 'ZORO Creator',
        photoURL: currentUser.photoURL || '',
      });
      const [
        loadedProfile,
        loadedProjects,
        loadedJobs,
        loadedAudits,
        loadedRuns,
        loadedUsage,
        loadedTopics,
      ] = await Promise.all([
        loadUserProfile(),
        listProjects(),
        listScheduledJobs(),
        listAuditLogs(),
        listAgentRuns(),
        listProviderUsage(),
        listCustomTopics(),
      ]);

      setProfile(loadedProfile);
      setProjects(loadedProjects);
      if (loadedProjects.length > 0) {
        setActiveProject((prev) => prev || loadedProjects[0]);
      }
      setScheduledJobs(loadedJobs);
      setAuditLogs(loadedAudits);
      setAgentRuns(loadedRuns);
      setUsageLogs(loadedUsage);
      setCustomTopics(loadedTopics);

      const [provResp, voiceResp, skillResp] = await Promise.all([
        apiFetch<{ providers: ProviderDetailClient[] }>('/api/providers'),
        apiFetch<{ voices: VoicePresetClient[]; bgMusicTracks: BgMusicTrack[] }>('/api/voices'),
        apiFetch<{ skills: YouTubeSkillItem[] }>('/api/skills'),
      ]);
      setProviders(provResp.providers || []);
      setVoices(voiceResp.voices || []);
      setBgMusicTracks(voiceResp.bgMusicTracks || []);
      setSkills(skillResp.skills || []);

      if (getYouTubeAccessToken()) {
        await verifyConnectedYouTube();
      }
    } catch (err) {
      console.error('Studio hydration warning:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void hydrateStudio(u);
      } else {
        clearYouTubeAccessToken();
        setYoutubeConnected(false);
        setYoutubeHasUploadScope(false);
      }
    });
    return unsub;
  }, [hydrateStudio]);

  const verifyConnectedYouTube = async () => {
    try {
      const resp = await apiFetch<{
        channel: {
          channelId: string;
          title: string;
          handle: string;
          matchesTargetChannel: boolean;
        };
        hasUploadScope: boolean;
        playlists: Array<{ id: string; title: string }>;
      }>('/api/youtube/channel');

      setYoutubeConnected(true);
      setYoutubeHasUploadScope(resp.hasUploadScope);
      setYoutubeMatchesTarget(resp.channel.matchesTargetChannel);
      setPlaylists(resp.playlists || []);

      const updated = await upsertUserProfile({
        youtubeChannelHandle: resp.channel.handle,
        youtubeChannelId: resp.channel.channelId,
        youtubeChannelTitle: resp.channel.title,
        youtubeVerified: resp.channel.matchesTargetChannel && resp.hasUploadScope,
      });
      if (updated) setProfile(updated);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'YouTube verification failed');
    }
  };

  const handleConnectYouTube = async () => {
    setAuthError(null);
    try {
      await authorizeYouTubeChannel();
      await verifyConnectedYouTube();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'YouTube OAuth connection cancelled');
    }
  };

  const handleDisconnectYouTube = async () => {
    clearYouTubeAccessToken();
    setYoutubeConnected(false);
    setYoutubeHasUploadScope(false);
    setYoutubeMatchesTarget(false);
    setPlaylists([]);
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInStudio();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSigningIn(false);
    }
  };

  const refreshAllData = async () => {
    if (!user) return;
    const [p, j, a, u] = await Promise.all([
      listProjects(),
      listScheduledJobs(),
      listAuditLogs(),
      listProviderUsage(),
    ]);
    setProjects(p);
    setScheduledJobs(j);
    setAuditLogs(a);
    setUsageLogs(u);
  };

  const handleProjectSaved = (saved: VideoProjectDoc) => {
    setActiveProject(saved);
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
    });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-12 bg-[#0F172A] border border-slate-800 rounded-2xl overflow-hidden">
          <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 via-cyan-500 to-violet-600 flex items-center justify-center font-display font-bold text-white">
                  Z
                </div>
                <span className="font-display font-bold text-base text-slate-100">
                  ZORO AI Tech Mentor Studio
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-100 text-balance leading-tight">
                Tamil Educational Video Production & YouTube Studio
              </h1>

              <p className="text-sm text-slate-300 leading-relaxed">
                Generate interview-ready Tamil teaching scripts, ZORO identity-locked scene prompts,
                Tamil TTS audio, FFmpeg merged videos, and controlled scheduled uploads for{' '}
                <span className="font-mono text-cyan-300">@codewithzoro786</span>.
              </p>
            </div>

            <div className="space-y-4">
              {authError && (
                <div className="p-3 rounded-lg bg-red-950/50 border border-red-500/40 text-xs text-red-200">
                  {authError}
                </div>
              )}

              {/* Official Google Sign-In Button Styling */}
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className="w-full sm:w-auto px-5 py-3 rounded-lg bg-white hover:bg-slate-100 text-slate-900 font-medium text-sm inline-flex items-center justify-center gap-3 transition-colors"
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              <p className="text-[11px] text-slate-400">
                Sign in securely via Google OAuth 2.0. YouTube upload permissions are requested
                separately inside the studio.
              </p>
            </div>
          </div>

          <div className="md:col-span-5 bg-slate-950 border-t md:border-t-0 md:border-l border-slate-800 p-6 flex flex-col items-center justify-center gap-3">
            <img
              src={ZORO_REFERENCE_SHEET_PATH}
              alt="ZORO Character Turnaround Sheet"
              referrerPolicy="no-referrer"
              className="w-full max-h-[340px] object-contain rounded-lg bg-white p-1"
            />
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Clapperboard className="w-3.5 h-3.5 text-cyan-400" />
              <span>Master ZORO Character Reference Loaded</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <StudioShell
        activeNav={activeNav}
        onNavigate={setActiveNav}
        user={user}
        profile={profile}
        youtubeConnected={youtubeConnected}
        youtubeHasUploadScope={youtubeHasUploadScope}
        onConnectYouTube={handleConnectYouTube}
        onSignOut={signOutStudio}
      >
        {authError && (
          <div className="mb-4 p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-amber-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeNav === 'dashboard' && (
          <DashboardView
            projects={projects}
            scheduledJobs={scheduledJobs}
            providers={providers}
            profile={profile}
            youtubeConnected={youtubeConnected}
            youtubeHasUploadScope={youtubeHasUploadScope}
            youtubeMatchesTarget={youtubeMatchesTarget}
            onConnectYouTube={handleConnectYouTube}
            onDisconnectYouTube={handleDisconnectYouTube}
            onCreateNew={() => {
              setActiveProject(null);
              setActiveNav('create');
            }}
            onOpenProject={(proj, target = 'create') => {
              setActiveProject(proj);
              setActiveNav(target);
            }}
            onNavigate={setActiveNav}
          />
        )}

        {activeNav === 'create' && (
          <CreateVideoStudio
            activeProject={activeProject}
            customTopics={customTopics}
            providers={providers}
            voices={voices}
            onProjectSaved={handleProjectSaved}
            onCustomTopicAdded={(topic) => setCustomTopics((prev) => [topic, ...prev])}
            onNavigate={setActiveNav}
          />
        )}

        {(activeNav === 'projects' || activeNav === 'history') && (
          <ProjectsAndHistoryView
            mode={activeNav}
            projects={projects}
            auditLogs={auditLogs}
            onOpenProject={(proj, target) => {
              setActiveProject(proj);
              setActiveNav(target);
            }}
            onRefresh={refreshAllData}
          />
        )}

        {activeNav === 'editor' && (
          <VideoEditorView
            project={activeProject}
            bgMusicTracks={bgMusicTracks}
            onProjectSaved={handleProjectSaved}
            onNavigate={setActiveNav}
          />
        )}

        {activeNav === 'metadata' && (
          <YouTubeMetadataView
            project={activeProject}
            youtubeConnected={youtubeConnected}
            youtubeHasUploadScope={youtubeHasUploadScope}
            youtubeMatchesTarget={youtubeMatchesTarget}
            playlists={playlists}
            onConnectYouTube={handleConnectYouTube}
            onProjectSaved={handleProjectSaved}
            onJobScheduled={() => {
              void refreshAllData();
            }}
            onNavigate={setActiveNav}
          />
        )}

        {activeNav === 'schedule' && (
          <SchedulerView
            projects={projects}
            jobs={scheduledJobs}
            onRefresh={refreshAllData}
          />
        )}

        {activeNav === 'skills' && (
          <YouTubeSkillsView
            skills={skills}
            projects={projects}
            agentRuns={agentRuns}
            onRunSaved={(run) => setAgentRuns((prev) => [run, ...prev])}
          />
        )}

        {activeNav === 'settings' && (
          <SettingsAndCostView
            profile={profile}
            providers={providers}
            usageLogs={usageLogs}
            youtubeConnected={youtubeConnected}
            youtubeHasUploadScope={youtubeHasUploadScope}
            youtubeMatchesTarget={youtubeMatchesTarget}
            onConnectYouTube={handleConnectYouTube}
            onDisconnectYouTube={handleDisconnectYouTube}
            onProfileUpdated={setProfile}
          />
        )}
      </StudioShell>
    </ErrorBoundary>
  );
}

export default App;
