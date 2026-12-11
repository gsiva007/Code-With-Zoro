import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import { resolveMediaBlob } from './localMediaStore.ts';

export interface BrowserMergeClipInput {
  sceneOrder: number;
  title: string;
  videoUrl?: string;
  audioUrl?: string;
  durationSec?: number;
}

export interface BrowserMergeProgress {
  percent: number;
  stage: string;
}

export const BROWSER_VIDEO_PROCESSING_LIMITATIONS = [
  'Runs single-threaded in browser WebAssembly (@ffmpeg/ffmpeg + @ffmpeg/core) so Google Sign-In popup auth stays compatible without Cross-Origin Isolation headers.',
  'Encoding speed is roughly 3x to 6x slower than native server FFmpeg; keep browser tab open and active until merging finishes.',
  'Browser tab WebAssembly memory is capped around ~2 GB; recommended for 720p clips and total input sizes under ~250–300 MB.',
  'Without optional Firebase Storage enabled (Blaze plan), uploaded clips and merged MP4 files remain in this browser IndexedDB only and do not sync across devices.',
];

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;

async function getLoadedFFmpeg(onLog?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance?.loaded) {
    return ffmpegInstance;
  }
  if (ffmpegLoadPromise) {
    return ffmpegLoadPromise;
  }

  ffmpegLoadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    if (onLog) {
      ffmpeg.on('log', ({ message }) => onLog(message));
    }
    const coreURL = await toBlobURL('/ffmpeg/ffmpeg-core.js', 'text/javascript');
    const wasmURL = await toBlobURL('/ffmpeg/ffmpeg-core.wasm', 'application/wasm');
    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadPromise;
  } catch (err) {
    ffmpegLoadPromise = null;
    throw err;
  }
}

async function measureBlobVideoDuration(blob: Blob): Promise<number> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<number>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        resolve(Number.isFinite(video.duration) ? Number(video.duration.toFixed(2)) : 0);
      };
      video.onerror = () => resolve(0);
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function blobHasAudioTrack(blob: Blob): Promise<boolean> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<boolean>((resolve) => {
      const video = document.createElement('video') as HTMLVideoElement & {
        mozHasAudio?: boolean;
        webkitAudioDecodedByteCount?: number;
        audioTracks?: { length: number };
      };
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        if (typeof video.mozHasAudio === 'boolean') {
          resolve(video.mozHasAudio);
          return;
        }
        if (video.audioTracks && video.audioTracks.length > 0) {
          resolve(true);
          return;
        }
        resolve(true);
      };
      video.onerror = () => resolve(false);
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function mergeVideosInBrowser(opts: {
  clips: BrowserMergeClipInput[];
  bgMusicEnabled: boolean;
  bgMusicVolume: number;
  bgMusicTrack: string;
  onProgress?: (p: BrowserMergeProgress) => void;
}): Promise<{
  blob: Blob;
  durationSec: number;
  sizeBytes: number;
}> {
  if (!opts.clips.length) {
    throw new Error('No scene clips provided for browser merging.');
  }

  const report = (percent: number, stage: string) => {
    opts.onProgress?.({ percent: Math.min(100, Math.max(0, Math.round(percent))), stage });
  };

  report(5, 'Loading FFmpeg WebAssembly engine in browser...');
  const ffmpeg = await getLoadedFFmpeg();

  const sorted = [...opts.clips].sort((a, b) => a.sceneOrder - b.sceneOrder);
  const normFiles: string[] = [];
  const tempFilesToCleanup: string[] = [];
  let estimatedTotalDuration = 0;

  const progressHandler = ({ progress }: { progress: number }) => {
    // Map FFmpeg exec progress smoothly if available
    if (Number.isFinite(progress) && progress > 0 && progress <= 1) {
      // Keep within active stage bounds; stage updates overwrite cleanly
    }
  };
  ffmpeg.on('progress', progressHandler);

  try {
    const vf =
      'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p';

    for (let i = 0; i < sorted.length; i++) {
      const clip = sorted[i];
      const basePct = 10 + Math.round((i / sorted.length) * 65);
      report(basePct, `Normalizing Scene ${clip.sceneOrder} (${clip.title}) in browser...`);

      const videoBlob = await resolveMediaBlob(clip.videoUrl);
      if (!videoBlob) {
        throw new Error(
          `Scene ${clip.sceneOrder} video clip is not available in this browser or Firebase Storage. Re-upload the clip first.`,
        );
      }

      const clipDur = (await measureBlobVideoDuration(videoBlob)) || clip.durationSec || 6;
      estimatedTotalDuration += clipDur;

      const inExt = clip.videoUrl?.includes('.webm') ? '.webm' : '.mp4';
      const inName = `in_${i}${inExt}`;
      const normName = `norm_${String(i).padStart(3, '0')}.mp4`;
      tempFilesToCleanup.push(inName, normName);

      await ffmpeg.writeFile(inName, new Uint8Array(await videoBlob.arrayBuffer()));

      let audioName: string | null = null;
      if (clip.audioUrl) {
        const audioBlob = await resolveMediaBlob(clip.audioUrl);
        if (audioBlob) {
          audioName = `aud_${i}.wav`;
          tempFilesToCleanup.push(audioName);
          await ffmpeg.writeFile(audioName, new Uint8Array(await audioBlob.arrayBuffer()));
        }
      }

      if (audioName) {
        await ffmpeg.exec([
          '-y',
          '-i',
          inName,
          '-i',
          audioName,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-vf',
          vf,
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-crf',
          '24',
          '-c:a',
          'aac',
          '-ar',
          '44100',
          '-ac',
          '2',
          '-shortest',
          normName,
        ]);
      } else {
        const hasAudio = await blobHasAudioTrack(videoBlob);
        if (hasAudio) {
          try {
            await ffmpeg.exec([
              '-y',
              '-i',
              inName,
              '-vf',
              vf,
              '-c:v',
              'libx264',
              '-preset',
              'ultrafast',
              '-crf',
              '24',
              '-c:a',
              'aac',
              '-ar',
              '44100',
              '-ac',
              '2',
              normName,
            ]);
          } catch {
            // Fallback to silent stereo track if input clip lacks an audio stream
            await ffmpeg.exec([
              '-y',
              '-i',
              inName,
              '-f',
              'lavfi',
              '-i',
              'anullsrc=channel_layout=stereo:sample_rate=44100',
              '-vf',
              vf,
              '-c:v',
              'libx264',
              '-preset',
              'ultrafast',
              '-crf',
              '24',
              '-c:a',
              'aac',
              '-ar',
              '44100',
              '-ac',
              '2',
              '-shortest',
              normName,
            ]);
          }
        } else {
          await ffmpeg.exec([
            '-y',
            '-i',
            inName,
            '-f',
            'lavfi',
            '-i',
            'anullsrc=channel_layout=stereo:sample_rate=44100',
            '-vf',
            vf,
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '24',
            '-c:a',
            'aac',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-shortest',
            normName,
          ]);
        }
      }

      // Free input files immediately from WASM memory
      await ffmpeg.deleteFile(inName).catch(() => undefined);
      if (audioName) {
        await ffmpeg.deleteFile(audioName).catch(() => undefined);
      }
      normFiles.push(normName);
    }

    report(78, 'Concatenating normalized scenes...');
    const concatText = normFiles.map((f) => `file '${f}'`).join('\n');
    await ffmpeg.writeFile('concat.txt', new TextEncoder().encode(concatText));
    tempFilesToCleanup.push('concat.txt', 'merged_raw.mp4');

    await ffmpeg.exec([
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'concat.txt',
      '-c',
      'copy',
      'merged_raw.mp4',
    ]);

    for (const nf of normFiles) {
      await ffmpeg.deleteFile(nf).catch(() => undefined);
    }

    const finalName = 'zoro_final.mp4';
    tempFilesToCleanup.push(finalName);

    if (opts.bgMusicEnabled && opts.bgMusicTrack !== 'none' && opts.bgMusicVolume > 0) {
      report(88, 'Mixing low-level ambient background bed in browser...');
      const safeDur = Math.max(5, Math.ceil(estimatedTotalDuration || 30));
      const vol = Math.min(0.35, Math.max(0.03, opts.bgMusicVolume));
      const expr =
        opts.bgMusicTrack === 'lofi_pulse'
          ? `0.15*sin(2*PI*110*t)*(0.6+0.4*sin(2*PI*1.5*t))+0.10*sin(2*PI*164.81*t)+0.08*sin(2*PI*220*t)`
          : `0.14*sin(2*PI*130.81*t)+0.10*sin(2*PI*196.00*t)+0.08*sin(2*PI*261.63*t)`;

      tempFilesToCleanup.push('bg_music.m4a');
      await ffmpeg.exec([
        '-y',
        '-f',
        'lavfi',
        '-i',
        `aevalsrc=${expr}:s=44100:d=${safeDur}`,
        '-af',
        'lowpass=f=650,afade=t=in:st=0:d=1.5',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        'bg_music.m4a',
      ]);

      await ffmpeg.exec([
        '-y',
        '-i',
        'merged_raw.mp4',
        '-i',
        'bg_music.m4a',
        '-filter_complex',
        `[1:a]volume=${vol}[bg];[0:a][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        '-map',
        '0:v:0',
        '-map',
        '[aout]',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        finalName,
      ]);
    } else {
      report(90, 'Finalizing MP4 container (+faststart)...');
      await ffmpeg.exec([
        '-y',
        '-i',
        'merged_raw.mp4',
        '-c:v',
        'copy',
        '-c:a',
        'copy',
        '-movflags',
        '+faststart',
        finalName,
      ]);
    }

    report(96, 'Packaging final MP4 video...');
    const outputData = await ffmpeg.readFile(finalName);
    const uint8 =
      outputData instanceof Uint8Array
        ? outputData
        : new TextEncoder().encode(String(outputData));
    const copyBytes = new Uint8Array(uint8.byteLength);
    copyBytes.set(uint8);
    const blob = new Blob([copyBytes.buffer], { type: 'video/mp4' });
    const actualDuration = (await measureBlobVideoDuration(blob)) || estimatedTotalDuration;

    report(100, 'Browser merge complete!');
    return {
      blob,
      durationSec: Number(actualDuration.toFixed(2)),
      sizeBytes: blob.size,
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    for (const f of tempFilesToCleanup) {
      await ffmpeg.deleteFile(f).catch(() => undefined);
    }
  }
}
