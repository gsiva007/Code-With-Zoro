import { useState } from 'react';
import { CheckCircle2, Database, DollarSign, Info, Save, Youtube } from 'lucide-react';
import { BROWSER_VIDEO_PROCESSING_LIMITATIONS } from '../lib/browserVideoMerger.ts';
import { getFirebaseProjectConfigSummary } from '../lib/firebase.ts';
import { upsertUserProfile } from '../lib/firestoreStore.ts';
import type { ProviderUsageDoc, UserProfileDoc } from '../types/studio.ts';
import type { ProviderDetailClient } from './CreateVideoStudio.tsx';

interface SettingsAndCostViewProps {
  profile: UserProfileDoc | null;
  providers: ProviderDetailClient[];
  usageLogs: ProviderUsageDoc[];
  youtubeConnected: boolean;
  youtubeHasUploadScope: boolean;
  youtubeMatchesTarget: boolean;
  onConnectYouTube: () => void;
  onDisconnectYouTube: () => void;
  onProfileUpdated: (profile: UserProfileDoc) => void;
}

export function SettingsAndCostView({
  profile,
  providers,
  usageLogs,
  youtubeConnected,
  youtubeHasUploadScope,
  youtubeMatchesTarget,
  onConnectYouTube,
  onDisconnectYouTube,
  onProfileUpdated,
}: SettingsAndCostViewProps) {
  const [timezone, setTimezone] = useState(profile?.timezone || 'Asia/Kolkata');
  const [savedNotice, setSavedNotice] = useState(false);

  const firebaseSummary = getFirebaseProjectConfigSummary();
  const totalCost = usageLogs.reduce((acc, u) => acc + (u.estimatedCostUsd || 0), 0);
  const totalTokens = usageLogs.reduce((acc, u) => acc + (u.tokensUsed || 0), 0);

  const handleSaveSettings = async () => {
    const updated = await upsertUserProfile({
      timezone: timezone.trim(),
    });
    if (updated) onProfileUpdated(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5">
        <h1 className="text-lg font-display font-bold text-slate-100">
          Firebase Architecture, Cost Guardrails &amp; Configuration
        </h1>
        <p className="text-xs text-slate-400">
          Simple, cost-conscious architecture using Firebase Authentication &amp; Cloud Firestore as
          the sole database, Gemini API + Cloud TTS, browser-based FFmpeg.wasm video merging, and
          optional Firebase Storage. Zero Python, Ollama, local FFmpeg, AWS, or extra cloud compute
          clusters required.
        </p>
      </div>

      {/* Cost & Usage Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400">Cumulative Estimated AI Spend</span>
          <div className="text-2xl font-display font-bold text-emerald-400 font-mono tabular-nums">
            ${totalCost.toFixed(4)}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400">Total Cloud Tokens Processed</span>
          <div className="text-2xl font-display font-bold text-slate-100 font-mono tabular-nums">
            {totalTokens.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400">Video Merging Engine</span>
          <div className="text-lg font-display font-bold text-cyan-300 truncate">
            Browser FFmpeg.wasm
          </div>
          <p className="text-[11px] text-slate-400">$0 client-side WebAssembly · No cloud worker</p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Firebase Database, Storage & Preferences */}
        <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Firebase Database, Storage &amp; Preferences
            </h2>
          </div>

          <div className="space-y-2 bg-slate-950 border border-slate-800 rounded-lg p-4">
            <div className="flex justify-between gap-3">
              <span className="text-slate-400">Primary Database:</span>
              <span className="text-emerald-400 font-medium text-right">
                Cloud Firestore ({firebaseSummary.firestoreDatabaseId})
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-400">Firebase Project ID:</span>
              <span className="text-slate-100 font-mono text-right">
                {firebaseSummary.projectId}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-400">Authentication:</span>
              <span className="text-slate-200 font-mono text-right">
                {firebaseSummary.authDomain}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-400">Optional Firebase Storage:</span>
              <span
                className={firebaseSummary.storageEnabled ? 'text-emerald-400' : 'text-amber-300'}
              >
                {firebaseSummary.storageEnabled
                  ? `Enabled (${firebaseSummary.storageBucket})`
                  : 'Disabled (Browser IndexedDB media store · $0)'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-400">Video Merging:</span>
              <span className="text-cyan-300 text-right">
                In-browser FFmpeg.wasm (single-threaded)
              </span>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-slate-400">Default Publishing Timezone</span>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 font-mono"
            />
          </label>

          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 leading-relaxed">
            All AI provider keys (Gemini API, optional OpenAI/Anthropic APIs) stay strictly on the
            server via environment variables and are never sent to the browser.
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Preferences</span>
            </button>
            {savedNotice && (
              <span className="text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Saved
              </span>
            )}
          </div>
        </section>

        {/* YouTube OAuth Diagnostics */}
        <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <Youtube className="w-4 h-4 text-red-400" />
            <h2 className="text-sm font-display font-semibold text-slate-100">
              YouTube OAuth 2.0 &amp; Channel Verification
            </h2>
          </div>

          <div className="space-y-2 bg-slate-950 border border-slate-800 rounded-lg p-4">
            <div className="flex justify-between">
              <span className="text-slate-400">OAuth Connection:</span>
              <span className={youtubeConnected ? 'text-emerald-400' : 'text-amber-400'}>
                {youtubeConnected ? 'Active (in-memory token)' : 'Not connected'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Upload Scope (youtube.upload):</span>
              <span className={youtubeHasUploadScope ? 'text-emerald-400' : 'text-amber-400'}>
                {youtubeHasUploadScope ? 'Granted' : 'Missing'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Target Handle Match:</span>
              <span className={youtubeMatchesTarget ? 'text-emerald-400' : 'text-amber-400'}>
                {youtubeMatchesTarget ? 'Matches @codewithzoro786' : 'Pending verification'}
              </span>
            </div>
          </div>

          <p className="text-slate-400 leading-relaxed">
            When you schedule a video while YouTube OAuth is connected, ZORO Studio uploads it
            immediately as Private with YouTube&apos;s native{' '}
            <span className="font-mono text-slate-200">publishAt</span> timestamp so YouTube
            releases it automatically even when your browser is closed. Firestore-only schedule
            entries do not auto-upload when the browser is closed.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onConnectYouTube}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
            >
              {youtubeConnected ? 'Refresh / Reconnect YouTube' : 'Authorize YouTube Upload'}
            </button>
            {youtubeConnected && (
              <button
                type="button"
                onClick={onDisconnectYouTube}
                className="px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                Disconnect
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Browser Video Merging Limitations & Required Firebase Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Browser-Based FFmpeg.wasm Limitations
            </h2>
          </div>
          <ul className="space-y-2 text-slate-300 leading-relaxed">
            {BROWSER_VIDEO_PROCESSING_LIMITATIONS.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </section>

        <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Required Firebase &amp; Environment Configuration
            </h2>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 font-mono text-[11px] text-slate-300 space-y-1">
            <div>firebase-applet-config.json:</div>
            <div className="text-cyan-300">
              projectId, appId, apiKey, authDomain, firestoreDatabaseId
            </div>
            <div className="text-slate-400">
              storageBucket (required only if VITE_ENABLE_FIREBASE_STORAGE=true)
            </div>
            <div className="pt-2">Environment Variables (.env):</div>
            <div className="text-cyan-300">
              GEMINI_API_KEY, VITE_ENABLE_FIREBASE_STORAGE=false|true, APP_URL
            </div>
            <div className="text-slate-400">
              Optional: OPENAI_API_KEY, ANTHROPIC_API_KEY, YOUTUBE_TARGET_HANDLE
            </div>
          </div>
        </section>
      </div>

      {/* Integrated Service Pricing, Free-Tier Limits & Billing Matrix */}
      <section className="bg-[#0F172A] border border-slate-800/80 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-display font-semibold text-slate-100">
            Integrated Service Pricing, Free-Tier Limits &amp; Billing Requirements
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 px-3 font-medium">Service</th>
                <th className="py-2.5 px-3 font-medium">Pricing</th>
                <th className="py-2.5 px-3 font-medium">Free-Tier Limit</th>
                <th className="py-2.5 px-3 font-medium">Billing Requirement &amp; Guardrail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {providers.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-3 font-medium text-slate-100">
                    <div>{p.name}</div>
                    <div className="text-[11px] text-slate-400 font-normal">{p.statusText}</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <span className={p.freeTier ? 'text-emerald-400' : 'text-amber-300'}>
                      {p.pricingSummary || p.costWarning}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-400">
                    {p.freeTierLimit || p.usageLimitSummary}
                  </td>
                  <td className="py-3 px-3 text-slate-400">
                    {p.billingRequirement || p.costWarning}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="py-3 px-3 font-medium text-slate-100">
                  Google Gemini Cloud Speech API (TTS)
                  <div className="text-[11px] text-slate-400 font-normal font-mono">
                    gemini-3.8-flash-lite-tts
                  </div>
                </td>
                <td className="py-3 px-3 text-emerald-400">
                  Free tier eligible ($0); pay-as-you-go audio token billing only if Cloud Billing is
                  enabled.
                </td>
                <td className="py-3 px-3 text-slate-400">
                  Google AI Studio free-tier RPM/RPD quotas; WAV returned directly to browser.
                </td>
                <td className="py-3 px-3 text-slate-400">
                  No credit card required on Google AI Studio free tier.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-3 font-medium text-slate-100">
                  Firebase Cloud Firestore &amp; Authentication
                </td>
                <td className="py-3 px-3 text-emerald-400">
                  Spark Free Tier ($0/mo); Blaze pay-as-you-go only if manually upgraded.
                </td>
                <td className="py-3 px-3 text-slate-400">
                  50k reads, 20k writes, 20k deletes/day &amp; 1 GiB storage free on Spark plan.
                </td>
                <td className="py-3 px-3 text-slate-400">
                  Sole application database; no credit card required for Spark Free Tier.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-3 font-medium text-slate-100">
                  Optional Firebase Cloud Storage
                </td>
                <td className="py-3 px-3 text-slate-300">
                  Disabled by default ($0 Browser IndexedDB). Blaze required if enabled (~$0.026/GB
                  beyond free tier).
                </td>
                <td className="py-3 px-3 text-slate-400">
                  5 GB storage, 1 GB/day download, 20k uploads/day free when Blaze bucket is enabled.
                </td>
                <td className="py-3 px-3 text-slate-400">
                  Opt-in via VITE_ENABLE_FIREBASE_STORAGE=true after provisioning bucket in Firebase
                  Console.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-3 font-medium text-slate-100">
                  Browser FFmpeg.wasm (@ffmpeg/ffmpeg)
                </td>
                <td className="py-3 px-3 text-emerald-400">$0 (runs inside your browser tab)</td>
                <td className="py-3 px-3 text-slate-400">
                  Unlimited client merges within ~2 GB browser WASM memory ceiling (720p recommended).
                </td>
                <td className="py-3 px-3 text-slate-400">
                  Zero server video workers or local FFmpeg installation required.
                </td>
              </tr>
              <tr>
                <td className="py-3 px-3 font-medium text-slate-100">YouTube Data API v3</td>
                <td className="py-3 px-3 text-emerald-400">$0 API fee (Google OAuth 2.0)</td>
                <td className="py-3 px-3 text-slate-400">
                  Default 10,000 quota units/day (~1,600 units per video upload).
                </td>
                <td className="py-3 px-3 text-slate-400">
                  No paid billing required; uses your Google Cloud project quota.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
