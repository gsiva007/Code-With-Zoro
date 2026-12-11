import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import os from 'node:os';
import path from 'node:path';
import fsp from 'node:fs/promises';
import { createServer as createViteServer } from 'vite';
import { requireAuth } from './server/authMiddleware.ts';
import {
  getProvidersStatus,
  generateTamilScript,
  regenerateSingleQuestion,
  generateZoroScenes,
  generateYouTubeMetadata,
  type ProviderId,
} from './server/aiProviders.ts';
import { VOICE_PRESETS, synthesizeTamilSpeech } from './server/ttsService.ts';
import { BG_MUSIC_PRESETS } from './server/videoService.ts';
import { YOUTUBE_AGENT_SKILLS, executeYouTubeSkill } from './server/skillsService.ts';
import {
  listUserPlaylists,
  uploadVideoToYouTube,
  verifyYouTubeChannel,
} from './server/youtubeService.ts';

const PORT = 3000;
const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Transient staging directory in OS temp only during active YouTube publish requests
const tempYouTubeDir = path.join(os.tmpdir(), 'zoro-youtube-relay');

const uploadPublishAssets = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fsp
        .mkdir(tempYouTubeDir, { recursive: true })
        .then(() => cb(null, tempYouTubeDir))
        .catch((err) => cb(err as Error, tempYouTubeDir));
    },
    filename: (_req, file, cb) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, '_');
      cb(null, `${Date.now()}_${safeName}`);
    },
  }),
  limits: { fileSize: 500 * 1024 * 1024 },
});

// Health & architecture check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'zoro-ai-tech-mentor-studio',
    database: 'firebase-firestore',
    auth: 'firebase-auth',
    videoProcessing: 'browser-ffmpeg-wasm',
  });
});

// Cloud AI Providers Status
app.get('/api/providers', requireAuth, async (_req, res) => {
  try {
    const providers = await getProvidersStatus();
    res.json({ providers });
  } catch (err) {
    res
      .status(500)
      .json({ error: err instanceof Error ? err.message : 'Failed to inspect AI providers' });
  }
});

// Tamil Script Generation (Gemini primary, OpenAI & Claude optional)
app.post('/api/ai/generate-script', requireAuth, async (req, res) => {
  try {
    const body = req.body as {
      provider: ProviderId;
      model?: string;
      allowPaid?: boolean;
      category: string;
      subcategory: string;
      topic: string;
      difficulty: string;
      targetAudience: string;
      questionCount: number;
      durationMinutes: number;
      teachingStyle: string;
    };
    const result = await generateTamilScript({
      ...body,
      questionCount: Math.min(10, Math.max(1, Number(body.questionCount || 3))),
      durationMinutes: Math.min(60, Math.max(3, Number(body.durationMinutes || 10))),
    });
    res.json(result);
  } catch (err) {
    console.error('Script generation error:', err);
    res.status(400).json({ error: err instanceof Error ? err.message : 'Script generation failed' });
  }
});

// Single Question Regeneration
app.post('/api/ai/regenerate-question', requireAuth, async (req, res) => {
  try {
    const result = await regenerateSingleQuestion(req.body);
    res.json(result);
  } catch (err) {
    res
      .status(400)
      .json({ error: err instanceof Error ? err.message : 'Question regeneration failed' });
  }
});

// ZORO Scene Prompt Generation
app.post('/api/ai/generate-scenes', requireAuth, async (req, res) => {
  try {
    const result = await generateZoroScenes(req.body);
    res.json(result);
  } catch (err) {
    console.error('Scene generation error:', err);
    res.status(400).json({ error: err instanceof Error ? err.message : 'Scene generation failed' });
  }
});

// YouTube Metadata & Thumbnail Prompt Generation
app.post('/api/ai/generate-metadata', requireAuth, async (req, res) => {
  try {
    const result = await generateYouTubeMetadata(req.body);
    res.json(result);
  } catch (err) {
    res
      .status(400)
      .json({ error: err instanceof Error ? err.message : 'Metadata generation failed' });
  }
});

// Cloud Voice Presets & Tamil TTS Synthesis (returns base64 WAV to browser)
app.get('/api/voices', requireAuth, (_req, res) => {
  res.json({ voices: VOICE_PRESETS, bgMusicTracks: BG_MUSIC_PRESETS });
});

app.post('/api/tts/synthesize', requireAuth, async (req, res) => {
  try {
    const { text, voiceId } = req.body as {
      text: string;
      voiceId: string;
    };
    if (!text?.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }
    const result = await synthesizeTamilSpeech({
      text: text.slice(0, 3000),
      voiceId,
    });
    res.json(result);
  } catch (err) {
    console.error('TTS error:', err);
    res.status(400).json({ error: err instanceof Error ? err.message : 'TTS generation failed' });
  }
});

// YouTube Data API v3 Endpoints
app.get('/api/youtube/channel', requireAuth, async (req, res) => {
  try {
    const ytToken = req.header('X-YouTube-Access-Token');
    if (!ytToken) {
      res.status(400).json({ error: 'Missing YouTube OAuth access token.' });
      return;
    }
    const info = await verifyYouTubeChannel(ytToken);
    const playlists = await listUserPlaylists(ytToken);
    res.json({ ...info, playlists });
  } catch (err) {
    res
      .status(400)
      .json({ error: err instanceof Error ? err.message : 'YouTube verification failed' });
  }
});

app.post(
  '/api/youtube/publish',
  requireAuth,
  uploadPublishAssets.fields([
    { name: 'video', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  async (req, res) => {
    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const videoFile = files.video?.[0];
    const thumbFile = files.thumbnail?.[0];
    try {
      const ytToken = req.header('X-YouTube-Access-Token');
      if (!ytToken) {
        res.status(400).json({ error: 'YouTube upload authorization token is required.' });
        return;
      }

      const payload =
        typeof req.body?.payload === 'string'
          ? (JSON.parse(req.body.payload) as Record<string, unknown>)
          : (req.body as Record<string, unknown>);

      const videoBuffer = videoFile ? await fsp.readFile(videoFile.path) : undefined;
      const thumbnailBuffer = thumbFile ? await fsp.readFile(thumbFile.path) : undefined;

      const result = await uploadVideoToYouTube({
        accessToken: ytToken,
        idempotencyKey: String(payload.idempotencyKey || Date.now()),
        videoBuffer,
        videoUrl: typeof payload.videoUrl === 'string' ? payload.videoUrl : undefined,
        thumbnailBuffer,
        thumbnailMimeType: thumbFile?.mimetype,
        thumbnailUrl: typeof payload.thumbnailUrl === 'string' ? payload.thumbnailUrl : undefined,
        title: String(payload.title || 'ZORO Tutorial'),
        description: String(payload.description || ''),
        tags: Array.isArray(payload.tags) ? payload.tags.map(String) : [],
        visibility: (payload.visibility as 'private' | 'unlisted' | 'public') || 'private',
        madeForKids: Boolean(payload.madeForKids),
        publishAt: typeof payload.publishAt === 'string' ? payload.publishAt : undefined,
        playlistId: typeof payload.playlistId === 'string' ? payload.playlistId : undefined,
      });
      res.json(result);
    } catch (err) {
      console.error('YouTube publish error:', err);
      res.status(400).json({ error: err instanceof Error ? err.message : 'YouTube upload failed' });
    } finally {
      if (videoFile?.path) {
        await fsp.unlink(videoFile.path).catch(() => undefined);
      }
      if (thumbFile?.path) {
        await fsp.unlink(thumbFile.path).catch(() => undefined);
      }
    }
  },
);

// Eleven YouTube Agent Skills
app.get('/api/skills', requireAuth, (_req, res) => {
  res.json({
    repository: 'https://github.com/Jakeschincariol/youtube-agent-skill',
    license: 'MIT',
    skills: YOUTUBE_AGENT_SKILLS,
  });
});

app.post('/api/skills/:skillId/run', requireAuth, async (req, res) => {
  try {
    const result = await executeYouTubeSkill({
      skillId: String(req.params.skillId),
      input: String(req.body?.input || ''),
      projectContext: req.body?.projectContext,
    });
    res.json(result);
  } catch (err) {
    console.error('Skill execution error:', err);
    res
      .status(400)
      .json({ error: err instanceof Error ? err.message : 'Skill execution failed' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZORO AI Tech Mentor Studio running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
