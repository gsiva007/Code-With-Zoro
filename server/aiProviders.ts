import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import fs from 'node:fs/promises';
import path from 'node:path';

export type ProviderId = 'gemini' | 'openai' | 'claude';

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  role: 'primary' | 'optional';
  model: string;
  availableModels: string[];
  configured: boolean;
  freeTier: boolean;
  cloudHosted: true;
  pricingSummary: string;
  freeTierLimit: string;
  billingRequirement: string;
  costWarning: string;
  usageLimitSummary: string;
  commercialUseNote: string;
  fallbackBehavior: string;
  statusText: string;
}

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

export interface GeneratedScriptResult {
  hook: string;
  questions: ScriptQuestion[];
  outro: string;
  fullText: string;
  providerUsed: string;
  modelUsed: string;
  tokensUsed: number;
  freeTier: boolean;
}

export interface ScenePromptItem {
  sceneOrder: number;
  title: string;
  durationSec: number;
  dialogue: string;
  speaker: string;
  characterAction: string;
  facialExpression: string;
  cameraMovement: string;
  backgroundEnv: string;
  visualEffects: string;
  soundEffects: string;
  bgMusicNote: string;
  fullPrompt: string;
}

export const ZORO_CHARACTER_IDENTITY_LOCK = `MANDATORY CHARACTER REFERENCE: Use uploaded "ZORO Character Turnaround Sheet" (/assets/aistudio/ZORO_Character_Turnaround_Sheet_e2be490e.png) as exact visual identity lock (Front, Side, Back, and 5 facial/hair/earphone close-ups).
IDENTITY LOCK RULES (DO NOT ALTER):
- Face & Skin: Young South Asian/Tamil male, warm medium skin tone, expressive dark eyebrows, well-groomed short beard and moustache.
- Hair: Voluminous dark brown/black curly hair falling naturally over the forehead.
- Outfit: Red-and-black buffalo/tartan plaid button-down long-sleeve shirt with sleeves rolled to mid-forearm and open collar showing a small silver cross pendant on a thin chain; loose black multi-pocket cargo pants; clean white low-top sneakers with dark side swoosh accent.
- Accessories: White wired earphones in both ears with white cord draped over shirt collar; black wristwatch on left wrist; thin silver bracelet on right wrist; black crossbody messenger bag worn diagonally from left shoulder to right hip.
- Visual Style: Crisp anime-inspired cel-shaded 2D illustration matching the exact linework and proportions of the turnaround sheet.`;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export function getGeminiClient(): GoogleGenAI {
  return ai;
}

export async function getProvidersStatus(): Promise<ProviderStatus[]> {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  return [
    {
      id: 'gemini',
      name: 'Google Gemini API (Primary Cloud)',
      role: 'primary',
      model: 'gemini-4-hydrogen',
      availableModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
      configured: hasGemini,
      freeTier: true,
      cloudHosted: true,
      pricingSummary: 'Free tier: $0/1M tokens. Pay-as-you-go applies only if Cloud Billing is enabled on your key.',
      freeTierLimit: 'Subject to Google AI Studio free-tier RPM/TPM/RPD quotas (returns 429 on quota exhaustion).',
      billingRequirement: 'No credit card required for Google AI Studio free tier. Never auto-upgrades silently.',
      costWarning:
        'Primary cloud AI provider. Free tier is active on gemini-4-hydrogen; paid billing never triggers unless you enable billing on your API project.',
      usageLimitSummary:
        'Stops cleanly with a clear quota message if free-tier RPM/RPD limit is reached.',
      commercialUseNote: 'Permitted under Gemini API Terms of Service.',
      fallbackBehavior:
        'Optional manual fallback to gemini-3.5-flash-lite or explicitly authorized OpenAI/Anthropic cloud APIs.',
      statusText: hasGemini ? 'Connected (Cloud Free-Tier Primary)' : 'Server GEMINI_API_KEY not set',
    },
    {
      id: 'openai',
      name: 'OpenAI API (Optional Cloud)',
      role: 'optional',
      model: 'gpt-4o-mini',
      availableModels: ['gpt-4o-mini', 'gpt-4.1-mini'],
      configured: hasOpenAI,
      freeTier: false,
      cloudHosted: true,
      pricingSummary: 'gpt-4o-mini: ~$0.15/1M input & ~$0.60/1M output · gpt-4.1-mini: ~$0.40/1M input & ~$1.60/1M output.',
      freeTierLimit: 'No permanent free API tier. Consumer ChatGPT Plus/Pro web plans do NOT include API usage.',
      billingRequirement: 'Requires prepaid OpenAI Platform billing credits + server OPENAI_API_KEY + explicit UI confirmation.',
      costWarning:
        'PAID CLOUD API: Per-token charges apply immediately. Blocked unless you explicitly check the billing authorization box.',
      usageLimitSummary: 'Bound by your OpenAI Platform organization tier & prepaid credit balance.',
      commercialUseNote: 'Commercial use permitted under OpenAI Business/API terms.',
      fallbackBehavior: 'Disabled by default; never called automatically.',
      statusText: hasOpenAI ? 'Server key ready (Paid Cloud API)' : 'Not configured (Optional Paid Cloud API)',
    },
    {
      id: 'claude',
      name: 'Anthropic Claude API (Optional Cloud)',
      role: 'optional',
      model: 'claude-3-5-haiku-latest',
      availableModels: ['claude-3-5-haiku-latest', 'claude-3-7-sonnet-latest'],
      configured: hasClaude,
      freeTier: false,
      cloudHosted: true,
      pricingSummary: 'Haiku 3.5: ~$0.80/1M input & ~$4.00/1M output · Sonnet 3.7: ~$3.00/1M input & ~$15.00/1M output.',
      freeTierLimit: 'No permanent free API tier. Consumer Claude Pro web plans do NOT include Anthropic API credits.',
      billingRequirement: 'Requires prepaid Anthropic Console credits + server ANTHROPIC_API_KEY + explicit UI confirmation.',
      costWarning:
        'PAID CLOUD API: Per-token charges apply immediately. Blocked unless you explicitly check the billing authorization box.',
      usageLimitSummary: 'Bound by your Anthropic Console credit balance & rate tier.',
      commercialUseNote: 'Commercial use permitted under Anthropic Commercial Terms.',
      fallbackBehavior: 'Disabled by default; never called automatically.',
      statusText: hasClaude ? 'Server key ready (Paid Cloud API)' : 'Not configured (Optional Paid Cloud API)',
    },
  ];
}

async function callSelectedProviderJson<T>(opts: {
  provider: ProviderId;
  model?: string;
  allowPaid?: boolean;
  systemInstruction: string;
  prompt: string;
  responseSchema?: Record<string, unknown>;
}): Promise<{ data: T; modelUsed: string; tokensUsed: number; freeTier: boolean }> {
  const { provider, model, allowPaid, systemInstruction, prompt, responseSchema } = opts;

  if (provider === 'openai') {
    if (!allowPaid) {
      throw new Error(
        'OpenAI API requires paid billing. Explicit paid-usage confirmation is required before calling OpenAI.',
      );
    }
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured in cloud server environment variables.');
    }
    const chosenModel = model || 'gpt-4o-mini';
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: chosenModel,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `${systemInstruction}\nReturn strictly valid JSON.` },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`OpenAI Cloud API error (${resp.status}): ${errText}`);
    }
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const content = json.choices?.[0]?.message?.content || '{}';
    return {
      data: JSON.parse(content) as T,
      modelUsed: chosenModel,
      tokensUsed: json.usage?.total_tokens || 0,
      freeTier: false,
    };
  }

  if (provider === 'claude') {
    if (!allowPaid) {
      throw new Error(
        'Anthropic Claude API requires paid billing. Explicit paid-usage confirmation is required before calling Claude.',
      );
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not configured in cloud server environment variables.');
    }
    const chosenModel = model || 'claude-3-5-haiku-latest';
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: chosenModel,
        max_tokens: 4096,
        system: `${systemInstruction}\nReturn ONLY valid raw JSON without markdown fences.`,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Anthropic Cloud API error (${resp.status}): ${errText}`);
    }
    const json = (await resp.json()) as {
      content?: Array<{ text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const raw = (json.content?.[0]?.text || '{}').replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    return {
      data: JSON.parse(raw) as T,
      modelUsed: chosenModel,
      tokensUsed: (json.usage?.input_tokens || 0) + (json.usage?.output_tokens || 0),
      freeTier: false,
    };
  }

  // Primary Cloud Provider: Google Gemini API
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in cloud server environment Secrets.');
  }
  const chosenModel = model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
  const response = await ai.models.generateContent({
    model: chosenModel,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      ...(responseSchema ? { responseSchema } : {}),
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  const text = (response.text ?? '{}').trim();
  const parsed = JSON.parse(text) as T;
  const tokensUsed =
    (response.usageMetadata?.totalTokenCount as number | undefined) ||
    Math.ceil((prompt.length + text.length) / 4);
  return { data: parsed, modelUsed: chosenModel, tokensUsed, freeTier: true };
}

export async function generateTamilScript(params: {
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
}): Promise<GeneratedScriptResult> {
  const systemInstruction = `You are ZORO, a friendly, experienced Tamil software engineer & tech mentor on YouTube (@codewithzoro786).
Teach software engineering and interview preparation in natural conversational Tamil mixed with English technical terms (Tanglish / Tamil script + English technical terms).
Example tone: "Encapsulation அப்படின்னா நம்ம data-வை direct-ஆ access பண்ண முடியாத மாதிரி protect பண்ணுற ஒரு concept."
Rules:
- Avoid robotic formal Tamil translations. Keep sentences short, engaging, with natural speaking pauses (...).
- NEVER invent fake interview statistics (e.g. do not say "87% of Google interviews ask this").
- Ground answers in official Microsoft .NET / C# / ANSI SQL / Azure / System Design docs.
- Clearly tag Beginner vs Intermediate vs Advanced questions.
- Every question MUST include all 10 required sections: interviewQuestion, directAnswer, whatIsIt, whyDoWeUseIt, howDoesItWork, realLifeExample, tamilCinemaMeme (natural, harmless humour—do not force if unnatural, keep tasteful), practicalCode (valid C#/SQL/code), codeExplanationTamil, interviewTip, quickRecap.
- Start the script with a strong problem-first attention-grabbing hook and end with a memorable recap + viewer comment question.`;

  const prompt = `Generate a complete Tamil educational YouTube video script for:
- Category: ${params.category}
- Subcategory: ${params.subcategory}
- Specific Topic: ${params.topic}
- Difficulty: ${params.difficulty}
- Target Audience: ${params.targetAudience}
- Number of Interview Questions: ${params.questionCount}
- Target Video Duration: ${params.durationMinutes} minutes
- Teaching Style: ${params.teachingStyle}

Return JSON with: hook, questions (exactly ${params.questionCount} items), outro.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      hook: { type: Type.STRING, description: 'Strong attention-grabbing Tamil opening hook introducing the real problem.' },
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            index: { type: Type.INTEGER },
            levelTag: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
            interviewQuestion: { type: Type.STRING },
            directAnswer: { type: Type.STRING },
            whatIsIt: { type: Type.STRING },
            whyDoWeUseIt: { type: Type.STRING },
            howDoesItWork: { type: Type.STRING },
            realLifeExample: { type: Type.STRING },
            tamilCinemaMeme: { type: Type.STRING },
            practicalCode: { type: Type.STRING },
            codeExplanationTamil: { type: Type.STRING },
            interviewTip: { type: Type.STRING },
            quickRecap: { type: Type.STRING },
          },
          required: [
            'index',
            'levelTag',
            'interviewQuestion',
            'directAnswer',
            'whatIsIt',
            'whyDoWeUseIt',
            'howDoesItWork',
            'realLifeExample',
            'tamilCinemaMeme',
            'practicalCode',
            'codeExplanationTamil',
            'interviewTip',
            'quickRecap',
          ],
        },
      },
      outro: { type: Type.STRING, description: 'Closing recap and viewer comment question in conversational Tamil.' },
    },
    required: ['hook', 'questions', 'outro'],
  };

  const result = await callSelectedProviderJson<{
    hook: string;
    questions: ScriptQuestion[];
    outro: string;
  }>({
    provider: params.provider,
    model: params.model,
    allowPaid: params.allowPaid,
    systemInstruction,
    prompt,
    responseSchema,
  });

  const formattedQuestions = (result.data.questions || []).map((q, idx) => ({
    ...q,
    index: idx + 1,
  }));

  const fullText = [
    `[HOOK]\n${result.data.hook}`,
    ...formattedQuestions.map(
      (q) =>
        `\n[Q${q.index} - ${q.levelTag}] ${q.interviewQuestion}\nDirect Answer: ${q.directAnswer}\nWhat is it: ${q.whatIsIt}\nWhy: ${q.whyDoWeUseIt}\nHow: ${q.howDoesItWork}\nReal-life Example: ${q.realLifeExample}\nCinema/Meme Note: ${q.tamilCinemaMeme}\nCode:\n${q.practicalCode}\nCode Explanation: ${q.codeExplanationTamil}\nInterview Tip: ${q.interviewTip}\nRecap: ${q.quickRecap}`,
    ),
    `\n[OUTRO]\n${result.data.outro}`,
  ].join('\n');

  return {
    hook: result.data.hook,
    questions: formattedQuestions,
    outro: result.data.outro,
    fullText,
    providerUsed: params.provider,
    modelUsed: result.modelUsed,
    tokensUsed: result.tokensUsed,
    freeTier: result.freeTier,
  };
}

export async function regenerateSingleQuestion(params: {
  provider: ProviderId;
  model?: string;
  allowPaid?: boolean;
  topic: string;
  difficulty: string;
  targetAudience: string;
  questionIndex: number;
  existingQuestion: ScriptQuestion;
  instruction?: string;
}): Promise<{ question: ScriptQuestion; modelUsed: string; tokensUsed: number; freeTier: boolean }> {
  const systemInstruction = `You are ZORO, Tamil tech mentor on @codewithzoro786. Regenerate a single interview question section in natural conversational Tamil + English tech terms without touching other sections.`;
  const prompt = `Topic: ${params.topic} (${params.difficulty}, ${params.targetAudience})
Regenerate Question #${params.questionIndex}: "${params.existingQuestion.interviewQuestion}".
User instruction: ${params.instruction || 'Make the Tamil explanation sharper, clearer, and include a crisp practical code snippet.'}`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      index: { type: Type.INTEGER },
      levelTag: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
      interviewQuestion: { type: Type.STRING },
      directAnswer: { type: Type.STRING },
      whatIsIt: { type: Type.STRING },
      whyDoWeUseIt: { type: Type.STRING },
      howDoesItWork: { type: Type.STRING },
      realLifeExample: { type: Type.STRING },
      tamilCinemaMeme: { type: Type.STRING },
      practicalCode: { type: Type.STRING },
      codeExplanationTamil: { type: Type.STRING },
      interviewTip: { type: Type.STRING },
      quickRecap: { type: Type.STRING },
    },
    required: [
      'index',
      'levelTag',
      'interviewQuestion',
      'directAnswer',
      'whatIsIt',
      'whyDoWeUseIt',
      'howDoesItWork',
      'realLifeExample',
      'tamilCinemaMeme',
      'practicalCode',
      'codeExplanationTamil',
      'interviewTip',
      'quickRecap',
    ],
  };

  const result = await callSelectedProviderJson<ScriptQuestion>({
    provider: params.provider,
    model: params.model,
    allowPaid: params.allowPaid,
    systemInstruction,
    prompt,
    responseSchema,
  });

  return {
    question: { ...result.data, index: params.questionIndex },
    modelUsed: result.modelUsed,
    tokensUsed: result.tokensUsed,
    freeTier: result.freeTier,
  };
}

export async function generateZoroScenes(params: {
  provider: ProviderId;
  model?: string;
  allowPaid?: boolean;
  topic: string;
  category: string;
  subcategory: string;
  voiceId: string;
  voiceName: string;
  hook: string;
  outro: string;
  questions: ScriptQuestion[];
}): Promise<{ scenes: ScenePromptItem[]; modelUsed: string; tokensUsed: number; freeTier: boolean }> {
  let zoroSheetBase64: string | null = null;
  try {
    const sheetPath = path.resolve(process.cwd(), 'public/assets/aistudio/ZORO_Character_Turnaround_Sheet_e2be490e.png');
    const bytes = await fs.readFile(sheetPath);
    zoroSheetBase64 = bytes.toString('base64');
  } catch {
    zoroSheetBase64 = null;
  }

  const systemInstruction = `You are a lead animation director for ZORO AI Tech Mentor Studio.
Break the approved Tamil script into sequential, topic-relevant animated video scenes.
${ZORO_CHARACTER_IDENTITY_LOCK}

EVERY scene MUST enforce:
- Topic-specific educational environments & visual diagrams (e.g., for C# Encapsulation show a vault/lock diagram + private field vs public property C# code board; for Inheritance show Parent->Child UML diagram; NEVER random unrelated backgrounds).
- Voice preset locked to: ${params.voiceName} (Voice ID: ${params.voiceId}).
- Lip-sync requirement: Mouth movements must strictly synchronize with the generated Tamil WAV audio; silent pauses must have closed/neutral mouth.
- Aspect ratio: 16:9, 1080p (1920x1080), 30fps.`;

  const prompt = `Create scene-by-scene video prompts for "${params.topic}" (${params.category} > ${params.subcategory}).
Approved Hook: ${params.hook}
Approved Questions: ${JSON.stringify(params.questions.map((q) => ({
    index: q.index,
    interviewQuestion: q.interviewQuestion,
    whatIsIt: q.whatIsIt,
    howDoesItWork: q.howDoesItWork,
    realLifeExample: q.realLifeExample,
    tamilCinemaMeme: q.tamilCinemaMeme,
    practicalCode: q.practicalCode,
    codeExplanationTamil: q.codeExplanationTamil,
    interviewTip: q.interviewTip,
  })))}
Approved Outro: ${params.outro}

Generate 5 to 8 well-paced scenes covering Hook, Concept Explanation, Real-life/Meme Example, Code Demo, Interview Tip, and Closing Recap.
Each scene's "fullPrompt" MUST contain the explicit sections: Character Reference, Identity Lock, Scene Action, Dialogue, Voice, Lip-Sync, Background, Camera, Animation, Audio, Output.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      scenes: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            sceneOrder: { type: Type.INTEGER },
            title: { type: Type.STRING },
            durationSec: { type: Type.NUMBER },
            dialogue: { type: Type.STRING },
            speaker: { type: Type.STRING },
            characterAction: { type: Type.STRING },
            facialExpression: { type: Type.STRING },
            cameraMovement: { type: Type.STRING },
            backgroundEnv: { type: Type.STRING },
            visualEffects: { type: Type.STRING },
            soundEffects: { type: Type.STRING },
            bgMusicNote: { type: Type.STRING },
            fullPrompt: { type: Type.STRING },
          },
          required: [
            'sceneOrder',
            'title',
            'durationSec',
            'dialogue',
            'speaker',
            'characterAction',
            'facialExpression',
            'cameraMovement',
            'backgroundEnv',
            'visualEffects',
            'soundEffects',
            'bgMusicNote',
            'fullPrompt',
          ],
        },
      },
    },
    required: ['scenes'],
  };

  if (params.provider === 'gemini' && zoroSheetBase64 && process.env.GEMINI_API_KEY) {
    const chosenModel = params.model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
    const response = await ai.models.generateContent({
      model: chosenModel,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: zoroSheetBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = (response.text ?? '{"scenes":[]}').trim();
    const parsed = JSON.parse(text) as { scenes: ScenePromptItem[] };
    const scenes = (parsed.scenes || []).map((s, idx) => ({
      ...s,
      sceneOrder: idx + 1,
      fullPrompt: ensureZoroPromptTemplate(s, params.voiceId, params.voiceName),
    }));
    return {
      scenes,
      modelUsed: chosenModel,
      tokensUsed: (response.usageMetadata?.totalTokenCount as number | undefined) || Math.ceil(text.length / 4),
      freeTier: true,
    };
  }

  const result = await callSelectedProviderJson<{ scenes: ScenePromptItem[] }>({
    provider: params.provider,
    model: params.model,
    allowPaid: params.allowPaid,
    systemInstruction,
    prompt,
    responseSchema,
  });

  const scenes = (result.data.scenes || []).map((s, idx) => ({
    ...s,
    sceneOrder: idx + 1,
    fullPrompt: ensureZoroPromptTemplate(s, params.voiceId, params.voiceName),
  }));

  return {
    scenes,
    modelUsed: result.modelUsed,
    tokensUsed: result.tokensUsed,
    freeTier: result.freeTier,
  };
}

function ensureZoroPromptTemplate(scene: ScenePromptItem, voiceId: string, voiceName: string): string {
  if (scene.fullPrompt.includes('Character Reference:') && scene.fullPrompt.includes('Identity Lock:')) {
    return scene.fullPrompt;
  }
  return [
    `Character Reference: ZORO Character Turnaround Sheet (ZORO_Character_Turnaround_Sheet_e2be490e.png).`,
    `Identity Lock: Preserve ZORO's exact face, curly dark hair, short beard & moustache, red-and-black checked rolled-sleeve shirt, silver cross pendant, white wired earphones, black watch, black crossbody bag, black cargo pants, white sneakers, and anime-inspired proportions.`,
    `Scene Action: ${scene.characterAction}`,
    `Dialogue: "${scene.dialogue}"`,
    `Voice: ${voiceName} (Voice ID: ${voiceId})`,
    `Lip-Sync: Synchronize mouth movements precisely with the supplied Tamil WAV audio track; keep mouth closed during silent pauses.`,
    `Background: ${scene.backgroundEnv}`,
    `Camera: ${scene.cameraMovement}`,
    `Animation: ${scene.facialExpression}; ${scene.visualEffects}`,
    `Audio: Clear Tamil dialogue + ${scene.soundEffects} + low-volume royalty-free music (${scene.bgMusicNote}).`,
    `Output: 16:9 aspect ratio, 1920x1080 resolution, 30fps, duration ${scene.durationSec}s.`,
  ].join('\n');
}

export async function generateYouTubeMetadata(params: {
  provider: ProviderId;
  model?: string;
  allowPaid?: boolean;
  topic: string;
  category: string;
  subcategory: string;
  scriptSummary: string;
  scenes: Array<{ sceneOrder: number; title: string; durationSec: number }>;
  actualDurationSec: number;
}): Promise<{
  title: string;
  description: string;
  tags: string[];
  chapters: string;
  thumbnailPrompt: string;
  modelUsed: string;
  tokensUsed: number;
  freeTier: boolean;
}> {
  let offset = 0;
  const computedChapters = params.scenes.map((s, i) => {
    const startSec = i === 0 ? 0 : offset;
    const mins = Math.floor(startSec / 60);
    const secs = Math.floor(startSec % 60);
    const stamp = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    offset += Math.max(10, Math.round(s.durationSec || 15));
    return `${stamp} ${s.title}`;
  });
  if (computedChapters.length < 3) {
    computedChapters.push('00:30 Practical Example & Code', '01:00 Interview Tips & Recap');
  }

  const systemInstruction = `You are a Tamil YouTube SEO & packaging specialist for @codewithzoro786.
Generate high-CTR, honest, keyword-clean YouTube metadata and a ZORO identity-locked thumbnail prompt.
${ZORO_CHARACTER_IDENTITY_LOCK}`;

  const prompt = `Generate YouTube metadata for:
Topic: ${params.topic} (${params.category} > ${params.subcategory})
Actual Final Video Duration: ${Math.round(params.actualDurationSec)} seconds
Computed Scene Chapters:
${computedChapters.join('\n')}
Script Summary:
${params.scriptSummary.slice(0, 3500)}

Requirements:
- title: Under 90 chars, clear, engaging Tamil+English tech title.
- description: Includes video summary, concepts covered, interview questions discussed, exact chapter timestamps, @codewithzoro786 channel intro, relevant hashtags, and educational disclaimer.
- tags: 12-18 relevant search tags without keyword stuffing.
- chapters: Valid YouTube chapters starting at 00:00 matching actual video duration (${Math.round(params.actualDurationSec)}s).
- thumbnailPrompt: Detailed prompt referencing ZORO Character Turnaround Sheet, engaging expression, topic-related visual background, bold short readable headline (2-4 words), 16:9 YouTube thumbnail framing.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      description: { type: Type.STRING },
      tags: { type: Type.ARRAY, items: { type: Type.STRING } },
      chapters: { type: Type.STRING },
      thumbnailPrompt: { type: Type.STRING },
    },
    required: ['title', 'description', 'tags', 'chapters', 'thumbnailPrompt'],
  };

  const result = await callSelectedProviderJson<{
    title: string;
    description: string;
    tags: string[];
    chapters: string;
    thumbnailPrompt: string;
  }>({
    provider: params.provider,
    model: params.model,
    allowPaid: params.allowPaid,
    systemInstruction,
    prompt,
    responseSchema,
  });

  return {
    ...result.data,
    tags: (result.data.tags || []).slice(0, 25),
    modelUsed: result.modelUsed,
    tokensUsed: result.tokensUsed,
    freeTier: result.freeTier,
  };
}
