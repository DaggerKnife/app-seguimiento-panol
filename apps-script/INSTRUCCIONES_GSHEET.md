# Conectar Mi Pañol con tu Google Sheet (Guía Paso a Paso)

Esta guía te toma menos de 5 minutos y deja tu app sincronizada bidireccionalmente con Google Sheets (con respaldo automático y pestañas de resumen listas para mirar desde cualquier dispositivo).

---

## Paso 1: Crear tu Google Sheet
1. Crea una hoja nueva en Google Sheets (por ejemplo: **`Mi Pañol - Mantelería y Eventos`**).
2. En el menú superior, ve a **Extensiones → Apps Script**.

## Paso 2: Pegar el código backend
1. Borra el contenido inicial de `Code.gs`.
2. Copia y pega todo el archivo [`Code.gs`](./Code.gs) de esta carpeta.
3. Presiona **Guardar** (`Ctrl + S`).

## Paso 3: Configurar tu API Token, usuario Admin inicial y crear las pestañas
1. En `Code.gs`, busca la función `configurarTokenInicial()` y cambia el token y contraseña inicial:
   ```js
   const token = 'MI_TOKEN_SECRETO_PANOL_2026';
   const adminPasswordInicial = 'tu_clave_segura';
   ```
2. En la barra superior del editor de Apps Script, selecciona **`configurarTokenInicial`** y presiona **Ejecutar**.
3. Google te pedirá autorizar el script (tu propia cuenta):
   - Haz clic en **Revisar permisos** → elige tu cuenta → **Configuración avanzada** → **Ir a ... (no seguro)** → **Permitir**.
4. Verifica en tu Google Sheet que se hayan creado automáticamente las pestañas:
   - `Resumen_Panol`, `Balance_Retornables`, `Stock_Consumibles`
   - `Articulos`, `Salidas`, `Consumibles`, `Movimientos_Consumibles`, `Personas`, `Usuarios` *(con tu usuario `admin` y contraseña protegida con SHA-256)*.

## Paso 4: Publicar como Web App
1. En Apps Script, haz clic en **Implementar → Nueva implementación**.
2. En tipo de implementación, elige **Aplicación web**.
3. Configura:
   - **Descripción:** `API Mi Pañol v1`
   - **Ejecutar como:** `Yo`
   - **Quién tiene acceso:** **`Cualquier usuario`** *(necesario para que la app móvil pueda hacer POST; la seguridad está protegida por tu `API_TOKEN`)*.
4. Haz clic en **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).

## Paso 5: Iniciar sesión y vincular desde la App
1. Abre **Mi Pañol**. En la pantalla de inicio de sesión toca **"Conectar Google Sheet antes de entrar"**, pega la **URL `/exec`** y tu **API Token**, y toca **Guardar y probar conexión**.
2. Inicia sesión con tu usuario **`admin`** y la contraseña que definiste en el Paso 3.
3. Desde **Ajustes → Usuarios y Roles**, el Admin puede crear nuevos usuarios (`Admin` u `Operador`), cambiar contraseñas o desactivar cuentas.

> **Modo Offline:** Una vez iniciada la sesión en tu teléfono, los usuarios se sincronizan en local y puedes seguir operando o volver a iniciar sesión incluso sin internet.

¡Listo! Desde ahora todos los préstamos, devoluciones, lavandería y compras de limpieza quedan asociados al usuario que los registró y se sincronizan automáticamente con tu Google Sheet.
