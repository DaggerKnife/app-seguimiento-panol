export type TipoSalida = 'Préstamo' | 'Uso propio';
export type EstadoSalida = 'Afuera' | 'Parcial' | 'Devuelto' | 'Cancelado';
export type TipoMovimientoConsumible = 'Ingreso' | 'Uso';
export type UnidadMedida = 'unid' | 'L' | 'ml' | 'kg' | 'g' | 'pack' | 'rollo';
export type RolUsuario = 'Admin' | 'Operador';

export type EntityType =
  | 'articulos'
  | 'salidas'
  | 'consumibles'
  | 'movimientos_consumibles'
  | 'personas'
  | 'usuarios';

export interface BaseEntity {
  id: string;
  updated_at: string; // ISO 8601
  deleted: boolean;
}

/** Artículo retornable controlado por cantidad (mantelería, decoración, menaje, mobiliario) */
export interface Articulo extends BaseEntity {
  codigo: string; // Ej. MNT-001 (preparado para QR)
  tag_id: string; // UID NFC / código etiqueta opcional (futuro)
  nombre: string;
  categoria: string;
  color_medida: string; // Ej. "Blanco · 3.0 x 1.5 m"
  ubicacion: string; // Ej. "Caja 2 - Estante A"
  stock_total: number; // Unidades útiles en propiedad (excluye bajas definitivas)
  en_lavanderia: number; // Unidades en lavado / limpieza / revisión
  danados_baja: number; // Histórico de unidades dadas de baja / perdidas
  costo_reposicion: number; // Valor referencial unitario
  notas: string;
  activo: boolean;
}

export interface SalidaItem {
  articulo_id: string;
  articulo_codigo: string;
  articulo_nombre: string;
  cantidad_salida: number;
  devuelto_ok: number;
  devuelto_lavanderia: number;
  perdido_danado: number;
}

/** Movimiento de préstamo a persona o uso propio en evento (requiere devolución) */
export interface Salida extends BaseEntity {
  tipo: TipoSalida;
  fecha_salida: string; // YYYY-MM-DD
  fecha_compromiso: string; // YYYY-MM-DD (esperado de regreso)
  fecha_devolucion: string; // YYYY-MM-DD o ''
  persona_id: string;
  persona_nombre: string;
  evento: string; // Ej. "Cumpleaños Sofía", "Matrimonio Parque"
  resumen_articulos: string; // Legible para listas y Google Sheets
  total_unidades_salida: number;
  total_unidades_devueltas: number;
  total_unidades_pendientes: number;
  estado: EstadoSalida;
  creado_por: string;
  devuelto_por: string;
  notas: string;
  items: SalidaItem[];
}

/** Consumible o producto de limpieza / descartable (no retornable) */
export interface Consumible extends BaseEntity {
  codigo: string; // Ej. LMP-001
  tag_id: string; // UID NFC / QR opcional
  nombre: string;
  categoria: string;
  unidad: UnidadMedida;
  ubicacion: string;
  stock_inicial: number;
  stock_minimo: number;
  costo_referencia: number;
  notas: string;
  activo: boolean;
}

/** Movimiento de stock para consumibles: Ingreso (Compra/Reposición) o Uso (Consumo/Entrega) */
export interface MovimientoConsumible extends BaseEntity {
  fecha: string; // YYYY-MM-DD
  tipo: TipoMovimientoConsumible;
  consumible_id: string;
  consumible_nombre: string;
  categoria: string;
  cantidad_empaques: number;
  contenido_por_empaque: number;
  unidad_stock: UnidadMedida;
  cantidad_stock: number; // cantidad_empaques * contenido_por_empaque
  costo_unitario: number;
  total: number;
  persona_id: string;
  persona_nombre: string;
  evento: string;
  proveedor: string;
  registrado_por: string;
  notas: string;
}

/** Persona a quien se presta mantelería/decoración o entrega consumibles */
export interface Persona extends BaseEntity {
  nombre: string;
  relacion: string; // Familiar, Cliente, Amigo, Colaborador, Otro
  telefono: string;
  notas: string;
  activo: boolean;
}

/** Usuario de acceso a la aplicación (sincronizado con pestaña Usuarios en Google Sheets) */
export interface Usuario extends BaseEntity {
  usuario: string; // Login único en minúsculas (ej. admin, joshua, camila)
  nombre: string; // Nombre visible (ej. Joshua)
  rol: RolUsuario;
  password_hash: string; // SHA-256("panol_v1:" + usuario + ":" + password)
  activo: boolean;
}

export interface AuthSession {
  userId: string;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  loggedInAt: string;
}

export interface SyncQueueItem {
  key: string; // `${entity}:${entityId}`
  entity: EntityType;
  entityId: string;
  updatedAt: string;
}

export interface AppSettings {
  scriptUrl: string;
  apiToken: string;
  autoSync: boolean;
  biometricLock: boolean;
  currencyCode: string;
  currencySymbol: string;
  lastSyncAt: string | null;
}

export interface SyncPayload {
  action: 'sync';
  token: string;
  changes: {
    articulos: Articulo[];
    salidas: Salida[];
    consumibles: Consumible[];
    movimientos_consumibles: MovimientoConsumible[];
    personas: Persona[];
    usuarios: Usuario[];
  };
}

export interface SyncResponse {
  ok: boolean;
  error?: string;
  serverTime?: string;
  user?: Usuario;
  data?: {
    articulos: Articulo[];
    salidas: Salida[];
    consumibles: Consumible[];
    movimientos_consumibles: MovimientoConsumible[];
    personas: Persona[];
    usuarios: Usuario[];
  };
}

export const CATEGORIAS_RETORNABLES = [
  'Mantelería',
  'Decoración',
  'Menaje y Cristalería',
  'Mobiliario',
  'Iluminación',
  'Accesorios Evento',
  'Otros',
];

export const CATEGORIAS_CONSUMIBLES = [
  'Limpieza',
  'Lavandería',
  'Descartables Evento',
  'Velas y Ambientación',
  'Bolsas y Empaques',
  'Otros',
];

export const RELACIONES_PERSONA = ['Familiar', 'Amigo/a', 'Cliente', 'Colaborador/a', 'Otro'];

export const UNIDADES_CONSUMIBLE: { value: UnidadMedida; label: string }[] = [
  { value: 'unid', label: 'Unidades (unid)' },
  { value: 'L', label: 'Litros (L)' },
  { value: 'ml', label: 'Mililitros (ml)' },
  { value: 'kg', label: 'Kilogramos (kg)' },
  { value: 'g', label: 'Gramos (g)' },
  { value: 'pack', label: 'Packs (pack)' },
  { value: 'rollo', label: 'Rollos (rollo)' },
];
