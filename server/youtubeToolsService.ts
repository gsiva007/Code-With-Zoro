/**
 * Cloud YouTube Agent Deterministic Analyzer Tools (TypeScript)
 * Adapted from Jakeschincariol/youtube-agent-skill (MIT License).
 *
 * MIT License Notice:
 * Copyright (c) Jakeschincariol (youtube-agent-skill)
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 */

export function scoreHook(hookText: string): {
  score: number;
  wordCount: number;
  estimatedSeconds: number;
  signals: string[];
} {
  const text = (hookText || '').trim();
  const words = text ? text.split(/\s+/) : [];
  const wordCount = words.length;
  const lower = text.toLowerCase();

  const signals: string[] = [];
  let score = 45;

  if (text.includes('?') || ['ஏன்', 'எப்படி', 'தெரியுமா', 'why', 'how', 'what'].some((k) => lower.includes(k))) {
    score += 14;
    signals.push('Opens with a direct curiosity question');
  }
  if (['interview', 'reject', 'fail', 'mistake', 'தப்பு', 'பிரச்சனை', 'bug'].some((k) => lower.includes(k))) {
    score += 15;
    signals.push('Establishes concrete developer/interview stakes early');
  }
  if (['code', 'c#', 'sql', '.net', 'azure', 'system', 'data'].some((k) => lower.includes(k))) {
    score += 10;
    signals.push('Signals technical domain within first line');
  }
  if (wordCount >= 12 && wordCount <= 48) {
    score += 12;
    signals.push('Tight 10-20 second spoken pacing');
  } else if (wordCount > 75) {
    score -= 10;
    signals.push('Hook is too long; trim to under 45 words for faster retention');
  }
  if (
    ['welcome back to my channel', 'like share subscribe', 'ஹாய் கைஸ் இன்னைக்கு'].some((k) =>
      lower.includes(k),
    )
  ) {
    score -= 12;
    signals.push('Avoid generic channel-intro throat clearing before the value hook');
  }

  score = Math.max(10, Math.min(98, score));
  return {
    score,
    wordCount,
    estimatedSeconds: Number((wordCount / 2.3).toFixed(1)),
    signals,
  };
}

export function validateChapters(
  chaptersText: string,
  totalDurationSec = 0,
): {
  valid: boolean;
  chapterCount: number;
  chapters: Array<{ timestamp: string; seconds: number; title: string }>;
  errors: string[];
} {
  const lines = (chaptersText || '')
    .split(/\r?\n/)
    .map((ln) => ln.trim())
    .filter(Boolean);
  const parsed: Array<{ timestamp: string; seconds: number; title: string }> = [];
  const errors: string[] = [];
  const tsRe = /^(\d{1,2}:)?(\d{1,2}):(\d{2})\s+(.+)$/;

  for (const ln of lines) {
    const m = tsRe.exec(ln);
    if (!m) {
      errors.push(`Invalid timestamp line: ${ln}`);
      continue;
    }
    const hrs = m[1] ? Number(m[1].slice(0, -1)) : 0;
    const mins = Number(m[2]);
    const secs = Number(m[3]);
    const totalSec = hrs * 3600 + mins * 60 + secs;
    parsed.push({
      timestamp: ln.split(/\s+/, 1)[0],
      seconds: totalSec,
      title: m[4].trim(),
    });
  }

  if (!parsed.length || parsed[0].seconds !== 0) {
    errors.push('YouTube requires the first chapter to start at 00:00.');
  }
  if (parsed.length < 3) {
    errors.push(`YouTube requires at least 3 chapters (found ${parsed.length}).`);
  }

  for (let idx = 1; idx < parsed.length; idx++) {
    const gap = parsed[idx].seconds - parsed[idx - 1].seconds;
    if (gap < 10) {
      errors.push(
        `Chapter '${parsed[idx - 1].title}' is ${gap}s long; YouTube requires >= 10s per chapter.`,
      );
    }
    if (parsed[idx].seconds <= parsed[idx - 1].seconds) {
      errors.push('Chapters must be strictly increasing in timestamp order.');
    }
  }

  if (totalDurationSec > 0 && parsed.length > 0 && parsed[parsed.length - 1].seconds >= totalDurationSec) {
    errors.push('Last chapter timestamp exceeds actual final video duration.');
  }

  return {
    valid: errors.length === 0,
    chapterCount: parsed.length,
    chapters: parsed,
    errors,
  };
}

export function analyzeEdl(transcript: string): {
  totalLines: number;
  suggestedEdits: Array<{
    line: number;
    reason: string;
    matched: string[];
    excerpt: string;
  }>;
} {
  const lines = (transcript || '')
    .split(/\r?\n/)
    .map((ln) => ln.trim())
    .filter(Boolean);
  const fillers = ['umm', 'uhh', 'basically', 'actually', 'அதாவது', 'வந்து', 'சரி ஓகே'];
  const cuts: Array<{
    line: number;
    reason: string;
    matched: string[];
    excerpt: string;
  }> = [];

  lines.forEach((line, idx) => {
    const lower = line.toLowerCase();
    const found = fillers.filter((f) => lower.includes(f));
    if (found.length > 0 || line.includes('...') || line.length < 12) {
      cuts.push({
        line: idx + 1,
        reason: found.length > 0 ? 'Filler phrase / long pause candidate' : 'Short pause / breath check',
        matched: found,
        excerpt: line.slice(0, 100),
      });
    }
  });

  return {
    totalLines: lines.length,
    suggestedEdits: cuts.slice(0, 25),
  };
}
