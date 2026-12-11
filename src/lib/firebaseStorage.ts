import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, getOptionalFirebaseStorage } from './firebase.ts';

export type StorageAssetCategory = 'scenes' | 'audio' | 'thumbnails' | 'merged';

const MAX_SIZE_BY_CATEGORY: Record<StorageAssetCategory, number> = {
  scenes: 250 * 1024 * 1024,
  audio: 50 * 1024 * 1024,
  thumbnails: 5 * 1024 * 1024,
  merged: 500 * 1024 * 1024,
};

export function validateStorageUpload(
  blob: Blob,
  category: StorageAssetCategory,
  fileName: string,
): void {
  const maxBytes = MAX_SIZE_BY_CATEGORY[category];
  if (blob.size <= 0) {
    throw new Error(`Cannot upload empty file (${fileName}).`);
  }
  if (blob.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`File "${fileName}" exceeds the ${maxMb} MB limit for ${category}.`);
  }
}

export async function uploadBlobToFirebaseStorage(opts: {
  projectId: string;
  category: StorageAssetCategory;
  fileName: string;
  blob: Blob;
  contentType?: string;
  onProgress?: (percent: number) => void;
}): Promise<{ storagePath: string; downloadUrl: string }> {
  const storage = getOptionalFirebaseStorage();
  const uid = auth.currentUser?.uid;
  if (!storage || !uid) {
    throw new Error('Optional Firebase Storage is not enabled or user is not signed in.');
  }

  const safeProject = opts.projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeFile = opts.fileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
  validateStorageUpload(opts.blob, opts.category, safeFile);

  const storagePath = `users/${uid}/projects/${safeProject}/${opts.category}/${Date.now()}_${safeFile}`;
  const storageRef = ref(storage, storagePath);

  const task = uploadBytesResumable(storageRef, opts.blob, {
    contentType: opts.contentType || opts.blob.type || 'application/octet-stream',
  });

  await new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        if (opts.onProgress && snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          opts.onProgress(pct);
        }
      },
      (err) => reject(err),
      () => resolve(),
    );
  });

  const downloadUrl = await getDownloadURL(task.snapshot.ref);
  return { storagePath, downloadUrl };
}

export async function deleteFirebaseStorageFile(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  const storage = getOptionalFirebaseStorage();
  if (!storage) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore missing object errors
  }
}
