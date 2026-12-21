import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import {
  APP_NATIVE_VERSION,
  APP_WEB_VERSION,
  getUpdateManifestUrl,
} from '../config/appVersion';

export interface RemoteReleaseInfo {
  version: string;
  minNativeVersion: number;
  bundleUrl: string;
  bundleChecksum: string;
  apkUrl: string;
  notes: string;
  mandatory: boolean;
  releasedAt: string;
}

export type UpdateCheckOutcome =
  | { status: 'up-to-date'; currentVersion: string; message: string }
  | { status: 'ota-available'; currentVersion: string; release: RemoteReleaseInfo }
  | { status: 'apk-required'; currentVersion: string; release: RemoteReleaseInfo }
  | { status: 'skipped'; currentVersion: string; message: string }
  | { status: 'error'; currentVersion: string; message: string };

/**
 * Compara dos versiones semver (ej. "1.2.0" vs "1.1.9").
 * Retorna > 0 si `a > b`, 0 si iguales, < 0 si `a < b`.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);

  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Notifica a @capgo/capacitor-updater que el bundle JS arrancó bien (evita rollback automático).
 * También desregistra Service Workers previos en APK nativo para que nunca interfieran con OTA.
 */
export function initNativeUpdaterBoot(): void {
  if (!Capacitor.isNativePlatform()) return;

  void CapacitorUpdater.notifyAppReady().catch(() => {
    // Nunca debe bloquear el arranque de la app
  });

  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          void reg.unregister();
        }
      })
      .catch(() => {
        // Ignorar errores en WebView
      });
  }
}

function parseReleaseMetadataFromBody(body: string): {
  minNativeVersion: number;
  mandatory: boolean;
  bundleChecksum: string;
  cleanNotes: string;
} {
  let minNativeVersion = 2;
  let mandatory = false;
  let bundleChecksum = '';

  const metaMatch = body.match(/<!--\s*([^>]+?)\s*-->/);
  if (metaMatch) {
    const meta = metaMatch[1];
    const minNat = meta.match(/minNativeVersion\s*:\s*(\d+)/i);
    if (minNat) minNativeVersion = Math.max(1, parseInt(minNat[1], 10) || 2);
    const mand = meta.match(/mandatory\s*:\s*(true|false)/i);
    if (mand) mandatory = mand[1].toLowerCase() === 'true';
    const csum = meta.match(/bundleChecksum\s*:\s*([a-f0-9]{64})/i);
    if (csum) bundleChecksum = csum[1].toLowerCase();
  }

  const cleanNotes = body
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();

  return { minNativeVersion, mandatory, bundleChecksum, cleanNotes };
}

function normalizeSha256(val: unknown): string {
  const s = String(val || '')
    .trim()
    .replace(/^sha256:/i, '')
    .toLowerCase();
  return /^[a-f0-9]{64}$/.test(s) ? s : '';
}

function parseRemoteManifest(raw: Record<string, unknown>): RemoteReleaseInfo | null {
  // Formato 1: version.json directo (GitHub Pages / raw.githubusercontent.com)
  if (typeof raw.version === 'string' && raw.version.trim()) {
    return {
      version: raw.version.trim().replace(/^v/i, ''),
      minNativeVersion: Math.max(1, Number(raw.minNativeVersion) || 1),
      bundleUrl: String(raw.bundleUrl || '').trim(),
      bundleChecksum: normalizeSha256(raw.bundleChecksum ?? raw.checksum),
      apkUrl: String(raw.apkUrl || '').trim(),
      notes: String(raw.notes || '').trim(),
      mandatory: Boolean(raw.mandatory),
      releasedAt: String(raw.releasedAt || '').trim(),
    };
  }

  // Formato 2: GitHub Releases API (/repos/{owner}/{repo}/releases/latest)
  if (typeof raw.tag_name === 'string' && raw.tag_name.trim()) {
    const version = raw.tag_name.trim().replace(/^v/i, '');
    const assets = Array.isArray(raw.assets)
      ? (raw.assets as Array<{
          name?: string;
          browser_download_url?: string;
          digest?: string;
        }>)
      : [];

    const bundleAsset = assets.find((a) =>
      String(a.name || '').toLowerCase().endsWith('.zip')
    );
    const apkAsset = assets.find((a) =>
      String(a.name || '').toLowerCase().endsWith('.apk')
    );

    const { minNativeVersion, mandatory, bundleChecksum, cleanNotes } =
      parseReleaseMetadataFromBody(String(raw.body || ''));

    const resolvedChecksum = bundleChecksum || normalizeSha256(bundleAsset?.digest);

    return {
      version,
      minNativeVersion,
      bundleUrl: String(bundleAsset?.browser_download_url || '').trim(),
      bundleChecksum: resolvedChecksum,
      apkUrl: String(apkAsset?.browser_download_url || raw.html_url || '').trim(),
      notes: cleanNotes || `Versión ${version} disponible.`,
      mandatory,
      releasedAt: String(raw.published_at || '').trim(),
    };
  }

  return null;
}

export async function getInstalledVersionLabel(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await CapacitorUpdater.current();
      const bVer = info.bundle?.version?.trim();
      if (bVer && bVer !== 'builtin') {
        return bVer.replace(/^v/i, '');
      }
    } catch {
      // Fallback a APP_WEB_VERSION
    }
  }
  return APP_WEB_VERSION;
}

export async function checkForAppUpdate(timeoutMs = 4500): Promise<UpdateCheckOutcome> {
  const currentVersion = await getInstalledVersionLabel();

  if (!navigator.onLine) {
    return {
      status: 'skipped',
      currentVersion,
      message: 'Sin conexión a internet para verificar actualizaciones.',
    };
  }

  const manifestUrl = getUpdateManifestUrl();
  if (!manifestUrl) {
    return {
      status: 'skipped',
      currentVersion,
      message: 'URL de actualizaciones no configurada.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const isGitHubApi = manifestUrl.includes('api.github.com');
    const url = isGitHubApi
      ? manifestUrl
      : `${manifestUrl}${manifestUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: isGitHubApi ? { Accept: 'application/vnd.github+json' } : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });

    if (res.status === 404) {
      return {
        status: 'up-to-date',
        currentVersion,
        message: 'Aún no hay versiones publicadas en GitHub Releases.',
      };
    }

    if (!res.ok) {
      return {
        status: 'error',
        currentVersion,
        message: `No se pudo consultar actualizaciones (HTTP ${res.status}).`,
      };
    }

    const raw = (await res.json()) as Record<string, unknown>;
    const release = parseRemoteManifest(raw);
    if (!release) {
      return {
        status: 'error',
        currentVersion,
        message: 'Formato de manifiesto de actualización inválido.',
      };
    }

    if (compareSemver(release.version, currentVersion) <= 0) {
      return {
        status: 'up-to-date',
        currentVersion,
        message: `Estás usando la última versión (v${currentVersion}).`,
      };
    }

    // Si la versión nueva exige un cambio nativo Android (o no tiene bundle OTA + checksum SHA-256), ofrecer APK (Opción 2)
    if (
      !Capacitor.isNativePlatform() ||
      release.minNativeVersion > APP_NATIVE_VERSION ||
      !release.bundleUrl ||
      !release.bundleChecksum
    ) {
      if (!release.apkUrl) {
        return {
          status: 'up-to-date',
          currentVersion,
          message: `Estás en v${currentVersion}.`,
        };
      }
      return {
        status: 'apk-required',
        currentVersion,
        release,
      };
    }

    // Opción 1: Actualización OTA automática (bundle web compatible con el shell nativo actual)
    return {
      status: 'ota-available',
      currentVersion,
      release,
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      status: 'error',
      currentVersion,
      message: isAbort
        ? 'Tiempo de espera agotado al buscar actualizaciones.'
        : err instanceof Error
          ? err.message
          : 'Error al verificar actualizaciones.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Descarga e instala el bundle OTA usando @capgo/capacitor-updater y recarga la app automáticamente.
 */
export async function applyOtaUpdate(
  release: RemoteReleaseInfo,
  onProgress?: (percent: number) => void
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Las actualizaciones OTA solo aplican en la app Android instalada.');
  }
  if (!release.bundleUrl || !release.bundleChecksum) {
    throw new Error('El Release no incluye bundle OTA o checksum SHA-256 válido.');
  }

  let listenerHandle: { remove: () => Promise<void> } | null = null;
  try {
    listenerHandle = await CapacitorUpdater.addListener('download', (info) => {
      if (typeof info.percent === 'number' && onProgress) {
        onProgress(Math.min(100, Math.max(0, Math.round(info.percent))));
      }
    });

    const bundle = await CapacitorUpdater.download({
      url: release.bundleUrl,
      version: release.version,
      checksum: release.bundleChecksum,
    });

    onProgress?.(100);
    // Operación terminal: aplica el nuevo bundle y recarga el WebView automáticamente
    await CapacitorUpdater.set({ id: bundle.id });
  } finally {
    if (listenerHandle) {
      await listenerHandle.remove().catch(() => {});
    }
  }
}
