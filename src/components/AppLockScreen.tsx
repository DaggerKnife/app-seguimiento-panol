import { Boxes, Fingerprint, Lock } from 'lucide-react';

interface AppLockScreenProps {
  authenticating: boolean;
  errorMessage: string | null;
  onUnlock: () => void;
}

export function AppLockScreen({
  authenticating,
  errorMessage,
  onUnlock,
}: AppLockScreenProps) {
  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-slate-900 px-6 text-white">
      <div className="w-full max-w-xs space-y-6 text-center">
        <div className="space-y-2.5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg shadow-teal-900/50">
            <Boxes className="h-9 w-9 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Mi Pañol</h1>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-[11px] font-semibold text-teal-300">
            <Lock className="h-3 w-3" />
            Acceso protegido
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          Verifica tu identidad con la huella, rostro, PIN o patrón configurado en tu dispositivo
          para continuar.
        </p>

        {errorMessage && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
            {errorMessage}
          </div>
        )}

        <button
          type="button"
          onClick={onUnlock}
          disabled={authenticating}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-teal-950/40 active:scale-[0.98] disabled:opacity-60"
        >
          <Fingerprint className="h-5 w-5" />
          {authenticating ? 'Verificando...' : 'Desbloquear'}
        </button>
      </div>
    </div>
  );
}
