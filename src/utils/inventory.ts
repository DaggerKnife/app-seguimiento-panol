import type {
  Articulo,
  Consumible,
  EstadoSalida,
  MovimientoConsumible,
  Salida,
  SalidaItem,
  UnidadMedida,
} from '../types/models';
import { diffDaysFromToday, formatNumber } from './format';

export interface ArticuloBalance {
  articulo: Articulo;
  stockTotal: number;
  enPrestamo: number;
  enUsoPropio: number;
  afueraTotal: number;
  enLavanderia: number;
  disponibles: number;
  danadosBaja: number;
}

export interface ConsumibleBalance {
  consumible: Consumible;
  stockInicial: number;
  totalIngresos: number;
  totalUsos: number;
  stockActual: number;
  estado: 'ok' | 'bajo' | 'critico';
}

export function getItemPendiente(item: SalidaItem): number {
  const devueltos =
    (Number(item.devuelto_ok) || 0) +
    (Number(item.devuelto_lavanderia) || 0) +
    (Number(item.perdido_danado) || 0);
  return Math.max(0, (Number(item.cantidad_salida) || 0) - devueltos);
}

export function computeSalidaTotals(
  items: SalidaItem[],
  forceCancelled = false
): {
  total_unidades_salida: number;
  total_unidades_devueltas: number;
  total_unidades_pendientes: number;
  estado: EstadoSalida;
  resumen_articulos: string;
} {
  let totalSalida = 0;
  let totalDevueltas = 0;
  let totalPendientes = 0;

  for (const item of items) {
    const sal = Math.max(0, Number(item.cantidad_salida) || 0);
    const dev = Math.min(
      sal,
      (Number(item.devuelto_ok) || 0) +
        (Number(item.devuelto_lavanderia) || 0) +
        (Number(item.perdido_danado) || 0)
    );
    totalSalida += sal;
    totalDevueltas += dev;
    totalPendientes += Math.max(0, sal - dev);
  }

  let estado: EstadoSalida = 'Afuera';
  if (forceCancelled) {
    estado = 'Cancelado';
  } else if (totalSalida > 0 && totalPendientes === 0) {
    estado = 'Devuelto';
  } else if (totalDevueltas > 0 && totalPendientes > 0) {
    estado = 'Parcial';
  }

  const resumen = items
    .map((it) => `${it.articulo_nombre} ×${it.cantidad_salida}`)
    .join(', ');

  return {
    total_unidades_salida: totalSalida,
    total_unidades_devueltas: totalDevueltas,
    total_unidades_pendientes: totalPendientes,
    estado,
    resumen_articulos: resumen,
  };
}

export function isSalidaOverdue(salida: Salida): boolean {
  if (salida.estado === 'Devuelto' || salida.estado === 'Cancelado') return false;
  if (salida.total_unidades_pendientes <= 0) return false;
  if (!salida.fecha_compromiso) return false;
  return diffDaysFromToday(salida.fecha_compromiso) > 0;
}

export function getOverdueDays(salida: Salida): number {
  if (!isSalidaOverdue(salida)) return 0;
  return diffDaysFromToday(salida.fecha_compromiso);
}

export function computeArticuloBalances(
  articulos: Articulo[],
  salidas: Salida[]
): ArticuloBalance[] {
  const prestamoMap = new Map<string, number>();
  const usoMap = new Map<string, number>();

  for (const s of salidas) {
    if (s.deleted || s.estado === 'Cancelado' || s.estado === 'Devuelto') continue;
    for (const item of s.items || []) {
      const pend = getItemPendiente(item);
      if (pend <= 0) continue;
      if (s.tipo === 'Préstamo') {
        prestamoMap.set(item.articulo_id, (prestamoMap.get(item.articulo_id) || 0) + pend);
      } else {
        usoMap.set(item.articulo_id, (usoMap.get(item.articulo_id) || 0) + pend);
      }
    }
  }

  return articulos
    .filter((a) => !a.deleted)
    .map((articulo) => {
      const stockTotal = Math.max(0, Number(articulo.stock_total) || 0);
      const enPrestamo = prestamoMap.get(articulo.id) || 0;
      const enUsoPropio = usoMap.get(articulo.id) || 0;
      const afueraTotal = enPrestamo + enUsoPropio;
      const enLavanderia = Math.max(0, Number(articulo.en_lavanderia) || 0);
      const disponibles = Math.max(0, stockTotal - afueraTotal - enLavanderia);
      return {
        articulo,
        stockTotal,
        enPrestamo,
        enUsoPropio,
        afueraTotal,
        enLavanderia,
        disponibles,
        danadosBaja: Math.max(0, Number(articulo.danados_baja) || 0),
      };
    });
}

export function computeConsumibleBalances(
  consumibles: Consumible[],
  movimientos: MovimientoConsumible[]
): ConsumibleBalance[] {
  const ingresosMap = new Map<string, number>();
  const usosMap = new Map<string, number>();

  for (const m of movimientos) {
    if (m.deleted || !m.consumible_id) continue;
    const qty = Math.max(0, Number(m.cantidad_stock) || 0);
    if (m.tipo === 'Ingreso') {
      ingresosMap.set(m.consumible_id, (ingresosMap.get(m.consumible_id) || 0) + qty);
    } else {
      usosMap.set(m.consumible_id, (usosMap.get(m.consumible_id) || 0) + qty);
    }
  }

  return consumibles
    .filter((c) => !c.deleted)
    .map((consumible) => {
      const stockInicial = Number(consumible.stock_inicial) || 0;
      const totalIngresos = ingresosMap.get(consumible.id) || 0;
      const totalUsos = usosMap.get(consumible.id) || 0;
      const stockActual = Math.round((stockInicial + totalIngresos - totalUsos) * 1000) / 1000;

      let estado: 'ok' | 'bajo' | 'critico' = 'ok';
      if (stockActual <= 0) {
        estado = 'critico';
      } else if (consumible.stock_minimo > 0 && stockActual <= consumible.stock_minimo) {
        estado = 'bajo';
      }

      return {
        consumible,
        stockInicial,
        totalIngresos,
        totalUsos,
        stockActual,
        estado,
      };
    });
}

export function formatQuantityWithUnit(amount: number, unidad: UnidadMedida): string {
  return `${formatNumber(amount, unidad === 'unid' || unidad === 'pack' || unidad === 'rollo' ? 0 : 2)} ${unidad}`;
}

export function suggestNextCode(prefix: string, existingCodes: string[]): string {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const code of existingCodes) {
    const match = code.trim().match(regex);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}
