import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase.ts';
import type {
  AgentRunDoc,
  AuditLogDoc,
  CustomTopicDoc,
  ProjectSceneDoc,
  ProjectScriptDoc,
  ProviderUsageDoc,
  ScheduledJobDoc,
  UserProfileDoc,
  VideoProjectDoc,
  YouTubeMetadataDoc,
} from '../types/studio.ts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function makeSafeId(prefix: string): string {
  const raw = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      clean[key] = val;
    }
  }
  return clean as T;
}

// User Profile
export async function upsertUserProfile(partial: Partial<UserProfileDoc>): Promise<UserProfileDoc | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const created: Record<string, unknown> = {
        uid: user.uid,
        email: user.email || '',
        displayName: (partial.displayName || user.displayName || 'ZORO Creator').slice(0, 120),
        photoURL: (partial.photoURL || user.photoURL || '').slice(0, 512),
        defaultProvider: partial.defaultProvider || 'gemini',
        defaultVoiceId: partial.defaultVoiceId || 'zoro_mentor',
        timezone: partial.timezone || 'Asia/Kolkata',
        youtubeChannelHandle: partial.youtubeChannelHandle || '',
        youtubeChannelId: partial.youtubeChannelId || '',
        youtubeChannelTitle: partial.youtubeChannelTitle || '',
        youtubeVerified: Boolean(partial.youtubeVerified),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, created);
      return created as unknown as UserProfileDoc;
    } else {
      const existingData = snap.data();
      const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if ('ollamaBaseUrl' in existingData) {
        updates.ollamaBaseUrl = deleteField();
      }
      const allowed = [
        'displayName',
        'photoURL',
        'youtubeChannelHandle',
        'youtubeChannelId',
        'youtubeChannelTitle',
        'youtubeVerified',
        'defaultProvider',
        'defaultVoiceId',
        'timezone',
      ] as const;
      for (const k of allowed) {
        if (partial[k] !== undefined) {
          updates[k] = partial[k];
        }
      }
      await updateDoc(ref, updates);
      const refreshed = await getDoc(ref);
      return refreshed.data() as UserProfileDoc;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserProfile(): Promise<UserProfileDoc | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    return snap.exists() ? (snap.data() as UserProfileDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// Projects
export async function listProjects(): Promise<VideoProjectDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VideoProjectDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function createProject(
  input: Omit<VideoProjectDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<VideoProjectDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const id = makeSafeId('proj');
  const payload = stripUndefined({
    ...input,
    id,
    ownerId: uid,
    title: input.title.slice(0, 200),
    category: input.category.slice(0, 100),
    subcategory: input.subcategory.slice(0, 120),
    topic: input.topic.slice(0, 200),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'projects', id), payload);
    return { ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as VideoProjectDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${id}`);
  }
}

export async function updateProject(
  projectId: string,
  updates: Partial<VideoProjectDoc>,
): Promise<void> {
  const safeUpdates = stripUndefined({ ...updates, updatedAt: serverTimestamp() } as Record<string, unknown>);
  delete safeUpdates.id;
  delete safeUpdates.ownerId;
  delete safeUpdates.createdAt;
  try {
    await updateDoc(doc(db, 'projects', projectId), safeUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
  }
}

// Scripts Subcollection
export async function listProjectScripts(projectId: string): Promise<ProjectScriptDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `projects/${projectId}/scripts`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'scripts'),
      where('ownerId', '==', uid),
      orderBy('version', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProjectScriptDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProjectScript(
  projectId: string,
  script: Omit<ProjectScriptDoc, 'id' | 'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<ProjectScriptDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const id = script.id || makeSafeId('scr');
  const path = `projects/${projectId}/scripts/${id}`;
  try {
    if (script.id) {
      await updateDoc(doc(db, 'projects', projectId, 'scripts', id), {
        version: script.version,
        hook: script.hook.slice(0, 4000),
        outro: (script.outro || '').slice(0, 4000),
        questions: script.questions.slice(0, 15),
        fullText: (script.fullText || '').slice(0, 40000),
        hookScore: script.hookScore ?? 75,
        approved: Boolean(script.approved),
        providerUsed: (script.providerUsed || 'gemini').slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      return { ...script, id, projectId, ownerId: uid } as ProjectScriptDoc;
    } else {
      const payload = {
        id,
        projectId,
        ownerId: uid,
        version: script.version,
        hook: script.hook.slice(0, 4000),
        outro: (script.outro || '').slice(0, 4000),
        questions: script.questions.slice(0, 15),
        fullText: (script.fullText || '').slice(0, 40000),
        hookScore: script.hookScore ?? 75,
        approved: Boolean(script.approved),
        providerUsed: (script.providerUsed || 'gemini').slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'projects', projectId, 'scripts', id), payload);
      return payload as unknown as ProjectScriptDoc;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Scenes Subcollection
export async function listProjectScenes(projectId: string): Promise<ProjectSceneDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `projects/${projectId}/scenes`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'scenes'),
      where('ownerId', '==', uid),
      orderBy('sceneOrder', 'asc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProjectSceneDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProjectScene(
  projectId: string,
  scene: Omit<ProjectSceneDoc, 'id' | 'projectId' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<ProjectSceneDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const id = scene.id || makeSafeId('scn');
  const path = `projects/${projectId}/scenes/${id}`;
  try {
    if (scene.id) {
      const updates: Record<string, unknown> = {
        sceneOrder: scene.sceneOrder,
        title: scene.title.slice(0, 200),
        durationSec: scene.durationSec,
        dialogue: scene.dialogue.slice(0, 6000),
        speaker: (scene.speaker || 'ZORO').slice(0, 100),
        voiceId: (scene.voiceId || 'zoro_mentor').slice(0, 80),
        characterAction: (scene.characterAction || '').slice(0, 1000),
        facialExpression: (scene.facialExpression || '').slice(0, 400),
        cameraMovement: (scene.cameraMovement || '').slice(0, 400),
        backgroundEnv: (scene.backgroundEnv || '').slice(0, 800),
        visualEffects: (scene.visualEffects || '').slice(0, 600),
        soundEffects: (scene.soundEffects || '').slice(0, 400),
        bgMusicNote: (scene.bgMusicNote || '').slice(0, 400),
        fullPrompt: scene.fullPrompt.slice(0, 10000),
        lipSyncStatus: scene.lipSyncStatus,
        updatedAt: serverTimestamp(),
      };
      if (scene.audioUrl !== undefined) updates.audioUrl = scene.audioUrl.slice(0, 512);
      if (scene.audioStoragePath !== undefined) updates.audioStoragePath = scene.audioStoragePath.slice(0, 512);
      if (scene.videoUrl !== undefined) updates.videoUrl = scene.videoUrl.slice(0, 512);
      if (scene.videoStoragePath !== undefined) updates.videoStoragePath = scene.videoStoragePath.slice(0, 512);
      if (scene.videoFileName !== undefined) updates.videoFileName = scene.videoFileName.slice(0, 256);
      if (scene.videoSizeBytes !== undefined) updates.videoSizeBytes = scene.videoSizeBytes;
      if (scene.videoDurationSec !== undefined) updates.videoDurationSec = scene.videoDurationSec;
      if (scene.videoWidth !== undefined) updates.videoWidth = scene.videoWidth;
      if (scene.videoHeight !== undefined) updates.videoHeight = scene.videoHeight;
      if (scene.storageProvider !== undefined) updates.storageProvider = scene.storageProvider;

      await updateDoc(doc(db, 'projects', projectId, 'scenes', id), updates);
      return { ...scene, id, projectId, ownerId: uid } as ProjectSceneDoc;
    } else {
      const payload = {
        id,
        projectId,
        ownerId: uid,
        sceneOrder: scene.sceneOrder,
        title: scene.title.slice(0, 200),
        durationSec: scene.durationSec,
        dialogue: scene.dialogue.slice(0, 6000),
        speaker: (scene.speaker || 'ZORO').slice(0, 100),
        voiceId: (scene.voiceId || 'zoro_mentor').slice(0, 80),
        characterAction: (scene.characterAction || '').slice(0, 1000),
        facialExpression: (scene.facialExpression || '').slice(0, 400),
        cameraMovement: (scene.cameraMovement || '').slice(0, 400),
        backgroundEnv: (scene.backgroundEnv || '').slice(0, 800),
        visualEffects: (scene.visualEffects || '').slice(0, 600),
        soundEffects: (scene.soundEffects || '').slice(0, 400),
        bgMusicNote: (scene.bgMusicNote || '').slice(0, 400),
        fullPrompt: scene.fullPrompt.slice(0, 10000),
        lipSyncStatus: scene.lipSyncStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'projects', projectId, 'scenes', id), payload);
      return payload as unknown as ProjectSceneDoc;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProjectScene(projectId: string, sceneId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'scenes', sceneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}/scenes/${sceneId}`);
  }
}

// Metadata Subcollection
export async function loadProjectMetadata(projectId: string): Promise<YouTubeMetadataDoc | null> {
  const path = `projects/${projectId}/metadata/main`;
  try {
    const snap = await getDoc(doc(db, 'projects', projectId, 'metadata', 'main'));
    return snap.exists() ? (snap.data() as YouTubeMetadataDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveProjectMetadata(
  projectId: string,
  meta: Omit<YouTubeMetadataDoc, 'id' | 'projectId' | 'ownerId' | 'updatedAt'>,
): Promise<YouTubeMetadataDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const path = `projects/${projectId}/metadata/main`;
  try {
    const payload = stripUndefined({
      id: 'main',
      projectId,
      ownerId: uid,
      title: meta.title.slice(0, 120),
      description: meta.description.slice(0, 5000),
      tags: (meta.tags || []).slice(0, 30),
      chapters: (meta.chapters || '').slice(0, 4000),
      thumbnailPrompt: (meta.thumbnailPrompt || '').slice(0, 4000),
      thumbnailUrl: (meta.thumbnailUrl || '').slice(0, 512),
      ...(meta.thumbnailStoragePath ? { thumbnailStoragePath: meta.thumbnailStoragePath.slice(0, 512) } : {}),
      ...(meta.thumbnailWidth !== undefined ? { thumbnailWidth: meta.thumbnailWidth } : {}),
      ...(meta.thumbnailHeight !== undefined ? { thumbnailHeight: meta.thumbnailHeight } : {}),
      ...(meta.thumbnailSizeBytes !== undefined ? { thumbnailSizeBytes: meta.thumbnailSizeBytes } : {}),
      thumbnailApproved: Boolean(meta.thumbnailApproved),
      publishWithoutThumbnail: Boolean(meta.publishWithoutThumbnail),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'projects', projectId, 'metadata', 'main'), payload);
    return payload as unknown as YouTubeMetadataDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Scheduled Jobs
export async function listScheduledJobs(): Promise<ScheduledJobDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'scheduledJobs'),
      where('ownerId', '==', uid),
      orderBy('scheduledFor', 'asc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ScheduledJobDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'scheduledJobs');
  }
}

export async function createScheduledJob(
  job: Omit<ScheduledJobDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<ScheduledJobDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const id = makeSafeId('job');
  const payload = stripUndefined({
    ...job,
    id,
    ownerId: uid,
    projectTitle: job.projectTitle.slice(0, 200),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'scheduledJobs', id), payload);
    return payload as unknown as ScheduledJobDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `scheduledJobs/${id}`);
  }
}

export async function updateScheduledJob(jobId: string, updates: Partial<ScheduledJobDoc>): Promise<void> {
  const safeUpdates = stripUndefined({ ...updates, updatedAt: serverTimestamp() } as Record<string, unknown>);
  delete safeUpdates.id;
  delete safeUpdates.ownerId;
  delete safeUpdates.projectId;
  delete safeUpdates.createdAt;
  try {
    await updateDoc(doc(db, 'scheduledJobs', jobId), safeUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scheduledJobs/${jobId}`);
  }
}

// Immutable Audit Logs
export async function logApprovalAudit(
  projectId: string,
  action: string,
  step: number,
  details?: string,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = makeSafeId('aud');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      ownerId: uid,
      projectId,
      action: action.slice(0, 120),
      step,
      details: (details || '').slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function listAuditLogs(): Promise<AuditLogDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'auditLogs'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AuditLogDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

// Agent Runs
export async function saveAgentRun(
  run: Omit<AgentRunDoc, 'id' | 'ownerId' | 'createdAt'>,
): Promise<AgentRunDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const id = makeSafeId('run');
  const payload = {
    id,
    ownerId: uid,
    projectId: (run.projectId || '').slice(0, 128),
    skillId: run.skillId.slice(0, 64),
    title: run.title.slice(0, 200),
    outputSummary: run.outputSummary.slice(0, 2000),
    payload: (run.payload || '').slice(0, 40000),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'agentRuns', id), payload);
    return payload as unknown as AgentRunDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `agentRuns/${id}`);
  }
}

export async function listAgentRuns(): Promise<AgentRunDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'agentRuns'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AgentRunDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'agentRuns');
  }
}

// Provider Usage Telemetry
export async function recordProviderUsage(
  entry: Omit<ProviderUsageDoc, 'id' | 'ownerId' | 'createdAt'>,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = makeSafeId('use');
  try {
    await setDoc(doc(db, 'providerUsage', id), {
      id,
      ownerId: uid,
      provider: entry.provider.slice(0, 64),
      model: entry.model.slice(0, 120),
      operation: entry.operation.slice(0, 120),
      estimatedCostUsd: entry.estimatedCostUsd ?? 0,
      freeTier: Boolean(entry.freeTier),
      tokensUsed: entry.tokensUsed ?? 0,
      status: entry.status,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `providerUsage/${id}`);
  }
}

export async function listProviderUsage(): Promise<ProviderUsageDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'providerUsage'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProviderUsageDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'providerUsage');
  }
}

// Custom Topics
export async function listCustomTopics(): Promise<CustomTopicDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'customTopics'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CustomTopicDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customTopics');
  }
}

export async function addCustomTopic(
  category: string,
  subcategory: string,
  topic: string,
): Promise<CustomTopicDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const id = makeSafeId('top');
  const payload = {
    id,
    ownerId: uid,
    category: category.slice(0, 100),
    subcategory: subcategory.slice(0, 120),
    topic: topic.slice(0, 200),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'customTopics', id), payload);
    return payload as unknown as CustomTopicDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customTopics/${id}`);
  }
}
