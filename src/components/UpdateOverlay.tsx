import { Boxes, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import type { RemoteReleaseInfo } from '../services/updateService';

export interface UpdateOverlayState {
  phase: 'hidden' | 'checking' | 'downloading-ota' | 'apk-available' | 'error';
  progress: number;
  release: RemoteReleaseInfo | null;
  errorMessage: string | null;
}

interface UpdateOverlayProps {
  state: UpdateOverlayState;
  currentVersion: string;
  onRetryOta: () => void;
  onDownloadApk: () => void;
  onDismiss: () => void;
}

export function UpdateOverlay({
  state,
  currentVersion,
  onRetryOta,
  onDownloadApk,
  onDismiss,
}: UpdateOverlayProps) {
  if (state.phase === 'hidden') return null;

  const isMandatoryApk = state.phase === 'apk-available' && Boolean(state.release?.mandatory);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/95 px-5 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-md">
              {state.phase === 'checking' || state.phase === 'downloading-ota' ? (
                <RefreshCw className="h-6 w-6 animate-spin" />
              ) : state.phase === 'apk-available' ? (
                <Sparkles className="h-6 w-6" />
              ) : (
                <Boxes className="h-6 w-6" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {state.phase === 'checking' && 'Verificando versión...'}
                {state.phase === 'downloading-ota' &&
                  `Actualizando a v${state.release?.version || ''}`}
                {state.phase === 'apk-available' &&
                  `Nueva versión v${state.release?.version || ''}`}
                {state.phase === 'error' && 'No se pudo actualizar'}
              </h2>
              <p className="text-xs text-slate-500">Versión actual: v{currentVersion}</p>
            </div>
          </div>

          {state.phase !== 'downloading-ota' && !isMandatoryApk && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Contenido según fase */}
        {state.phase === 'checking' && (
          <p className="text-xs text-slate-600">
            Comprobando si hay mejoras disponibles para Mi Pañol...
          </p>
        )}

        {state.phase === 'downloading-ota' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              Descargando actualización automática. La app se reiniciará sola en unos segundos sin
              perder tus datos.
            </p>
            <div className="space-y-1.5">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-200"
                  style={{ width: `${Math.max(8, state.progress)}%` }}
                />
              </div>
              <p className="text-right text-[11px] font-bold text-teal-700">{state.progress}%</p>
            </div>
            {state.release?.notes && (
              <div className="max-h-28 overflow-y-auto rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 whitespace-pre-line">
                {state.release.notes}
              </div>
            )}
          </div>
        )}

        {state.phase === 'apk-available' && state.release && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">
              Esta versión incluye mejoras nativas de Android. Descarga el nuevo instalador APK y
              toca <strong>Actualizar</strong> (tus datos y sesión se mantienen).
            </p>
            {state.release.notes && (
              <div className="max-h-32 overflow-y-auto rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 whitespace-pre-line">
                {state.release.notes}
              </div>
            )}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onDownloadApk}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
              >
                <Download className="h-4 w-4" />
                Descargar e instalar APK
              </button>
              {!isMandatoryApk && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="w-full rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600 active:scale-[0.98]"
                >
                  Continuar con v{currentVersion}
                </button>
              )}
            </div>
          </div>
        )}

        {state.phase === 'error' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              {state.errorMessage || 'Ocurrió un problema al descargar la actualización.'}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onDismiss}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600"
              >
                Continuar
              </button>
              <button
                type="button"
                onClick={onRetryOta}
                className="flex-1 rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white"
              >
                Reintentar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
