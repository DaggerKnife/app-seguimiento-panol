import {
  Boxes,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  LogIn,
  ShieldCheck,
  UserPlus,
  Wifi,
} from 'lucide-react';
import { useState } from 'react';
import { testConnection } from '../services/syncService';
import type { AppSettings } from '../types/models';
import { decodeConnectionCode } from '../utils/connectionCode';

interface LoginPageProps {
  hasLocalUsers: boolean;
  settings: AppSettings;
  isOnline: boolean;
  onLogin: (username: string, password: string) => Promise<{ ok: boolean; message: string }>;
  onCreateInitialAdmin: (
    usuario: string,
    nombre: string,
    password: string
  ) => Promise<{ ok: boolean; message: string }>;
  onSaveSettings: (partial: Partial<AppSettings>) => AppSettings;
}

export function LoginPage({
  hasLocalUsers,
  settings,
  isOnline,
  onLogin,
  onCreateInitialAdmin,
  onSaveSettings,
}: LoginPageProps) {
  const isSheetConfigured = Boolean(settings.scriptUrl.trim() && settings.apiToken.trim());
  const needsBootstrap = !hasLocalUsers && !isSheetConfigured;

  const [mode, setMode] = useState<'login' | 'setup'>(needsBootstrap ? 'setup' : 'login');
  const [usuario, setUsuario] = useState(needsBootstrap ? 'admin' : '');
  const [nombre, setNombre] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Panel desplegable para conectar Google Sheets antes de entrar (útil en teléfono nuevo)
  const [showSheetConfig, setShowSheetConfig] = useState(false);
  const [quickCode, setQuickCode] = useState('');
  const [scriptUrl, setScriptUrl] = useState(settings.scriptUrl);
  const [apiToken, setApiToken] = useState(settings.apiToken);
  const [sheetStatus, setSheetStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingSheet, setTestingSheet] = useState(false);

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await onLogin(usuario, password);
      if (!res.ok) setErrorMsg(res.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanPass = password.trim();
    if (cleanPass.length < 4) {
      setErrorMsg('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (cleanPass !== confirmPassword.trim()) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onCreateInitialAdmin(usuario, nombre || 'Administrador', cleanPass);
      if (!res.ok) setErrorMsg(res.message);
    } finally {
      setSubmitting(false);
    }
  };

  const applyAndTestSheet = async (targetUrl: string, targetToken: string) => {
    const cleanUrl = targetUrl.trim();
    const cleanToken = targetToken.trim();
    setScriptUrl(cleanUrl);
    setApiToken(cleanToken);
    setTestingSheet(true);
    setSheetStatus(null);
    setErrorMsg(null);
    try {
      onSaveSettings({
        scriptUrl: cleanUrl,
        apiToken: cleanToken,
      });
      const res = await testConnection(cleanUrl, cleanToken);
      setSheetStatus({ ok: res.ok, text: res.message });
      if (res.ok) {
        setMode('login');
        setUsuario((prev) => (prev === 'admin' && !hasLocalUsers ? '' : prev));
      }
    } finally {
      setTestingSheet(false);
    }
  };

  const handleSaveAndTestSheet = async () => {
    await applyAndTestSheet(scriptUrl, apiToken);
  };

  const handleConnectWithQuickCode = async (rawCode?: string) => {
    const source = rawCode ?? quickCode;
    const decoded = decodeConnectionCode(source);
    if (!decoded) {
      setSheetStatus({
        ok: false,
        text: 'Código inválido. Pide al Admin que copie el código desde Ajustes → Vincular otro dispositivo.',
      });
      return;
    }
    setQuickCode('');
    await applyAndTestSheet(decoded.scriptUrl, decoded.apiToken);
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        setSheetStatus({
          ok: false,
          text: 'Pega el código manualmente en el recuadro y presiona "Conectar con código".',
        });
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setSheetStatus({ ok: false, text: 'El portapapeles está vacío.' });
        return;
      }
      setQuickCode(text.trim());
      await handleConnectWithQuickCode(text);
    } catch {
      setSheetStatus({
        ok: false,
        text: 'Mantén presionado el recuadro para pegar el código y luego toca "Conectar con código".',
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-sm space-y-5">
        {/* Branding */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-lg shadow-teal-900/50">
            <Boxes className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Mi Pañol</h1>
          <p className="text-xs text-slate-400">
            Mantelería, Decoración, Eventos y Limpieza
          </p>
        </div>

        {/* Tarjeta principal */}
        <div className="rounded-3xl bg-white p-5 shadow-2xl space-y-4">
          {!hasLocalUsers && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition-all ${
                  mode === 'login' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('setup');
                  setErrorMsg(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition-all ${
                  mode === 'setup' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Crear Admin local
              </button>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleSubmitLogin} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Iniciar sesión</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isSheetConfigured && isOnline
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {isSheetConfigured && isOnline ? 'Google Sheets' : 'Modo offline'}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Usuario</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="Ej. admin"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                {submitting ? 'Verificando...' : 'Entrar'}
              </button>

              {!isSheetConfigured && !hasLocalUsers && (
                <p className="text-center text-[11px] text-slate-500">
                  ¿Primera vez? Conecta tu Google Sheet abajo o crea tu cuenta Admin local.
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={handleSubmitSetup} className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-teal-600" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Crear cuenta Admin inicial</h2>
                  <p className="text-[11px] text-slate-500">
                    Luego podrás agregar Operadores y sincronizar con Google Sheets.
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tu nombre *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Joshua"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Usuario de acceso *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. admin"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm lowercase outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Contraseña *
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    placeholder="Mín. 4 caracteres"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Repetir *
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    placeholder="Confirmar"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                {submitting ? 'Creando cuenta...' : 'Crear Admin y entrar'}
              </button>
            </form>
          )}

          {/* Conexión Google Sheets desplegable */}
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowSheetConfig((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-semibold text-slate-600 hover:text-teal-700"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-teal-600" />
                {isSheetConfigured
                  ? 'Google Sheet conectado (cambiar)'
                  : 'Conectar Google Sheet antes de entrar'}
              </span>
              {showSheetConfig ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {showSheetConfig && (
              <div className="mt-3 space-y-3 rounded-2xl bg-slate-50 p-3">
                {/* Código de conexión rápida (1 toque) */}
                <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/60 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-900">
                      <Link2 className="h-3.5 w-3.5 text-teal-600" />
                      Código de conexión rápida
                    </span>
                    <button
                      type="button"
                      onClick={() => void handlePasteFromClipboard()}
                      disabled={testingSheet}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-teal-700 shadow-2xs active:scale-95 disabled:opacity-50"
                    >
                      <ClipboardPaste className="h-3 w-3" />
                      Pegar
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Pega MIPANOL1:... o el mensaje de WhatsApp"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value)}
                    className="w-full rounded-xl border border-teal-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleConnectWithQuickCode()}
                    disabled={testingSheet || !quickCode.trim()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-50"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    {testingSheet ? 'Conectando...' : 'Conectar con código'}
                  </button>
                </div>

                {/* Configuración manual URL + Token */}
                <div className="space-y-2 border-t border-slate-200 pt-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    O ingresar manualmente
                  </p>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      URL Apps Script (/exec)
                    </label>
                    <input
                      type="url"
                      placeholder="https://script.google.com/macros/s/.../exec"
                      value={scriptUrl}
                      onChange={(e) => setScriptUrl(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      API Token
                    </label>
                    <input
                      type="password"
                      placeholder="Token secreto"
                      value={apiToken}
                      onChange={(e) => setApiToken(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveAndTestSheet()}
                    disabled={testingSheet}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-50"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    {testingSheet ? 'Probando conexión...' : 'Guardar y probar conexión'}
                  </button>
                </div>

                {sheetStatus && (
                  <p
                    className={`text-[11px] font-semibold ${
                      sheetStatus.ok ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {sheetStatus.text}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
