import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const storageFlagEnabled =
  import.meta.env.VITE_ENABLE_FIREBASE_STORAGE === 'true' &&
  Boolean(firebaseConfig.storageBucket);

let storageInstance: FirebaseStorage | null = null;

export function isFirebaseStorageEnabled(): boolean {
  return storageFlagEnabled;
}

export function getOptionalFirebaseStorage(): FirebaseStorage | null {
  if (!storageFlagEnabled) return null;
  if (!storageInstance) {
    storageInstance = getStorage(app);
  }
  return storageInstance;
}

export function getFirebaseProjectConfigSummary() {
  return {
    projectId: firebaseConfig.projectId,
    authDomain: firebaseConfig.authDomain,
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
    storageBucket: firebaseConfig.storageBucket || '',
    storageEnabled: storageFlagEnabled,
  };
}

// Base Google Login provider (authentication only)
const loginProvider = new GoogleAuthProvider();
loginProvider.addScope('openid');
loginProvider.addScope('email');
loginProvider.addScope('profile');

// Separate YouTube Data API v3 authorization provider (upload & channel verification)
const youtubeProvider = new GoogleAuthProvider();
youtubeProvider.addScope('https://www.googleapis.com/auth/youtube.readonly');
youtubeProvider.addScope('https://www.googleapis.com/auth/youtube.upload');
youtubeProvider.setCustomParameters({
  prompt: 'consent',
  include_granted_scopes: 'true',
});

// Keep YouTube OAuth access token strictly in memory (never in localStorage/sessionStorage)
let cachedYouTubeAccessToken: string | null = null;

export async function signInStudio(): Promise<User> {
  const result = await signInWithPopup(auth, loginProvider);
  return result.user;
}

export async function authorizeYouTubeChannel(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, youtubeProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Failed to obtain YouTube OAuth access token from Google.');
  }
  cachedYouTubeAccessToken = credential.accessToken;
  return { user: result.user, accessToken: credential.accessToken };
}

export function getYouTubeAccessToken(): string | null {
  return cachedYouTubeAccessToken;
}

export function clearYouTubeAccessToken(): void {
  cachedYouTubeAccessToken = null;
}

export async function signOutStudio(): Promise<void> {
  cachedYouTubeAccessToken = null;
  await signOut(auth);
}

// Startup Firestore connection check per Firebase integration requirements
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
    }
  }
}
void testConnection();
