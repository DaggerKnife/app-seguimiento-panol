import { Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { savePersona, saveSalida } from '../db/database';
import type { Articulo, Persona, Salida, SalidaItem, TipoSalida } from '../types/models';
import { addDaysISO, todayISO } from '../utils/format';
import type { ArticuloBalance } from '../utils/inventory';
import { ModalSheet } from './ModalSheet';

interface SalidaModalProps {
  open: boolean;
  editing: Salida | null;
  preselectedArticuloId?: string | null;
  preselectedPersonaId?: string | null;
  articulos: Articulo[];
  articuloBalanceMap: Map<string, ArticuloBalance>;
  personas: Persona[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function SalidaModal({
  open,
  editing,
  preselectedArticuloId,
  preselectedPersonaId,
  articulos,
  articuloBalanceMap,
  personas,
  onClose,
  onSaved,
}: SalidaModalProps) {
  const [tipo, setTipo] = useState<TipoSalida>('Préstamo');
  const [fechaSalida, setFechaSalida] = useState(todayISO());
  const [fechaCompromiso, setFechaCompromiso] = useState(addDaysISO(todayISO(), 3));
  const [personaId, setPersonaId] = useState('');
  const [personaNombre, setPersonaNombre] = useState('');
  const [evento, setEvento] = useState('');
  const [notas, setNotas] = useState('');
  const [items, setItems] = useState<SalidaItem[]>([]);
  const [selectedArtId, setSelectedArtId] = useState('');
  const [addQty, setAddQty] = useState('1');
  const [saving, setSaving] = useState(false);

  const activeArticulos = articulos.filter((a) => a.activo);
  const activePersonas = personas.filter((p) => p.activo);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTipo(editing.tipo);
      setFechaSalida(editing.fecha_salida || todayISO());
      setFechaCompromiso(editing.fecha_compromiso || '');
      setPersonaId(editing.persona_id || '');
      setPersonaNombre(editing.persona_nombre || '');
      setEvento(editing.evento || '');
      setNotas(editing.notas || '');
      setItems(editing.items.map((it) => ({ ...it })));
      setSelectedArtId(activeArticulos[0]?.id || '');
      setAddQty('1');
    } else {
      const hoy = todayISO();
      setTipo('Préstamo');
      setFechaSalida(hoy);
      setFechaCompromiso(addDaysISO(hoy, 3));
      const pMatch = preselectedPersonaId
        ? personas.find((p) => p.id === preselectedPersonaId)
        : null;
      setPersonaId(pMatch?.id || '');
      setPersonaNombre(pMatch?.nombre || '');
      setEvento('');
      setNotas('');

      if (preselectedArticuloId) {
        const art = articulos.find((a) => a.id === preselectedArticuloId);
        if (art) {
          setItems([
            {
              articulo_id: art.id,
              articulo_codigo: art.codigo,
              articulo_nombre: art.nombre,
              cantidad_salida: 1,
              devuelto_ok: 0,
              devuelto_lavanderia: 0,
              perdido_danado: 0,
            },
          ]);
        } else {
          setItems([]);
        }
      } else {
        setItems([]);
      }
      setSelectedArtId(activeArticulos[0]?.id || '');
      setAddQty('1');
    }
  }, [open, editing, preselectedArticuloId, preselectedPersonaId]);

  const handleSelectPersona = (nextId: string) => {
    setPersonaId(nextId);
    if (!nextId) {
      setPersonaNombre('');
      return;
    }
    const found = personas.find((p) => p.id === nextId);
    if (found) setPersonaNombre(found.nombre);
  };

  const handleAddItem = () => {
    const art = articulos.find((a) => a.id === selectedArtId);
    if (!art) return;
    const qty = Math.max(1, Math.round(Number(addQty) || 1));

    setItems((prev) => {
      const idx = prev.findIndex((x) => x.articulo_id === art.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], cantidad_salida: next[idx].cantidad_salida + qty };
        return next;
      }
      return [
        ...prev,
        {
          articulo_id: art.id,
          articulo_codigo: art.codigo,
          articulo_nombre: art.nombre,
          cantidad_salida: qty,
          devuelto_ok: 0,
          devuelto_lavanderia: 0,
          perdido_danado: 0,
        },
      ];
    });
    setAddQty('1');
  };

  const adjustItemQty = (articuloId: string, delta: number) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.articulo_id !== articuloId) return it;
        const minAllowed = Math.max(
          1,
          it.devuelto_ok + it.devuelto_lavanderia + it.perdido_danado
        );
        return { ...it, cantidad_salida: Math.max(minAllowed, it.cantidad_salida + delta) };
      })
    );
  };

  const removeItem = (articuloId: string) => {
    setItems((prev) => prev.filter((it) => it.articulo_id !== articuloId));
  };

  const totalUnidades = items.reduce((acc, it) => acc + it.cantidad_salida, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (tipo === 'Préstamo' && !personaNombre.trim()) return;

    setSaving(true);
    try {
      let finalPersonaId = personaId;
      let finalPersonaNombre = personaNombre.trim();

      if (tipo === 'Uso propio') {
        finalPersonaId = '';
        finalPersonaNombre = 'Uso propio';
      } else if (!finalPersonaId && finalPersonaNombre) {
        // Buscar por nombre exacto o crear persona nueva automáticamente
        const match = personas.find(
          (p) => p.nombre.toLowerCase() === finalPersonaNombre.toLowerCase()
        );
        if (match) {
          finalPersonaId = match.id;
          finalPersonaNombre = match.nombre;
        } else {
          const created = await savePersona({
            nombre: finalPersonaNombre,
            relacion: 'Familiar',
            telefono: '',
            notas: '',
            activo: true,
          });
          finalPersonaId = created.id;
        }
      }

      await saveSalida({
        id: editing?.id,
        tipo,
        fecha_salida: fechaSalida,
        fecha_compromiso: fechaCompromiso,
        fecha_devolucion: editing?.fecha_devolucion,
        persona_id: finalPersonaId,
        persona_nombre: finalPersonaNombre,
        evento,
        notas,
        items,
      });

      onSaved(
        editing
          ? 'Salida actualizada.'
          : tipo === 'Préstamo'
            ? `Préstamo registrado (${totalUnidades} unid. por volver).`
            : `Uso propio registrado (${totalUnidades} unid. por volver).`
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      title={editing ? 'Editar préstamo / uso' : 'Registrar préstamo o uso'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Tipo: Préstamo vs Uso propio */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          {(['Préstamo', 'Uso propio'] as TipoSalida[]).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setTipo(opt)}
              className={`rounded-lg py-2 text-xs font-bold transition-all ${
                tipo === opt
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt === 'Préstamo' ? '🤝 Préstamo a persona' : '🎉 Uso propio / Evento'}
            </button>
          ))}
        </div>

        {/* Persona (si es Préstamo) */}
        {tipo === 'Préstamo' && (
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">¿A quién se presta? *</label>
            {activePersonas.length > 0 && (
              <select
                value={personaId}
                onChange={(e) => handleSelectPersona(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
              >
                <option value="">— Seleccionar o escribir nueva persona —</option>
                {activePersonas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({p.relacion})
                  </option>
                ))}
              </select>
            )}
            {!personaId && (
              <input
                type="text"
                required={tipo === 'Préstamo'}
                placeholder="Nombre de la persona (se guardará en Personas)"
                value={personaNombre}
                onChange={(e) => setPersonaNombre(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
              />
            )}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Evento / Motivo {tipo === 'Uso propio' ? '*' : '(opcional)'}
          </label>
          <input
            type="text"
            required={tipo === 'Uso propio'}
            placeholder="Ej. Cumpleaños Sofía, Matrimonio, Cena Navidad..."
            value={evento}
            onChange={(e) => setEvento(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
          />
        </div>

        {/* Fechas */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Fecha salida</label>
            <input
              type="date"
              required
              value={fechaSalida}
              onChange={(e) => setFechaSalida(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Fecha vuelta estimada
            </label>
            <input
              type="date"
              value={fechaCompromiso}
              onChange={(e) => setFechaCompromiso(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Mañana', days: 1 },
            { label: '+3 días', days: 3 },
            { label: '+7 días', days: 7 },
            { label: '+15 días', days: 15 },
          ].map((preset) => (
            <button
              key={preset.days}
              type="button"
              onClick={() => setFechaCompromiso(addDaysISO(fechaSalida || todayISO(), preset.days))}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-teal-50 hover:text-teal-700"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Selector / Carrito de artículos */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Artículos que salen *</span>
            <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-800">
              {totalUnidades} unid.
            </span>
          </div>

          {activeArticulos.length === 0 ? (
            <p className="text-xs text-amber-700">
              Aún no tienes artículos retornables cargados. Agrégalos primero en la pestaña Inventario.
            </p>
          ) : (
            <div className="flex gap-2">
              <select
                value={selectedArtId}
                onChange={(e) => setSelectedArtId(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-500"
              >
                {activeArticulos.map((a) => {
                  const bal = articuloBalanceMap.get(a.id);
                  const disp = bal ? bal.disponibles : a.stock_total;
                  return (
                    <option key={a.id} value={a.id}>
                      {a.nombre} (Disp: {disp}/{a.stock_total})
                    </option>
                  );
                })}
              </select>
              <input
                type="number"
                min="1"
                step="1"
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                className="w-16 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-xs font-bold outline-none focus:border-teal-500"
              />
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center justify-center rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white active:scale-95"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}

          {items.length > 0 && (
            <div className="space-y-2">
              {items.map((it) => {
                const bal = articuloBalanceMap.get(it.articulo_id);
                const prevInEditing =
                  editing?.items.find((x) => x.articulo_id === it.articulo_id)?.cantidad_salida || 0;
                const disp = (bal ? bal.disponibles : 0) + prevInEditing;
                const exceeds = it.cantidad_salida > disp;
                return (
                  <div
                    key={it.articulo_id}
                    className={`flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 ${
                      exceeds ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {it.articulo_nombre}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {it.articulo_codigo ? `${it.articulo_codigo} · ` : ''}
                        Disp: {disp}
                        {exceeds && (
                          <span className="ml-1 font-semibold text-amber-700">
                            (supera disponible)
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustItemQty(it.articulo_id, -1)}
                        className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-bold text-slate-900">
                        {it.cantidad_salida}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustItemQty(it.articulo_id, 1)}
                        className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      {it.devuelto_ok + it.devuelto_lavanderia + it.perdido_danado === 0 && (
                        <button
                          type="button"
                          onClick={() => removeItem(it.articulo_id)}
                          className="ml-1 rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Notas</label>
          <textarea
            rows={2}
            placeholder="Ej. Entregado en 2 cajas grises..."
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || items.length === 0}
            className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Confirmar salida'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
