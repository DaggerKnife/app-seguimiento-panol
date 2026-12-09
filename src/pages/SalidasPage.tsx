import { MessageCircle, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { softDeleteSalida } from '../db/database';
import type { Persona, Salida } from '../types/models';
import { buildWhatsAppUrl, formatDateShort } from '../utils/format';
import { getItemPendiente, getOverdueDays, isSalidaOverdue } from '../utils/inventory';

type SalidaFilter = 'pendientes' | 'atrasados' | 'prestamos' | 'uso_propio' | 'devueltos' | 'todos';

interface SalidasPageProps {
  salidas: Salida[];
  personas: Persona[];
  isAdmin: boolean;
  onNewSalida: () => void;
  onEditSalida: (s: Salida) => void;
  onReturnSalida: (s: Salida) => void;
  onChanged: (msg: string) => void;
}

export function SalidasPage({
  salidas,
  personas,
  isAdmin,
  onNewSalida,
  onEditSalida,
  onReturnSalida,
  onChanged,
}: SalidasPageProps) {
  const [filter, setFilter] = useState<SalidaFilter>('pendientes');
  const [search, setSearch] = useState('');

  const personaMap = new Map(personas.map((p) => [p.id, p]));

  const filtered = salidas.filter((s) => {
    if (filter === 'pendientes' && s.estado !== 'Afuera' && s.estado !== 'Parcial') return false;
    if (filter === 'atrasados' && !isSalidaOverdue(s)) return false;
    if (filter === 'prestamos' && s.tipo !== 'Préstamo') return false;
    if (filter === 'uso_propio' && s.tipo !== 'Uso propio') return false;
    if (filter === 'devueltos' && s.estado !== 'Devuelto') return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const hit =
        s.persona_nombre.toLowerCase().includes(q) ||
        s.evento.toLowerCase().includes(q) ||
        s.resumen_articulos.toLowerCase().includes(q) ||
        s.notas.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const handleDelete = async (s: Salida) => {
    const ok = window.confirm(
      `¿Eliminar esta salida (${s.persona_nombre || s.evento})? Si ya hubo devoluciones a lavandería, revísalas en Inventario.`
    );
    if (!ok) return;
    await softDeleteSalida(s.id);
    onChanged('Salida eliminada.');
  };

  const buildReminderLink = (s: Salida): string | null => {
    const p = s.persona_id ? personaMap.get(s.persona_id) : null;
    if (!p?.telefono) return null;
    const pendientesTxt = s.items
      .map((it) => ({ nombre: it.articulo_nombre, pend: getItemPendiente(it) }))
      .filter((x) => x.pend > 0)
      .map((x) => `• ${x.nombre} (${x.pend})`)
      .join('\n');
    const msg = `Hola ${p.nombre}, te recuerdo los artículos pendientes por devolver${s.evento ? ` de "${s.evento}"` : ''}:\n${pendientesTxt}`;
    return buildWhatsAppUrl(p.telefono, msg);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar persona, evento o artículo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
          />
        </div>
        <button
          type="button"
          onClick={onNewSalida}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Nueva
        </button>
      </div>

      {/* Filtros horizontales */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'pendientes', label: 'Por volver' },
            { id: 'atrasados', label: 'Atrasados' },
            { id: 'prestamos', label: 'Préstamos' },
            { id: 'uso_propio', label: 'Uso propio' },
            { id: 'devueltos', label: 'Devueltos' },
            { id: 'todos', label: 'Todos' },
          ] as { id: SalidaFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No hay movimientos en esta vista.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((s) => {
            const overdue = isSalidaOverdue(s);
            const overdueDays = getOverdueDays(s);
            const isOpen = s.estado === 'Afuera' || s.estado === 'Parcial';
            const waUrl = isOpen ? buildReminderLink(s) : null;

            return (
              <div
                key={s.id}
                className={`rounded-2xl border bg-white p-3.5 shadow-xs ${
                  overdue ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200'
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
                    <p className="mt-1 text-[11px] text-slate-500">
                      Salió: {formatDateShort(s.fecha_salida)}
                      {s.fecha_compromiso && ` · Vuelta est.: ${formatDateShort(s.fecha_compromiso)}`}
                      {s.fecha_devolucion && ` · Cerrado: ${formatDateShort(s.fecha_devolucion)}`}
                    </p>
                  </button>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      s.estado === 'Devuelto'
                        ? 'bg-emerald-100 text-emerald-700'
                        : overdue
                          ? 'bg-rose-100 text-rose-700'
                          : s.estado === 'Parcial'
                            ? 'bg-sky-100 text-sky-700'
                            : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.estado === 'Devuelto'
                      ? 'Devuelto'
                      : overdue
                        ? `Atraso ${overdueDays}d`
                        : `Faltan ${s.total_unidades_pendientes}/${s.total_unidades_salida}`}
                  </span>
                </div>

                {/* Detalle por artículo */}
                <div className="mt-2.5 space-y-1 rounded-xl bg-slate-50 p-2.5">
                  {s.items.map((it) => {
                    const pend = getItemPendiente(it);
                    return (
                      <div
                        key={it.articulo_id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-medium text-slate-800">
                          {it.articulo_nombre}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-600">
                          <strong>{it.cantidad_salida}</strong> sal.
                          {it.devuelto_ok > 0 && (
                            <span className="ml-1 text-emerald-700">· {it.devuelto_ok} OK</span>
                          )}
                          {it.devuelto_lavanderia > 0 && (
                            <span className="ml-1 text-sky-700">· {it.devuelto_lavanderia} lav.</span>
                          )}
                          {it.perdido_danado > 0 && (
                            <span className="ml-1 text-rose-700">· {it.perdido_danado} baja</span>
                          )}
                          {pend > 0 && (
                            <span className="ml-1 font-bold text-amber-700">· faltan {pend}</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {s.notas && (
                  <p className="mt-2 text-[11px] text-slate-500 italic">{s.notas}</p>
                )}

                {(s.creado_por || s.devuelto_por) && (
                  <p className="mt-1.5 text-[10px] text-slate-400">
                    {s.creado_por ? `Registró: ${s.creado_por}` : ''}
                    {s.creado_por && s.devuelto_por ? ' · ' : ''}
                    {s.devuelto_por ? `Devolución: ${s.devuelto_por}` : ''}
                  </p>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => void handleDelete(s)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400">Solo Admin elimina</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Avisar
                      </a>
                    )}
                    {isOpen && (
                      <button
                        type="button"
                        onClick={() => onReturnSalida(s)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs active:scale-95"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Devolver
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
