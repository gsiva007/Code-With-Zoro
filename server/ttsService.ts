import { GoogleGenAI } from '@google/genai';

export interface VoicePreset {
  id: string;
  role: 'mentor' | 'young_male';
  name: string;
  description: string;
  styleInstruction: string;
  prebuiltVoice: 'Charon' | 'Fenrir' | 'Puck' | 'Kore' | 'Zephyr';
  provider: string;
  model: string;
  license: string;
  commercialUse: string;
  attribution: string;
  hosting: string;
  pricingSummary: string;
  freeTierLimit: string;
  billingRequirement: string;
  sampleTamilText: string;
  lipSyncLimitation: string;
}

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'zoro_mentor',
    role: 'mentor',
    name: 'ZORO — Main Tech Mentor (Mature Tamil Male)',
    description: 'Mature, charming, confident medium-deep Tamil male mentor voice with clear English tech pronunciation.',
    styleInstruction:
      'Mature, charming, confident South Indian Tamil software tech mentor, medium-deep warm pitch, conversational Tanglish rhythm, crisp English technical terminology.',
    prebuiltVoice: 'Charon',
    provider: 'Google Gemini Cloud Speech API',
    model: 'gemini-3.8-flash-lite-tts',
    license: 'Google Gemini API Terms of Service',
    commercialUse: 'Permitted under Gemini API Terms for generated audio assets.',
    attribution: 'No attribution required.',
    hosting: 'Cloud-hosted via @google/genai v1beta API; WAV saved in browser IndexedDB or optional Firebase Storage.',
    pricingSummary: 'Free tier eligible ($0); pay-as-you-go audio token billing only if Cloud Billing is enabled.',
    freeTierLimit: 'Subject to Google AI Studio TTS free-tier RPM/RPD limits. Never auto-upgrades silently.',
    billingRequirement: 'No credit card required on Google AI Studio free tier.',
    sampleTamilText:
      'வணக்கம் நண்பர்களே! நான் உங்கள் ZORO. இன்னைக்கு C# Encapsulation அப்படின்னா என்ன, interview-ல இதை எப்படி confident-ஆ explain பண்ணலாம்னு பார்க்கலாம்.',
    lipSyncLimitation:
      'Cloud Gemini TTS generates high-accuracy WAV audio first. External video generators must consume this exact WAV file for lip-sync; review lip alignment before final merge.',
  },
  {
    id: 'young_energetic',
    role: 'young_male',
    name: 'Arjun — Young Energetic Tamil Male',
    description: 'Upbeat, fast-paced young developer voice ideal for hooks, coding reels, and exciting intros.',
    styleInstruction:
      'Young energetic Tamil male developer in his early 20s, bright enthusiastic tone, brisk conversational pacing, clear English tech words.',
    prebuiltVoice: 'Puck',
    provider: 'Google Gemini Cloud Speech API',
    model: 'gemini-3.8-flash-lite-tts',
    license: 'Google Gemini API Terms of Service',
    commercialUse: 'Permitted under Gemini API Terms.',
    attribution: 'None required.',
    hosting: 'Cloud-hosted via @google/genai v1beta API; WAV saved in browser IndexedDB or optional Firebase Storage.',
    pricingSummary: 'Free tier eligible ($0) on Google AI Studio.',
    freeTierLimit: 'Subject to Google AI Studio free-tier RPM/RPD limits.',
    billingRequirement: 'No credit card required on free tier.',
    sampleTamilText:
      'ஹாய் friends! Code write பண்ணும்போது data safe-ஆ இருக்கணுமா? அப்போ Encapsulation கண்டிப்பா தெரிஞ்சிருக்கணும்!',
    lipSyncLimitation:
      'Audio-first workflow: supply generated WAV to your external video tool and verify mouth sync.',
  },
  {
    id: 'young_friendly',
    role: 'young_male',
    name: 'Karthik — Young Friendly Conversational Male',
    description: 'Warm, approachable peer-to-peer tone like a helpful senior developer at a tea kadai chat.',
    styleInstruction:
      'Young friendly conversational Tamil male, relaxed natural pacing, approachable mentor-friend cadence, smooth Tanglish transitions.',
    prebuiltVoice: 'Fenrir',
    provider: 'Google Gemini Cloud Speech API',
    model: 'gemini-3.8-flash-lite-tts',
    license: 'Google Gemini API Terms of Service',
    commercialUse: 'Permitted under Gemini API Terms.',
    attribution: 'None required.',
    hosting: 'Cloud-hosted via @google/genai v1beta API; WAV saved in browser IndexedDB or optional Firebase Storage.',
    pricingSummary: 'Free tier eligible ($0) on Google AI Studio.',
    freeTierLimit: 'Subject to Google AI Studio free-tier RPM/RPD limits.',
    billingRequirement: 'No credit card required on free tier.',
    sampleTamilText:
      'சிம்பிளா சொல்லணும்னா, நம்ம ATM machine-ல pin number-ஐ hide பண்ணி balance மட்டும் காட்டுற மாதிரிதான் private fields work ஆகுது.',
    lipSyncLimitation:
      'Audio-first workflow: use generated WAV as audio reference in external animation tool.',
  },
  {
    id: 'young_comedic',
    role: 'young_male',
    name: 'Vignesh — Young Playful / Comedic Male',
    description: 'Lighthearted, witty timing tailored for Tamil cinema analogies and relatable developer memes.',
    styleInstruction:
      'Young playful comedic Tamil male, expressive humorous timing for Tamil cinema analogies without exaggeration, clear pronunciation.',
    prebuiltVoice: 'Puck',
    provider: 'Google Gemini Cloud Speech API',
    model: 'gemini-3.8-flash-lite-tts',
    license: 'Google Gemini API Terms of Service',
    commercialUse: 'Permitted under Gemini API Terms.',
    attribution: 'None required.',
    hosting: 'Cloud-hosted via @google/genai v1beta API; WAV saved in browser IndexedDB or optional Firebase Storage.',
    pricingSummary: 'Free tier eligible ($0) on Google AI Studio.',
    freeTierLimit: 'Subject to Google AI Studio free-tier RPM/RPD limits.',
    billingRequirement: 'No credit card required on free tier.',
    sampleTamilText:
      'படத்துல வர்ற மாதிரி password இல்லாம யாரும் vault-குள்ள போக முடியாது பாஸ்! அதுதான் real Encapsulation.',
    lipSyncLimitation:
      'Manual lip-sync review recommended for fast comedic pauses.',
  },
  {
    id: 'young_educational',
    role: 'young_male',
    name: 'Praveen — Young Clear Educational Male',
    description: 'Measured, crisp articulation built for walking line-by-line through C# and SQL syntax.',
    styleInstruction:
      'Young clear educational Tamil male instructor, steady deliberate pacing with natural pauses before code terms, crisp articulation.',
    prebuiltVoice: 'Charon',
    provider: 'Google Gemini Cloud Speech API',
    model: 'gemini-3.8-flash-lite-tts',
    license: 'Google Gemini API Terms of Service',
    commercialUse: 'Permitted under Gemini API Terms.',
    attribution: 'None required.',
    hosting: 'Cloud-hosted via @google/genai v1beta API; WAV saved in browser IndexedDB or optional Firebase Storage.',
    pricingSummary: 'Free tier eligible ($0) on Google AI Studio.',
    freeTierLimit: 'Subject to Google AI Studio free-tier RPM/RPD limits.',
    billingRequirement: 'No credit card required on free tier.',
    sampleTamilText:
      'இங்க private decimal balance அப்படிங்கிற field-ஐ public property வழியா validate பண்ணி update பண்ணுறோம்.',
    lipSyncLimitation:
      'Steady pacing improves external lip-sync accuracy; verify audio/video timing in Video Editor.',
  },
  {
    id: 'young_expressive',
    role: 'young_male',
    name: 'Sanjay — Young Expressive Tamil Male',
    description: 'Dynamic vocal range suited for interview storytelling, System Design problems, and recaps.',
    styleInstruction:
      'Young expressive Tamil male storyteller, dynamic intonation shifts for questions vs takeaways, confident closing energy.',
    prebuiltVoice: 'Zephyr',
    provider: 'Google Gemini Cloud Speech API',
    model: 'gemini-3.8-flash-lite-tts',
    license: 'Google Gemini API Terms of Service',
    commercialUse: 'Permitted under Gemini API Terms.',
    attribution: 'None required.',
    hosting: 'Cloud-hosted via @google/genai v1beta API; WAV saved in browser IndexedDB or optional Firebase Storage.',
    pricingSummary: 'Free tier eligible ($0) on Google AI Studio.',
    freeTierLimit: 'Subject to Google AI Studio free-tier RPM/RPD limits.',
    billingRequirement: 'No credit card required on free tier.',
    sampleTamilText:
      'Interview-ல இந்த question கேட்டா, definition மட்டும் சொல்லாம real-time banking example சேர்த்து சொல்லுங்க, instant impression கிடைக்கும்!',
    lipSyncLimitation:
      'Audio-first workflow: attach generated WAV to external video tool and mark Verified after visual check.',
  },
];

// Dedicated cloud v1beta TTS client
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export async function synthesizeTamilSpeech(opts: {
  text: string;
  voiceId: string;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  voice: VoicePreset;
}> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is required on the server to synthesize cloud Tamil speech.');
  }

  const voice = VOICE_PRESETS.find((v) => v.id === opts.voiceId) || VOICE_PRESETS[0];
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: opts.text,
            speechMetadata: {
              style: voice.styleInstruction,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice.prebuiltVoice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Cloud speech synthesis returned empty audio payload.');
  }

  const wavBuffer = Buffer.from(base64Audio, 'base64');
  // 24kHz mono 16-bit PCM = 48000 bytes/sec after 44-byte RIFF header
  const pcmBytes = Math.max(0, wavBuffer.length - 44);
  const durationSec = Number((pcmBytes / 48000).toFixed(2)) || 4;

  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
    durationSec,
    voice,
  };
}
