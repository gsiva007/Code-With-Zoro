import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  FileAudio,
  Film,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient.ts';
import { isFirebaseStorageEnabled } from '../lib/firebase.ts';
import { deleteFirebaseStorageFile, uploadBlobToFirebaseStorage } from '../lib/firebaseStorage.ts';
import {
  addCustomTopic,
  createProject,
  deleteProjectScene,
  listProjectScenes,
  listProjectScripts,
  logApprovalAudit,
  recordProviderUsage,
  saveProjectScene,
  saveProjectScript,
  updateProject,
} from '../lib/firestoreStore.ts';
import {
  base64ToBlob,
  deleteLocalMediaBlob,
  inspectBrowserVideoFile,
  putLocalMediaBlob,
} from '../lib/localMediaStore.ts';
import { usePlayableMediaUrl } from '../lib/usePlayableMediaUrl.ts';
import {
  APPROVAL_WORKFLOW_STEPS,
  DEFAULT_CATEGORY_CATALOG,
  ZORO_REFERENCE_SHEET_PATH,
  type CustomTopicDoc,
  type NavSection,
  type ProjectSceneDoc,
  type ProjectScriptDoc,
  type ProviderId,
  type ScriptQuestion,
  type VideoProjectDoc,
} from '../types/studio.ts';

function SceneAudioPlayer({ audioUrl }: { audioUrl?: string }) {
  const playableUrl = usePlayableMediaUrl(audioUrl);
  if (!playableUrl) return null;
  return <audio controls src={playableUrl} className="h-8 max-w-[230px]" />;
}

function SceneVideoPlayer({ videoUrl }: { videoUrl?: string }) {
  const playableUrl = usePlayableMediaUrl(videoUrl);
  if (!playableUrl) {
    return (
      <div className="w-full h-36 rounded-lg border border-slate-800 bg-black flex items-center justify-center text-xs text-slate-500">
        Loading clip preview...
      </div>
    );
  }
  return (
    <video
      controls
      src={playableUrl}
      className="w-full rounded-lg border border-slate-800 bg-black max-h-48"
    />
  );
}

export interface VoicePresetClient {
  id: string;
  role: 'mentor' | 'young_male';
  name: string;
  description: string;
  provider: string;
  model: string;
  license: string;
  commercialUse: string;
  attribution: string;
  hosting: string;
  pricingSummary?: string;
  freeTierLimit?: string;
  billingRequirement?: string;
  sampleTamilText: string;
  lipSyncLimitation: string;
}

export interface ProviderDetailClient {
  id: ProviderId;
  name: string;
  role?: 'primary' | 'optional';
  model: string;
  availableModels: string[];
  configured: boolean;
  freeTier: boolean;
  cloudHosted?: boolean;
  pricingSummary?: string;
  freeTierLimit?: string;
  billingRequirement?: string;
  costWarning: string;
  usageLimitSummary: string;
  statusText: string;
}

interface CreateVideoStudioProps {
  activeProject: VideoProjectDoc | null;
  customTopics: CustomTopicDoc[];
  providers: ProviderDetailClient[];
  voices: VoicePresetClient[];
  onProjectSaved: (project: VideoProjectDoc) => void;
  onCustomTopicAdded: (topic: CustomTopicDoc) => void;
  onNavigate: (nav: NavSection) => void;
}

export function CreateVideoStudio({
  activeProject,
  customTopics,
  providers,
  voices,
  onProjectSaved,
  onCustomTopicAdded,
  onNavigate,
}: CreateVideoStudioProps) {
  const [studioTab, setStudioTab] = useState<'script' | 'voice' | 'scenes'>('script');

  // Left-panel Content Configuration
  const [category, setCategory] = useState(activeProject?.category || 'Object-Oriented Programming');
  const [subcategory, setSubcategory] = useState(activeProject?.subcategory || 'Encapsulation');
  const [topic, setTopic] = useState(activeProject?.topic || 'C# Encapsulation in Tamil');
  const [difficulty, setDifficulty] = useState<VideoProjectDoc['difficulty']>(
    activeProject?.difficulty || 'Beginner',
  );
  const [targetAudience, setTargetAudience] = useState<VideoProjectDoc['targetAudience']>(
    activeProject?.targetAudience || 'Fresher',
  );
  const [questionCount, setQuestionCount] = useState(activeProject?.questionCount || 3);
  const [durationMinutes, setDurationMinutes] = useState(activeProject?.durationMinutes || 10);
  const [teachingStyle, setTeachingStyle] = useState(
    activeProject?.teachingStyle || 'Friendly Tamil Senior Dev',
  );
  const [aiProvider, setAiProvider] = useState<ProviderId>(activeProject?.aiProvider || 'gemini');
  const [aiModel, setAiModel] = useState(activeProject?.aiModel || 'gemini-4-hydrogen');
  const [allowPaidConfirm, setAllowPaidConfirm] = useState(false);

  // Custom Topic Modal/Inline
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [newSubcategory, setNewSubcategory] = useState('');
  const [newTopicName, setNewTopicName] = useState('');

  // Project State
  const [project, setProject] = useState<VideoProjectDoc | null>(activeProject);
  const [scriptDoc, setScriptDoc] = useState<ProjectScriptDoc | null>(null);
  const [scenes, setScenes] = useState<ProjectSceneDoc[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState(activeProject?.voiceId || 'zoro_mentor');

  // UI Status
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [copiedSceneId, setCopiedSceneId] = useState<string | null>(null);
  const [uploadingSceneId, setUploadingSceneId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [sheetZoomed, setSheetZoomed] = useState(false);

  const batchUploadInputRef = useRef<HTMLInputElement | null>(null);

  // Merge built-in catalog + custom topics
  const catalog = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const item of DEFAULT_CATEGORY_CATALOG) {
      map.set(item.category, new Set(item.subcategories));
    }
    for (const ct of customTopics) {
      if (!map.has(ct.category)) map.set(ct.category, new Set());
      map.get(ct.category)!.add(ct.subcategory);
    }
    return Array.from(map.entries()).map(([cat, subs]) => ({
      category: cat,
      subcategories: Array.from(subs),
    }));
  }, [customTopics]);

  const subcategoriesForSelected = useMemo(() => {
    return catalog.find((c) => c.category === category)?.subcategories || [];
  }, [catalog, category]);

  useEffect(() => {
    return () => {
      if (previewAudioUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(previewAudioUrl);
      }
    };
  }, [previewAudioUrl]);

  useEffect(() => {
    setProject(activeProject);
    if (activeProject) {
      setCategory(activeProject.category);
      setSubcategory(activeProject.subcategory);
      setTopic(activeProject.topic);
      setDifficulty(activeProject.difficulty);
      setTargetAudience(activeProject.targetAudience);
      setQuestionCount(activeProject.questionCount || 3);
      setDurationMinutes(activeProject.durationMinutes || 10);
      setTeachingStyle(activeProject.teachingStyle || 'Friendly Tamil Senior Dev');
      setAiProvider(activeProject.aiProvider || 'gemini');
      setAiModel(activeProject.aiModel || 'gemini-4-hydrogen');
      setSelectedVoiceId(activeProject.voiceId || 'zoro_mentor');
      void loadProjectDetails(activeProject.id);
    } else {
      setScriptDoc(null);
      setScenes([]);
    }
  }, [activeProject?.id]);

  async function loadProjectDetails(projectId: string) {
    try {
      const [scripts, loadedScenes] = await Promise.all([
        listProjectScripts(projectId),
        listProjectScenes(projectId),
      ]);
      setScriptDoc(scripts[0] || null);
      setScenes(loadedScenes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load project details');
    }
  }

  const selectedProviderMeta = providers.find((p) => p.id === aiProvider);
  const isPaidProviderBlocked =
    selectedProviderMeta && !selectedProviderMeta.freeTier && !allowPaidConfirm;

  const handleCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
    const subs = catalog.find((c) => c.category === nextCat)?.subcategories || [];
    const firstSub = subs[0] || '';
    setSubcategory(firstSub);
    if (firstSub) setTopic(`${firstSub} in Tamil`);
  };

  const handleSubcategoryChange = (nextSub: string) => {
    setSubcategory(nextSub);
    setTopic(`${nextSub} in Tamil`);
  };

  const handleSaveCustomTopic = async () => {
    if (!newCategory.trim() || !newSubcategory.trim() || !newTopicName.trim()) {
      setErrorMsg('Please fill Category, Subcategory, and Topic name.');
      return;
    }
    try {
      const saved = await addCustomTopic(
        newCategory.trim(),
        newSubcategory.trim(),
        newTopicName.trim(),
      );
      onCustomTopicAdded(saved);
      setCategory(saved.category);
      setSubcategory(saved.subcategory);
      setTopic(saved.topic);
      setNewCategory('');
      setNewSubcategory('');
      setNewTopicName('');
      setShowAddTopic(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save custom topic');
    }
  };

  // Generate Script (Step 1)
  const handleGenerateScript = async () => {
    setErrorMsg(null);
    if (isPaidProviderBlocked) {
      setErrorMsg(
        `${selectedProviderMeta?.name} requires paid API credits. Check explicit permission or switch to free-tier Google Gemini API.`,
      );
      return;
    }

    setBusyMessage('Researching interview questions and writing conversational Tamil script...');
    try {
      const voiceObj = voices.find((v) => v.id === selectedVoiceId) || voices[0];
      let targetProj = project;
      if (!targetProj) {
        targetProj = await createProject({
          title: topic.trim() || `${subcategory} Tamil Guide`,
          category,
          subcategory,
          topic: topic.trim() || subcategory,
          difficulty,
          targetAudience,
          questionCount,
          durationMinutes,
          teachingStyle,
          aiProvider,
          aiModel,
          voiceId: selectedVoiceId,
          voiceName: voiceObj?.name || 'ZORO — Main Tech Mentor',
          currentStep: 1,
          status: 'draft',
          scriptApproved: false,
          scenesValidated: false,
          videoMerged: false,
          videoPreviewed: false,
          metadataGenerated: false,
          thumbnailApproved: false,
          finalApproved: false,
          publishStatus: 'none',
          timezone: 'Asia/Kolkata',
          visibility: 'private',
          madeForKids: false,
          bgMusicEnabled: true,
          bgMusicVolume: 0.14,
          bgMusicTrack: 'ambient_focus',
        });
        setProject(targetProj);
        onProjectSaved(targetProj);
      }

      const generated = await apiFetch<{
        hook: string;
        questions: ScriptQuestion[];
        outro: string;
        fullText: string;
        providerUsed: string;
        modelUsed: string;
        tokensUsed: number;
        freeTier: boolean;
      }>('/api/ai/generate-script', {
        method: 'POST',
        body: JSON.stringify({
          provider: aiProvider,
          model: aiModel,
          allowPaid: allowPaidConfirm,
          category,
          subcategory,
          topic,
          difficulty,
          targetAudience,
          questionCount,
          durationMinutes,
          teachingStyle,
        }),
      });

      const savedScript = await saveProjectScript(targetProj.id, {
        version: (scriptDoc?.version || 0) + 1,
        hook: generated.hook,
        outro: generated.outro,
        questions: generated.questions,
        fullText: generated.fullText,
        hookScore: 82,
        approved: false,
        providerUsed: `${generated.providerUsed}:${generated.modelUsed}`,
      });

      await updateProject(targetProj.id, {
        title: topic,
        category,
        subcategory,
        topic,
        difficulty,
        targetAudience,
        questionCount,
        durationMinutes,
        teachingStyle,
        aiProvider,
        aiModel: generated.modelUsed,
        currentStep: Math.max(targetProj.currentStep, 2),
        status: 'script_generated',
        scriptApproved: false,
      });

      await recordProviderUsage({
        provider: generated.providerUsed,
        model: generated.modelUsed,
        operation: 'generate_script',
        estimatedCostUsd: generated.freeTier ? 0 : 0.005,
        freeTier: generated.freeTier,
        tokensUsed: generated.tokensUsed,
        status: 'success',
      });

      await logApprovalAudit(
        targetProj.id,
        'Script Generated & Ready for Review',
        1,
        `Provider: ${generated.providerUsed} (${generated.modelUsed})`,
      );

      const updatedProj = {
        ...targetProj,
        title: topic,
        currentStep: Math.max(targetProj.currentStep, 2),
        status: 'script_generated' as const,
        scriptApproved: false,
      };
      setProject(updatedProj);
      setScriptDoc(savedScript);
      onProjectSaved(updatedProj);
      setStudioTab('script');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Script generation failed');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRegenerateQuestion = async (qIndex: number) => {
    if (!project || !scriptDoc) return;
    const targetQ = scriptDoc.questions.find((q) => q.index === qIndex);
    if (!targetQ) return;
    setRegeneratingIdx(qIndex);
    setErrorMsg(null);
    try {
      const resp = await apiFetch<{
        question: ScriptQuestion;
        modelUsed: string;
        tokensUsed: number;
        freeTier: boolean;
      }>('/api/ai/regenerate-question', {
        method: 'POST',
        body: JSON.stringify({
          provider: aiProvider,
          model: aiModel,
          allowPaid: allowPaidConfirm,
          topic,
          difficulty,
          targetAudience,
          questionIndex: qIndex,
          existingQuestion: targetQ,
        }),
      });

      const nextQuestions = scriptDoc.questions.map((q) =>
        q.index === qIndex ? resp.question : q,
      );
      const nextScript = { ...scriptDoc, questions: nextQuestions, approved: false };
      await saveProjectScript(project.id, nextScript);
      setScriptDoc(nextScript);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Question regeneration failed');
    } finally {
      setRegeneratingIdx(null);
    }
  };

  const handleUpdateQuestionField = (
    qIndex: number,
    field: keyof ScriptQuestion,
    value: string,
  ) => {
    if (!scriptDoc) return;
    setScriptDoc({
      ...scriptDoc,
      questions: scriptDoc.questions.map((q) =>
        q.index === qIndex ? { ...q, [field]: value } : q,
      ),
    });
  };

  const handleSaveAndApproveScript = async (approve: boolean) => {
    if (!project || !scriptDoc) return;
    setBusyMessage(approve ? 'Approving script...' : 'Saving script edits...');
    setErrorMsg(null);
    try {
      const saved = await saveProjectScript(project.id, {
        ...scriptDoc,
        approved: approve,
      });
      const nextStep = approve ? Math.max(project.currentStep, 3) : project.currentStep;
      const nextStatus = approve ? 'script_approved' : project.status;
      await updateProject(project.id, {
        scriptApproved: approve,
        currentStep: nextStep,
        status: nextStatus,
      });
      if (approve) {
        await logApprovalAudit(project.id, 'Script Approved by Owner', 3, project.topic);
      }
      const updatedProj = {
        ...project,
        scriptApproved: approve,
        currentStep: nextStep,
        status: nextStatus,
      };
      setProject(updatedProj);
      setScriptDoc(saved);
      onProjectSaved(updatedProj);
      if (approve) setStudioTab('voice');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save script');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleSelectVoice = async (voice: VoicePresetClient) => {
    setSelectedVoiceId(voice.id);
    if (!project) return;
    try {
      await updateProject(project.id, {
        voiceId: voice.id,
        voiceName: voice.name,
      });
      const updated = { ...project, voiceId: voice.id, voiceName: voice.name };
      setProject(updated);
      onProjectSaved(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save selected voice');
    }
  };

  const handlePreviewVoiceSample = async (voice: VoicePresetClient) => {
    setPreviewingVoiceId(voice.id);
    setErrorMsg(null);
    try {
      const resp = await apiFetch<{
        audioBase64: string;
        mimeType: string;
        durationSec: number;
      }>('/api/tts/synthesize', {
        method: 'POST',
        body: JSON.stringify({
          text: voice.sampleTamilText,
          voiceId: voice.id,
        }),
      });
      const blob = base64ToBlob(resp.audioBase64, resp.mimeType || 'audio/wav');
      const objUrl = URL.createObjectURL(blob);
      setPreviewAudioUrl(objUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Voice preview synthesis failed');
    } finally {
      setPreviewingVoiceId(null);
    }
  };

  const handleGenerateScenes = async () => {
    if (!project || !scriptDoc) return;
    if (!project.scriptApproved) {
      setErrorMsg('Please approve the script in Tab 1 (Step 3) before generating scenes.');
      return;
    }
    setBusyMessage('Generating ZORO character-consistent scene prompts...');
    setErrorMsg(null);
    try {
      const voiceObj = voices.find((v) => v.id === selectedVoiceId) || voices[0];
      const resp = await apiFetch<{
        scenes: Array<Omit<ProjectSceneDoc, 'id' | 'projectId' | 'ownerId' | 'lipSyncStatus'>>;
        modelUsed: string;
        tokensUsed: number;
        freeTier: boolean;
      }>('/api/ai/generate-scenes', {
        method: 'POST',
        body: JSON.stringify({
          provider: aiProvider,
          model: aiModel,
          allowPaid: allowPaidConfirm,
          topic: project.topic,
          category: project.category,
          subcategory: project.subcategory,
          voiceId: selectedVoiceId,
          voiceName: voiceObj?.name || 'ZORO Tech Mentor',
          hook: scriptDoc.hook,
          outro: scriptDoc.outro,
          questions: scriptDoc.questions,
        }),
      });

      // Remove old scenes if regenerating
      for (const oldScene of scenes) {
        await deleteProjectScene(project.id, oldScene.id);
      }

      const savedScenes: ProjectSceneDoc[] = [];
      for (const s of resp.scenes) {
        const created = await saveProjectScene(project.id, {
          ...s,
          voiceId: selectedVoiceId,
          lipSyncStatus: 'pending_audio',
        });
        savedScenes.push(created);
      }

      await updateProject(project.id, {
        currentStep: Math.max(project.currentStep, 4),
        status: 'scenes_ready',
        scenesValidated: false,
      });
      await recordProviderUsage({
        provider: aiProvider,
        model: resp.modelUsed,
        operation: 'generate_scenes',
        estimatedCostUsd: resp.freeTier ? 0 : 0.003,
        freeTier: resp.freeTier,
        tokensUsed: resp.tokensUsed,
        status: 'success',
      });

      const updatedProj = {
        ...project,
        currentStep: Math.max(project.currentStep, 4),
        status: 'scenes_ready' as const,
        scenesValidated: false,
      };
      setProject(updatedProj);
      setScenes(savedScenes);
      onProjectSaved(updatedProj);
      setStudioTab('scenes');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Scene prompt generation failed');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleSynthesizeSceneAudio = async (scene: ProjectSceneDoc) => {
    if (!project) return;
    setBusyMessage(`Synthesizing Tamil WAV audio for Scene ${scene.sceneOrder}...`);
    setErrorMsg(null);
    try {
      const resp = await apiFetch<{
        audioBase64: string;
        mimeType: string;
        durationSec: number;
      }>('/api/tts/synthesize', {
        method: 'POST',
        body: JSON.stringify({
          text: scene.dialogue,
          voiceId: scene.voiceId || selectedVoiceId,
        }),
      });

      const audioBlob = base64ToBlob(resp.audioBase64, resp.mimeType || 'audio/wav');
      await deleteLocalMediaBlob(scene.audioUrl);
      await deleteFirebaseStorageFile(scene.audioStoragePath);

      let audioUrl = '';
      let audioStoragePath = '';
      if (isFirebaseStorageEnabled()) {
        const uploaded = await uploadBlobToFirebaseStorage({
          projectId: project.id,
          category: 'audio',
          fileName: `scene_${scene.sceneOrder}_${scene.id}.wav`,
          blob: audioBlob,
          contentType: resp.mimeType || 'audio/wav',
        });
        audioUrl = uploaded.downloadUrl;
        audioStoragePath = uploaded.storagePath;
      } else {
        audioUrl = await putLocalMediaBlob(
          `audio_${project.id}_${scene.id}_${Date.now()}.wav`,
          audioBlob,
        );
      }

      const updatedScene: ProjectSceneDoc = {
        ...scene,
        audioUrl,
        audioStoragePath,
        durationSec: resp.durationSec || scene.durationSec,
        lipSyncStatus: scene.videoUrl ? 'needs_manual_review' : 'audio_ready',
      };
      await saveProjectScene(project.id, updatedScene);
      setScenes((prev) => prev.map((s) => (s.id === scene.id ? updatedScene : s)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Scene audio synthesis failed');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleUploadSceneClip = async (scene: ProjectSceneDoc, file: File) => {
    if (!project) return;
    setUploadingSceneId(scene.id);
    setUploadProgress(15);
    setErrorMsg(null);
    try {
      const inspected = await inspectBrowserVideoFile(file);
      setUploadProgress(35);

      await deleteLocalMediaBlob(scene.videoUrl);
      await deleteFirebaseStorageFile(scene.videoStoragePath);

      let videoUrl = '';
      let videoStoragePath = '';
      let storageProvider: ProjectSceneDoc['storageProvider'] = 'browser_indexeddb';

      if (isFirebaseStorageEnabled()) {
        const uploaded = await uploadBlobToFirebaseStorage({
          projectId: project.id,
          category: 'scenes',
          fileName: file.name,
          blob: file,
          contentType: file.type || 'video/mp4',
          onProgress: (pct) => setUploadProgress(Math.max(35, pct)),
        });
        videoUrl = uploaded.downloadUrl;
        videoStoragePath = uploaded.storagePath;
        storageProvider = 'firebase_storage';
      } else {
        videoUrl = await putLocalMediaBlob(
          `scene_${project.id}_${scene.id}_${Date.now()}_${file.name}`,
          file,
        );
        setUploadProgress(90);
      }

      const updatedScene: ProjectSceneDoc = {
        ...scene,
        videoUrl,
        videoStoragePath,
        videoFileName: file.name,
        videoSizeBytes: inspected.sizeBytes,
        videoDurationSec: inspected.durationSec || scene.durationSec,
        videoWidth: inspected.width,
        videoHeight: inspected.height,
        storageProvider,
        lipSyncStatus: 'needs_manual_review',
      };
      await saveProjectScene(project.id, updatedScene);
      const nextScenes = scenes.map((s) => (s.id === scene.id ? updatedScene : s));
      setScenes(nextScenes);

      const allHaveClips = nextScenes.every((s) => Boolean(s.videoUrl));
      if (allHaveClips) {
        await updateProject(project.id, {
          currentStep: Math.max(project.currentStep, 5),
          status: 'clips_uploaded',
        });
        const nextProj = {
          ...project,
          currentStep: Math.max(project.currentStep, 5),
          status: 'clips_uploaded' as const,
        };
        setProject(nextProj);
        onProjectSaved(nextProj);
      }
      setUploadProgress(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video clip upload failed');
    } finally {
      setUploadingSceneId(null);
      setTimeout(() => setUploadProgress(0), 600);
    }
  };

  const handleBatchUploadClips = async (files: FileList | null) => {
    if (!files || !files.length || !scenes.length) return;
    const sortedFiles = Array.from(files).sort((a, b) => a.name.localeCompare(b.name));
    const missingScenes = scenes.filter((s) => !s.videoUrl);
    const targetScenes = missingScenes.length >= sortedFiles.length ? missingScenes : scenes;
    for (let i = 0; i < Math.min(sortedFiles.length, targetScenes.length); i++) {
      await handleUploadSceneClip(targetScenes[i], sortedFiles[i]);
    }
  };

  const handleMoveScene = async (index: number, direction: -1 | 1) => {
    if (!project) return;
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= scenes.length) return;
    const copy = [...scenes];
    const [moved] = copy.splice(index, 1);
    copy.splice(swapIdx, 0, moved);
    const reordered = copy.map((s, idx) => ({ ...s, sceneOrder: idx + 1 }));
    setScenes(reordered);
    for (const s of reordered) {
      await saveProjectScene(project.id, s);
    }
  };

  const handleRemoveSceneClip = async (scene: ProjectSceneDoc) => {
    if (!project) return;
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
  };

  const handleToggleLipSyncVerified = async (scene: ProjectSceneDoc) => {
    if (!project) return;
    const nextStatus =
      scene.lipSyncStatus === 'verified' ? 'needs_manual_review' : 'verified';
    const updated: ProjectSceneDoc = { ...scene, lipSyncStatus: nextStatus };
    await saveProjectScene(project.id, updated);
    setScenes((prev) => prev.map((s) => (s.id === scene.id ? updated : s)));
  };

  const handleValidateAllScenes = async () => {
    if (!project || !scenes.length) return;
    const missing = scenes.filter((s) => !s.videoUrl);
    if (missing.length > 0) {
      setErrorMsg(
        `Cannot validate: ${missing.length} scene(s) still missing uploaded video clips (Scene ${missing.map((m) => m.sceneOrder).join(', ')}).`,
      );
      return;
    }
    await updateProject(project.id, {
      scenesValidated: true,
      currentStep: Math.max(project.currentStep, 6),
    });
    await logApprovalAudit(
      project.id,
      'All Scene Clips Validated in Script Order',
      6,
      `${scenes.length} clips verified`,
    );
    const updated = {
      ...project,
      scenesValidated: true,
      currentStep: Math.max(project.currentStep, 6),
    };
    setProject(updated);
    onProjectSaved(updated);
    onNavigate('editor');
  };

  const missingClipsCount = scenes.filter((s) => !s.videoUrl).length;

  return (
    <div className="space-y-6">
      {/* 12-Step Mandatory Approval Tracker */}
      <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="text-xs font-semibold text-slate-300">
            Production & Mandatory Approval Pipeline
          </h2>
          <span className="text-xs font-mono tabular-nums text-cyan-300">
            Step {project?.currentStep || 1} of 12
          </span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 xl:grid-cols-12 gap-2">
          {APPROVAL_WORKFLOW_STEPS.map((st) => {
            const completed = (project?.currentStep || 0) >= st.step;
            return (
              <div
                key={st.step}
                className={`px-2 py-2 rounded-lg border text-[11px] leading-tight ${
                  completed
                    ? 'bg-blue-600/15 border-blue-500/40 text-cyan-200'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500'
                }`}
              >
                <div className="font-mono tabular-nums font-semibold mb-0.5">
                  {String(st.step).padStart(2, '0')}
                </div>
                <div className="truncate" title={st.label}>
                  {st.label}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {errorMsg && (
        <div className="bg-red-950/50 border border-red-500/40 rounded-xl p-4 flex items-start gap-3 text-sm text-red-200">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1">{errorMsg}</div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs text-red-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {busyMessage && (
        <div className="bg-blue-950/50 border border-blue-500/40 rounded-xl p-4 flex items-center gap-3 text-sm text-cyan-200">
          <Loader2 className="w-4 h-4 animate-spin text-cyan-400 shrink-0" />
          <span>{busyMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Content Config + Generate Script CTA */}
        <aside className="xl:col-span-4 bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-display font-semibold text-slate-100">
              Lesson Configuration
            </h2>
            <button
              type="button"
              onClick={() => setShowAddTopic((v) => !v)}
              className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Custom Topic</span>
            </button>
          </div>

          {showAddTopic && (
            <div className="p-3 bg-slate-900/90 border border-slate-700 rounded-lg space-y-2.5 text-xs">
              <p className="font-medium text-slate-200">Add Custom Category / Topic</p>
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category (e.g., Microservices)"
                className="w-full px-3 py-2 rounded-md bg-slate-950 border border-slate-700 text-slate-100"
              />
              <input
                type="text"
                value={newSubcategory}
                onChange={(e) => setNewSubcategory(e.target.value)}
                placeholder="Subcategory (e.g., Saga Pattern)"
                className="w-full px-3 py-2 rounded-md bg-slate-950 border border-slate-700 text-slate-100"
              />
              <input
                type="text"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                placeholder="Specific Topic"
                className="w-full px-3 py-2 rounded-md bg-slate-950 border border-slate-700 text-slate-100"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTopic(false)}
                  className="px-3 py-1.5 rounded-md text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustomTopic}
                  className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Save Topic
                </button>
              </div>
            </div>
          )}

          {/* Generate Script Primary CTA on Left Side */}
          <button
            type="button"
            disabled={Boolean(busyMessage)}
            onClick={handleGenerateScript}
            className="w-full py-3 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Wand2 className="w-4 h-4" />
            <span>{scriptDoc ? 'Regenerate Full Script' : 'Generate Script'}</span>
          </button>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">Main Category</span>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              >
                {catalog.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.category}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-400">Subcategory</span>
              <select
                value={subcategory}
                onChange={(e) => handleSubcategoryChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              >
                {subcategoriesForSelected.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-400">Specific Topic</span>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400">Difficulty</span>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as VideoProjectDoc['difficulty'])
                  }
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">Target Audience</span>
                <select
                  value={targetAudience}
                  onChange={(e) =>
                    setTargetAudience(e.target.value as VideoProjectDoc['targetAudience'])
                  }
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="Fresher">Fresher</option>
                  <option value="1-3 Years">1-3 Years</option>
                  <option value="3-5 Years">3-5 Years</option>
                  <option value="Experienced">Experienced</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400">Interview Questions</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono tabular-nums"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">Duration (Minutes)</span>
                <input
                  type="number"
                  min={3}
                  max={45}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono tabular-nums"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-slate-400">Language</span>
              <input
                type="text"
                readOnly
                value="Tamil with English technical terminology"
                className="w-full px-3 py-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-slate-400">Teaching Style</span>
              <select
                value={teachingStyle}
                onChange={(e) => setTeachingStyle(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100"
              >
                <option value="Friendly Tamil Senior Dev">Friendly Tamil Senior Dev</option>
                <option value="Whiteboard + Practical Code">Whiteboard + Practical Code</option>
                <option value="Tamil Cinema Analogy Storyteller">
                  Tamil Cinema Analogy Storyteller
                </option>
                <option value="Rapid Interview Drill">Rapid Interview Drill</option>
              </select>
            </label>

            {/* AI Provider Selection */}
            <div className="pt-2 border-t border-slate-800 space-y-2.5">
              <span className="block text-slate-300 font-medium">Cloud AI Script Provider</span>
              <div className="grid grid-cols-1 gap-2">
                {providers.map((p) => {
                  const selected = aiProvider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAiProvider(p.id);
                        setAiModel(p.model);
                        setAllowPaidConfirm(false);
                      }}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        selected
                          ? 'bg-blue-600/15 border-blue-500 text-slate-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-xs truncate">{p.name}</span>
                        <span
                          className={`text-[11px] shrink-0 ${
                            p.freeTier ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {p.freeTier ? 'Free Tier Cloud' : 'Paid Cloud API'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {p.statusText}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedProviderMeta && (
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Cloud Model</span>
                    <select
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100 font-mono text-[11px]"
                    >
                      {selectedProviderMeta.availableModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-400 leading-relaxed border-t border-slate-800/80 pt-2">
                    {selectedProviderMeta.pricingSummary && (
                      <div>
                        <span className="text-slate-300 font-medium">Pricing:</span>{' '}
                        {selectedProviderMeta.pricingSummary}
                      </div>
                    )}
                    {selectedProviderMeta.freeTierLimit && (
                      <div>
                        <span className="text-slate-300 font-medium">Free-Tier Limit:</span>{' '}
                        {selectedProviderMeta.freeTierLimit}
                      </div>
                    )}
                    {selectedProviderMeta.billingRequirement && (
                      <div>
                        <span className="text-slate-300 font-medium">Billing:</span>{' '}
                        {selectedProviderMeta.billingRequirement}
                      </div>
                    )}
                    <p className="text-slate-400">{selectedProviderMeta.costWarning}</p>
                  </div>
                  {!selectedProviderMeta.freeTier && (
                    <label className="flex items-start gap-2 pt-1 text-[11px] text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowPaidConfirm}
                        onChange={(e) => setAllowPaidConfirm(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        I explicitly authorize using paid API credits for {selectedProviderMeta.name}.
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: Tabbed Script, Voice/ZORO, & Scene Upload Studios */}
        <div className="xl:col-span-8 space-y-5">
          {/* Segmented Tab Controls */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0F172A] border border-slate-800/80 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setStudioTab('script')}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                studioTab === 'script'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              1. Tamil Script Studio
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('voice')}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                studioTab === 'voice'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              2. ZORO & Voice Studio
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('scenes')}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                studioTab === 'scenes'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              3. Scene Prompts & Clips ({scenes.length})
            </button>
          </div>

          {/* TAB 1: TAMIL SCRIPT STUDIO */}
          {studioTab === 'script' && (
            <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-6">
              {!scriptDoc ? (
                <div className="py-16 text-center space-y-3">
                  <Wand2 className="w-8 h-8 text-cyan-400 mx-auto" />
                  <h3 className="text-base font-display font-semibold text-slate-100">
                    Ready to Research & Draft Tamil Lesson
                  </h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                    Configure your topic, difficulty, and free-tier provider on the left, then click{' '}
                    <strong className="text-slate-200">Generate Script</strong> to produce a
                    10-section Tamil interview teaching script.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
                    <div>
                      <h3 className="text-lg font-display font-semibold text-slate-100">
                        {project?.title}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Version {scriptDoc.version} · Provider {scriptDoc.providerUsed} ·{' '}
                        {scriptDoc.approved ? (
                          <span className="text-emerald-400 font-medium">Approved (Step 3)</span>
                        ) : (
                          <span className="text-amber-400 font-medium">Pending Review</span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveAndApproveScript(false)}
                        className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Draft</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveAndApproveScript(true)}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Script</span>
                      </button>
                    </div>
                  </div>

                  {/* Opening Hook */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-cyan-300 block">
                      Opening Hook (Tamil + English Technical Terms)
                    </label>
                    <textarea
                      rows={3}
                      value={scriptDoc.hook}
                      onChange={(e) => setScriptDoc({ ...scriptDoc, hook: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100 font-tamil leading-relaxed"
                    />
                  </div>

                  {/* 10-Section Interview Questions */}
                  <div className="space-y-6">
                    {scriptDoc.questions.map((q) => (
                      <div
                        key={q.index}
                        className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-cyan-300">
                              Question {q.index}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-300">{q.levelTag}</span>
                          </div>
                          <button
                            type="button"
                            disabled={regeneratingIdx === q.index}
                            onClick={() => handleRegenerateQuestion(q.index)}
                            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5"
                          >
                            {regeneratingIdx === q.index ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Regenerate Question</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <label className="space-y-1 md:col-span-2">
                            <span className="text-slate-400">1. Interview Question</span>
                            <input
                              type="text"
                              value={q.interviewQuestion}
                              onChange={(e) =>
                                handleUpdateQuestionField(
                                  q.index,
                                  'interviewQuestion',
                                  e.target.value,
                                )
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-100 font-medium"
                            />
                          </label>

                          <label className="space-y-1 md:col-span-2">
                            <span className="text-slate-400">2. Direct Answer</span>
                            <textarea
                              rows={2}
                              value={q.directAnswer}
                              onChange={(e) =>
                                handleUpdateQuestionField(q.index, 'directAnswer', e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">3. What is it? (Simple Tamil)</span>
                            <textarea
                              rows={3}
                              value={q.whatIsIt}
                              onChange={(e) =>
                                handleUpdateQuestionField(q.index, 'whatIsIt', e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">4. Why do we use it?</span>
                            <textarea
                              rows={3}
                              value={q.whyDoWeUseIt}
                              onChange={(e) =>
                                handleUpdateQuestionField(q.index, 'whyDoWeUseIt', e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">5. How does it work?</span>
                            <textarea
                              rows={3}
                              value={q.howDoesItWork}
                              onChange={(e) =>
                                handleUpdateQuestionField(q.index, 'howDoesItWork', e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">6. Real-life Example</span>
                            <textarea
                              rows={3}
                              value={q.realLifeExample}
                              onChange={(e) =>
                                handleUpdateQuestionField(
                                  q.index,
                                  'realLifeExample',
                                  e.target.value,
                                )
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>

                          <label className="space-y-1 md:col-span-2">
                            <span className="text-slate-400">
                              7. Tamil Cinema / Meme Connection
                            </span>
                            <textarea
                              rows={2}
                              value={q.tamilCinemaMeme}
                              onChange={(e) =>
                                handleUpdateQuestionField(
                                  q.index,
                                  'tamilCinemaMeme',
                                  e.target.value,
                                )
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">8a. Practical Code Example</span>
                            <textarea
                              rows={5}
                              value={q.practicalCode}
                              onChange={(e) =>
                                handleUpdateQuestionField(q.index, 'practicalCode', e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#050811] border border-slate-800 text-cyan-200 font-mono text-[11px]"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">8b. Code Explanation (Tamil)</span>
                            <textarea
                              rows={5}
                              value={q.codeExplanationTamil}
                              onChange={(e) =>
                                handleUpdateQuestionField(
                                  q.index,
                                  'codeExplanationTamil',
                                  e.target.value,
                                )
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">9. Interview Tip</span>
                            <textarea
                              rows={2}
                              value={q.interviewTip}
                              onChange={(e) =>
                                handleUpdateQuestionField(q.index, 'interviewTip', e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-slate-400">10. Quick Recap</span>
                            <textarea
                              rows={2}
                              value={q.quickRecap}
                              onChange={(e) =>
                                handleUpdateQuestionField(q.index, 'quickRecap', e.target.value)
                              }
                              className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-slate-200 font-tamil"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Closing Outro */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-cyan-300 block">
                      Closing Recap & Viewer Comment CTA
                    </label>
                    <textarea
                      rows={3}
                      value={scriptDoc.outro}
                      onChange={(e) => setScriptDoc({ ...scriptDoc, outro: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-sm text-slate-100 font-tamil"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: ZORO CHARACTER & VOICE STUDIO */}
          {studioTab === 'voice' && (
            <div className="space-y-6">
              {/* ZORO Turnaround Sheet Reference */}
              <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-display font-semibold text-slate-100">
                      ZORO Master Character Turnaround Sheet
                    </h3>
                    <p className="text-xs text-slate-400">
                      Identity-locked visual reference injected into every scene and thumbnail prompt.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetZoomed((z) => !z)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                  >
                    {sheetZoomed ? 'Compact View' : 'Inspect Full Sheet'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  <div className={sheetZoomed ? 'md:col-span-12' : 'md:col-span-5'}>
                    <img
                      src={ZORO_REFERENCE_SHEET_PATH}
                      alt="ZORO Character Turnaround Sheet showing front, side, back, and close-up views"
                      referrerPolicy="no-referrer"
                      className="w-full rounded-lg border border-slate-800 bg-white object-contain max-h-[520px]"
                    />
                  </div>
                  <div
                    className={`${
                      sheetZoomed ? 'md:col-span-12' : 'md:col-span-7'
                    } space-y-3 text-xs text-slate-300`}
                  >
                    <h4 className="font-semibold text-slate-100">
                      Mandatory Identity Lock Traits
                    </h4>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                      <li>• Voluminous curly dark hair over forehead</li>
                      <li>• Short groomed beard & moustache</li>
                      <li>• Red-and-black checked rolled-sleeve shirt</li>
                      <li>• Open collar with small silver cross pendant</li>
                      <li>• White wired earphones draped over collar</li>
                      <li>• Black wristwatch & thin silver bracelet</li>
                      <li>• Black diagonal crossbody messenger bag</li>
                      <li>• Loose black cargo pants & white sneakers</li>
                    </ul>
                    <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                      All scene prompts enforce exact preservation of proportions, outfit, hairstyle,
                      and anime-inspired illustration style across talking, explainer, coding, and
                      cinema-analogy scenes.
                    </p>
                  </div>
                </div>
              </section>

              {/* Tamil Voice Selection */}
              <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-display font-semibold text-slate-100">
                      Tamil Voice Selection (Tech Mentor + 5 Young Male Options)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Audio-first WAV synthesis via Gemini 3.8 TTS so external video generators can
                      synchronize lips to your exact Tamil voice track.
                    </p>
                  </div>
                  {project?.scriptApproved && (
                    <button
                      type="button"
                      onClick={handleGenerateScenes}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-2"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Generate ZORO Scene Prompts</span>
                    </button>
                  )}
                </div>

                {previewAudioUrl && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-cyan-300">
                      <Volume2 className="w-4 h-4 shrink-0" />
                      <span>Synthesized Tamil Sample Preview</span>
                    </div>
                    <audio controls autoPlay src={previewAudioUrl} className="h-9 w-full sm:w-80" />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {voices.map((v) => {
                    const selected = selectedVoiceId === v.id;
                    return (
                      <div
                        key={v.id}
                        className={`p-4 rounded-xl border space-y-3 transition-colors ${
                          selected
                            ? 'bg-blue-600/10 border-blue-500/60'
                            : 'bg-slate-950/70 border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs text-cyan-300 font-medium">
                              {v.role === 'mentor' ? 'Main Tech Mentor' : 'Young Male Preset'}
                            </div>
                            <h4 className="text-sm font-semibold text-slate-100">{v.name}</h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectVoice(v)}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                              selected
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                            }`}
                          >
                            {selected ? 'Selected' : 'Select Voice'}
                          </button>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed">{v.description}</p>

                        <div className="text-[11px] text-slate-400 space-y-1 border-t border-slate-800/80 pt-2">
                          <div>
                            Provider: <span className="text-slate-200">{v.provider}</span> · Model:{' '}
                            <span className="font-mono text-slate-200">{v.model}</span>
                          </div>
                          <div>
                            Voice ID: <span className="font-mono text-slate-200">{v.id}</span> ·
                            Licence: <span className="text-slate-200">{v.license}</span>
                          </div>
                          <div>Commercial Use: {v.commercialUse}</div>
                          <div>Hosting: {v.hosting}</div>
                          {v.pricingSummary && (
                            <div>
                              Pricing: <span className="text-emerald-300">{v.pricingSummary}</span>
                            </div>
                          )}
                          {v.freeTierLimit && <div>Free-Tier Limit: {v.freeTierLimit}</div>}
                          {v.billingRequirement && <div>Billing: {v.billingRequirement}</div>}
                          <div className="text-amber-300/90">Lip-Sync Note: {v.lipSyncLimitation}</div>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            disabled={previewingVoiceId === v.id}
                            onClick={() => handlePreviewVoiceSample(v)}
                            className="px-3 py-1.5 rounded-md border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 inline-flex items-center gap-1.5"
                          >
                            {previewingVoiceId === v.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Mic className="w-3.5 h-3.5 text-cyan-400" />
                            )}
                            <span>Preview Sample</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: SCENE PROMPTS & MANUAL CLIP UPLOAD */}
          {studioTab === 'scenes' && (
            <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div>
                  <h3 className="text-base font-display font-semibold text-slate-100">
                    Scene Prompts & Video Clip Management
                  </h3>
                  <p className="text-xs text-slate-400">
                    Generate audio first, generate clips externally with ZORO Turnaround Sheet,
                    then upload MP4 / MOV / WebM / MKV clips in order.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!project?.scriptApproved}
                    onClick={handleGenerateScenes}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-100 inline-flex items-center gap-1.5"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{scenes.length ? 'Regenerate Scenes' : 'Generate Scenes'}</span>
                  </button>

                  {scenes.length > 0 && (
                    <>
                      <input
                        ref={batchUploadInputRef}
                        type="file"
                        multiple
                        accept=".mp4,.mov,.webm,.mkv,video/*"
                        onChange={(e) => handleBatchUploadClips(e.target.files)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => batchUploadInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Multi-Clip Upload</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleValidateAllScenes}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          Validate All ({scenes.length - missingClipsCount}/{scenes.length})
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {uploadProgress > 0 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-cyan-300">
                    <span>
                      {isFirebaseStorageEnabled()
                        ? 'Inspecting & uploading clip to Firebase Storage...'
                        : 'Inspecting & saving clip to browser IndexedDB...'}
                    </span>
                    <span className="font-mono tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {scenes.length === 0 ? (
                <div className="py-12 text-center space-y-2 text-xs text-slate-400">
                  <Film className="w-8 h-8 text-slate-500 mx-auto" />
                  <p>
                    {project?.scriptApproved
                      ? 'Script is approved! Click "Generate Scenes" above to create ZORO scene prompts.'
                      : 'Approve your Tamil script first (Step 3) to unlock scene prompt generation.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {scenes.map((scene, idx) => (
                    <div
                      key={scene.id}
                      className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                            Scene {scene.sceneOrder}
                          </span>
                          <span className="font-semibold text-slate-100">{scene.title}</span>
                          <span className="text-xs text-slate-400 font-mono tabular-nums">
                            · {scene.durationSec}s
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveScene(idx, -1)}
                            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === scenes.length - 1}
                            onClick={() => handleMoveScene(idx, 1)}
                            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(scene.fullPrompt);
                              setCopiedSceneId(scene.id);
                              setTimeout(() => setCopiedSceneId(null), 1500);
                            }}
                            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedSceneId === scene.id ? 'Copied' : 'Copy Prompt'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                        <div className="lg:col-span-7 space-y-2.5">
                          <div>
                            <span className="text-slate-400">Tamil Dialogue ({scene.speaker}):</span>
                            <p className="text-slate-100 font-tamil mt-0.5 leading-relaxed">
                              {scene.dialogue}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                            <div>
                              Action: <span className="text-slate-200">{scene.characterAction}</span>
                            </div>
                            <div>
                              Expression:{' '}
                              <span className="text-slate-200">{scene.facialExpression}</span>
                            </div>
                            <div>
                              Camera: <span className="text-slate-200">{scene.cameraMovement}</span>
                            </div>
                            <div>
                              Environment:{' '}
                              <span className="text-slate-200">{scene.backgroundEnv}</span>
                            </div>
                          </div>

                          <details className="bg-[#070B14] border border-slate-800 rounded-lg p-2.5">
                            <summary className="cursor-pointer text-cyan-300 font-medium">
                              View Full ZORO Identity-Locked Generation Prompt
                            </summary>
                            <pre className="mt-2 whitespace-pre-wrap text-[11px] text-slate-300 font-mono leading-relaxed">
                              {scene.fullPrompt}
                            </pre>
                          </details>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleSynthesizeSceneAudio(scene)}
                              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 inline-flex items-center gap-1.5"
                            >
                              <FileAudio className="w-3.5 h-3.5 text-cyan-400" />
                              <span>
                                {scene.audioUrl ? 'Regenerate WAV Audio' : 'Generate WAV Audio'}
                              </span>
                            </button>

                            {scene.audioUrl && <SceneAudioPlayer audioUrl={scene.audioUrl} />}
                          </div>
                        </div>

                        {/* Scene Video Clip Upload & Preview */}
                        <div className="lg:col-span-5 space-y-2.5">
                          {scene.videoUrl ? (
                            <div className="space-y-2">
                              <SceneVideoPlayer videoUrl={scene.videoUrl} />
                              <div className="flex items-center justify-between text-[11px] text-slate-400">
                                <span className="truncate max-w-[170px]">{scene.videoFileName}</span>
                                <span className="font-mono tabular-nums">
                                  {scene.videoDurationSec}s
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleToggleLipSyncVerified(scene)}
                                  className={`px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 ${
                                    scene.lipSyncStatus === 'verified'
                                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>
                                    {scene.lipSyncStatus === 'verified'
                                      ? 'Lip-Sync Verified'
                                      : 'Needs Lip-Sync Review'}
                                  </span>
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <label className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">
                                    Replace
                                    <input
                                      type="file"
                                      accept=".mp4,.mov,.webm,.mkv,video/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void handleUploadSceneClip(scene, f);
                                      }}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveSceneClip(scene)}
                                    className="p-1.5 rounded bg-slate-800 hover:bg-red-900/50 text-slate-300 hover:text-red-300"
                                    title="Delete clip"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <label className="h-44 rounded-lg border border-dashed border-slate-700 hover:border-cyan-500/60 bg-[#070B14] flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-colors">
                              {uploadingSceneId === scene.id ? (
                                <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mb-2" />
                              ) : (
                                <Upload className="w-6 h-6 text-slate-400 mb-2" />
                              )}
                              <span className="font-medium text-slate-200">
                                Upload Scene {scene.sceneOrder} Video
                              </span>
                              <span className="text-[11px] text-slate-500 mt-1">
                                MP4, MOV, WebM, MKV · Max 250 MB
                              </span>
                              <input
                                type="file"
                                accept=".mp4,.mov,.webm,.mkv,video/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleUploadSceneClip(scene, f);
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
