import { CheckCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { registrarDevolucionSalida } from '../db/database';
import type { Salida } from '../types/models';
import { todayISO } from '../utils/format';
import { getItemPendiente } from '../utils/inventory';
import { ModalSheet } from './ModalSheet';

interface DevolucionModalProps {
  salida: Salida | null;
  onClose: () => void;
  onReturned: (message: string) => void;
}

interface ReturnDraft {
  articulo_id: string;
  articulo_nombre: string;
  pendiente: number;
  addOk: number;
  addLavanderia: number;
  addPerdido: number;
}

export function DevolucionModal({ salida, onClose, onReturned }: DevolucionModalProps) {
  const [fecha, setFecha] = useState(todayISO());
  const [nota, setNota] = useState('');
  const [drafts, setDrafts] = useState<ReturnDraft[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!salida) return;
    setFecha(todayISO());
    setNota('');
    setDrafts(
      salida.items
        .map((it) => ({
          articulo_id: it.articulo_id,
          articulo_nombre: it.articulo_nombre,
          pendiente: getItemPendiente(it),
          addOk: getItemPendiente(it), // Por defecto propone devolver todo OK para 1 toque
          addLavanderia: 0,
          addPerdido: 0,
        }))
        .filter((d) => d.pendiente > 0)
    );
  }, [salida]);

  const updateDraftField = (
    articuloId: string,
    field: 'addOk' | 'addLavanderia' | 'addPerdido',
    rawVal: string
  ) => {
    const val = Math.max(0, Math.round(Number(rawVal) || 0));
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.articulo_id !== articuloId) return d;
        const otherSum =
          (field === 'addOk' ? 0 : d.addOk) +
          (field === 'addLavanderia' ? 0 : d.addLavanderia) +
          (field === 'addPerdido' ? 0 : d.addPerdido);
        const clamped = Math.min(val, Math.max(0, d.pendiente - otherSum));
        return { ...d, [field]: clamped };
      })
    );
  };

  const setAllOk = () => {
    setDrafts((prev) =>
      prev.map((d) => ({ ...d, addOk: d.pendiente, addLavanderia: 0, addPerdido: 0 }))
    );
  };

  const setAllLavanderia = () => {
    setDrafts((prev) =>
      prev.map((d) => ({ ...d, addOk: 0, addLavanderia: d.pendiente, addPerdido: 0 }))
    );
  };

  const totalReturningNow = drafts.reduce(
    (acc, d) => acc + d.addOk + d.addLavanderia + d.addPerdido,
    0
  );
  const totalPendienteAntes = drafts.reduce((acc, d) => acc + d.pendiente, 0);
  const quedaranPendientes = Math.max(0, totalPendienteAntes - totalReturningNow);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!salida || totalReturningNow <= 0) return;
    setSaving(true);
    try {
      await registrarDevolucionSalida(
        salida.id,
        drafts.map((d) => ({
          articulo_id: d.articulo_id,
          addOk: d.addOk,
          addLavanderia: d.addLavanderia,
          addPerdido: d.addPerdido,
        })),
        fecha,
        nota
      );
      onReturned(
        quedaranPendientes === 0
          ? '¡Devolución completa registrada!'
          : `Devolución parcial registrada (faltan ${quedaranPendientes} unid. por volver).`
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={Boolean(salida)}
      title="Registrar devolución"
      onClose={onClose}
    >
      {salida && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl bg-slate-50 p-3 text-xs">
            <p className="font-bold text-slate-900">
              {salida.tipo === 'Préstamo' ? salida.persona_nombre : 'Uso propio'}
              {salida.evento ? ` · ${salida.evento}` : ''}
            </p>
            <p className="mt-0.5 text-slate-500">
              Pendientes por volver: <strong className="text-slate-900">{totalPendienteAntes} unid.</strong>
            </p>
          </div>

          {/* Botones de 1 toque */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={setAllOk}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 py-2 text-xs font-bold text-emerald-700 active:scale-95"
            >
              <CheckCheck className="h-4 w-4" />
              Todo volvió OK
            </button>
            <button
              type="button"
              onClick={setAllLavanderia}
              className="flex-1 rounded-xl bg-sky-50 border border-sky-200 py-2 text-xs font-bold text-sky-700 active:scale-95"
            >
              🧺 Todo a lavandería
            </button>
          </div>

          <div className="space-y-3">
            {drafts.map((d) => {
              const subtotal = d.addOk + d.addLavanderia + d.addPerdido;
              const restante = d.pendiente - subtotal;
              return (
                <div
                  key={d.articulo_id}
                  className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">{d.articulo_nombre}</p>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      Faltan {d.pendiente}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-emerald-700">
                        OK (Listo)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={d.pendiente}
                        value={d.addOk}
                        onChange={(e) => updateDraftField(d.articulo_id, 'addOk', e.target.value)}
                        className="w-full rounded-xl border border-emerald-200 bg-emerald-50/40 px-2 py-2 text-center text-sm font-bold text-emerald-900 outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-sky-700">
                        Lavandería
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={d.pendiente}
                        value={d.addLavanderia}
                        onChange={(e) =>
                          updateDraftField(d.articulo_id, 'addLavanderia', e.target.value)
                        }
                        className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-2 py-2 text-center text-sm font-bold text-sky-900 outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-rose-700">
                        Perd./Dañ.
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={d.pendiente}
                        value={d.addPerdido}
                        onChange={(e) =>
                          updateDraftField(d.articulo_id, 'addPerdido', e.target.value)
                        }
                        className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-2 py-2 text-center text-sm font-bold text-rose-900 outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>

                  {restante > 0 && (
                    <p className="text-[11px] font-medium text-amber-700">
                      Quedarán {restante} unid. aún pendientes por devolver.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Fecha devolución
              </label>
              <input
                type="date"
                required
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Observación (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej. 2 con mancha vino"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs text-white flex items-center justify-between">
            <span>Recibiendo ahora: <strong>{totalReturningNow} unid.</strong></span>
            <span className={quedaranPendientes === 0 ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
              {quedaranPendientes === 0 ? 'Queda cerrado' : `Faltarán ${quedaranPendientes}`}
            </span>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || totalReturningNow <= 0}
              className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? 'Registrando...' : 'Confirmar devolución'}
            </button>
          </div>
        </form>
      )}
    </ModalSheet>
  );
}
