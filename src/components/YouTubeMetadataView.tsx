import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  ShieldAlert,
  Tags,
  Upload,
  Wand2,
  Youtube,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient.ts';
import { isFirebaseStorageEnabled } from '../lib/firebase.ts';
import { deleteFirebaseStorageFile, uploadBlobToFirebaseStorage } from '../lib/firebaseStorage.ts';
import {
  createScheduledJob,
  listProjectScenes,
  listProjectScripts,
  loadProjectMetadata,
  logApprovalAudit,
  recordProviderUsage,
  saveProjectMetadata,
  updateProject,
} from '../lib/firestoreStore.ts';
import {
  deleteLocalMediaBlob,
  inspectBrowserThumbnailFile,
  putLocalMediaBlob,
  resolveMediaBlob,
} from '../lib/localMediaStore.ts';
import { usePlayableMediaUrl } from '../lib/usePlayableMediaUrl.ts';
import type {
  NavSection,
  ProjectSceneDoc,
  ProjectScriptDoc,
  VideoProjectDoc,
  YouTubeMetadataDoc,
} from '../types/studio.ts';

interface YouTubeMetadataViewProps {
  project: VideoProjectDoc | null;
  youtubeConnected: boolean;
  youtubeHasUploadScope: boolean;
  youtubeMatchesTarget: boolean;
  playlists: Array<{ id: string; title: string }>;
  onConnectYouTube: () => void;
  onProjectSaved: (project: VideoProjectDoc) => void;
  onJobScheduled: () => void;
  onNavigate: (nav: NavSection) => void;
}

export function YouTubeMetadataView({
  project,
  youtubeConnected,
  youtubeHasUploadScope,
  youtubeMatchesTarget,
  playlists,
  onConnectYouTube,
  onProjectSaved,
  onJobScheduled,
  onNavigate,
}: YouTubeMetadataViewProps) {
  const [meta, setMeta] = useState<YouTubeMetadataDoc | null>(null);
  const [scriptDoc, setScriptDoc] = useState<ProjectScriptDoc | null>(null);
  const [scenes, setScenes] = useState<ProjectSceneDoc[]>([]);
  const [tagsText, setTagsText] = useState('');
  const [thumbWarnings, setThumbWarnings] = useState<string[]>([]);

  // Publishing Settings
  const [visibility, setVisibility] = useState<'private' | 'unlisted' | 'public'>('private');
  const [madeForKids, setMadeForKids] = useState(false);
  const [playlistId, setPlaylistId] = useState('');
  const [publishMode, setPublishMode] = useState<'now' | 'schedule'>('now');
  const [scheduledAt, setScheduledAt] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  // Confirmation Modal State (Mandatory Approval Gate)
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedThumbPrompt, setCopiedThumbPrompt] = useState(false);

  const playableThumbUrl = usePlayableMediaUrl(meta?.thumbnailUrl);
  const playableMergedVideoUrl = usePlayableMediaUrl(project?.mergedVideoUrl);

  useEffect(() => {
    if (!project) return;
    setVisibility(project.visibility || 'private');
    setMadeForKids(Boolean(project.madeForKids));
    setPlaylistId(project.playlistId || '');
    setTimezone(project.timezone || 'Asia/Kolkata');
    setScheduledAt(project.scheduledAt || '');

    Promise.all([
      loadProjectMetadata(project.id),
      listProjectScripts(project.id),
      listProjectScenes(project.id),
    ])
      .then(([loadedMeta, scripts, loadedScenes]) => {
        setScriptDoc(scripts[0] || null);
        setScenes(loadedScenes);
        if (loadedMeta) {
          setMeta(loadedMeta);
          setTagsText((loadedMeta.tags || []).join(', '));
        } else {
          setMeta({
            id: 'main',
            projectId: project.id,
            ownerId: project.ownerId,
            title: `${project.topic} — Complete Tamil Interview Guide`,
            description: '',
            tags: [],
            chapters: '',
            thumbnailPrompt: '',
            thumbnailUrl: project.thumbnailUrl || '',
            thumbnailApproved: Boolean(project.thumbnailApproved),
            publishWithoutThumbnail: false,
          });
        }
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to load metadata'));
  }, [project?.id]);

  if (!project) {
    return (
      <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-12 text-center space-y-3">
        <Tags className="w-8 h-8 text-slate-500 mx-auto" />
        <h2 className="text-base font-display font-semibold text-slate-100">
          Select a Project for Metadata & Publishing
        </h2>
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

  const handleGenerateMetadata = async () => {
    setBusy('Generating YouTube SEO title, description, tags, chapters, and ZORO thumbnail prompt...');
    setErrorMsg(null);
    try {
      const resp = await apiFetch<{
        title: string;
        description: string;
        tags: string[];
        chapters: string;
        thumbnailPrompt: string;
        modelUsed: string;
        tokensUsed: number;
        freeTier: boolean;
      }>('/api/ai/generate-metadata', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'gemini',
          topic: project.topic,
          category: project.category,
          subcategory: project.subcategory,
          scriptSummary: scriptDoc?.fullText || project.topic,
          scenes: scenes.map((s) => ({
            sceneOrder: s.sceneOrder,
            title: s.title,
            durationSec: s.videoDurationSec || s.durationSec,
          })),
          actualDurationSec: project.mergedDurationSec || 180,
        }),
      });

      const nextMeta: YouTubeMetadataDoc = {
        id: 'main',
        projectId: project.id,
        ownerId: project.ownerId,
        title: resp.title,
        description: resp.description,
        tags: resp.tags,
        chapters: resp.chapters,
        thumbnailPrompt: resp.thumbnailPrompt,
        thumbnailUrl: meta?.thumbnailUrl || project.thumbnailUrl || '',
        thumbnailApproved: Boolean(meta?.thumbnailApproved),
        publishWithoutThumbnail: Boolean(meta?.publishWithoutThumbnail),
      };

      await saveProjectMetadata(project.id, nextMeta);
      const nextStep = Math.max(project.currentStep, 9);
      await updateProject(project.id, {
        metadataGenerated: true,
        currentStep: nextStep,
        status: 'metadata_ready',
      });
      await recordProviderUsage({
        provider: 'gemini',
        model: resp.modelUsed,
        operation: 'generate_metadata',
        estimatedCostUsd: 0,
        freeTier: true,
        tokensUsed: resp.tokensUsed,
        status: 'success',
      });

      setMeta(nextMeta);
      setTagsText(resp.tags.join(', '));
      onProjectSaved({
        ...project,
        metadataGenerated: true,
        currentStep: nextStep,
        status: 'metadata_ready',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Metadata generation failed');
    } finally {
      setBusy(null);
    }
  };

  const handleUploadThumbnail = async (file: File) => {
    setBusy('Checking YouTube thumbnail dimensions & saving...');
    setErrorMsg(null);
    try {
      const check = await inspectBrowserThumbnailFile(file);
      setThumbWarnings(check.warnings || []);

      await deleteLocalMediaBlob(meta?.thumbnailUrl);
      await deleteFirebaseStorageFile(meta?.thumbnailStoragePath);

      let thumbnailUrl = '';
      let thumbnailStoragePath = '';
      if (isFirebaseStorageEnabled()) {
        const uploaded = await uploadBlobToFirebaseStorage({
          projectId: project.id,
          category: 'thumbnails',
          fileName: file.name,
          blob: file,
          contentType: file.type || 'image/png',
        });
        thumbnailUrl = uploaded.downloadUrl;
        thumbnailStoragePath = uploaded.storagePath;
      } else {
        thumbnailUrl = await putLocalMediaBlob(
          `thumb_${project.id}_${Date.now()}_${file.name}`,
          file,
        );
      }

      const nextMeta: YouTubeMetadataDoc = {
        ...(meta || {
          id: 'main',
          projectId: project.id,
          ownerId: project.ownerId,
          title: project.title,
          description: '',
          tags: [],
          chapters: '',
          thumbnailPrompt: '',
          thumbnailApproved: false,
          publishWithoutThumbnail: false,
        }),
        thumbnailUrl,
        thumbnailStoragePath,
        thumbnailWidth: check.width,
        thumbnailHeight: check.height,
        thumbnailSizeBytes: check.sizeBytes,
        thumbnailApproved: false,
      };
      await saveProjectMetadata(project.id, nextMeta);
      await updateProject(project.id, { thumbnailUrl, thumbnailApproved: false });
      setMeta(nextMeta);
      onProjectSaved({ ...project, thumbnailUrl, thumbnailApproved: false });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Thumbnail upload failed');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveAndApproveThumbnail = async (approveThumb: boolean) => {
    if (!meta) return;
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 25);
    const updatedMeta: YouTubeMetadataDoc = {
      ...meta,
      tags,
      thumbnailApproved: approveThumb,
    };
    await saveProjectMetadata(project.id, updatedMeta);
    const nextStep = approveThumb ? Math.max(project.currentStep, 10) : project.currentStep;
    await updateProject(project.id, {
      thumbnailApproved: approveThumb,
      currentStep: nextStep,
      visibility,
      madeForKids,
      playlistId,
      timezone,
    });
    if (approveThumb) {
      await logApprovalAudit(project.id, 'Thumbnail & Metadata Approved', 10, updatedMeta.title);
    }
    setMeta(updatedMeta);
    onProjectSaved({
      ...project,
      thumbnailApproved: approveThumb,
      currentStep: nextStep,
      visibility,
      madeForKids,
      playlistId,
      timezone,
    });
  };

  const thumbnailSatisfied = Boolean(
    (meta?.thumbnailUrl && meta?.thumbnailApproved) || meta?.publishWithoutThumbnail,
  );
  const readyForFinalGate = Boolean(
    project.scriptApproved &&
      project.videoMerged &&
      project.videoPreviewed &&
      project.metadataGenerated &&
      thumbnailSatisfied,
  );

  const handleOpenPublishConfirmation = async () => {
    setErrorMsg(null);
    if (!readyForFinalGate) {
      setErrorMsg(
        'Complete all prerequisite steps first: Approved Script, Merged Video, Preview Approved, Metadata Generated, and Thumbnail Approved.',
      );
      return;
    }
    if (publishMode === 'schedule' && !scheduledAt) {
      setErrorMsg('Please select a scheduled date and time.');
      return;
    }
    setShowConfirmModal(true);
  };

  const uploadMergedAssetsToYouTube = async (opts: {
    idempotencyKey: string;
    targetVisibility: 'private' | 'unlisted' | 'public';
    publishAt?: string;
  }) => {
    if (!meta) {
      throw new Error('Metadata is required before publishing.');
    }
    const videoBlob = await resolveMediaBlob(project.mergedVideoUrl);
    if (!videoBlob) {
      throw new Error(
        'Merged MP4 video was not found in browser storage or Firebase Storage. Re-merge in Video Editor first.',
      );
    }

    const form = new FormData();
    form.append('video', videoBlob, `zoro_${project.id}.mp4`);

    if (!meta.publishWithoutThumbnail && meta.thumbnailUrl) {
      const thumbBlob = await resolveMediaBlob(meta.thumbnailUrl);
      if (thumbBlob) {
        form.append('thumbnail', thumbBlob, 'thumbnail.jpg');
      }
    }

    form.append(
      'payload',
      JSON.stringify({
        idempotencyKey: opts.idempotencyKey,
        title: meta.title,
        description: `${meta.description}\n\n${meta.chapters}`,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        visibility: opts.targetVisibility,
        madeForKids,
        ...(opts.publishAt ? { publishAt: opts.publishAt } : {}),
        playlistId: playlistId || undefined,
      }),
    );

    return apiFetch<{ youtubeVideoId: string; youtubeUrl: string }>('/api/youtube/publish', {
      method: 'POST',
      body: form,
    });
  };

  const handleConfirmAndExecutePublish = async () => {
    if (!meta) return;
    setShowConfirmModal(false);

    // Step 11: Final Approval Audit
    await updateProject(project.id, {
      finalApproved: true,
      currentStep: 11,
      status: 'approved_ready',
      visibility,
      madeForKids,
      playlistId,
      timezone,
    });
    await logApprovalAudit(
      project.id,
      `Final Publishing Confirmed (${publishMode === 'now' ? 'Direct Upload' : 'Scheduled'})`,
      11,
      `Visibility: ${visibility}`,
    );

    if (publishMode === 'schedule') {
      const scheduledIso = new Date(scheduledAt).toISOString();
      const canSyncYouTubePublishAt =
        youtubeConnected && youtubeHasUploadScope && youtubeMatchesTarget && Boolean(project.mergedVideoUrl);

      setBusy(
        canSyncYouTubePublishAt
          ? 'Uploading private scheduled video to @codewithzoro786 with YouTube native publishAt...'
          : 'Saving approved schedule entry to Cloud Firestore...',
      );

      try {
        let youtubeVideoId: string | undefined;
        let youtubeUrl: string | undefined;
        let youtubePublishAtSynced = false;

        if (canSyncYouTubePublishAt) {
          const uploadRes = await uploadMergedAssetsToYouTube({
            idempotencyKey: `${project.id}_sched_${scheduledIso}`,
            targetVisibility: 'private',
            publishAt: scheduledIso,
          });
          youtubeVideoId = uploadRes.youtubeVideoId;
          youtubeUrl = uploadRes.youtubeUrl;
          youtubePublishAtSynced = true;
        }

        await createScheduledJob({
          projectId: project.id,
          projectTitle: meta.title || project.title,
          scheduledFor: scheduledIso,
          timezone,
          visibility,
          madeForKids,
          playlistId,
          status: 'scheduled',
          retryCount: 0,
          ...(youtubeVideoId ? { youtubeVideoId } : {}),
          ...(youtubeUrl ? { youtubeUrl } : {}),
          youtubePublishAtSynced,
        });

        await updateProject(project.id, {
          currentStep: 12,
          status: 'scheduled',
          publishStatus: 'scheduled',
          scheduledAt: scheduledIso,
          ...(youtubeVideoId ? { youtubeVideoId } : {}),
          ...(youtubeUrl ? { youtubeUrl } : {}),
        });
        await logApprovalAudit(
          project.id,
          youtubePublishAtSynced
            ? 'Video Uploaded & Scheduled via YouTube publishAt'
            : 'Schedule Planned in Firestore (Awaiting YouTube OAuth Upload)',
          12,
          scheduledIso,
        );
        onProjectSaved({
          ...project,
          finalApproved: true,
          currentStep: 12,
          status: 'scheduled',
          publishStatus: 'scheduled',
          scheduledAt: scheduledIso,
          ...(youtubeVideoId ? { youtubeVideoId } : {}),
          ...(youtubeUrl ? { youtubeUrl } : {}),
        });
        onJobScheduled();
        onNavigate('schedule');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to schedule job');
      } finally {
        setBusy(null);
      }
      return;
    }

    // Direct upload to YouTube Data API v3
    if (!youtubeConnected || !youtubeHasUploadScope) {
      setErrorMsg(
        'YouTube channel upload authorization is required before uploading. Click "Connect YouTube" in the top bar.',
      );
      return;
    }
    if (!youtubeMatchesTarget) {
      setErrorMsg(
        'Connected channel does not match @codewithzoro786. Connect the correct channel before uploading.',
      );
      return;
    }

    setBusy('Uploading video & thumbnail to @codewithzoro786 via YouTube Data API v3...');
    try {
      const result = await uploadMergedAssetsToYouTube({
        idempotencyKey: `${project.id}_${meta.title.slice(0, 20)}`,
        targetVisibility: visibility,
      });

      await updateProject(project.id, {
        finalApproved: true,
        currentStep: 12,
        status: 'published',
        publishStatus: 'published',
        youtubeVideoId: result.youtubeVideoId,
        youtubeUrl: result.youtubeUrl,
        publishedAt: new Date().toISOString(),
      });
      await logApprovalAudit(
        project.id,
        'Published to YouTube (@codewithzoro786)',
        12,
        result.youtubeUrl,
      );
      onProjectSaved({
        ...project,
        finalApproved: true,
        currentStep: 12,
        status: 'published',
        publishStatus: 'published',
        youtubeVideoId: result.youtubeVideoId,
        youtubeUrl: result.youtubeUrl,
        publishedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'YouTube upload failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-100">
            YouTube Metadata, Thumbnail & Mandatory Approval — {project.title}
          </h1>
          <p className="text-xs text-slate-400">
            Nothing uploads automatically. Complete metadata, thumbnail approval, and confirm final
            details before uploading or scheduling.
          </p>
        </div>

        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={handleGenerateMetadata}
          className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Wand2 className="w-4 h-4" />
          <span>Generate SEO Metadata & Thumbnail Prompt</span>
        </button>
      </div>

      {busy && (
        <div className="bg-blue-950/50 border border-blue-500/40 rounded-xl p-4 flex items-center gap-3 text-sm text-cyan-200">
          <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
          <span>{busy}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-950/50 border border-red-500/40 rounded-xl p-4 flex items-start gap-3 text-sm text-red-200">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {project.youtubeUrl && (
        <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>
              Published to YouTube (ID:{' '}
              <span className="font-mono">{project.youtubeVideoId}</span>)
            </span>
          </div>
          <a
            href={project.youtubeUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <span>Open on YouTube</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Title, Description, Tags, Chapters */}
        <section className="lg:col-span-7 bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4 text-xs">
          <h2 className="text-sm font-display font-semibold text-slate-100">
            SEO Title, Description, Tags & Chapters
          </h2>

          <label className="block space-y-1">
            <span className="text-slate-400">Video Title (max 100 chars)</span>
            <input
              type="text"
              maxLength={100}
              value={meta?.title || ''}
              onChange={(e) => meta && setMeta({ ...meta, title: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Description</span>
            <textarea
              rows={7}
              value={meta?.description || ''}
              onChange={(e) => meta && setMeta({ ...meta, description: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 leading-relaxed"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Chapters (Generated from actual video duration)</span>
            <textarea
              rows={4}
              value={meta?.chapters || ''}
              onChange={(e) => meta && setMeta({ ...meta, chapters: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-cyan-200 font-mono"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Tags (comma-separated, up to 25)</span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200"
            />
          </label>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => handleSaveAndApproveThumbnail(Boolean(meta?.thumbnailApproved))}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100"
            >
              Save Metadata Changes
            </button>
          </div>
        </section>

        {/* Right: Thumbnail Prompt, Upload, Publishing Options, Final Approval */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Thumbnail Prompt & Upload
              </h2>
              {meta?.thumbnailApproved && (
                <span className="text-emerald-400 font-medium">Approved (Step 10)</span>
              )}
            </div>

            {meta?.thumbnailPrompt && (
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-cyan-300 font-medium">ZORO Thumbnail Prompt</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(meta.thumbnailPrompt);
                      setCopiedThumbPrompt(true);
                      setTimeout(() => setCopiedThumbPrompt(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedThumbPrompt ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {meta.thumbnailPrompt}
                </p>
              </div>
            )}

            {meta?.thumbnailUrl ? (
              <div className="space-y-2.5">
                {playableThumbUrl && (
                  <img
                    src={playableThumbUrl}
                    alt="Uploaded YouTube thumbnail preview"
                    referrerPolicy="no-referrer"
                    className="w-full rounded-lg border border-slate-800 aspect-video object-cover"
                  />
                )}
                {thumbWarnings.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 space-y-1">
                    {thumbWarnings.map((w) => (
                      <div key={w}>• {w}</div>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <label className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">
                    Replace Image
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadThumbnail(f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleSaveAndApproveThumbnail(true)}
                    className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                  >
                    Approve Thumbnail
                  </button>
                </div>
              </div>
            ) : (
              <label className="h-36 rounded-lg border border-dashed border-slate-700 hover:border-cyan-500/60 bg-slate-950 flex flex-col items-center justify-center p-4 text-center cursor-pointer">
                <ImageIcon className="w-6 h-6 text-slate-400 mb-1.5" />
                <span className="font-medium text-slate-200">Upload External Thumbnail</span>
                <span className="text-[11px] text-slate-500 mt-1">
                  1280×720+ JPG / PNG · Under 2 MB
                </span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadThumbnail(f);
                  }}
                />
              </label>
            )}

            <label className="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(meta?.publishWithoutThumbnail)}
                onChange={(e) =>
                  meta && setMeta({ ...meta, publishWithoutThumbnail: e.target.checked })
                }
              />
              <span>Explicitly publish without custom thumbnail</span>
            </label>
          </section>

          {/* Publishing Settings & Mandatory Gate */}
          <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4 text-xs">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Publishing & Approval Gate
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-slate-400">Visibility</span>
                <select
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as 'private' | 'unlisted' | 'public')
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="private">Private</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="public">Public</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-400">Playlist</span>
                <select
                  value={playlistId}
                  onChange={(e) => setPlaylistId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="">None</option>
                  {playlists.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={madeForKids}
                onChange={(e) => setMadeForKids(e.target.checked)}
              />
              <span>Made for kids (COPPA declaration)</span>
            </label>

            <div className="flex items-center gap-2 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPublishMode('now')}
                className={`flex-1 py-2 rounded-md font-medium ${
                  publishMode === 'now' ? 'bg-blue-600 text-white' : 'text-slate-400'
                }`}
              >
                Upload Now
              </button>
              <button
                type="button"
                onClick={() => setPublishMode('schedule')}
                className={`flex-1 py-2 rounded-md font-medium ${
                  publishMode === 'schedule' ? 'bg-blue-600 text-white' : 'text-slate-400'
                }`}
              >
                Schedule Later
              </button>
            </div>

            {publishMode === 'schedule' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-slate-400">Publish Date & Time</span>
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-slate-400">Timezone</span>
                    <input
                      type="text"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {youtubeConnected && youtubeHasUploadScope && youtubeMatchesTarget
                    ? 'YouTube OAuth connected: video uploads now as Private with native YouTube publishAt so YouTube releases it automatically even when your browser is closed.'
                    : 'Saved in Firestore calendar only. Browser-based timers do not auto-upload when your browser is closed — connect @codewithzoro786 to upload with native YouTube publishAt.'}
                </p>
              </div>
            )}

            {!youtubeConnected && (
              <button
                type="button"
                onClick={onConnectYouTube}
                className="w-full py-2 rounded-lg border border-blue-500/40 text-cyan-300 hover:bg-blue-600/15 font-medium"
              >
                Connect @codewithzoro786 First
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenPublishConfirmation}
              className="w-full py-3.5 px-4 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-colors"
            >
              {publishMode === 'now' ? (
                <Youtube className="w-4 h-4" />
              ) : (
                <CalendarClock className="w-4 h-4" />
              )}
              <span>APPROVE & UPLOAD TO YOUTUBE</span>
            </button>
          </section>
        </div>
      </div>

      {/* Mandatory Final Confirmation Modal */}
      {showConfirmModal && meta && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full bg-[#0F172A] border border-slate-700 rounded-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-display font-bold text-slate-100">
                  Final Publishing Confirmation
                </h3>
                <p className="text-xs text-slate-400">
                  Verify all details before releasing to @codewithzoro786.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {playableMergedVideoUrl && (
                <div>
                  <p className="text-slate-400 mb-1">Final Video</p>
                  <video
                    controls
                    src={playableMergedVideoUrl}
                    className="w-full rounded-lg bg-black border border-slate-800 aspect-video"
                  />
                </div>
              )}
              {playableThumbUrl && !meta.publishWithoutThumbnail && (
                <div>
                  <p className="text-slate-400 mb-1">Approved Thumbnail</p>
                  <img
                    src={playableThumbUrl}
                    alt="Thumbnail confirmation"
                    referrerPolicy="no-referrer"
                    className="w-full rounded-lg border border-slate-800 aspect-video object-cover"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 text-xs bg-slate-950 border border-slate-800 rounded-lg p-4">
              <div>
                <span className="text-slate-400">Title:</span>{' '}
                <span className="text-slate-100 font-semibold">{meta.title}</span>
              </div>
              <div>
                <span className="text-slate-400">Visibility:</span>{' '}
                <span className="text-cyan-300 capitalize">{visibility}</span> ·{' '}
                <span className="text-slate-400">Made for Kids:</span>{' '}
                <span className="text-slate-200">{madeForKids ? 'Yes' : 'No'}</span>
              </div>
              <div>
                <span className="text-slate-400">Release Mode:</span>{' '}
                <span className="text-slate-200">
                  {publishMode === 'now'
                    ? 'Immediate Upload to YouTube'
                    : `Scheduled for ${scheduledAt} (${timezone})`}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Description Excerpt:</span>
                <p className="text-slate-300 mt-1 line-clamp-3">{meta.description}</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAndExecutePublish}
                className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Confirm & {publishMode === 'now' ? 'Upload Video' : 'Schedule Release'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
