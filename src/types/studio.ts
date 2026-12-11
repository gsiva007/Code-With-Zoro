export type ProviderId = 'gemini' | 'openai' | 'claude';

export type ProjectStatus =
  | 'draft'
  | 'script_generated'
  | 'script_approved'
  | 'scenes_ready'
  | 'clips_uploaded'
  | 'merged'
  | 'metadata_ready'
  | 'approved_ready'
  | 'scheduled'
  | 'published'
  | 'failed';

export type NavSection =
  | 'dashboard'
  | 'create'
  | 'projects'
  | 'editor'
  | 'metadata'
  | 'schedule'
  | 'skills'
  | 'history'
  | 'settings';

export interface ScriptQuestion {
  index: number;
  levelTag: 'Beginner' | 'Intermediate' | 'Advanced';
  interviewQuestion: string;
  directAnswer: string;
  whatIsIt: string;
  whyDoWeUseIt: string;
  howDoesItWork: string;
  realLifeExample: string;
  tamilCinemaMeme: string;
  practicalCode: string;
  codeExplanationTamil: string;
  interviewTip: string;
  quickRecap: string;
}

export interface ProjectScriptDoc {
  id: string;
  projectId: string;
  ownerId: string;
  version: number;
  hook: string;
  outro: string;
  questions: ScriptQuestion[];
  fullText: string;
  hookScore: number;
  approved: boolean;
  providerUsed: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectSceneDoc {
  id: string;
  projectId: string;
  ownerId: string;
  sceneOrder: number;
  title: string;
  durationSec: number;
  dialogue: string;
  speaker: string;
  voiceId: string;
  characterAction: string;
  facialExpression: string;
  cameraMovement: string;
  backgroundEnv: string;
  visualEffects: string;
  soundEffects: string;
  bgMusicNote: string;
  fullPrompt: string;
  audioUrl?: string;
  audioStoragePath?: string;
  videoUrl?: string;
  videoStoragePath?: string;
  videoFileName?: string;
  videoSizeBytes?: number;
  videoDurationSec?: number;
  videoWidth?: number;
  videoHeight?: number;
  storageProvider?: 'firebase_storage' | 'browser_indexeddb';
  lipSyncStatus: 'pending_audio' | 'audio_ready' | 'needs_manual_review' | 'verified';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface YouTubeMetadataDoc {
  id: string;
  projectId: string;
  ownerId: string;
  title: string;
  description: string;
  tags: string[];
  chapters: string;
  thumbnailPrompt: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  thumbnailSizeBytes?: number;
  thumbnailApproved: boolean;
  publishWithoutThumbnail: boolean;
  updatedAt?: unknown;
}

export interface VideoProjectDoc {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  subcategory: string;
  topic: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  targetAudience: 'Fresher' | '1-3 Years' | '3-5 Years' | 'Experienced';
  questionCount: number;
  durationMinutes: number;
  teachingStyle: string;
  aiProvider: ProviderId;
  aiModel: string;
  voiceId: string;
  voiceName: string;
  currentStep: number;
  status: ProjectStatus;
  scriptApproved: boolean;
  scenesValidated: boolean;
  videoMerged: boolean;
  videoPreviewed: boolean;
  metadataGenerated: boolean;
  thumbnailApproved: boolean;
  finalApproved: boolean;
  mergedVideoUrl?: string;
  mergedStoragePath?: string;
  mergedSizeBytes?: number;
  mergedDurationSec?: number;
  thumbnailUrl?: string;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  publishStatus: 'none' | 'scheduled' | 'uploading' | 'published' | 'failed';
  scheduledAt?: string;
  publishedAt?: string;
  timezone?: string;
  visibility?: 'private' | 'unlisted' | 'public';
  madeForKids?: boolean;
  playlistId?: string;
  bgMusicEnabled?: boolean;
  bgMusicVolume?: number;
  bgMusicTrack?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduledJobDoc {
  id: string;
  ownerId: string;
  projectId: string;
  projectTitle: string;
  scheduledFor: string;
  timezone: string;
  visibility: 'private' | 'unlisted' | 'public';
  madeForKids: boolean;
  playlistId?: string;
  status: 'scheduled' | 'paused' | 'uploading' | 'published' | 'failed' | 'cancelled';
  retryCount: number;
  lastError?: string;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  youtubePublishAtSynced?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogDoc {
  id: string;
  ownerId: string;
  projectId: string;
  action: string;
  step: number;
  details?: string;
  createdAt?: unknown;
}

export interface AgentRunDoc {
  id: string;
  ownerId: string;
  projectId?: string;
  skillId: string;
  title: string;
  outputSummary: string;
  payload?: string;
  createdAt?: unknown;
}

export interface ProviderUsageDoc {
  id: string;
  ownerId: string;
  provider: string;
  model: string;
  operation: string;
  estimatedCostUsd: number;
  freeTier: boolean;
  tokensUsed: number;
  status: 'success' | 'error' | 'blocked_paid';
  createdAt?: unknown;
}

export interface CustomTopicDoc {
  id: string;
  ownerId: string;
  category: string;
  subcategory: string;
  topic: string;
  createdAt?: unknown;
}

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  youtubeChannelHandle?: string;
  youtubeChannelId?: string;
  youtubeChannelTitle?: string;
  youtubeVerified?: boolean;
  defaultProvider?: ProviderId;
  defaultVoiceId?: string;
  timezone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryCatalogItem {
  category: string;
  subcategories: string[];
}

export const DEFAULT_CATEGORY_CATALOG: CategoryCatalogItem[] = [
  {
    category: 'C# Programming',
    subcategories: [
      'C# Fundamentals',
      'OOP Concepts',
      'Collections',
      'Exception Handling',
      'Delegates and Events',
      'LINQ',
      'Async/Await',
      'Advanced C#',
    ],
  },
  {
    category: 'Object-Oriented Programming',
    subcategories: [
      'Encapsulation',
      'Inheritance',
      'Polymorphism',
      'Abstraction',
      'Interface vs Abstract Class',
      'SOLID Principles',
      'Real-world OOP examples',
    ],
  },
  {
    category: '.NET Development',
    subcategories: [
      '.NET Fundamentals',
      'ASP.NET Core',
      'Web API',
      'Dependency Injection',
      'Middleware',
      'Entity Framework Core',
      'Authentication and JWT',
      'Clean Architecture',
      'Microservices',
    ],
  },
  {
    category: 'SQL',
    subcategories: [
      'SQL Fundamentals',
      'Joins',
      'Subqueries',
      'Stored Procedures',
      'Indexing',
      'Transactions',
      'Window Functions',
      'Query Optimization',
    ],
  },
  {
    category: 'System Design',
    subcategories: [
      'System Design Fundamentals',
      'Low-Level Design',
      'High-Level Design',
      'Database Design',
      'Caching',
      'Load Balancing',
      'Message Queues',
      'Scalability',
      'Real-world system design problems',
    ],
  },
  {
    category: 'Microsoft Azure',
    subcategories: [
      'Azure Fundamentals',
      'App Services',
      'Azure Functions',
      'Azure SQL',
      'Blob Storage',
      'Service Bus',
      'API Management',
      'CI/CD',
      'Azure Architecture',
    ],
  },
];

export const APPROVAL_WORKFLOW_STEPS = [
  { step: 1, label: 'Script Generated' },
  { step: 2, label: 'Script Reviewed' },
  { step: 3, label: 'Script Approved' },
  { step: 4, label: 'Scene Prompts Generated' },
  { step: 5, label: 'Scene Videos Uploaded' },
  { step: 6, label: 'All Scenes Validated' },
  { step: 7, label: 'Videos Merged' },
  { step: 8, label: 'Full Video Previewed' },
  { step: 9, label: 'Metadata Generated' },
  { step: 10, label: 'Thumbnail Approved' },
  { step: 11, label: 'Final Approval' },
  { step: 12, label: 'Upload or Schedule' },
] as const;

export const ZORO_REFERENCE_SHEET_PATH = '/assets/aistudio/ZORO_Character_Turnaround_Sheet_e2be490e.png';
