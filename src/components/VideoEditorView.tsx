import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Film,
  Info,
  Loader2,
  Maximize2,
  Music,
  Pause,
  Play,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  BROWSER_VIDEO_PROCESSING_LIMITATIONS,
  mergeVideosInBrowser,
} from '../lib/browserVideoMerger.ts';
import { isFirebaseStorageEnabled } from '../lib/firebase.ts';
import {
  deleteFirebaseStorageFile,
  uploadBlobToFirebaseStorage,
} from '../lib/firebaseStorage.ts';
import {
  listProjectScenes,
  logApprovalAudit,
  saveProjectScene,
  updateProject,
} from '../lib/firestoreStore.ts';
import {
  deleteLocalMediaBlob,
  inspectBrowserVideoFile,
  putLocalMediaBlob,
} from '../lib/localMediaStore.ts';
import { usePlayableMediaUrl } from '../lib/usePlayableMediaUrl.ts';
import type { NavSection, ProjectSceneDoc, VideoProjectDoc } from '../types/studio.ts';

export interface BgMusicTrack {
  id: string;
  name: string;
  license: string;
  description: string;
}

interface VideoEditorViewProps {
  project: VideoProjectDoc | null;
  bgMusicTracks: BgMusicTrack[];
  onProjectSaved: (project: VideoProjectDoc) => void;
  onNavigate: (nav: NavSection) => void;
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function VideoEditorView({
  project,
  bgMusicTracks,
  onProjectSaved,
  onNavigate,
}: VideoEditorViewProps) {
  const [scenes, setScenes] = useState<ProjectSceneDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [mergeStage, setMergeStage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [bgMusicEnabled, setBgMusicEnabled] = useState<boolean>(project?.bgMusicEnabled ?? true);
  const [bgMusicTrack, setBgMusicTrack] = useState<string>(
    project?.bgMusicTrack || 'ambient_focus',
  );
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(project?.bgMusicVolume ?? 0.14);
  const [needsRemerge, setNeedsRemerge] = useState(false);

  const playableMergedUrl = usePlayableMediaUrl(project?.mergedVideoUrl);

  // Custom Video Player Controls
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(project?.mergedDurationSec || 0);
  const [playerVolume, setPlayerVolume] = useState(1);

  useEffect(() => {
    if (!project) return;
    setBgMusicEnabled(project.bgMusicEnabled ?? true);
    setBgMusicTrack(project.bgMusicTrack || 'ambient_focus');
    setBgMusicVolume(project.bgMusicVolume ?? 0.14);
    setDuration(project.mergedDurationSec || 0);
    setLoading(true);
    listProjectScenes(project.id)
      .then((rows) => setScenes(rows))
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to load scenes'))
      .finally(() => setLoading(false));
  }, [project?.id]);

  if (!project) {
    return (
      <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-12 text-center space-y-3">
        <Film className="w-8 h-8 text-slate-500 mx-auto" />
        <h2 className="text-base font-display font-semibold text-slate-100">
          No Active Project Selected
        </h2>
        <p className="text-xs text-slate-400">
          Select a project or create a new Tamil lesson first to merge scene clips.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white"
        >
          Browse Projects
        </button>
      </div>
    );
  }

  const missingClips = scenes.filter((s) => !s.videoUrl);
  const canMerge = scenes.length > 0 && missingClips.length === 0;

  const handleMoveScene = async (index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= scenes.length) return;
    const copy = [...scenes];
    const [moved] = copy.splice(index, 1);
    copy.splice(swapIdx, 0, moved);
    const reordered = copy.map((s, i) => ({ ...s, sceneOrder: i + 1 }));
    setScenes(reordered);
    setNeedsRemerge(true);
    for (const s of reordered) {
      await saveProjectScene(project.id, s);
    }
  };

  const handleReplaceClip = async (scene: ProjectSceneDoc, file: File) => {
    setErrorMsg(null);
    try {
      const probe = await inspectBrowserVideoFile(file);
      let videoUrl = '';
      let videoStoragePath = '';
      let storageProvider: 'firebase_storage' | 'browser_indexeddb' = 'browser_indexeddb';

      if (isFirebaseStorageEnabled()) {
        const uploaded = await uploadBlobToFirebaseStorage({
          projectId: project.id,
          category: 'scenes',
          fileName: file.name,
          blob: file,
          contentType: file.type || 'video/mp4',
        });
        videoUrl = uploaded.downloadUrl;
        videoStoragePath = uploaded.storagePath;
        storageProvider = 'firebase_storage';
      } else {
        videoUrl = await putLocalMediaBlob(`scene_${project.id}_${scene.id}`, file);
      }

      const updated: ProjectSceneDoc = {
        ...scene,
        videoUrl,
        videoStoragePath,
        videoFileName: file.name,
        videoSizeBytes: probe.sizeBytes,
        videoDurationSec: probe.durationSec,
        videoWidth: probe.width,
        videoHeight: probe.height,
        storageProvider,
        lipSyncStatus: 'needs_manual_review',
      };
      await saveProjectScene(project.id, updated);
      setScenes((prev) => prev.map((s) => (s.id === scene.id ? updated : s)));
      setNeedsRemerge(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to replace clip');
    }
  };

  const handleRemoveClip = async (scene: ProjectSceneDoc) => {
    await deleteLocalMediaBlob(scene.videoUrl);
    await deleteFirebaseStorageFile(scene.videoStoragePath);
    const updated: ProjectSceneDoc = {
      ...scene,
      videoUrl: '',
      videoStoragePath: '',
      videoFileName: '',
      videoSizeBytes: 0,
      videoDurationSec: 0,
      videoWidth: 0,
      videoHeight: 0,
      lipSyncStatus: scene.audioUrl ? 'audio_ready' : 'pending_audio',
    };
    await saveProjectScene(project.id, updated);
    setScenes((prev) => prev.map((s) => (s.id === scene.id ? updated : s)));
    setNeedsRemerge(true);
  };

  const handleMergeVideos = async () => {
    if (!canMerge) {
      setErrorMsg(
        `All scenes must have uploaded videos before merging (${missingClips.length} missing).`,
      );
      return;
    }
    setMerging(true);
    setMergeProgress(5);
    setMergeStage('Initializing browser FFmpeg engine...');
    setErrorMsg(null);
    try {
      const orderedClips = [...scenes]
        .sort((a, b) => a.sceneOrder - b.sceneOrder)
        .map((s) => ({
          sceneOrder: s.sceneOrder,
          title: s.title,
          videoUrl: s.videoUrl!,
          audioUrl: s.audioUrl || undefined,
          durationSec: s.videoDurationSec || s.durationSec,
        }));

      const merged = await mergeVideosInBrowser({
        clips: orderedClips,
        bgMusicEnabled,
        bgMusicVolume,
        bgMusicTrack,
        onProgress: ({ percent, stage }) => {
          setMergeProgress(percent);
          setMergeStage(stage);
        },
      });

      let mergedVideoUrl = '';
      let mergedStoragePath = '';
      if (isFirebaseStorageEnabled()) {
        setMergeStage('Uploading merged MP4 to optional Firebase Storage...');
        const uploaded = await uploadBlobToFirebaseStorage({
          projectId: project.id,
          category: 'merged',
          fileName: `zoro_final_${Date.now()}.mp4`,
          blob: merged.blob,
          contentType: 'video/mp4',
          onProgress: (pct) => setMergeProgress(pct),
        });
        mergedVideoUrl = uploaded.downloadUrl;
        mergedStoragePath = uploaded.storagePath;
      } else {
        mergedVideoUrl = await putLocalMediaBlob(`merged_${project.id}`, merged.blob);
      }

      const nextStep = Math.max(project.currentStep, 7);
      await updateProject(project.id, {
        mergedVideoUrl,
        ...(mergedStoragePath ? { mergedStoragePath } : {}),
        mergedSizeBytes: merged.sizeBytes,
        mergedDurationSec: merged.durationSec,
        videoMerged: true,
        videoPreviewed: false,
        scenesValidated: true,
        bgMusicEnabled,
        bgMusicTrack,
        bgMusicVolume,
        currentStep: nextStep,
        status: 'merged',
      });
      await logApprovalAudit(
        project.id,
        'Browser FFmpeg.wasm Merged Final Video',
        7,
        `${orderedClips.length} clips · ${merged.durationSec}s`,
      );

      onProjectSaved({
        ...project,
        mergedVideoUrl,
        ...(mergedStoragePath ? { mergedStoragePath } : {}),
        mergedSizeBytes: merged.sizeBytes,
        mergedDurationSec: merged.durationSec,
        videoMerged: true,
        videoPreviewed: false,
        scenesValidated: true,
        bgMusicEnabled,
        bgMusicTrack,
        bgMusicVolume,
        currentStep: nextStep,
        status: 'merged',
      });
      setDuration(merged.durationSec);
      setNeedsRemerge(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Browser FFmpeg merge failed');
    } finally {
      setMerging(false);
    }
  };

  const handleApproveMergedPreview = async () => {
    if (!project.mergedVideoUrl || needsRemerge) {
      setErrorMsg('Please merge/re-merge the video before approving the preview.');
      return;
    }
    const nextStep = Math.max(project.currentStep, 8);
    await updateProject(project.id, {
      videoPreviewed: true,
      currentStep: nextStep,
    });
    await logApprovalAudit(project.id, 'Full Merged Video Preview Approved', 8, project.title);
    onProjectSaved({
      ...project,
      videoPreviewed: true,
      currentStep: nextStep,
    });
    onNavigate('metadata');
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0F172A] border border-slate-800/80 rounded-xl p-5">
        <div className="space-y-1">
          <h1 className="text-lg font-display font-bold text-slate-100">
            Browser FFmpeg.wasm Video Editor — {project.title}
          </h1>
          <p className="text-xs text-slate-400">
            Merges clips (720p/30fps), pairs Tamil audio tracks, and mixes ambient music right in
            your browser without extra cloud compute servers or local FFmpeg installs.
          </p>
          <p className="text-[11px] text-cyan-300/90">
            Storage Mode:{' '}
            {isFirebaseStorageEnabled()
              ? 'Optional Firebase Cloud Storage (Enabled)'
              : 'Browser IndexedDB (Zero external storage / $0)'}
          </p>
        </div>

        <button
          type="button"
          disabled={!canMerge || merging}
          onClick={handleMergeVideos}
          className="px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          {merging ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Film className="w-4 h-4" />
          )}
          <span>
            {merging
              ? 'Merging in Browser...'
              : project.mergedVideoUrl
              ? 'Re-merge in Browser'
              : 'Merge Videos in Browser'}
          </span>
        </button>
      </div>

      {/* Honest Browser Video Processing Limitations */}
      <section className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-xs space-y-2">
        <div className="flex items-center gap-2 font-semibold text-cyan-300">
          <Info className="w-4 h-4 shrink-0" />
          <span>Browser-Based Video Merging (@ffmpeg/ffmpeg WebAssembly) Limitations</span>
        </div>
        <ul className="list-disc pl-5 space-y-1 text-slate-400 leading-relaxed">
          {BROWSER_VIDEO_PROCESSING_LIMITATIONS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      {merging && (
        <div className="bg-blue-950/50 border border-blue-500/40 rounded-xl p-4 space-y-2 text-xs text-cyan-200">
          <div className="flex items-center justify-between gap-3">
            <span>{mergeStage || 'Merging clips in browser WebAssembly...'}</span>
            <span className="font-mono tabular-nums">{mergeProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all"
              style={{ width: `${mergeProgress}%` }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-950/50 border border-red-500/40 rounded-xl p-4 flex items-start gap-3 text-sm text-red-200">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {needsRemerge && (
        <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-3 text-xs text-amber-200">
          Scene order, clips, or background music changed. Click{' '}
          <strong>Re-merge in Browser</strong> to regenerate the final MP4.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Full Video Preview Player & Audio Mixing */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Full Merged Video Preview
              </h2>
              {project.videoPreviewed && !needsRemerge && (
                <span className="text-xs text-emerald-400 font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Preview Approved (Step 8)
                </span>
              )}
            </div>

            {playableMergedUrl ? (
              <div className="space-y-3">
                <video
                  ref={videoRef}
                  src={playableMergedUrl}
                  onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
                  onLoadedMetadata={() =>
                    setDuration(videoRef.current?.duration || project.mergedDurationSec || 0)
                  }
                  onEnded={() => setIsPlaying(false)}
                  className="w-full rounded-lg bg-black border border-slate-800 aspect-video"
                />

                {/* Custom Controls Bar */}
                <div className="flex flex-wrap items-center gap-3 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="p-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>

                  <span className="font-mono tabular-nums text-slate-300">
                    {formatSec(currentTime)} / {formatSec(duration)}
                  </span>

                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, duration)}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (videoRef.current) videoRef.current.currentTime = val;
                      setCurrentTime(val);
                    }}
                    className="flex-1 min-w-[120px] accent-cyan-400"
                    aria-label="Seek video"
                  />

                  <div className="flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-slate-400" />
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={playerVolume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setPlayerVolume(v);
                        if (videoRef.current) videoRef.current.volume = v;
                      }}
                      className="w-20 accent-cyan-400"
                      aria-label="Volume"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => videoRef.current?.requestFullscreen?.()}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                    aria-label="Fullscreen"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={needsRemerge}
                    onClick={handleApproveMergedPreview}
                    className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white inline-flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve Final Video &amp; Continue to Metadata</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="aspect-video rounded-lg border border-dashed border-slate-800 bg-slate-950/60 flex flex-col items-center justify-center p-6 text-center space-y-2 text-xs text-slate-400">
                <Film className="w-8 h-8 text-slate-600" />
                <p>
                  {canMerge
                    ? 'All scene clips are ready. Click "Merge Videos in Browser" above to build your final MP4.'
                    : `Upload all missing scene clips (${missingClips.length} remaining) before merging.`}
                </p>
              </div>
            )}
          </section>

          {/* Background Music Controls */}
          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-display font-semibold text-slate-100">
                  Royalty-Free Background Music &amp; Speech Mixing
                </h2>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={bgMusicEnabled}
                  onChange={(e) => {
                    setBgMusicEnabled(e.target.checked);
                    setNeedsRemerge(true);
                  }}
                />
                <span>Enable Music</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 block">
                <span className="text-slate-400">Music Track (Zero Copyright Risk)</span>
                <select
                  disabled={!bgMusicEnabled}
                  value={bgMusicTrack}
                  onChange={(e) => {
                    setBgMusicTrack(e.target.value);
                    setNeedsRemerge(true);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 disabled:opacity-50"
                >
                  {bgMusicTracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-400">
                  Music Level ({Math.round(bgMusicVolume * 100)}% — Mixed below Tamil speech)
                </span>
                <input
                  type="range"
                  disabled={!bgMusicEnabled}
                  min={0.04}
                  max={0.35}
                  step={0.02}
                  value={bgMusicVolume}
                  onChange={(e) => {
                    setBgMusicVolume(Number(e.target.value));
                    setNeedsRemerge(true);
                  }}
                  className="w-full accent-cyan-400 mt-2"
                />
              </label>
            </div>
          </section>
        </div>

        {/* Right: Ordered Scene Timeline */}
        <section className="lg:col-span-5 bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Scene Order Timeline ({scenes.length} clips)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              Back to Scenes
            </button>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">Loading scenes...</p>
          ) : scenes.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              No scenes generated yet for this project.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {scenes.map((scene, idx) => (
                <div
                  key={scene.id}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-cyan-300 mr-2">#{scene.sceneOrder}</span>
                      <span className="font-medium text-slate-100 truncate">{scene.title}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveScene(idx, -1)}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === scenes.length - 1}
                        onClick={() => handleMoveScene(idx, 1)}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    {scene.videoUrl ? (
                      <span className="text-emerald-400 truncate">
                        {scene.videoFileName} ({scene.videoDurationSec}s)
                      </span>
                    ) : (
                      <span className="text-amber-400">Missing video clip</span>
                    )}

                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>{scene.videoUrl ? 'Replace' : 'Upload'}</span>
                        <input
                          type="file"
                          accept=".mp4,.mov,.webm,.mkv,video/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleReplaceClip(scene, f);
                          }}
                        />
                      </label>
                      {scene.videoUrl && (
                        <button
                          type="button"
                          onClick={() => handleRemoveClip(scene)}
                          className="p-1 rounded bg-slate-800 hover:bg-red-900/60 text-slate-300 hover:text-red-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
