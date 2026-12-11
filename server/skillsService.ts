import { Type, ThinkingLevel } from '@google/genai';
import { getGeminiClient } from './aiProviders.ts';
import { analyzeEdl, scoreHook, validateChapters } from './youtubeToolsService.ts';

export interface YouTubeSkillDefinition {
  id: string;
  name: string;
  command: string;
  summary: string;
  tamilAdaptation: string;
  inputPlaceholder: string;
  usesCloudAnalyzer: boolean;
}

export const YOUTUBE_AGENT_SKILLS: YouTubeSkillDefinition[] = [
  {
    id: 'yt-audit',
    name: 'Channel & Packaging Audit',
    command: '/yt-audit',
    summary: 'Evaluates channel titles, thumbnail legibility, consistency, and pinpoints ONE high-leverage fix.',
    tamilAdaptation: 'Audits Tamil developer tutorials on @codewithzoro786 for interview clarity & feed legibility.',
    inputPlaceholder: 'Paste recent video titles, upload cadence, or channel observations...',
    usesCloudAnalyzer: false,
  },
  {
    id: 'yt-chapters',
    name: 'Chapter Generator & Validator',
    command: '/yt-chapters',
    summary: 'Generates structured timestamps and runs cloud compliance checks (00:00 start, >=3 chapters, >=10s each).',
    tamilAdaptation: 'Maps interview questions and code demos into valid YouTube chapters.',
    inputPlaceholder: 'Paste timestamps or script/transcript + total duration in seconds...',
    usesCloudAnalyzer: true,
  },
  {
    id: 'yt-comment',
    name: 'Comment Triage & Reply Drafter',
    command: '/yt-comment',
    summary: 'Categorizes viewer questions/feedback and drafts authentic Tamil-English mentor replies.',
    tamilAdaptation: 'Replies in ZORO’s friendly Tanglish mentor voice without robotic phrasing.',
    inputPlaceholder: 'Paste viewer comments (one per line)...',
    usesCloudAnalyzer: false,
  },
  {
    id: 'yt-edit',
    name: 'Edit Decision List (EDL)',
    command: '/yt-edit',
    summary: 'Scans transcripts via cloud deterministic analyzer + Gemini AI to flag dead air, filler words, and tighten retention.',
    tamilAdaptation: 'Identifies Tanglish filler phrases and dead-air pauses between code blocks.',
    inputPlaceholder: 'Paste video transcript or scene dialogue...',
    usesCloudAnalyzer: true,
  },
  {
    id: 'yt-package',
    name: 'Title & Thumbnail Packaging Lint',
    command: '/yt-package',
    summary: 'Lints title + thumbnail concept together as one unified promise; flags mobile truncation and vagueness.',
    tamilAdaptation: 'Balances Tamil emotional hooks with clear English search keywords (C#, .NET, SQL).',
    inputPlaceholder: 'Enter Video Title | Thumbnail Text | Visual Concept...',
    usesCloudAnalyzer: false,
  },
  {
    id: 'yt-plan',
    name: 'Weekly & Monthly Content Planner',
    command: '/yt-plan',
    summary: 'Builds a realistic weekly/monthly upload calendar calibrated to your available production hours.',
    tamilAdaptation: 'Schedules C#, OOP, .NET, SQL, System Design, and Azure series for 7:00 PM IST slots.',
    inputPlaceholder: 'Enter available hours/week and focus topics (e.g., 8 hrs/week, C# OOP series)...',
    usesCloudAnalyzer: false,
  },
  {
    id: 'yt-retention',
    name: 'Audience Retention Diagnostics',
    command: '/yt-retention',
    summary: 'Diagnoses hook leaks, mid-roll cliffs, and gradual slides from retention drop-off data.',
    tamilAdaptation: 'Pinpoints whether viewers drop during theory or code walkthroughs.',
    inputPlaceholder: 'Paste retention percentages (e.g., 0:00 100%, 0:30 62%, 2:00 41%) or notes...',
    usesCloudAnalyzer: false,
  },
  {
    id: 'yt-script',
    name: '5-Hook Scorer & Retention Script',
    command: '/yt-script',
    summary: 'Generates 5 hook formulas, scores each via cloud hookscore analyzer, and plans retention beats.',
    tamilAdaptation: 'Crafts high-retention Tamil opening hooks for software interview prep.',
    inputPlaceholder: 'Enter topic & target audience (e.g., C# Delegates & Events for 1-3 yrs devs)...',
    usesCloudAnalyzer: true,
  },
  {
    id: 'yt-seo',
    name: 'YouTube Search SEO Optimizer',
    command: '/yt-seo',
    summary: 'Generates search-query targets, clean descriptions, and high-signal tags without keyword stuffing.',
    tamilAdaptation: 'Targets both Tamil search terms ("in Tamil") and global technical keywords.',
    inputPlaceholder: 'Enter topic, key interview questions covered, and code examples...',
    usesCloudAnalyzer: false,
  },
  {
    id: 'yt-shorts',
    name: 'Shorts Clip Extractor',
    command: '/yt-shorts',
    summary: 'Extracts standalone 30-55s vertical Short moments from long scripts with rewritten 3s scroll-stop hooks.',
    tamilAdaptation: 'Turns cinema analogies & crisp interview answers into Tamil YouTube Shorts.',
    inputPlaceholder: 'Paste long-form script or scene transcript...',
    usesCloudAnalyzer: false,
  },
  {
    id: 'yt-viral',
    name: 'Niche Outlier & Viral Pattern Analyzer',
    command: '/yt-viral',
    summary: 'Researches high-performing educational video angles and repeatable packaging structures in your niche.',
    tamilAdaptation: 'Focuses on Tamil tech interview prep & system design gap opportunities.',
    inputPlaceholder: 'Enter niche topic or competitor video titles to analyze patterns...',
    usesCloudAnalyzer: false,
  },
];

export async function executeYouTubeSkill(opts: {
  skillId: string;
  input: string;
  projectContext?: {
    title?: string;
    topic?: string;
    category?: string;
    durationSec?: number;
    scriptText?: string;
  };
}): Promise<{
  skillId: string;
  summary: string;
  actionItems: string[];
  analyzerResult?: Record<string, unknown>;
  structuredOutput: Record<string, unknown>;
}> {
  const skill = YOUTUBE_AGENT_SKILLS.find((s) => s.id === opts.skillId);
  if (!skill) {
    throw new Error(`Unknown YouTube agent skill: ${opts.skillId}`);
  }

  let analyzerResult: Record<string, unknown> | undefined;
  if (opts.skillId === 'yt-chapters') {
    analyzerResult = validateChapters(opts.input, Number(opts.projectContext?.durationSec || 0));
  } else if (opts.skillId === 'yt-edit') {
    analyzerResult = analyzeEdl(opts.input || opts.projectContext?.scriptText || '');
  } else if (opts.skillId === 'yt-script') {
    analyzerResult = scoreHook(opts.input);
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is required on the server to run YouTube Agent Skills.');
  }

  const ai = getGeminiClient();
  const prompt = `Execute the "${skill.command}" (${skill.name}) workflow adapted from Jakeschincariol/youtube-agent-skill (MIT) for @codewithzoro786 (Tamil Software Engineering & Interview Prep).

Skill Goal: ${skill.summary}
Tamil Niche Focus: ${skill.tamilAdaptation}
Project Context: ${JSON.stringify(opts.projectContext || {})}
Cloud Deterministic Pre-Analysis: ${JSON.stringify(analyzerResult || {})}
User Input:
${opts.input}

Return clean JSON with:
- summary: Concise executive takeaway (if yt-audit, focus on ONE primary high-leverage fix).
- actionItems: Array of 3-6 specific actionable steps.
- deliverable: Detailed Markdown/text deliverable (e.g., 5 scored hooks, validated chapters, EDL table, drafted replies, weekly calendar, or Shorts clip breakdown).`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
          deliverable: { type: Type.STRING },
        },
        required: ['summary', 'actionItems', 'deliverable'],
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    summary: string;
    actionItems: string[];
    deliverable: string;
  };

  if (opts.skillId === 'yt-script' && parsed.deliverable) {
    const firstLine = parsed.deliverable.split('\n').find((l) => l.trim().length > 15) || opts.input;
    analyzerResult = scoreHook(firstLine);
  }

  return {
    skillId: opts.skillId,
    summary: parsed.summary || 'Skill analysis complete.',
    actionItems: parsed.actionItems || [],
    analyzerResult,
    structuredOutput: {
      deliverable: parsed.deliverable || '',
      mitAttribution: 'Workflow adapted from Jakeschincariol/youtube-agent-skill (MIT License).',
    },
  };
}
