import { authenticateLocalUser, db, loadSettings, saveSettings } from '../db/database';
import type {
  Articulo,
  Consumible,
  EntityType,
  EstadoSalida,
  MovimientoConsumible,
  Persona,
  RolUsuario,
  Salida,
  SalidaItem,
  SyncPayload,
  SyncResponse,
  TipoMovimientoConsumible,
  TipoSalida,
  UnidadMedida,
  Usuario,
} from '../types/models';
import { hashUserPassword, normalizeUsername } from '../utils/auth';
import { computeSalidaTotals } from '../utils/inventory';

export interface SyncResult {
  ok: boolean;
  message: string;
  pushed?: number;
  pulled?: number;
}

function safeParseArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === 'string' && val.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeUnit(val: unknown): UnidadMedida {
  const s = String(val || 'unid').trim();
  if (
    s === 'unid' ||
    s === 'L' ||
    s === 'ml' ||
    s === 'kg' ||
    s === 'g' ||
    s === 'pack' ||
    s === 'rollo'
  ) {
    return s;
  }
  return 'unid';
}

function normalizeBool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (val === 'TRUE' || val === 'true' || val === 1 || val === '1') return true;
  if (val === 'FALSE' || val === 'false' || val === 0 || val === '0') return false;
  return fallback;
}

async function postToAppsScript(
  scriptUrl: string,
  payload: Record<string, unknown>
): Promise<SyncResponse> {
  const cleanUrl = scriptUrl.trim();
  if (!cleanUrl) {
    return { ok: false, error: 'Configura primero la URL del Web App de Google Apps Script.' };
  }

  const response = await fetch(cleanUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`Error HTTP ${response.status} al conectar con Google Sheets.`);
  }

  const text = await response.text();
  try {
    return JSON.parse(text) as SyncResponse;
  } catch {
    throw new Error(
      'La URL respondió HTML en lugar de JSON. Verifica que el Web App esté desplegado con acceso "Cualquier usuario".'
    );
  }
}

export async function testConnection(scriptUrl: string, apiToken: string): Promise<SyncResult> {
  if (!navigator.onLine) {
    return { ok: false, message: 'Sin conexión a internet en este dispositivo.' };
  }
  try {
    const res = await postToAppsScript(scriptUrl, {
      action: 'ping',
      token: apiToken.trim(),
    });
    if (!res.ok) {
      return { ok: false, message: res.error || 'Token inválido o error en Apps Script.' };
    }
    return { ok: true, message: 'Conexión exitosa con Google Sheets.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Error inesperado al probar conexión.',
    };
  }
}

function normalizeArticulo(raw: Record<string, unknown>): Articulo {
  return {
    id: String(raw.id || ''),
    codigo: String(raw.codigo || ''),
    tag_id: String(raw.tag_id || ''),
    nombre: String(raw.nombre || ''),
    categoria: String(raw.categoria || 'Otros'),
    color_medida: String(raw.color_medida || ''),
    ubicacion: String(raw.ubicacion || ''),
    stock_total: Math.max(0, Number(raw.stock_total) || 0),
    en_lavanderia: Math.max(0, Number(raw.en_lavanderia) || 0),
    danados_baja: Math.max(0, Number(raw.danados_baja) || 0),
    costo_reposicion: Math.max(0, Number(raw.costo_reposicion) || 0),
    notas: String(raw.notas || ''),
    activo: normalizeBool(raw.activo, true),
    updated_at: String(raw.updated_at || new Date().toISOString()),
    deleted: normalizeBool(raw.deleted, false),
  };
}

function normalizeSalida(raw: Record<string, unknown>): Salida {
  const items = safeParseArray<SalidaItem>(raw.items ?? raw.items_json).map((it) => ({
    articulo_id: String(it.articulo_id || ''),
    articulo_codigo: String(it.articulo_codigo || ''),
    articulo_nombre: String(it.articulo_nombre || ''),
    cantidad_salida: Math.max(1, Number(it.cantidad_salida) || 1),
    devuelto_ok: Math.max(0, Number(it.devuelto_ok) || 0),
    devuelto_lavanderia: Math.max(0, Number(it.devuelto_lavanderia) || 0),
    perdido_danado: Math.max(0, Number(it.perdido_danado) || 0),
  }));

  const rawEstado = String(raw.estado || 'Afuera') as EstadoSalida;
  const computed = computeSalidaTotals(items, rawEstado === 'Cancelado');
  const tipo: TipoSalida = raw.tipo === 'Uso propio' ? 'Uso propio' : 'Préstamo';

  return {
    id: String(raw.id || ''),
    tipo,
    fecha_salida: String(raw.fecha_salida || ''),
    fecha_compromiso: String(raw.fecha_compromiso || ''),
    fecha_devolucion: String(raw.fecha_devolucion || ''),
    persona_id: String(raw.persona_id || ''),
    persona_nombre: String(raw.persona_nombre || ''),
    evento: String(raw.evento || ''),
    resumen_articulos: String(raw.resumen_articulos || computed.resumen_articulos),
    total_unidades_salida:
      items.length > 0 ? computed.total_unidades_salida : Number(raw.total_unidades_salida) || 0,
    total_unidades_devueltas:
      items.length > 0
        ? computed.total_unidades_devueltas
        : Number(raw.total_unidades_devueltas) || 0,
    total_unidades_pendientes:
      items.length > 0
        ? computed.total_unidades_pendientes
        : Number(raw.total_unidades_pendientes) || 0,
    estado: items.length > 0 ? computed.estado : rawEstado,
    creado_por: String(raw.creado_por || ''),
    devuelto_por: String(raw.devuelto_por || ''),
    notas: String(raw.notas || ''),
    items,
    updated_at: String(raw.updated_at || new Date().toISOString()),
    deleted: normalizeBool(raw.deleted, false),
  };
}

function normalizeConsumible(raw: Record<string, unknown>): Consumible {
  return {
    id: String(raw.id || ''),
    codigo: String(raw.codigo || ''),
    tag_id: String(raw.tag_id || ''),
    nombre: String(raw.nombre || ''),
    categoria: String(raw.categoria || 'Limpieza'),
    unidad: normalizeUnit(raw.unidad),
    ubicacion: String(raw.ubicacion || ''),
    stock_inicial: Math.max(0, Number(raw.stock_inicial) || 0),
    stock_minimo: Math.max(0, Number(raw.stock_minimo) || 0),
    costo_referencia: Math.max(0, Number(raw.costo_referencia) || 0),
    notas: String(raw.notas || ''),
    activo: normalizeBool(raw.activo, true),
    updated_at: String(raw.updated_at || new Date().toISOString()),
    deleted: normalizeBool(raw.deleted, false),
  };
}

function normalizeMovimiento(raw: Record<string, unknown>): MovimientoConsumible {
  const tipo: TipoMovimientoConsumible = raw.tipo === 'Ingreso' ? 'Ingreso' : 'Uso';
  return {
    id: String(raw.id || ''),
    fecha: String(raw.fecha || ''),
    tipo,
    consumible_id: String(raw.consumible_id || ''),
    consumible_nombre: String(raw.consumible_nombre || ''),
    categoria: String(raw.categoria || 'Limpieza'),
    cantidad_empaques: Math.max(0.01, Number(raw.cantidad_empaques) || 1),
    contenido_por_empaque: Math.max(0.001, Number(raw.contenido_por_empaque) || 1),
    unidad_stock: normalizeUnit(raw.unidad_stock),
    cantidad_stock: Math.max(0, Number(raw.cantidad_stock) || 0),
    costo_unitario: Math.max(0, Number(raw.costo_unitario) || 0),
    total: Math.max(0, Number(raw.total) || 0),
    persona_id: String(raw.persona_id || ''),
    persona_nombre: String(raw.persona_nombre || ''),
    evento: String(raw.evento || ''),
    proveedor: String(raw.proveedor || ''),
    registrado_por: String(raw.registrado_por || ''),
    notas: String(raw.notas || ''),
    updated_at: String(raw.updated_at || new Date().toISOString()),
    deleted: normalizeBool(raw.deleted, false),
  };
}

function normalizePersona(raw: Record<string, unknown>): Persona {
  return {
    id: String(raw.id || ''),
    nombre: String(raw.nombre || ''),
    relacion: String(raw.relacion || 'Familiar'),
    telefono: String(raw.telefono || ''),
    notas: String(raw.notas || ''),
    activo: normalizeBool(raw.activo, true),
    updated_at: String(raw.updated_at || new Date().toISOString()),
    deleted: normalizeBool(raw.deleted, false),
  };
}

function normalizeUsuario(raw: Record<string, unknown>): Usuario {
  const rol: RolUsuario = raw.rol === 'Admin' ? 'Admin' : 'Operador';
  return {
    id: String(raw.id || ''),
    usuario: normalizeUsername(String(raw.usuario || '')),
    nombre: String(raw.nombre || ''),
    rol,
    password_hash: String(raw.password_hash || ''),
    activo: normalizeBool(raw.activo, true),
    updated_at: String(raw.updated_at || new Date().toISOString()),
    deleted: normalizeBool(raw.deleted, false),
  };
}

export interface LoginResult {
  ok: boolean;
  user?: Usuario;
  message: string;
  mode?: 'online' | 'offline';
}

export async function loginUser(username: string, plainPassword: string): Promise<LoginResult> {
  const norm = normalizeUsername(username);
  const cleanPass = plainPassword.trim();
  if (!norm || !cleanPass) {
    return { ok: false, message: 'Ingresa tu usuario y contraseña.' };
  }

  const settings = loadSettings();
  const hasSheet = Boolean(settings.scriptUrl.trim() && settings.apiToken.trim());
  let onlineError: string | null = null;

  // 1. Intentar autenticación online contra Google Sheets si está configurado y hay internet
  if (hasSheet && navigator.onLine) {
    try {
      const passwordHash = await hashUserPassword(norm, cleanPass);
      const res = await postToAppsScript(settings.scriptUrl, {
        action: 'login',
        token: settings.apiToken.trim(),
        usuario: norm,
        password_hash: passwordHash,
      });

      if (res.ok && res.user) {
        const user = normalizeUsuario(res.user as unknown as Record<string, unknown>);
        await db.usuarios.put(user);
        return {
          ok: true,
          user,
          mode: 'online',
          message: `Bienvenido/a, ${user.nombre}.`,
        };
      }

      // Si el servidor rechazó explícitamente credenciales, no hacer bypass local
      if (res.error) {
        return { ok: false, message: res.error };
      }
    } catch (err) {
      onlineError =
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con Google Sheets para validar tu cuenta.';
    }
  }

  // 2. Fallback / Modo offline contra IndexedDB local
  const localRes = await authenticateLocalUser(norm, cleanPass);
  if (localRes.ok && localRes.user) {
    return {
      ok: true,
      user: localRes.user,
      mode: 'offline',
      message: hasSheet
        ? `Sesión offline iniciada (${localRes.user.nombre}).`
        : `Bienvenido/a, ${localRes.user.nombre}.`,
    };
  }

  // 3. Mensajes diagnósticos claros según la causa real
  if (onlineError) {
    return {
      ok: false,
      message: `Error al conectar con Google Sheets: ${onlineError}`,
    };
  }

  if (hasSheet && !navigator.onLine) {
    return {
      ok: false,
      message:
        'Sin conexión a internet y este usuario aún no ha iniciado sesión en este dispositivo. Conéctate a internet para el primer ingreso.',
    };
  }

  if (!hasSheet) {
    return {
      ok: false,
      message:
        'Este dispositivo aún no está conectado a Google Sheets. Toca "Conectar Google Sheet antes de entrar" y pega el código de conexión.',
    };
  }

  return {
    ok: false,
    message: localRes.error || 'Usuario o contraseña incorrectos.',
  };
}

function getTable(entity: EntityType) {
  switch (entity) {
    case 'articulos':
      return db.articulos;
    case 'salidas':
      return db.salidas;
    case 'consumibles':
      return db.consumibles;
    case 'movimientos_consumibles':
      return db.movimientos_consumibles;
    case 'personas':
      return db.personas;
    case 'usuarios':
      return db.usuarios;
  }
}

export async function syncWithGoogleSheets(): Promise<SyncResult> {
  const settings = loadSettings();
  if (!settings.scriptUrl.trim() || !settings.apiToken.trim()) {
    return {
      ok: false,
      message: 'Configura la URL y Token de Google Sheets en la pestaña Ajustes.',
    };
  }
  if (!navigator.onLine) {
    return { ok: false, message: 'Sin conexión. Los cambios quedan guardados localmente.' };
  }

  try {
    const queue = await db.syncQueue.toArray();
    const isFirstSync = !settings.lastSyncAt;

    const changes: SyncPayload['changes'] = {
      articulos: [],
      salidas: [],
      consumibles: [],
      movimientos_consumibles: [],
      personas: [],
      usuarios: [],
    };

    if (isFirstSync && queue.length === 0) {
      changes.articulos = await db.articulos.toArray();
      changes.salidas = await db.salidas.toArray();
      changes.consumibles = await db.consumibles.toArray();
      changes.movimientos_consumibles = await db.movimientos_consumibles.toArray();
      changes.personas = await db.personas.toArray();
      changes.usuarios = await db.usuarios.toArray();
    } else {
      for (const item of queue) {
        const rec = await getTable(item.entity).get(item.entityId);
        if (!rec) continue;
        if (item.entity === 'articulos') changes.articulos.push(rec as Articulo);
        else if (item.entity === 'salidas') changes.salidas.push(rec as Salida);
        else if (item.entity === 'consumibles') changes.consumibles.push(rec as Consumible);
        else if (item.entity === 'movimientos_consumibles')
          changes.movimientos_consumibles.push(rec as MovimientoConsumible);
        else if (item.entity === 'personas') changes.personas.push(rec as Persona);
        else if (item.entity === 'usuarios') changes.usuarios.push(rec as Usuario);
      }
    }

    const pushedCount =
      changes.articulos.length +
      changes.salidas.length +
      changes.consumibles.length +
      changes.movimientos_consumibles.length +
      changes.personas.length +
      changes.usuarios.length;

    const payload: SyncPayload = {
      action: 'sync',
      token: settings.apiToken.trim(),
      changes,
    };

    const res = await postToAppsScript(settings.scriptUrl, payload as unknown as Record<string, unknown>);
    if (!res.ok || !res.data) {
      return { ok: false, message: res.error || 'Error al sincronizar con Google Sheets.' };
    }

    const remoteArticulos = (res.data.articulos || [])
      .map((r) => normalizeArticulo(r as unknown as Record<string, unknown>))
      .filter((r) => r.id);
    const remoteSalidas = (res.data.salidas || [])
      .map((r) => normalizeSalida(r as unknown as Record<string, unknown>))
      .filter((r) => r.id);
    const remoteConsumibles = (res.data.consumibles || [])
      .map((r) => normalizeConsumible(r as unknown as Record<string, unknown>))
      .filter((r) => r.id);
    const remoteMovs = (res.data.movimientos_consumibles || [])
      .map((r) => normalizeMovimiento(r as unknown as Record<string, unknown>))
      .filter((r) => r.id);
    const remotePersonas = (res.data.personas || [])
      .map((r) => normalizePersona(r as unknown as Record<string, unknown>))
      .filter((r) => r.id);
    const remoteUsuarios = (res.data.usuarios || [])
      .map((r) => normalizeUsuario(r as unknown as Record<string, unknown>))
      .filter((r) => r.id && r.usuario);

    let pulledCount = 0;

    await db.transaction(
      'rw',
      [
        db.articulos,
        db.salidas,
        db.consumibles,
        db.movimientos_consumibles,
        db.personas,
        db.usuarios,
        db.syncQueue,
      ],
      async () => {
        const mergeRecords = async <T extends { id: string; updated_at: string }>(
          table: { get: (id: string) => Promise<T | undefined>; put: (rec: T) => Promise<unknown> },
          remotes: T[]
        ) => {
          for (const rem of remotes) {
            const local = await table.get(rem.id);
            if (!local || rem.updated_at >= local.updated_at) {
              await table.put(rem);
              pulledCount++;
            }
          }
        };

        await mergeRecords(db.articulos, remoteArticulos);
        await mergeRecords(db.salidas, remoteSalidas);
        await mergeRecords(db.consumibles, remoteConsumibles);
        await mergeRecords(db.movimientos_consumibles, remoteMovs);
        await mergeRecords(db.personas, remotePersonas);
        await mergeRecords(db.usuarios, remoteUsuarios);

        for (const q of queue) {
          const current = await db.syncQueue.get(q.key);
          if (current && current.updatedAt === q.updatedAt) {
            await db.syncQueue.delete(q.key);
          }
        }
      }
    );

    saveSettings({ lastSyncAt: res.serverTime || new Date().toISOString() });

    return {
      ok: true,
      pushed: pushedCount,
      pulled: pulledCount,
      message:
        pushedCount > 0
          ? `Sincronizado (${pushedCount} subido${pushedCount === 1 ? '' : 's'}).`
          : 'Sincronizado con Google Sheets.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'No se pudo completar la sincronización.',
    };
  }
}
