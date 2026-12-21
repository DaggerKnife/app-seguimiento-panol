# Mi Pañol — Seguimiento de Mantelería, Decoración y Limpieza (PWA / Android + Google Sheets)

Aplicación móvil instalable (**PWA** y **Capacitor Android APK**) con arquitectura **Offline-First (Dexie IndexedDB)** y **sincronización bidireccional con Google Sheets**, diseñada para llevar el control completo de un pañol personal de eventos, mantelería, decoración y productos de limpieza.

---

## Características principales
- **Inicio de Sesión, Roles y Trazabilidad:** login con usuario y contraseña (hash **SHA-256**) validado contra la pestaña `Usuarios` de Google Sheets (con soporte **offline** tras iniciar sesión y modo local inicial). Roles **`Admin`** y **`Operador`**, registrando automáticamente qué usuario creó cada préstamo, recibió cada devolución y registró cada movimiento de consumible.
- **Artículos Retornables por Cantidad** (*Mantelería, Decoración, Menaje, Mobiliario, Iluminación*): controla stock total, **disponibles**, **afuera (por volver)** y **en lavandería / revisión**, más ubicación física y campos `codigo` + `tag_id` listos para etiquetas QR / NFC en v2.
- **Préstamos y Usos Propios (Carrito Multi-Artículo):** registra a quién se prestó (o en qué evento propio se usa), cuántas unidades salieron y fecha comprometida de devolución.
- **Devolución Rápida (Total o Parcial):** en 1 toque ("Todo volvió OK" o "Todo a lavandería") o repartiendo por artículo cuántas unidades volvieron **OK**, cuántas pasaron a **Lavandería** y cuántas se reportaron **Perdidas/Dañadas**.
- **Consumibles y Productos de Limpieza:** maestro con stock inicial y stock mínimo, alertas visuales, salidas/usos (`-`) y compras/reposiciones (`+`) con soporte de envases/contenido.
- **Personas y Recordatorios WhatsApp:** agenda mostrando exactamente cuántas y cuáles unidades tiene cada persona pendientes por devolver, con botón directo de recordatorio por WhatsApp.
- **Offline-First + Google Sheets:** opera sin internet y sincroniza vía Google Apps Script (`apps-script/Code.gs`) generando además 3 pestañas automáticas de lectura (`Resumen_Panol`, `Balance_Retornables` y `Stock_Consumibles`).

---

## 1. Desarrollo local (PC)
```bash
npm install
npm run dev
```

## 2. Conectar con tu Google Sheet
Sigue los 5 pasos en [`apps-script/INSTRUCCIONES_GSHEET.md`](./apps-script/INSTRUCCIONES_GSHEET.md) usando el código de [`apps-script/Code.gs`](./apps-script/Code.gs).

## 3. Instalar en Android (APK o PWA)
### Opción A — APK Android (Capacitor)
```bash
npx cap add android   # solo la primera vez
npm run cap:sync
cd android
.\gradlew.bat assembleDebug
```
*(También se compila automáticamente vía GitHub Actions → `Build Android APK`, generando el artefacto `MiPanol-APK`.)*

### Opción B — PWA vía GitHub Pages (Android e iPhone)
1. Sube el proyecto a GitHub (`main`) y activa **Settings → Pages → Source: GitHub Actions**.
2. Abre la URL HTTPS en Chrome (Android) o Safari (iPhone → Compartir → **Agregar a pantalla de inicio**).

## 4. Publicar Actualizaciones Automáticas (OTA + APK)
El APK incluye auto-actualización híbrida (`@capgo/capacitor-updater` + fallback APK) conectada a **GitHub Releases** de `DaggerKnife/app-seguimiento-panol`:
1. Sube la versión en `package.json` y `src/config/appVersion.ts` (ej. `1.1.1`). *(Sube `versionCode` en `android/app/build.gradle` y `APP_NATIVE_VERSION` solo si agregas un plugin nativo nuevo).*
2. Crea y empuja el tag:
   ```bash
   git add . && git commit -m "chore: release v1.1.1"
   git tag v1.1.1 && git push origin main --tags
   ```
3. GitHub Actions (`.github/workflows/release.yml`) publicará automáticamente `dist-bundle.zip`, `MiPanol.apk` y `version.json`. La próxima vez que tu equipo abra el APK, se actualizará solo.
