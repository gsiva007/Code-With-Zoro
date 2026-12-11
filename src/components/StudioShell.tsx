import React, { useState } from 'react';
import {
  CalendarClock,
  Clapperboard,
  Film,
  FolderKanban,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  Tags,
  X,
  Youtube,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NavSection, UserProfileDoc } from '../types/studio.ts';

interface StudioShellProps {
  activeNav: NavSection;
  onNavigate: (nav: NavSection) => void;
  user: User;
  profile: UserProfileDoc | null;
  youtubeConnected: boolean;
  youtubeHasUploadScope: boolean;
  onConnectYouTube: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create', label: 'Create Video', icon: Clapperboard },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'editor', label: 'Video Editor', icon: Film },
  { id: 'metadata', label: 'YouTube Metadata', icon: Tags },
  { id: 'schedule', label: 'Publishing Schedule', icon: CalendarClock },
  { id: 'skills', label: 'YouTube Agent Skills', icon: Sparkles },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function StudioShell({
  activeNav,
  onNavigate,
  user,
  profile,
  youtubeConnected,
  youtubeHasUploadScope,
  onConnectYouTube,
  onSignOut,
  children,
}: StudioShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLabel = NAV_ITEMS.find((i) => i.id === activeNav)?.label || 'Dashboard';

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col bg-[#0B1120] border-r border-slate-800/80 shrink-0">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 via-cyan-500 to-violet-600 flex items-center justify-center font-display font-bold text-white text-sm shrink-0">
            Z
          </div>
          <span className="font-display font-bold text-sm tracking-tight text-slate-100 whitespace-nowrap truncate">
            ZORO Tech Studio
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/15 text-cyan-300 border border-blue-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Target Channel</span>
            <span className="text-slate-200 font-mono truncate">@codewithzoro786</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Upload Scope</span>
            <span className={youtubeHasUploadScope ? 'text-emerald-400' : 'text-amber-400'}>
              {youtubeHasUploadScope ? 'Authorized' : 'Pending'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#0B1120] border-r border-slate-800 flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="font-display font-bold text-sm text-slate-100">ZORO Tech Studio</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-100"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600/15 text-cyan-300 border border-blue-500/30'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: 3 clean zones */}
        <header className="h-16 px-4 sm:px-6 border-b border-slate-800/80 bg-[#070B14]/95 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                ZORO AI Tech Mentor Studio
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-slate-100 truncate">
                {activeLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={onConnectYouTube}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 border ${
                youtubeConnected && youtubeHasUploadScope
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-blue-600 border-blue-500 text-white hover:bg-blue-500'
              }`}
            >
              <Youtube className="w-4 h-4 shrink-0" />
              <span>
                {youtubeConnected && youtubeHasUploadScope
                  ? profile?.youtubeChannelHandle || '@codewithzoro786 Connected'
                  : 'Connect YouTube'}
              </span>
            </button>

            <div className="flex items-center gap-3 pl-2 border-l border-slate-800">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Creator avatar'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-700"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-semibold text-cyan-300">
                  {(user.displayName || user.email || 'Z').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="hidden md:block text-left">
                <p className="text-xs font-medium text-slate-200 max-w-[140px] truncate">
                  {user.displayName || 'ZORO Creator'}
                </p>
                <p className="text-[11px] text-slate-400 max-w-[140px] truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
