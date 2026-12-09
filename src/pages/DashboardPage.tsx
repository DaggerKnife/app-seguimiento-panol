import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Droplets,
  MessageCircle,
  PackageMinus,
  PackagePlus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { liberarLavanderia } from '../db/database';
import type { Persona, Salida } from '../types/models';
import { buildWhatsAppUrl, formatDateShort } from '../utils/format';
import {
  formatQuantityWithUnit,
  getItemPendiente,
  getOverdueDays,
  isSalidaOverdue,
  type ArticuloBalance,
  type ConsumibleBalance,
} from '../utils/inventory';

interface DashboardPageProps {
  salidas: Salida[];
  articuloBalances: ArticuloBalance[];
  consumibleBalances: ConsumibleBalance[];
  personas: Persona[];
  totalUnidadesAfuera: number;
  totalEnLavanderia: number;
  overdueSalidasCount: number;
  lowStockConsumiblesCount: number;
  onNewSalida: () => void;
  onReturnSalida: (s: Salida) => void;
  onEditSalida: (s: Salida) => void;
  onNewUsoConsumible: (consumibleId?: string) => void;
  onNewIngresoConsumible: (consumibleId?: string) => void;
  onGoToSalidas: () => void;
  onGoToInventario: () => void;
  onChanged: (msg: string) => void;
}

export function DashboardPage({
  salidas,
  articuloBalances,
  consumibleBalances,
  personas,
  totalUnidadesAfuera,
  totalEnLavanderia,
  overdueSalidasCount,
  lowStockConsumiblesCount,
  onNewSalida,
  onReturnSalida,
  onEditSalida,
  onNewUsoConsumible,
  onNewIngresoConsumible,
  onGoToSalidas,
  onGoToInventario,
  onChanged,
}: DashboardPageProps) {
  const pendingSalidas = salidas
    .filter((s) => s.estado === 'Afuera' || s.estado === 'Parcial')
    .sort((a, b) => {
      const aOver = isSalidaOverdue(a) ? 0 : 1;
      const bOver = isSalidaOverdue(b) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      return (a.fecha_compromiso || '9999-12-31').localeCompare(b.fecha_compromiso || '9999-12-31');
    });

  const lavanderiaItems = articuloBalances.filter((b) => b.enLavanderia > 0);
  const lowStockItems = consumibleBalances.filter(
    (b) => b.consumible.activo && b.estado !== 'ok'
  );
  const personaMap = new Map(personas.map((p) => [p.id, p]));

  const handleLiberarTodo = async (bal: ArticuloBalance) => {
    await liberarLavanderia(bal.articulo.id, bal.enLavanderia);
    onChanged(`${bal.articulo.nombre}: ${bal.enLavanderia} unid. listas y disponibles.`);
  };

  const buildReminderLink = (s: Salida): string | null => {
    const p = s.persona_id ? personaMap.get(s.persona_id) : null;
    if (!p?.telefono) return null;
    const pendientesTxt = s.items
      .map((it) => ({ nombre: it.articulo_nombre, pend: getItemPendiente(it) }))
      .filter((x) => x.pend > 0)
      .map((x) => `• ${x.nombre} (${x.pend})`)
      .join('\n');
    const msg = `Hola ${p.nombre}, te escribo por lo prestado${s.evento ? ` para "${s.evento}"` : ''}. Aún figuran pendientes por devolver:\n${pendientesTxt}\n¿Cuándo coordinamos la vuelta? ¡Gracias!`;
    return buildWhatsAppUrl(p.telefono, msg);
  };

  return (
    <div className="space-y-4">
      {/* KPIs principales */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onGoToSalidas}
          className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs active:scale-[0.98]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Por volver
            </span>
            <ArrowLeftRight className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{totalUnidadesAfuera}</p>
          <p className="text-[11px] text-slate-500">
            en {pendingSalidas.length} salida{pendingSalidas.length === 1 ? '' : 's'} activa
            {pendingSalidas.length === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={onGoToSalidas}
          className={`rounded-2xl border p-3.5 text-left shadow-xs active:scale-[0.98] ${
            overdueSalidasCount > 0
              ? 'border-rose-200 bg-rose-50/70'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Atrasados
            </span>
            <AlertTriangle
              className={`h-4 w-4 ${overdueSalidasCount > 0 ? 'text-rose-600' : 'text-slate-400'}`}
            />
          </div>
          <p
            className={`mt-1.5 text-2xl font-extrabold ${
              overdueSalidasCount > 0 ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {overdueSalidasCount}
          </p>
          <p className="text-[11px] text-slate-500">
            {overdueSalidasCount > 0 ? 'Requieren seguimiento' : 'Todo al día'}
          </p>
        </button>

        <button
          type="button"
          onClick={onGoToInventario}
          className={`rounded-2xl border p-3.5 text-left shadow-xs active:scale-[0.98] ${
            totalEnLavanderia > 0 ? 'border-sky-200 bg-sky-50/60' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Lavandería
            </span>
            <Droplets
              className={`h-4 w-4 ${totalEnLavanderia > 0 ? 'text-sky-600' : 'text-slate-400'}`}
            />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{totalEnLavanderia}</p>
          <p className="text-[11px] text-slate-500">unidades por lavar/revisar</p>
        </button>

        <button
          type="button"
          onClick={onGoToInventario}
          className={`rounded-2xl border p-3.5 text-left shadow-xs active:scale-[0.98] ${
            lowStockConsumiblesCount > 0
              ? 'border-amber-200 bg-amber-50/60'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Stock limpieza
            </span>
            <Sparkles
              className={`h-4 w-4 ${lowStockConsumiblesCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}
            />
          </div>
          <p
            className={`mt-1.5 text-2xl font-extrabold ${
              lowStockConsumiblesCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {lowStockConsumiblesCount}
          </p>
          <p className="text-[11px] text-slate-500">
            {lowStockConsumiblesCount > 0 ? 'consumibles bajos' : 'consumibles OK'}
          </p>
        </button>
      </div>

      {/* Acciones rápidas */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onNewSalida}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-teal-600 px-2 py-3 text-xs font-bold text-white shadow-sm active:scale-95"
        >
          <ArrowLeftRight className="h-4 w-4" />
          <span>Prestar / Usar</span>
        </button>
        <button
          type="button"
          onClick={() => onNewUsoConsumible()}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white px-2 py-3 text-xs font-bold text-slate-800 shadow-xs active:scale-95"
        >
          <PackageMinus className="h-4 w-4 text-amber-600" />
          <span>Usar limpieza</span>
        </button>
        <button
          type="button"
          onClick={() => onNewIngresoConsumible()}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white px-2 py-3 text-xs font-bold text-slate-800 shadow-xs active:scale-95"
        >
          <PackagePlus className="h-4 w-4 text-emerald-600" />
          <span>Reponer stock</span>
        </button>
      </div>

      {/* Pendientes por volver */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Pendientes por volver</h2>
          {pendingSalidas.length > 0 && (
            <button
              type="button"
              onClick={onGoToSalidas}
              className="text-xs font-semibold text-teal-700"
            >
              Ver todas
            </button>
          )}
        </div>

        {pendingSalidas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500" />
            <p className="mt-2 text-sm font-semibold text-slate-800">Todo está en el pañol</p>
            <p className="mt-0.5 text-xs text-slate-500">
              No tienes préstamos ni usos pendientes de devolución.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingSalidas.slice(0, 6).map((s) => {
              const overdue = isSalidaOverdue(s);
              const overdueDays = getOverdueDays(s);
              const waUrl = buildReminderLink(s);
              return (
                <div
                  key={s.id}
                  className={`rounded-2xl border bg-white p-3.5 shadow-xs ${
                    overdue ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onEditSalida(s)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            s.tipo === 'Préstamo'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-teal-100 text-teal-700'
                          }`}
                        >
                          {s.tipo}
                        </span>
                        <span className="truncate text-sm font-bold text-slate-900">
                          {s.tipo === 'Préstamo' ? s.persona_nombre : s.evento || 'Uso propio'}
                        </span>
                      </div>
                      {s.tipo === 'Préstamo' && s.evento && (
                        <p className="mt-0.5 text-xs text-slate-500">{s.evento}</p>
                      )}
                    </button>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        overdue
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      Faltan {s.total_unidades_pendientes}
                    </span>
                  </div>

                  {/* Desglose rápido de lo que falta volver */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {s.items.map((it) => {
                      const pend = getItemPendiente(it);
                      if (pend <= 0) return null;
                      return (
                        <span
                          key={it.articulo_id}
                          className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {it.articulo_nombre} ×{pend}
                        </span>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <span
                      className={`text-[11px] font-medium ${
                        overdue ? 'text-rose-700 font-bold' : 'text-slate-500'
                      }`}
                    >
                      {overdue
                        ? `Atrasado ${overdueDays} día${overdueDays === 1 ? '' : 's'} (vence ${formatDateShort(s.fecha_compromiso)})`
                        : s.fecha_compromiso
                          ? `Vuelve el ${formatDateShort(s.fecha_compromiso)}`
                          : `Salió el ${formatDateShort(s.fecha_salida)}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 active:scale-95"
                          title="Enviar recordatorio por WhatsApp"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onReturnSalida(s)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs active:scale-95"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Devolver
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* En lavandería / revisión */}
      {lavanderiaItems.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">En lavandería / revisión</h2>
          <div className="space-y-2">
            {lavanderiaItems.map((bal) => (
              <div
                key={bal.articulo.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/50 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">{bal.articulo.nombre}</p>
                  <p className="text-[11px] text-sky-800">
                    {bal.enLavanderia} unid. por lavar/revisar · {bal.disponibles} disponibles
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLiberarTodo(bal)}
                  className="shrink-0 rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] font-bold text-white active:scale-95"
                >
                  Listo ({bal.enLavanderia})
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Alertas de stock bajo en consumibles */}
      {lowStockItems.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Consumibles por reponer</h2>
          <div className="space-y-2">
            {lowStockItems.map((bal) => (
              <div
                key={bal.consumible.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {bal.consumible.nombre}
                  </p>
                  <p className="text-[11px] text-amber-900">
                    Queda{' '}
                    <strong>
                      {formatQuantityWithUnit(bal.stockActual, bal.consumible.unidad)}
                    </strong>{' '}
                    (mín: {formatQuantityWithUnit(bal.consumible.stock_minimo, bal.consumible.unidad)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNewIngresoConsumible(bal.consumible.id)}
                  className="shrink-0 rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white active:scale-95"
                >
                  + Reponer
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
