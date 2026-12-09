import { Cloud, CloudOff, LogOut, RefreshCw, Shield, User } from 'lucide-react';
import type { AuthSession } from '../types/models';

interface TopBarProps {
  title: string;
  session: AuthSession;
  isOnline: boolean;
  isSyncing: boolean;
  isConfigured: boolean;
  pendingCount: number;
  onSync: () => void;
  onLogout: () => void;
}

export function TopBar({
  title,
  session,
  isOnline,
  isSyncing,
  isConfigured,
  pendingCount,
  onSync,
  onLogout,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-sm pt-safe">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-bold tracking-tight">{title}</h1>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-semibold text-teal-200">
              {session.rol === 'Admin' ? (
                <Shield className="h-3 w-3" />
              ) : (
                <User className="h-3 w-3" />
              )}
              {session.nombre} · {session.rol}
            </span>
            <span className="inline-flex items-center gap-1">
              {isOnline ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-amber-400" />
              )}
              {isOnline ? 'Online' : 'Offline'}
            </span>
            {pendingCount > 0 && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-medium text-amber-300">
                {pendingCount} sin subir
              </span>
            )}
            {!isConfigured && (
              <span className="rounded-full bg-slate-700 px-2 py-0.5 text-slate-300">
                Sin Sheet
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white shadow-sm active:scale-95 disabled:opacity-60"
            title="Sincronizar con Google Sheets"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Sync...' : 'Sync'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white active:scale-95"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
