import { ArrowLeftRight, MessageCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { softDeletePersona } from '../db/database';
import type { Persona, Salida } from '../types/models';
import { buildWhatsAppUrl } from '../utils/format';
import { getItemPendiente } from '../utils/inventory';

interface PersonasPageProps {
  personas: Persona[];
  salidas: Salida[];
  isAdmin: boolean;
  onNewPersona: () => void;
  onEditPersona: (p: Persona) => void;
  onPrestarAPersona: (personaId: string) => void;
  onChanged: (msg: string) => void;
}

export function PersonasPage({
  personas,
  salidas,
  isAdmin,
  onNewPersona,
  onEditPersona,
  onPrestarAPersona,
  onChanged,
}: PersonasPageProps) {
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();
  const filtered = personas.filter((p) => {
    if (!q) return true;
    return (
      p.nombre.toLowerCase().includes(q) ||
      p.relacion.toLowerCase().includes(q) ||
      p.telefono.toLowerCase().includes(q)
    );
  });

  const getPendingForPersona = (personaId: string) => {
    const active = salidas.filter(
      (s) =>
        s.persona_id === personaId && (s.estado === 'Afuera' || s.estado === 'Parcial')
    );
    const itemsMap = new Map<string, { nombre: string; qty: number }>();
    let totalUnits = 0;

    for (const s of active) {
      for (const it of s.items) {
        const pend = getItemPendiente(it);
        if (pend <= 0) continue;
        totalUnits += pend;
        const curr = itemsMap.get(it.articulo_id);
        if (curr) curr.qty += pend;
        else itemsMap.set(it.articulo_id, { nombre: it.articulo_nombre, qty: pend });
      }
    }

    return {
      totalUnits,
      activeCount: active.length,
      items: Array.from(itemsMap.values()),
    };
  };

  const handleDelete = async (p: Persona) => {
    if (!window.confirm(`¿Eliminar a "${p.nombre}" de la agenda?`)) return;
    await softDeletePersona(p.id);
    onChanged('Persona eliminada.');
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar persona o relación..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
          />
        </div>
        <button
          type="button"
          onClick={onNewPersona}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Nueva
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No hay personas registradas aún.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((p) => {
            const pend = getPendingForPersona(p.id);
            const waUrl =
              p.telefono && pend.totalUnits > 0
                ? buildWhatsAppUrl(
                    p.telefono,
                    `Hola ${p.nombre}, te comparto el detalle de los artículos prestados pendientes por volver:\n${pend.items
                      .map((x) => `• ${x.nombre} (${x.qty})`)
                      .join('\n')}\n¡Gracias!`
                  )
                : p.telefono
                  ? buildWhatsAppUrl(p.telefono, `Hola ${p.nombre}!`)
                  : null;

            return (
              <div
                key={p.id}
                className={`rounded-2xl border bg-white p-3.5 shadow-xs space-y-2.5 ${
                  pend.totalUnits > 0 ? 'border-amber-200 bg-amber-50/20' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-slate-900">{p.nombre}</h3>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {p.relacion}
                      </span>
                    </div>
                    {p.telefono && <p className="mt-0.5 text-xs text-slate-500">{p.telefono}</p>}
                    {p.notas && <p className="mt-0.5 text-[11px] text-slate-400">{p.notas}</p>}
                  </div>

                  <div className="flex items-center gap-1">
                    {pend.totalUnits > 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Debe {pend.totalUnits}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditPersona(p)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(p)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {pend.totalUnits > 0 && (
                  <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-2.5">
                    <p className="text-[11px] font-bold text-amber-900 mb-1">
                      Artículos en su poder (por volver):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {pend.items.map((it) => (
                        <span
                          key={it.nombre}
                          className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 border border-amber-200/70"
                        >
                          {it.nombre} ×{it.qty}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onPrestarAPersona(p.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-[11px] font-bold text-white active:scale-95"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Prestar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
