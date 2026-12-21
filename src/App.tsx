import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppLockScreen } from './components/AppLockScreen';
import { ArticuloModal } from './components/ArticuloModal';
import { BottomNav, type NavTab } from './components/BottomNav';
import { ConsumibleModal } from './components/ConsumibleModal';
import { DevolucionModal } from './components/DevolucionModal';
import { MovimientoConsumibleModal } from './components/MovimientoConsumibleModal';
import { PersonaModal } from './components/PersonaModal';
import { SalidaModal } from './components/SalidaModal';
import { TopBar } from './components/TopBar';
import { UpdateOverlay, type UpdateOverlayState } from './components/UpdateOverlay';
import { UsuarioModal } from './components/UsuarioModal';
import { APP_NATIVE_VERSION, APP_WEB_VERSION } from './config/appVersion';
import { useAppData } from './hooks/useAppData';
import { AjustesPage } from './pages/AjustesPage';
import { DashboardPage } from './pages/DashboardPage';
import { InventarioPage } from './pages/InventarioPage';
import { LoginPage } from './pages/LoginPage';
import { PersonasPage } from './pages/PersonasPage';
import { SalidasPage } from './pages/SalidasPage';
import {
  authenticateWithDeviceSecurity,
  isDeviceSecurityAvailable,
} from './services/biometricService';
import {
  applyOtaUpdate,
  checkForAppUpdate,
  getInstalledVersionLabel,
  type RemoteReleaseInfo,
} from './services/updateService';
import type {
  Articulo,
  Consumible,
  MovimientoConsumible,
  Persona,
  Salida,
  TipoMovimientoConsumible,
  Usuario,
} from './types/models';

const TAB_TITLES: Record<NavTab, string> = {
  inicio: 'Mi Pañol — Resumen',
  salidas: 'Préstamos y Usos',
  inventario: 'Inventario del Pañol',
  personas: 'Personas',
  ajustes: 'Ajustes y Usuarios',
};

export function App() {
  const {
    articulos,
    salidas,
    consumibles,
    movimientos,
    personas,
    usuarios,
    session,
    isAdmin,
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
    login,
    createInitialAdmin,
    logout,
  } = useAppData();

  const [activeTab, setActiveTab] = useState<NavTab>('inicio');

  // Estados de modales
  const [salidaModalOpen, setSalidaModalOpen] = useState(false);
  const [editingSalida, setEditingSalida] = useState<Salida | null>(null);
  const [preselectedArtId, setPreselectedArtId] = useState<string | null>(null);
  const [preselectedPersonaId, setPreselectedPersonaId] = useState<string | null>(null);

  const [devolucionSalida, setDevolucionSalida] = useState<Salida | null>(null);

  const [articuloModalOpen, setArticuloModalOpen] = useState(false);
  const [editingArticulo, setEditingArticulo] = useState<Articulo | null>(null);

  const [consumibleModalOpen, setConsumibleModalOpen] = useState(false);
  const [editingConsumible, setEditingConsumible] = useState<Consumible | null>(null);

  const [movModalOpen, setMovModalOpen] = useState(false);
  const [movDefaultTipo, setMovDefaultTipo] = useState<TipoMovimientoConsumible>('Uso');
  const [editingMov, setEditingMov] = useState<MovimientoConsumible | null>(null);
  const [preselectedConsId, setPreselectedConsId] = useState<string | null>(null);

  const [personaModalOpen, setPersonaModalOpen] = useState(false);
  const [editingPersona, setEditingPersona] = useState<Persona | null>(null);

  const [usuarioModalOpen, setUsuarioModalOpen] = useState(false);
  const [editingUsuario, setEditingUsuario] = useState<Usuario | null>(null);
  const [selfPasswordOnly, setSelfPasswordOnly] = useState(false);

  // Estado de bloqueo biométrico / PIN / patrón del dispositivo
  const isNative = Capacitor.isNativePlatform();
  const [deviceLocked, setDeviceLocked] = useState(() => isNative && settings.biometricLock);
  const [biometricPrompting, setBiometricPrompting] = useState(false);
  const [biometricError, setBiometricError] = useState<string | null>(null);
  const biometricInProgressRef = useRef(false);
  const lastUnlockedAtRef = useRef(0);
  const backgroundedAtRef = useRef<number | null>(null);
  const biometricEnabledRef = useRef(settings.biometricLock);
  biometricEnabledRef.current = settings.biometricLock;

  const triggerDeviceUnlock = useCallback(async () => {
    if (!Capacitor.isNativePlatform()) {
      setDeviceLocked(false);
      return;
    }
    if (biometricInProgressRef.current) return;

    biometricInProgressRef.current = true;
    setBiometricPrompting(true);
    setBiometricError(null);
    try {
      const available = await isDeviceSecurityAvailable();
      if (!available) {
        // El teléfono no tiene huella ni PIN/patrón configurado: no bloquear al usuario
        lastUnlockedAtRef.current = Date.now();
        setDeviceLocked(false);
        return;
      }

      const res = await authenticateWithDeviceSecurity();
      if (res.ok) {
        lastUnlockedAtRef.current = Date.now();
        setDeviceLocked(false);
        setBiometricError(null);
      } else {
        setDeviceLocked(true);
        setBiometricError(res.message || 'Verifica tu identidad para ingresar.');
      }
    } finally {
      setBiometricPrompting(false);
      // Pequeña ventana para ignorar el appStateChange(true) que dispara Android al cerrar AuthActivity
      window.setTimeout(() => {
        biometricInProgressRef.current = false;
      }, 800);
    }
  }, []);

  // Pedir huella / clave inmediatamente al abrir la app
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (!settings.biometricLock) {
      setDeviceLocked(false);
      return;
    }
    void triggerDeviceUnlock();
    // Solo al arranque inicial
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Volver a pedir huella / clave si la app pasó >15s en segundo plano
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let removeListener: (() => Promise<void>) | null = null;

    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!active || !biometricEnabledRef.current) return;
      if (biometricInProgressRef.current) return;

      if (!isActive) {
        backgroundedAtRef.current = Date.now();
      } else {
        const bgAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        const sinceUnlock = Date.now() - lastUnlockedAtRef.current;
        if (bgAt && Date.now() - bgAt > 15_000 && sinceUnlock > 2000) {
          setDeviceLocked(true);
          void triggerDeviceUnlock();
        }
      }
    }).then((handle) => {
      if (active) {
        removeListener = () => handle.remove();
      } else {
        void handle.remove();
      }
    });

    return () => {
      active = false;
      if (removeListener) void removeListener();
    };
  }, [triggerDeviceUnlock]);

  // Estado del auto-actualizador híbrido (Opción 1 OTA + Opción 2 APK)
  const [installedVersion, setInstalledVersion] = useState(APP_WEB_VERSION);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateOverlay, setUpdateOverlay] = useState<UpdateOverlayState>({
    phase: 'hidden',
    progress: 0,
    release: null,
    errorMessage: null,
  });

  const runOtaDownload = useCallback(async (release: RemoteReleaseInfo) => {
    setUpdateOverlay({
      phase: 'downloading-ota',
      progress: 5,
      release,
      errorMessage: null,
    });
    try {
      await applyOtaUpdate(release, (percent) => {
        setUpdateOverlay((prev) => ({ ...prev, progress: percent }));
      });
    } catch (err) {
      setUpdateOverlay({
        phase: 'error',
        progress: 0,
        release,
        errorMessage:
          err instanceof Error
            ? err.message
            : 'No se pudo descargar la actualización automática.',
      });
    }
  }, []);

  const handleCheckUpdates = useCallback(
    async (manual = false) => {
      if (checkingUpdate) return;
      setCheckingUpdate(true);
      try {
        const outcome = await checkForAppUpdate(manual ? 8000 : 4000);
        setInstalledVersion(outcome.currentVersion);

        if (outcome.status === 'ota-available') {
          await runOtaDownload(outcome.release);
          return;
        }

        if (outcome.status === 'apk-required') {
          setUpdateOverlay({
            phase: 'apk-available',
            progress: 0,
            release: outcome.release,
            errorMessage: null,
          });
          return;
        }

        if (manual) {
          showToast(
            outcome.message,
            outcome.status === 'up-to-date' ? 'success' : outcome.status === 'error' ? 'error' : 'info'
          );
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    [checkingUpdate, runOtaDownload, showToast]
  );

  useEffect(() => {
    void getInstalledVersionLabel().then(setInstalledVersion);
    if (Capacitor.isNativePlatform() && navigator.onLine) {
      void handleCheckUpdates(false);
    }
    // Solo al iniciar la app
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownloadApk = useCallback(() => {
    const url = updateOverlay.release?.apkUrl;
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [updateOverlay.release]);

  const handleDismissUpdate = useCallback(() => {
    setUpdateOverlay({
      phase: 'hidden',
      progress: 0,
      release: null,
      errorMessage: null,
    });
  }, []);

  const isConfigured = Boolean(settings.scriptUrl.trim() && settings.apiToken.trim());

  const updateOverlayEl = (
    <UpdateOverlay
      state={updateOverlay}
      currentVersion={installedVersion}
      onRetryOta={() => {
        if (updateOverlay.release) {
          void runOtaDownload(updateOverlay.release);
        } else {
          void handleCheckUpdates(true);
        }
      }}
      onDownloadApk={handleDownloadApk}
      onDismiss={handleDismissUpdate}
    />
  );

  const lockOverlayEl = deviceLocked ? (
    <AppLockScreen
      authenticating={biometricPrompting}
      errorMessage={biometricError}
      onUnlock={() => void triggerDeviceUnlock()}
    />
  ) : null;

  if (loading) {
    return (
      <>
        {updateOverlayEl}
        {lockOverlayEl}
        <div className="flex min-h-screen items-center justify-center bg-slate-900 text-sm text-slate-300">
          Cargando Mi Pañol...
        </div>
      </>
    );
  }

  if (!session) {
    return (
      <>
        {updateOverlayEl}
        {lockOverlayEl}
        <LoginPage
          hasLocalUsers={usuarios.length > 0}
          settings={settings}
          isOnline={isOnline}
          onLogin={login}
          onCreateInitialAdmin={createInitialAdmin}
          onSaveSettings={updateSettings}
        />
      </>
    );
  }

  const openNewSalida = (opts?: { articuloId?: string; personaId?: string }) => {
    setEditingSalida(null);
    setPreselectedArtId(opts?.articuloId ?? null);
    setPreselectedPersonaId(opts?.personaId ?? null);
    setSalidaModalOpen(true);
  };

  const openEditSalida = (s: Salida) => {
    setEditingSalida(s);
    setPreselectedArtId(null);
    setPreselectedPersonaId(null);
    setSalidaModalOpen(true);
  };

  const openNewArticulo = () => {
    setEditingArticulo(null);
    setArticuloModalOpen(true);
  };

  const openEditArticulo = (a: Articulo) => {
    setEditingArticulo(a);
    setArticuloModalOpen(true);
  };

  const openNewConsumible = () => {
    setEditingConsumible(null);
    setConsumibleModalOpen(true);
  };

  const openEditConsumible = (c: Consumible) => {
    setEditingConsumible(c);
    setConsumibleModalOpen(true);
  };

  const openNewMovimiento = (tipo: TipoMovimientoConsumible, consumibleId?: string) => {
    setEditingMov(null);
    setMovDefaultTipo(tipo);
    setPreselectedConsId(consumibleId ?? null);
    setMovModalOpen(true);
  };

  const openEditMovimiento = (m: MovimientoConsumible) => {
    setEditingMov(m);
    setMovDefaultTipo(m.tipo);
    setPreselectedConsId(null);
    setMovModalOpen(true);
  };

  const openNewPersona = () => {
    setEditingPersona(null);
    setPersonaModalOpen(true);
  };

  const openEditPersona = (p: Persona) => {
    setEditingPersona(p);
    setPersonaModalOpen(true);
  };

  const openNewUsuario = () => {
    setEditingUsuario(null);
    setSelfPasswordOnly(false);
    setUsuarioModalOpen(true);
  };

  const openEditUsuario = (u: Usuario) => {
    setEditingUsuario(u);
    setSelfPasswordOnly(false);
    setUsuarioModalOpen(true);
  };

  const openSelfPassword = () => {
    const me = usuarios.find((u) => u.id === session.userId) || null;
    if (!me) {
      showToast('Sincroniza primero para actualizar tu contraseña.', 'info');
      return;
    }
    setEditingUsuario(me);
    setSelfPasswordOnly(true);
    setUsuarioModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {updateOverlayEl}
      {lockOverlayEl}
      <TopBar
        title={TAB_TITLES[activeTab]}
        session={session}
        isOnline={isOnline}
        isSyncing={isSyncing}
        isConfigured={isConfigured}
        pendingCount={pendingSyncCount}
        onSync={() => void syncNow(false)}
        onLogout={logout}
      />

      {toast && (
        <div className="pointer-events-none fixed inset-x-4 top-20 z-50 mx-auto max-w-md">
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-semibold text-white shadow-lg ${
              toast.type === 'success'
                ? 'bg-emerald-600'
                : toast.type === 'error'
                  ? 'bg-rose-600'
                  : 'bg-slate-800'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 pb-24 pt-4">
        {activeTab === 'inicio' && (
          <DashboardPage
            salidas={salidas}
            articuloBalances={articuloBalances}
            consumibleBalances={consumibleBalances}
            personas={personas}
            totalUnidadesAfuera={totalUnidadesAfuera}
            totalEnLavanderia={totalEnLavanderia}
            overdueSalidasCount={overdueSalidasCount}
            lowStockConsumiblesCount={lowStockConsumiblesCount}
            onNewSalida={() => openNewSalida()}
            onReturnSalida={(s) => setDevolucionSalida(s)}
            onEditSalida={openEditSalida}
            onNewUsoConsumible={(id) => openNewMovimiento('Uso', id)}
            onNewIngresoConsumible={(id) => openNewMovimiento('Ingreso', id)}
            onGoToSalidas={() => setActiveTab('salidas')}
            onGoToInventario={() => setActiveTab('inventario')}
            onChanged={(msg) => void notifyLocalMutation(msg)}
          />
        )}

        {activeTab === 'salidas' && (
          <SalidasPage
            salidas={salidas}
            personas={personas}
            isAdmin={isAdmin}
            onNewSalida={() => openNewSalida()}
            onEditSalida={openEditSalida}
            onReturnSalida={(s) => setDevolucionSalida(s)}
            onChanged={(msg) => void notifyLocalMutation(msg)}
          />
        )}

        {activeTab === 'inventario' && (
          <InventarioPage
            articuloBalances={articuloBalances}
            consumibleBalances={consumibleBalances}
            movimientos={movimientos}
            currencyCode={settings.currencyCode}
            isAdmin={isAdmin}
            onNewArticulo={openNewArticulo}
            onEditArticulo={openEditArticulo}
            onPrestarArticulo={(articuloId) => openNewSalida({ articuloId })}
            onNewConsumible={openNewConsumible}
            onEditConsumible={openEditConsumible}
            onNewUsoConsumible={(id) => openNewMovimiento('Uso', id)}
            onNewIngresoConsumible={(id) => openNewMovimiento('Ingreso', id)}
            onEditMovimiento={openEditMovimiento}
            onChanged={(msg) => void notifyLocalMutation(msg)}
          />
        )}

        {activeTab === 'personas' && (
          <PersonasPage
            personas={personas}
            salidas={salidas}
            isAdmin={isAdmin}
            onNewPersona={openNewPersona}
            onEditPersona={openEditPersona}
            onPrestarAPersona={(personaId) => openNewSalida({ personaId })}
            onChanged={(msg) => void notifyLocalMutation(msg)}
          />
        )}

        {activeTab === 'ajustes' && (
          <AjustesPage
            session={session}
            isAdmin={isAdmin}
            usuarios={usuarios}
            settings={settings}
            pendingSyncCount={pendingSyncCount}
            isSyncing={isSyncing}
            articulos={articulos}
            salidas={salidas}
            consumibles={consumibles}
            appVersion={installedVersion}
            nativeBuild={APP_NATIVE_VERSION}
            checkingUpdate={checkingUpdate}
            onCheckUpdates={() => void handleCheckUpdates(true)}
            onSaveSettings={updateSettings}
            onSyncNow={() => void syncNow(false)}
            onDataSeeded={(msg) => void notifyLocalMutation(msg)}
            onNewUsuario={openNewUsuario}
            onEditUsuario={openEditUsuario}
            onChangeOwnPassword={openSelfPassword}
            onLogout={logout}
            onChanged={(msg) => void notifyLocalMutation(msg)}
            onToast={showToast}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChange={setActiveTab}
        activeSalidasCount={activeSalidasCount}
        overdueSalidasCount={overdueSalidasCount}
        lowStockCount={lowStockConsumiblesCount}
      />

      {/* Modales */}
      <SalidaModal
        open={salidaModalOpen}
        editing={editingSalida}
        preselectedArticuloId={preselectedArtId}
        preselectedPersonaId={preselectedPersonaId}
        articulos={articulos}
        articuloBalanceMap={articuloBalanceMap}
        personas={personas}
        onClose={() => setSalidaModalOpen(false)}
        onSaved={(msg) => void notifyLocalMutation(msg)}
      />

      <DevolucionModal
        salida={devolucionSalida}
        onClose={() => setDevolucionSalida(null)}
        onReturned={(msg) => void notifyLocalMutation(msg)}
      />

      <ArticuloModal
        open={articuloModalOpen}
        editing={editingArticulo}
        existingCodes={articulos.map((a) => a.codigo)}
        onClose={() => setArticuloModalOpen(false)}
        onSaved={(msg) => void notifyLocalMutation(msg)}
      />

      <ConsumibleModal
        open={consumibleModalOpen}
        editing={editingConsumible}
        existingCodes={consumibles.map((c) => c.codigo)}
        onClose={() => setConsumibleModalOpen(false)}
        onSaved={(msg) => void notifyLocalMutation(msg)}
      />

      <MovimientoConsumibleModal
        open={movModalOpen}
        editing={editingMov}
        defaultTipo={movDefaultTipo}
        preselectedConsumibleId={preselectedConsId}
        consumibles={consumibles}
        consumibleBalanceMap={consumibleBalanceMap}
        personas={personas}
        currencyCode={settings.currencyCode}
        onClose={() => setMovModalOpen(false)}
        onSaved={(msg) => void notifyLocalMutation(msg)}
      />

      <PersonaModal
        open={personaModalOpen}
        editing={editingPersona}
        onClose={() => setPersonaModalOpen(false)}
        onSaved={(msg) => void notifyLocalMutation(msg)}
      />

      <UsuarioModal
        open={usuarioModalOpen}
        editing={editingUsuario}
        selfPasswordOnly={selfPasswordOnly}
        onClose={() => setUsuarioModalOpen(false)}
        onSaved={(msg) => void notifyLocalMutation(msg)}
      />
    </div>
  );
}

export default App;
