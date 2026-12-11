const DB_NAME = 'zoro_studio_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'media_blobs';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open browser IndexedDB media store'));
  });
}

export async function putLocalMediaBlob(key: string, blob: Blob): Promise<string> {
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save media blob in browser storage'));
  });
  return `idb://${key}`;
}

export async function getLocalMediaBlob(uriOrKey: string): Promise<Blob | null> {
  const key = uriOrKey.startsWith('idb://') ? uriOrKey.slice(6) : uriOrKey;
  const db = await openMediaDb();
  return new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as Blob | undefined) || null);
    req.onerror = () => reject(req.error || new Error('Failed to read media blob from browser storage'));
  });
}

export async function deleteLocalMediaBlob(uriOrKey?: string): Promise<void> {
  if (!uriOrKey || !uriOrKey.startsWith('idb://')) return;
  const key = uriOrKey.slice(6);
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete media blob'));
  });
}

export async function resolveMediaBlob(mediaUrl?: string): Promise<Blob | null> {
  if (!mediaUrl) return null;
  if (mediaUrl.startsWith('idb://')) {
    return getLocalMediaBlob(mediaUrl);
  }
  if (mediaUrl.startsWith('blob:') || mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://')) {
    const resp = await fetch(mediaUrl);
    if (!resp.ok) return null;
    return resp.blob();
  }
  return null;
}

export async function resolveMediaPlayableUrl(mediaUrl?: string): Promise<string> {
  if (!mediaUrl) return '';
  if (!mediaUrl.startsWith('idb://')) return mediaUrl;
  const blob = await getLocalMediaBlob(mediaUrl);
  if (!blob) return '';
  return URL.createObjectURL(blob);
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function inspectBrowserVideoFile(file: File): Promise<{
  durationSec: number;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  const allowedExt = ['.mp4', '.mov', '.webm', '.mkv'];
  const lowerName = file.name.toLowerCase();
  if (!allowedExt.some((ext) => lowerName.endsWith(ext))) {
    throw new Error('Unsupported video format. Allowed: MP4, MOV, WebM, MKV.');
  }
  if (file.size > 250 * 1024 * 1024) {
    throw new Error('Video clip exceeds the 250 MB per-scene limit.');
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const meta = await new Promise<{ duration: number; width: number; height: number }>(
      (resolve, reject) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
          resolve({
            duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(2)) : 0,
            width: video.videoWidth || 1280,
            height: video.videoHeight || 720,
          });
        };
        video.onerror = () => reject(new Error('Could not read video stream metadata in browser.'));
        video.src = objUrl;
      },
    );
    return {
      durationSec: meta.duration,
      width: meta.width,
      height: meta.height,
      sizeBytes: file.size,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export async function inspectBrowserThumbnailFile(file: File): Promise<{
  width: number;
  height: number;
  sizeBytes: number;
  valid: boolean;
  warnings: string[];
}> {
  const allowedExt = ['.jpg', '.jpeg', '.png', '.webp'];
  const lowerName = file.name.toLowerCase();
  if (!allowedExt.some((ext) => lowerName.endsWith(ext))) {
    throw new Error('Unsupported thumbnail format. Allowed: JPG, PNG, WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Thumbnail image exceeds 5 MB upload limit.');
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error('Invalid or unreadable image file.'));
      img.src = objUrl;
    });

    const warnings: string[] = [];
    if (file.size > 2 * 1024 * 1024) {
      warnings.push('YouTube requires thumbnails to be under 2 MB.');
    }
    if (dims.width < 1280 || dims.height < 720) {
      warnings.push(
        `Recommended minimum resolution is 1280x720 (uploaded: ${dims.width}x${dims.height}).`,
      );
    }
    const ratio = dims.height > 0 ? dims.width / dims.height : 0;
    if (Math.abs(ratio - 16 / 9) > 0.15) {
      warnings.push('YouTube recommends a 16:9 aspect ratio for thumbnails.');
    }

    return {
      width: dims.width,
      height: dims.height,
      sizeBytes: file.size,
      valid: file.size <= 2 * 1024 * 1024 && dims.width >= 640,
      warnings,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
