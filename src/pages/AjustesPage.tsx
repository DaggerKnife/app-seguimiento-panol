import { Capacitor } from '@capacitor/core';
import {
  CheckCircle2,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  Link2,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  User,
  Users,
  Wifi,
} from 'lucide-react';
import { useState } from 'react';
import {
  exportAllDataSnapshot,
  seedPanolEventosStarterKit,
  softDeleteUsuario,
} from '../db/database';
import { testConnection } from '../services/syncService';
import type {
  AppSettings,
  Articulo,
  AuthSession,
  Consumible,
  Salida,
  Usuario,
} from '../types/models';
import {
  buildConnectionInviteMessage,
  copyTextToClipboard,
  encodeConnectionCode,
} from '../utils/connectionCode';
import { downloadTextFile, toCsv, todayISO } from '../utils/format';

interface AjustesPageProps {
  session: AuthSession;
  isAdmin: boolean;
  usuarios: Usuario[];
  settings: AppSettings;
  pendingSyncCount: number;
  isSyncing: boolean;
  articulos: Articulo[];
  salidas: Salida[];
  consumibles: Consumible[];
  appVersion: string;
  nativeBuild: number;
  checkingUpdate: boolean;
  onCheckUpdates: () => void;
  onSaveSettings: (partial: Partial<AppSettings>) => AppSettings;
  onSyncNow: () => void;
  onDataSeeded: (msg: string) => void;
  onNewUsuario: () => void;
  onEditUsuario: (u: Usuario) => void;
  onChangeOwnPassword: () => void;
  onLogout: () => void;
  onChanged: (msg: string) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AjustesPage({
  session,
  isAdmin,
  usuarios,
  settings,
  pendingSyncCount,
  isSyncing,
  articulos,
  salidas,
  consumibles,
  appVersion,
  nativeBuild,
  checkingUpdate,
  onCheckUpdates,
  onSaveSettings,
  onSyncNow,
  onDataSeeded,
  onNewUsuario,
  onEditUsuario,
  onChangeOwnPassword,
  onLogout,
  onChanged,
  onToast,
}: AjustesPageProps) {
  const [scriptUrl, setScriptUrl] = useState(settings.scriptUrl);
  const [apiToken, setApiToken] = useState(settings.apiToken);
  const [autoSync, setAutoSync] = useState(settings.autoSync);
  const [testing, setTesting] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      scriptUrl: scriptUrl.trim(),
      apiToken: apiToken.trim(),
      autoSync,
    });
    onToast('Configuración de Google Sheets guardada.', 'success');
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await testConnection(scriptUrl, apiToken);
      onToast(res.message, res.ok ? 'success' : 'error');
    } finally {
      setTesting(false);
    }
  };

  const hasSheetCreds = Boolean(scriptUrl.trim() && apiToken.trim());

  const handleCopyConnectionCode = async () => {
    if (!hasSheetCreds) {
      onToast('Configura primero la URL y Token de Google Sheets.', 'error');
      return;
    }
    const code = encodeConnectionCode(scriptUrl, apiToken);
    const copied = await copyTextToClipboard(code);
    onToast(
      copied
        ? 'Código de conexión copiado. Pégalo en el otro teléfono al iniciar sesión.'
        : 'No se pudo copiar automáticamente al portapapeles.',
      copied ? 'success' : 'error'
    );
  };

  const handleShareConnectionWhatsApp = () => {
    if (!hasSheetCreds) {
      onToast('Configura primero la URL y Token de Google Sheets.', 'error');
      return;
    }
    const msg = buildConnectionInviteMessage(scriptUrl, apiToken);
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleSeed = async () => {
    const ok = window.confirm(
      '¿Cargar artículos de ejemplo (mantelería, decoración, productos de limpieza y un préstamo activo) para probar la app?'
    );
    if (!ok) return;
    setSeeding(true);
    try {
      await seedPanolEventosStarterKit();
      onDataSeeded('Kit de ejemplo de Pañol Eventos cargado.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDeleteUser = async (u: Usuario) => {
    if (u.id === session.userId) {
      onToast('No puedes eliminar tu propio usuario mientras estás conectado.', 'error');
      return;
    }
    if (!window.confirm(`¿Eliminar al usuario "${u.nombre}" (@${u.usuario})?`)) return;
    await softDeleteUsuario(u.id);
    onChanged('Usuario eliminado.');
  };

  const handleExportJson = async () => {
    const snapshot = await exportAllDataSnapshot();
    downloadTextFile(
      `respaldo_panol_${todayISO()}.json`,
      JSON.stringify(snapshot, null, 2),
      'application/json;charset=utf-8'
    );
    onToast('Respaldo JSON descargado.', 'success');
  };

  const handleExportArticulosCsv = () => {
    const csv = toCsv(articulos, [
      'codigo',
      'tag_id',
      'nombre',
      'categoria',
      'color_medida',
      'ubicacion',
      'stock_total',
      'en_lavanderia',
      'danados_baja',
      'costo_reposicion',
      'notas',
    ]);
    downloadTextFile(`panol_articulos_${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    onToast('CSV de artículos descargado.', 'success');
  };

  const handleExportSalidasCsv = () => {
    const csv = toCsv(salidas, [
      'fecha_salida',
      'fecha_compromiso',
      'fecha_devolucion',
      'tipo',
      'persona_nombre',
      'evento',
      'resumen_articulos',
      'total_unidades_salida',
      'total_unidades_devueltas',
      'total_unidades_pendientes',
      'estado',
      'creado_por',
      'devuelto_por',
      'notas',
    ]);
    downloadTextFile(`panol_salidas_${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    onToast('CSV de salidas descargado.', 'success');
  };

  const handleExportConsumiblesCsv = () => {
    const csv = toCsv(consumibles, [
      'codigo',
      'nombre',
      'categoria',
      'unidad',
      'ubicacion',
      'stock_inicial',
      'stock_minimo',
      'costo_referencia',
      'notas',
    ]);
    downloadTextFile(`panol_consumibles_${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    onToast('CSV de consumibles descargado.', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Mi Sesión */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              {isAdmin ? <Shield className="h-5 w-5" /> : <User className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{session.nombre}</p>
              <p className="text-xs text-slate-500">
                @{session.usuario} ·{' '}
                <span className="font-semibold text-teal-700">{session.rol}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onChangeOwnPassword}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 active:scale-95"
          >
            <KeyRound className="h-3.5 w-3.5 text-teal-600" />
            Cambiar contraseña
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 active:scale-95"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </div>

      {/* Gestión de Usuarios (solo Admin) */}
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Usuarios y Roles ({usuarios.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={onNewUsuario}
              className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo
            </button>
          </div>

          <div className="space-y-2">
            {usuarios.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-slate-900">{u.nombre}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        u.rol === 'Admin'
                          ? 'bg-teal-100 text-teal-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {u.rol}
                    </span>
                    {!u.activo && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    @{u.usuario}
                    {u.id === session.userId ? ' (tú)' : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onEditUsuario(u)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800"
                    title="Editar usuario"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {u.id !== session.userId && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteUser(u)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Eliminar usuario"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Conexión Google Sheets */}
      {isAdmin ? (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3.5"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900">Conexión con Google Sheets</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pega la URL del Web App (<code>/exec</code>) y tu Token secreto configurado en{' '}
              <code>apps-script/Code.gs</code>.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              URL Google Apps Script (/exec)
            </label>
            <input
              type="url"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={scriptUrl}
              onChange={(e) => setScriptUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">API Token</label>
            <input
              type="password"
              placeholder="Tu token secreto"
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-teal-500"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700">
            <span>Sincronizar automáticamente al guardar</span>
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => setAutoSync(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs active:scale-95"
            >
              <Save className="h-4 w-4" />
              Guardar
            </button>
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 active:scale-95 disabled:opacity-50"
            >
              <Wifi className="h-4 w-4 text-teal-600" />
              {testing ? 'Probando...' : 'Probar'}
            </button>
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-bold text-white active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
            <span>
              Pendientes por subir: <strong className="text-slate-800">{pendingSyncCount}</strong>
            </span>
            <span>
              Última sync:{' '}
              <strong className="text-slate-800">
                {settings.lastSyncAt
                  ? new Date(settings.lastSyncAt).toLocaleString('es-CL', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })
                  : 'Nunca'}
              </strong>
            </span>
          </div>

          {hasSheetCreds && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900">
                <Link2 className="h-3.5 w-3.5 text-teal-600" />
                Vincular otro dispositivo (1 toque)
              </div>
              <p className="text-[11px] text-teal-800/80">
                Comparte este código con otro teléfono para conectarlo al mismo Google Sheet sin
                escribir la URL ni el token manualmente.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyConnectionCode()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white border border-teal-200 px-3 py-2 text-xs font-bold text-teal-800 active:scale-95"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar código
                </button>
                <button
                  type="button"
                  onClick={handleShareConnectionWhatsApp}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white active:scale-95"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
              </div>
            </div>
          )}
        </form>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900">Estado de sincronización</h2>
          <p className="text-xs text-slate-500">
            Pendientes por subir: <strong className="text-slate-800">{pendingSyncCount}</strong> ·
            Última sync:{' '}
            <strong className="text-slate-800">
              {settings.lastSyncAt
                ? new Date(settings.lastSyncAt).toLocaleString('es-CL', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })
                : 'Nunca'}
            </strong>
          </p>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            Sincronizar ahora
          </button>
        </div>
      )}

      {/* Datos de ejemplo (solo Admin) */}
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Datos de prueba (Eventos y Limpieza)
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Precarga manteles, caminos de mesa, centros de vidrio, detergente, quitamanchas y un
            préstamo activo para probar todo el flujo en segundos.
          </p>
          <button
            type="button"
            onClick={() => void handleSeed()}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 active:scale-95 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {seeding ? 'Cargando...' : 'Cargar kit de ejemplo'}
          </button>
        </div>
      )}

      {/* Respaldo local (solo Admin) */}
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900">Respaldo y exportación local</h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-teal-600" />
              Backup JSON
            </button>
            <button
              type="button"
              onClick={handleExportArticulosCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-slate-500" />
              Artículos CSV
            </button>
            <button
              type="button"
              onClick={handleExportSalidasCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-slate-500" />
              Salidas CSV
            </button>
            <button
              type="button"
              onClick={handleExportConsumiblesCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-slate-500" />
              Consumibles CSV
            </button>
          </div>
        </div>
      )}

      {/* Seguridad de acceso del dispositivo (solo en app móvil nativa) */}
      {Capacitor.isNativePlatform() && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <label className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Fingerprint className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">Bloqueo al abrir</p>
                <p className="text-[11px] text-slate-500">
                  Pedir huella, rostro, PIN o patrón del teléfono para abrir la app
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.biometricLock}
              onChange={(e) => {
                onSaveSettings({ biometricLock: e.target.checked });
                onToast(
                  e.target.checked
                    ? 'Bloqueo con seguridad del dispositivo activado.'
                    : 'Bloqueo al abrir desactivado.',
                  'info'
                );
              }}
              className="h-5 w-5 shrink-0 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
          </label>
        </div>
      )}

      {/* Versión y Actualizaciones */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Versión de Mi Pañol</h2>
            <p className="text-xs text-slate-500">
              v{appVersion} · Build nativo {nativeBuild} · Auto-actualización activa
            </p>
          </div>
          <button
            type="button"
            onClick={onCheckUpdates}
            disabled={checkingUpdate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-teal-600 ${checkingUpdate ? 'animate-spin' : ''}`} />
            {checkingUpdate ? 'Buscando...' : 'Buscar'}
          </button>
        </div>
      </div>

      {/* Nota QR / NFC futuro */}
      <div className="rounded-2xl border border-slate-200 bg-slate-100/70 p-4 text-xs text-slate-600 space-y-1">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <QrCode className="h-4 w-4 text-teal-700" />
          Preparado para Etiquetas QR y NFC (v2)
        </div>
        <p>
          Cada artículo y consumible ya guarda <strong>Código</strong> (ej. <code>MNT-001</code>) y{' '}
          <strong>Tag ID</strong> para que puedas activar escaneo QR por cámara o lectura NFC en
          Android sin perder ni migrar tu inventario.
        </p>
      </div>
    </div>
  );
}
