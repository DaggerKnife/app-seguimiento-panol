import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearSession,
  db,
  loadSession,
  loadSettings,
  saveSession,
  saveSettings,
  saveUsuario,
} from '../db/database';
import { loginUser, syncWithGoogleSheets } from '../services/syncService';
import type {
  AppSettings,
  Articulo,
  AuthSession,
  Consumible,
  MovimientoConsumible,
  Persona,
  Salida,
  Usuario,
} from '../types/models';
import {
  computeArticuloBalances,
  computeConsumibleBalances,
  isSalidaOverdue,
  type ArticuloBalance,
  type ConsumibleBalance,
} from '../utils/inventory';

export interface ToastMessage {
  text: string;
  type: 'success' | 'error' | 'info';
}

export function useAppData() {
  const [articulos, setArticulos] = useState<Articulo[]>([]);
  const [salidas, setSalidas] = useState<Salida[]>([]);
  const [consumibles, setConsumibles] = useState<Consumible[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoConsumible[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [session, setSession] = useState<AuthSession | null>(() => loadSession());
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const syncingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    setToast({ text, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshLocal = useCallback(async () => {
    const [a, s, c, m, p, u, qCount] = await Promise.all([
      db.articulos.filter((x) => !x.deleted).toArray(),
      db.salidas.filter((x) => !x.deleted).toArray(),
      db.consumibles.filter((x) => !x.deleted).toArray(),
      db.movimientos_consumibles.filter((x) => !x.deleted).toArray(),
      db.personas.filter((x) => !x.deleted).toArray(),
      db.usuarios.filter((x) => !x.deleted).toArray(),
      db.syncQueue.count(),
    ]);

    a.sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    s.sort((x, y) => {
      if (x.fecha_salida !== y.fecha_salida) return y.fecha_salida.localeCompare(x.fecha_salida);
      return y.updated_at.localeCompare(x.updated_at);
    });
    c.sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    m.sort((x, y) => {
      if (x.fecha !== y.fecha) return y.fecha.localeCompare(x.fecha);
      return y.updated_at.localeCompare(x.updated_at);
    });
    p.sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    u.sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));

    setArticulos(a);
    setSalidas(s);
    setConsumibles(c);
    setMovimientos(m);
    setPersonas(p);
    setUsuarios(u);
    setPendingSyncCount(qCount);
    setSettings(loadSettings());

    // Mantener sesión sincronizada si cambió el rol o desactivaron al usuario desde otro dispositivo
    const currentSess = loadSession();
    if (currentSess) {
      const latestUser = u.find((x) => x.id === currentSess.userId);
      if (latestUser) {
        if (!latestUser.activo) {
          clearSession();
          setSession(null);
        } else if (
          latestUser.nombre !== currentSess.nombre ||
          latestUser.rol !== currentSess.rol ||
          latestUser.usuario !== currentSess.usuario
        ) {
          const updatedSess = saveSession({
            ...currentSess,
            nombre: latestUser.nombre,
            rol: latestUser.rol,
            usuario: latestUser.usuario,
          });
          setSession(updatedSess);
        }
      }
    }

    setLoading(false);
  }, []);

  const syncNow = useCallback(
    async (silent = false) => {
      if (syncingRef.current) return;
      const current = loadSettings();
      if (!current.scriptUrl.trim() || !current.apiToken.trim()) {
        if (!silent) showToast('Configura Google Sheets en Ajustes para sincronizar.', 'info');
        return;
      }
      if (!navigator.onLine) {
        if (!silent) showToast('Sin internet. Se subirá automáticamente al reconectar.', 'info');
        return;
      }

      syncingRef.current = true;
      setIsSyncing(true);
      try {
        const res = await syncWithGoogleSheets();
        await refreshLocal();
        if (!silent || !res.ok) {
          showToast(res.message, res.ok ? 'success' : 'error');
        }
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [refreshLocal, showToast]
  );

  const notifyLocalMutation = useCallback(
    async (message?: string) => {
      await refreshLocal();
      if (message) showToast(message, 'success');
      const current = loadSettings();
      if (current.autoSync && navigator.onLine && current.scriptUrl.trim() && current.apiToken.trim()) {
        void syncNow(true);
      }
    },
    [refreshLocal, showToast, syncNow]
  );

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    const next = saveSettings(partial);
    setSettings(next);
    return next;
  }, []);

  const handleLogin = useCallback(
    async (username: string, plainPassword: string) => {
      const res = await loginUser(username, plainPassword);
      if (!res.ok || !res.user) {
        return { ok: false, message: res.message };
      }
      const nextSess = saveSession({
        userId: res.user.id,
        usuario: res.user.usuario,
        nombre: res.user.nombre,
        rol: res.user.rol,
        loggedInAt: new Date().toISOString(),
      });
      setSession(nextSess);
      await refreshLocal();
      showToast(res.message, 'success');
      const current = loadSettings();
      if (
        (current.autoSync || !current.lastSyncAt) &&
        navigator.onLine &&
        current.scriptUrl.trim() &&
        current.apiToken.trim()
      ) {
        void syncNow(true);
      }
      return { ok: true, message: res.message };
    },
    [refreshLocal, showToast, syncNow]
  );

  const handleCreateInitialAdmin = useCallback(
    async (usuario: string, nombre: string, plainPassword: string) => {
      try {
        const created = await saveUsuario({
          usuario,
          nombre,
          rol: 'Admin',
          plainPassword,
          activo: true,
        });
        const nextSess = saveSession({
          userId: created.id,
          usuario: created.usuario,
          nombre: created.nombre,
          rol: created.rol,
          loggedInAt: new Date().toISOString(),
        });
        setSession(nextSess);
        await refreshLocal();
        showToast(`Cuenta Admin creada. ¡Bienvenido/a, ${created.nombre}!`, 'success');
        const current = loadSettings();
        if (current.autoSync && navigator.onLine && current.scriptUrl.trim() && current.apiToken.trim()) {
          void syncNow(true);
        }
        return { ok: true, message: 'Cuenta creada.' };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'No se pudo crear la cuenta.',
        };
      }
    },
    [refreshLocal, showToast, syncNow]
  );

  const handleLogout = useCallback(() => {
    clearSession();
    setSession(null);
    showToast('Sesión cerrada.', 'info');
  }, [showToast]);

  useEffect(() => {
    void refreshLocal().then(() => {
      const current = loadSettings();
      const activeSess = loadSession();
      if (
        activeSess &&
        current.autoSync &&
        navigator.onLine &&
        current.scriptUrl.trim() &&
        current.apiToken.trim()
      ) {
        void syncNow(true);
      }
    });
  }, [refreshLocal, syncNow]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      const current = loadSettings();
      if (current.autoSync && current.scriptUrl.trim() && current.apiToken.trim()) {
        void syncNow(true);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  const articuloBalances = useMemo<ArticuloBalance[]>(
    () => computeArticuloBalances(articulos, salidas),
    [articulos, salidas]
  );

  const articuloBalanceMap = useMemo(() => {
    const map = new Map<string, ArticuloBalance>();
    for (const b of articuloBalances) map.set(b.articulo.id, b);
    return map;
  }, [articuloBalances]);

  const consumibleBalances = useMemo<ConsumibleBalance[]>(
    () => computeConsumibleBalances(consumibles, movimientos),
    [consumibles, movimientos]
  );

  const consumibleBalanceMap = useMemo(() => {
    const map = new Map<string, ConsumibleBalance>();
    for (const b of consumibleBalances) map.set(b.consumible.id, b);
    return map;
  }, [consumibleBalances]);

  const activeSalidasCount = useMemo(
    () => salidas.filter((s) => s.estado === 'Afuera' || s.estado === 'Parcial').length,
    [salidas]
  );

  const overdueSalidasCount = useMemo(
    () => salidas.filter((s) => isSalidaOverdue(s)).length,
    [salidas]
  );

  const lowStockConsumiblesCount = useMemo(
    () => consumibleBalances.filter((b) => b.consumible.activo && b.estado !== 'ok').length,
    [consumibleBalances]
  );

  const totalUnidadesAfuera = useMemo(
    () => articuloBalances.reduce((acc, b) => acc + b.afueraTotal, 0),
    [articuloBalances]
  );

  const totalEnLavanderia = useMemo(
    () => articuloBalances.reduce((acc, b) => acc + b.enLavanderia, 0),
    [articuloBalances]
  );

  return {
    articulos,
    salidas,
    consumibles,
    movimientos,
    personas,
    usuarios,
    session,
    isAdmin: session?.rol === 'Admin',
    articuloBalances,
    articuloBalanceMap,
    consumibleBalances,
    consumibleBalanceMap,
    activeSalidasCount,
    overdueSalidasCount,
    lowStockConsumiblesCount,
    totalUnidadesAfuera,
    totalEnLavanderia,
    pendingSyncCount,
    settings,
    isOnline,
    isSyncing,
    loading,
    toast,
    showToast,
    syncNow,
    notifyLocalMutation,
    updateSettings,
    login: handleLogin,
    createInitialAdmin: handleCreateInitialAdmin,
    logout: handleLogout,
  };
}
