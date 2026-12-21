import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  Articulo,
  AuthSession,
  Consumible,
  EntityType,
  MovimientoConsumible,
  Persona,
  RolUsuario,
  Salida,
  SalidaItem,
  SyncQueueItem,
  Usuario,
} from '../types/models';
import { hashUserPassword, normalizeUsername } from '../utils/auth';
import { addDaysISO, generateId, todayISO } from '../utils/format';
import { computeSalidaTotals } from '../utils/inventory';

const SETTINGS_STORAGE_KEY = 'app_seguimiento_panol_settings_v1';
const SESSION_STORAGE_KEY = 'app_seguimiento_panol_session_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  scriptUrl: (import.meta.env.VITE_GSHEET_URL as string | undefined)?.trim() || '',
  apiToken: (import.meta.env.VITE_GSHEET_TOKEN as string | undefined)?.trim() || '',
  autoSync: true,
  biometricLock: true,
  currencyCode: 'CLP',
  currencySymbol: '$',
  lastSyncAt: null,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      const initial = { ...DEFAULT_SETTINGS };
      // Persistir credenciales preconfiguradas del APK inicial para que sobrevivan futuras OTAs sin secretos
      if (initial.scriptUrl && initial.apiToken) {
        try {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(initial));
        } catch {
          // Ignorar si storage está bloqueado
        }
      }
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      scriptUrl: parsed.scriptUrl?.trim() || DEFAULT_SETTINGS.scriptUrl,
      apiToken: parsed.apiToken?.trim() || DEFAULT_SETTINGS.apiToken,
    };
    if (
      (!parsed.scriptUrl?.trim() && merged.scriptUrl) ||
      (!parsed.apiToken?.trim() && merged.apiToken)
    ) {
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Ignorar si storage está bloqueado
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const updated = { ...loadSettings(), ...partial };
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.userId || !parsed?.usuario) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): AuthSession {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

export function getCurrentActorLabel(): string {
  const s = loadSession();
  if (!s) return '';
  return `${s.nombre} (@${s.usuario})`;
}

class SeguimientoPanolDB extends Dexie {
  articulos!: Table<Articulo, string>;
  salidas!: Table<Salida, string>;
  consumibles!: Table<Consumible, string>;
  movimientos_consumibles!: Table<MovimientoConsumible, string>;
  personas!: Table<Persona, string>;
  usuarios!: Table<Usuario, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  constructor() {
    super('SeguimientoPanolDB');
    this.version(1).stores({
      articulos: 'id, codigo, tag_id, nombre, categoria, activo, updated_at, deleted',
      salidas: 'id, tipo, fecha_salida, fecha_compromiso, persona_id, estado, updated_at, deleted',
      consumibles: 'id, codigo, tag_id, nombre, categoria, unidad, activo, updated_at, deleted',
      movimientos_consumibles: 'id, fecha, tipo, consumible_id, persona_id, updated_at, deleted',
      personas: 'id, nombre, relacion, activo, updated_at, deleted',
      syncQueue: 'key, entity, entityId, updatedAt',
    });

    this.version(2).stores({
      articulos: 'id, codigo, tag_id, nombre, categoria, activo, updated_at, deleted',
      salidas: 'id, tipo, fecha_salida, fecha_compromiso, persona_id, estado, updated_at, deleted',
      consumibles: 'id, codigo, tag_id, nombre, categoria, unidad, activo, updated_at, deleted',
      movimientos_consumibles: 'id, fecha, tipo, consumible_id, persona_id, updated_at, deleted',
      personas: 'id, nombre, relacion, activo, updated_at, deleted',
      usuarios: 'id, usuario, rol, activo, updated_at, deleted',
      syncQueue: 'key, entity, entityId, updatedAt',
    });
  }
}

export const db = new SeguimientoPanolDB();

async function enqueueChange(entity: EntityType, entityId: string, updatedAt: string): Promise<void> {
  await db.syncQueue.put({
    key: `${entity}:${entityId}`,
    entity,
    entityId,
    updatedAt,
  });
}

// --- ARTÍCULOS RETORNABLES ---
export type ArticuloInput = Omit<Articulo, 'id' | 'updated_at' | 'deleted'> & { id?: string };

export async function saveArticulo(input: ArticuloInput): Promise<Articulo> {
  const now = new Date().toISOString();
  const id = input.id || generateId();
  const record: Articulo = {
    id,
    codigo: input.codigo.trim().toUpperCase(),
    tag_id: input.tag_id.trim(),
    nombre: input.nombre.trim(),
    categoria: input.categoria.trim() || 'Otros',
    color_medida: input.color_medida.trim(),
    ubicacion: input.ubicacion.trim(),
    stock_total: Math.max(0, Math.round(Number(input.stock_total) || 0)),
    en_lavanderia: Math.max(0, Math.round(Number(input.en_lavanderia) || 0)),
    danados_baja: Math.max(0, Math.round(Number(input.danados_baja) || 0)),
    costo_reposicion: Math.max(0, Number(input.costo_reposicion) || 0),
    notas: input.notas.trim(),
    activo: input.activo ?? true,
    updated_at: now,
    deleted: false,
  };

  await db.transaction('rw', db.articulos, db.syncQueue, async () => {
    await db.articulos.put(record);
    await enqueueChange('articulos', id, now);
  });

  return record;
}

export async function liberarLavanderia(articuloId: string, cantidad: number): Promise<void> {
  const existing = await db.articulos.get(articuloId);
  if (!existing) return;
  const qty = Math.max(0, Math.round(cantidad));
  if (qty <= 0) return;
  const now = new Date().toISOString();
  const nextLavanderia = Math.max(0, existing.en_lavanderia - qty);
  await db.transaction('rw', db.articulos, db.syncQueue, async () => {
    await db.articulos.put({ ...existing, en_lavanderia: nextLavanderia, updated_at: now });
    await enqueueChange('articulos', articuloId, now);
  });
}

export async function enviarALavanderia(articuloId: string, cantidad: number): Promise<void> {
  const existing = await db.articulos.get(articuloId);
  if (!existing) return;
  const qty = Math.max(0, Math.round(cantidad));
  if (qty <= 0) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.articulos, db.syncQueue, async () => {
    await db.articulos.put({
      ...existing,
      en_lavanderia: existing.en_lavanderia + qty,
      updated_at: now,
    });
    await enqueueChange('articulos', articuloId, now);
  });
}

export async function softDeleteArticulo(id: string): Promise<void> {
  const existing = await db.articulos.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.articulos, db.syncQueue, async () => {
    await db.articulos.put({ ...existing, deleted: true, activo: false, updated_at: now });
    await enqueueChange('articulos', id, now);
  });
}

// --- SALIDAS (PRÉSTAMOS Y USOS PROPIOS) ---
export interface SalidaInput {
  id?: string;
  tipo: Salida['tipo'];
  fecha_salida: string;
  fecha_compromiso: string;
  fecha_devolucion?: string;
  persona_id: string;
  persona_nombre: string;
  evento: string;
  creado_por?: string;
  devuelto_por?: string;
  notas: string;
  items: SalidaItem[];
  cancelado?: boolean;
}

export async function saveSalida(input: SalidaInput): Promise<Salida> {
  const now = new Date().toISOString();
  const id = input.id || generateId();
  const existing = input.id ? await db.salidas.get(input.id) : undefined;
  const actor = getCurrentActorLabel();
  const cleanItems: SalidaItem[] = input.items.map((it) => ({
    articulo_id: it.articulo_id,
    articulo_codigo: it.articulo_codigo || '',
    articulo_nombre: it.articulo_nombre.trim(),
    cantidad_salida: Math.max(1, Math.round(Number(it.cantidad_salida) || 1)),
    devuelto_ok: Math.max(0, Math.round(Number(it.devuelto_ok) || 0)),
    devuelto_lavanderia: Math.max(0, Math.round(Number(it.devuelto_lavanderia) || 0)),
    perdido_danado: Math.max(0, Math.round(Number(it.perdido_danado) || 0)),
  }));

  const totals = computeSalidaTotals(cleanItems, Boolean(input.cancelado));

  const record: Salida = {
    id,
    tipo: input.tipo,
    fecha_salida: input.fecha_salida,
    fecha_compromiso: input.fecha_compromiso || '',
    fecha_devolucion:
      totals.estado === 'Devuelto' ? input.fecha_devolucion || todayISO() : '',
    persona_id: input.persona_id || '',
    persona_nombre:
      input.persona_nombre.trim() || (input.tipo === 'Uso propio' ? 'Uso propio' : ''),
    evento: input.evento.trim(),
    resumen_articulos: totals.resumen_articulos,
    total_unidades_salida: totals.total_unidades_salida,
    total_unidades_devueltas: totals.total_unidades_devueltas,
    total_unidades_pendientes: totals.total_unidades_pendientes,
    estado: totals.estado,
    creado_por: input.creado_por || existing?.creado_por || actor,
    devuelto_por: input.devuelto_por ?? existing?.devuelto_por ?? '',
    notas: input.notas.trim(),
    items: cleanItems,
    updated_at: now,
    deleted: false,
  };

  await db.transaction('rw', db.salidas, db.syncQueue, async () => {
    await db.salidas.put(record);
    await enqueueChange('salidas', id, now);
  });

  return record;
}

/**
 * Registra una devolución parcial o total sobre una Salida, actualizando automáticamente
 * en_lavanderia y stock_total/danados_baja en los artículos afectados de forma atómica.
 */
export async function registrarDevolucionSalida(
  salidaId: string,
  devolucionesPorArticulo: {
    articulo_id: string;
    addOk: number;
    addLavanderia: number;
    addPerdido: number;
  }[],
  fechaDevolucion: string,
  notaExtra?: string
): Promise<Salida | null> {
  const existing = await db.salidas.get(salidaId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const deltaMap = new Map(devolucionesPorArticulo.map((d) => [d.articulo_id, d]));

  const updatedItems: SalidaItem[] = existing.items.map((item) => {
    const d = deltaMap.get(item.articulo_id);
    if (!d) return item;
    const pendienteAntes = Math.max(
      0,
      item.cantidad_salida - item.devuelto_ok - item.devuelto_lavanderia - item.perdido_danado
    );
    const ok = Math.max(0, Math.round(d.addOk));
    const lav = Math.max(0, Math.round(d.addLavanderia));
    const perd = Math.max(0, Math.round(d.addPerdido));
    const suma = ok + lav + perd;
    if (suma <= 0) return item;

    // Clamping de seguridad para no superar lo que salió
    const factor = suma > pendienteAntes ? pendienteAntes / suma : 1;
    const finalOk = Math.round(ok * factor);
    const finalLav = Math.round(lav * factor);
    const finalPerd = Math.min(
      Math.max(0, pendienteAntes - finalOk - finalLav),
      Math.round(perd * factor)
    );

    return {
      ...item,
      devuelto_ok: item.devuelto_ok + finalOk,
      devuelto_lavanderia: item.devuelto_lavanderia + finalLav,
      perdido_danado: item.perdido_danado + finalPerd,
    };
  });

  const totals = computeSalidaTotals(updatedItems);
  const combinedNotas = notaExtra?.trim()
    ? [existing.notas, `[Dev ${fechaDevolucion}] ${notaExtra.trim()}`].filter(Boolean).join(' | ')
    : existing.notas;

  const updatedSalida: Salida = {
    ...existing,
    items: updatedItems,
    resumen_articulos: totals.resumen_articulos,
    total_unidades_salida: totals.total_unidades_salida,
    total_unidades_devueltas: totals.total_unidades_devueltas,
    total_unidades_pendientes: totals.total_unidades_pendientes,
    estado: totals.estado,
    fecha_devolucion: totals.estado === 'Devuelto' ? fechaDevolucion || todayISO() : '',
    devuelto_por: getCurrentActorLabel() || existing.devuelto_por || '',
    notas: combinedNotas,
    updated_at: now,
  };

  await db.transaction('rw', db.salidas, db.articulos, db.syncQueue, async () => {
    await db.salidas.put(updatedSalida);
    await enqueueChange('salidas', salidaId, now);

    // Aplicar cambios reales de lavandería / baja a cada artículo afectado
    for (let idx = 0; idx < existing.items.length; idx++) {
      const before = existing.items[idx];
      const after = updatedItems[idx];
      const deltaLav = after.devuelto_lavanderia - before.devuelto_lavanderia;
      const deltaPerd = after.perdido_danado - before.perdido_danado;
      if (deltaLav === 0 && deltaPerd === 0) continue;

      const art = await db.articulos.get(before.articulo_id);
      if (!art) continue;
      await db.articulos.put({
        ...art,
        en_lavanderia: Math.max(0, art.en_lavanderia + deltaLav),
        stock_total: Math.max(0, art.stock_total - deltaPerd),
        danados_baja: Math.max(0, art.danados_baja + deltaPerd),
        updated_at: now,
      });
      await enqueueChange('articulos', art.id, now);
    }
  });

  return updatedSalida;
}

export async function softDeleteSalida(id: string): Promise<void> {
  const existing = await db.salidas.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.salidas, db.syncQueue, async () => {
    await db.salidas.put({ ...existing, deleted: true, updated_at: now });
    await enqueueChange('salidas', id, now);
  });
}

// --- CONSUMIBLES (LIMPIEZA / DESCARTABLES) ---
export type ConsumibleInput = Omit<Consumible, 'id' | 'updated_at' | 'deleted'> & { id?: string };

export async function saveConsumible(input: ConsumibleInput): Promise<Consumible> {
  const now = new Date().toISOString();
  const id = input.id || generateId();
  const record: Consumible = {
    id,
    codigo: input.codigo.trim().toUpperCase(),
    tag_id: input.tag_id.trim(),
    nombre: input.nombre.trim(),
    categoria: input.categoria.trim() || 'Limpieza',
    unidad: input.unidad,
    ubicacion: input.ubicacion.trim(),
    stock_inicial: Math.max(0, Number(input.stock_inicial) || 0),
    stock_minimo: Math.max(0, Number(input.stock_minimo) || 0),
    costo_referencia: Math.max(0, Number(input.costo_referencia) || 0),
    notas: input.notas.trim(),
    activo: input.activo ?? true,
    updated_at: now,
    deleted: false,
  };

  await db.transaction('rw', db.consumibles, db.syncQueue, async () => {
    await db.consumibles.put(record);
    await enqueueChange('consumibles', id, now);
  });

  return record;
}

export async function softDeleteConsumible(id: string): Promise<void> {
  const existing = await db.consumibles.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.consumibles, db.syncQueue, async () => {
    await db.consumibles.put({ ...existing, deleted: true, activo: false, updated_at: now });
    await enqueueChange('consumibles', id, now);
  });
}

// --- MOVIMIENTOS DE CONSUMIBLES ---
export type MovimientoConsumibleInput = Omit<
  MovimientoConsumible,
  'id' | 'updated_at' | 'deleted' | 'cantidad_stock' | 'total' | 'registrado_por'
> & {
  id?: string;
  cantidad_stock?: number;
  total?: number;
  registrado_por?: string;
};

export async function saveMovimientoConsumible(
  input: MovimientoConsumibleInput
): Promise<MovimientoConsumible> {
  const now = new Date().toISOString();
  const id = input.id || generateId();
  const existing = input.id ? await db.movimientos_consumibles.get(input.id) : undefined;
  const cantEmpaques = Math.max(0.01, Number(input.cantidad_empaques) || 1);
  const contenido = Math.max(0.001, Number(input.contenido_por_empaque) || 1);
  const cantidadStock =
    input.cantidad_stock !== undefined
      ? Math.max(0, Number(input.cantidad_stock))
      : Math.round(cantEmpaques * contenido * 1000) / 1000;
  const costoUnitario = input.tipo === 'Ingreso' ? Math.max(0, Number(input.costo_unitario) || 0) : 0;
  const total =
    input.total !== undefined
      ? Number(input.total)
      : input.tipo === 'Ingreso'
        ? cantEmpaques * costoUnitario
        : 0;

  const record: MovimientoConsumible = {
    id,
    fecha: input.fecha,
    tipo: input.tipo,
    consumible_id: input.consumible_id,
    consumible_nombre: input.consumible_nombre.trim(),
    categoria: input.categoria.trim() || 'Limpieza',
    cantidad_empaques: cantEmpaques,
    contenido_por_empaque: contenido,
    unidad_stock: input.unidad_stock || 'unid',
    cantidad_stock: cantidadStock,
    costo_unitario: costoUnitario,
    total,
    persona_id: input.persona_id || '',
    persona_nombre: input.persona_nombre.trim(),
    evento: input.evento.trim(),
    proveedor: input.proveedor.trim(),
    registrado_por: input.registrado_por || existing?.registrado_por || getCurrentActorLabel(),
    notas: input.notas.trim(),
    updated_at: now,
    deleted: false,
  };

  await db.transaction('rw', db.movimientos_consumibles, db.syncQueue, async () => {
    await db.movimientos_consumibles.put(record);
    await enqueueChange('movimientos_consumibles', id, now);
  });

  return record;
}

export async function softDeleteMovimientoConsumible(id: string): Promise<void> {
  const existing = await db.movimientos_consumibles.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.movimientos_consumibles, db.syncQueue, async () => {
    await db.movimientos_consumibles.put({ ...existing, deleted: true, updated_at: now });
    await enqueueChange('movimientos_consumibles', id, now);
  });
}

// --- PERSONAS ---
export type PersonaInput = Omit<Persona, 'id' | 'updated_at' | 'deleted'> & { id?: string };

export async function savePersona(input: PersonaInput): Promise<Persona> {
  const now = new Date().toISOString();
  const id = input.id || generateId();
  const record: Persona = {
    id,
    nombre: input.nombre.trim(),
    relacion: input.relacion.trim() || 'Familiar',
    telefono: input.telefono.trim(),
    notas: input.notas.trim(),
    activo: input.activo ?? true,
    updated_at: now,
    deleted: false,
  };

  await db.transaction('rw', db.personas, db.syncQueue, async () => {
    await db.personas.put(record);
    await enqueueChange('personas', id, now);
  });

  return record;
}

export async function softDeletePersona(id: string): Promise<void> {
  const existing = await db.personas.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.personas, db.syncQueue, async () => {
    await db.personas.put({ ...existing, deleted: true, activo: false, updated_at: now });
    await enqueueChange('personas', id, now);
  });
}

// --- USUARIOS Y AUTENTICACIÓN ---
export interface UsuarioInput {
  id?: string;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  plainPassword?: string;
  activo?: boolean;
}

export async function saveUsuario(input: UsuarioInput): Promise<Usuario> {
  const normUser = normalizeUsername(input.usuario);
  if (!normUser) throw new Error('El nombre de usuario es obligatorio.');

  const all = await db.usuarios.filter((u) => !u.deleted).toArray();
  const duplicate = all.find((u) => u.usuario === normUser && u.id !== input.id);
  if (duplicate) {
    throw new Error(`El usuario "${normUser}" ya existe.`);
  }

  const existing = input.id ? await db.usuarios.get(input.id) : undefined;
  let passwordHash = existing?.password_hash || '';

  const cleanPlainPass = input.plainPassword?.trim() || '';
  if (cleanPlainPass) {
    passwordHash = await hashUserPassword(normUser, cleanPlainPass);
  } else if (!passwordHash) {
    throw new Error('Debes ingresar una contraseña para el nuevo usuario.');
  } else if (existing && existing.usuario !== normUser) {
    throw new Error('Si cambias el nombre de usuario, debes asignar una nueva contraseña.');
  }

  const now = new Date().toISOString();
  const id = input.id || generateId();
  const record: Usuario = {
    id,
    usuario: normUser,
    nombre: input.nombre.trim() || normUser,
    rol: input.rol,
    password_hash: passwordHash,
    activo: input.activo ?? true,
    updated_at: now,
    deleted: false,
  };

  await db.transaction('rw', db.usuarios, db.syncQueue, async () => {
    await db.usuarios.put(record);
    await enqueueChange('usuarios', id, now);
  });

  return record;
}

export async function softDeleteUsuario(id: string): Promise<void> {
  const existing = await db.usuarios.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.usuarios, db.syncQueue, async () => {
    await db.usuarios.put({ ...existing, deleted: true, activo: false, updated_at: now });
    await enqueueChange('usuarios', id, now);
  });
}

export async function authenticateLocalUser(
  username: string,
  plainPassword: string
): Promise<{ ok: boolean; user?: Usuario; error?: string }> {
  const norm = normalizeUsername(username);
  const cleanPass = plainPassword.trim();
  if (!norm || !cleanPass) {
    return { ok: false, error: 'Ingresa usuario y contraseña.' };
  }
  const list = await db.usuarios.filter((u) => !u.deleted && u.usuario === norm).toArray();
  const found = list[0];
  if (!found) {
    return { ok: false, error: 'Usuario no encontrado en este dispositivo.' };
  }
  if (!found.activo) {
    return { ok: false, error: 'Este usuario está desactivado.' };
  }
  const hash = await hashUserPassword(norm, cleanPass);
  if (hash !== found.password_hash) {
    return { ok: false, error: 'Contraseña incorrecta.' };
  }
  return { ok: true, user: found };
}

/**
 * Carga un kit editable de ejemplo para un pañol personal de eventos, mantelería, decoración y limpieza.
 */
export async function seedPanolEventosStarterKit(): Promise<void> {
  const hoy = todayISO();

  const mantelBlanco = await saveArticulo({
    codigo: 'MNT-001',
    tag_id: '',
    nombre: 'Mantel Rectangular Blanco',
    categoria: 'Mantelería',
    color_medida: 'Blanco · 3.0 x 1.5 m',
    ubicacion: 'Caja 1 - Estante A',
    stock_total: 20,
    en_lavanderia: 2,
    danados_baja: 0,
    costo_reposicion: 12000,
    notas: 'Tela poliéster antimanchas',
    activo: true,
  });

  const caminoDorado = await saveArticulo({
    codigo: 'MNT-002',
    tag_id: '',
    nombre: 'Camino de Mesa Dorado',
    categoria: 'Mantelería',
    color_medida: 'Dorado · 2.8 x 0.35 m',
    ubicacion: 'Caja 2 - Estante A',
    stock_total: 15,
    en_lavanderia: 0,
    danados_baja: 0,
    costo_reposicion: 5500,
    notas: 'Lavar a mano o ciclo delicado',
    activo: true,
  });

  const centroMesa = await saveArticulo({
    codigo: 'DEC-001',
    tag_id: '',
    nombre: 'Centro de Mesa Cilindro Vidrio',
    categoria: 'Decoración',
    color_medida: 'Transparente · 25 cm',
    ubicacion: 'Caja 4 - Estante B (Frágil)',
    stock_total: 12,
    en_lavanderia: 0,
    danados_baja: 0,
    costo_reposicion: 6000,
    notas: 'Guardar envuelto en papel burbuja',
    activo: true,
  });

  await saveArticulo({
    codigo: 'DEC-002',
    tag_id: '',
    nombre: 'Guirnalda Luces Cálidas 10m',
    categoria: 'Iluminación',
    color_medida: 'Luz cálida · Enchufe 220V',
    ubicacion: 'Caja 5 - Estante B',
    stock_total: 6,
    en_lavanderia: 0,
    danados_baja: 0,
    costo_reposicion: 9500,
    notas: 'Revisar ampolletas antes de guardar',
    activo: true,
  });

  const detergente = await saveConsumible({
    codigo: 'LMP-001',
    tag_id: '',
    nombre: 'Detergente Líquido Mantelería',
    categoria: 'Lavandería',
    unidad: 'L',
    ubicacion: 'Bodega Limpieza',
    stock_inicial: 5,
    stock_minimo: 2,
    costo_referencia: 2500,
    notas: 'Bidón de 5 litros',
    activo: true,
  });

  await saveConsumible({
    codigo: 'LMP-002',
    tag_id: '',
    nombre: 'Quitamanchas Oxígeno Activo',
    categoria: 'Lavandería',
    unidad: 'kg',
    ubicacion: 'Bodega Limpieza',
    stock_inicial: 2,
    stock_minimo: 0.5,
    costo_referencia: 4500,
    notas: 'Ideal para manchas de vino y comida',
    activo: true,
  });

  await saveConsumible({
    codigo: 'DSC-001',
    tag_id: '',
    nombre: 'Servilletas Papel Cóctel',
    categoria: 'Descartables Evento',
    unidad: 'pack',
    ubicacion: 'Estante C',
    stock_inicial: 8,
    stock_minimo: 3,
    costo_referencia: 1500,
    notas: 'Pack de 50 unidades',
    activo: true,
  });

  const camila = await savePersona({
    nombre: 'Camila Rojas',
    relacion: 'Familiar',
    telefono: '+56912345678',
    notas: 'Cumpleaños / reuniones familiares',
    activo: true,
  });

  await saveSalida({
    tipo: 'Préstamo',
    fecha_salida: addDaysISO(hoy, -2),
    fecha_compromiso: addDaysISO(hoy, 2),
    persona_id: camila.id,
    persona_nombre: camila.nombre,
    evento: 'Almuerzo Familiar Domingo',
    notas: 'Retiró en bolsas plásticas',
    items: [
      {
        articulo_id: mantelBlanco.id,
        articulo_codigo: mantelBlanco.codigo,
        articulo_nombre: mantelBlanco.nombre,
        cantidad_salida: 6,
        devuelto_ok: 0,
        devuelto_lavanderia: 0,
        perdido_danado: 0,
      },
      {
        articulo_id: caminoDorado.id,
        articulo_codigo: caminoDorado.codigo,
        articulo_nombre: caminoDorado.nombre,
        cantidad_salida: 4,
        devuelto_ok: 0,
        devuelto_lavanderia: 0,
        perdido_danado: 0,
      },
      {
        articulo_id: centroMesa.id,
        articulo_codigo: centroMesa.codigo,
        articulo_nombre: centroMesa.nombre,
        cantidad_salida: 4,
        devuelto_ok: 0,
        devuelto_lavanderia: 0,
        perdido_danado: 0,
      },
    ],
  });

  await saveMovimientoConsumible({
    fecha: hoy,
    tipo: 'Uso',
    consumible_id: detergente.id,
    consumible_nombre: detergente.nombre,
    categoria: detergente.categoria,
    cantidad_empaques: 1,
    contenido_por_empaque: 0.5,
    unidad_stock: detergente.unidad,
    costo_unitario: 0,
    persona_id: '',
    persona_nombre: 'Uso propio',
    evento: 'Lavado post-evento',
    proveedor: '',
    notas: 'Lavado de 2 manteles',
  });
}

export async function exportAllDataSnapshot() {
  const [articulos, salidas, consumibles, movimientos_consumibles, personas, usuarios] =
    await Promise.all([
      db.articulos.filter((a) => !a.deleted).toArray(),
      db.salidas.filter((s) => !s.deleted).toArray(),
      db.consumibles.filter((c) => !c.deleted).toArray(),
      db.movimientos_consumibles.filter((m) => !m.deleted).toArray(),
      db.personas.filter((p) => !p.deleted).toArray(),
      db.usuarios.filter((u) => !u.deleted).toArray(),
    ]);
  return {
    exportedAt: new Date().toISOString(),
    articulos,
    salidas,
    consumibles,
    movimientos_consumibles,
    personas,
    usuarios: usuarios.map(({ password_hash: _ph, ...safe }) => safe),
  };
}
