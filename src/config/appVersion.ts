/**
 * Versión de la aplicación para control de actualizaciones híbridas:
 * - APP_WEB_VERSION: versión semver del bundle web (coincide con package.json).
 *   Se actualiza automáticamente vía OTA (Opción 1) sin reinstalar APK.
 * - APP_NATIVE_VERSION: versión entera del shell Android (coincide con versionCode en android/app/build.gradle).
 *   Solo se sube cuando se agregan plugins nativos o permisos Android (dispara aviso APK - Opción 2).
 */
export const APP_WEB_VERSION = '1.2.0';
export const APP_NATIVE_VERSION = 4;

export const DEFAULT_UPDATE_MANIFEST_URL =
  'https://api.github.com/repos/DaggerKnife/app-seguimiento-panol/releases/latest';

export function getUpdateManifestUrl(): string {
  const envUrl = (import.meta.env.VITE_UPDATE_MANIFEST_URL as string | undefined)?.trim();
  return envUrl || DEFAULT_UPDATE_MANIFEST_URL;
}
