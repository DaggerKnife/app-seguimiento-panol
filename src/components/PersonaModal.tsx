import { useEffect, useState } from 'react';
import { savePersona } from '../db/database';
import { RELACIONES_PERSONA, type Persona } from '../types/models';
import { ModalSheet } from './ModalSheet';

interface PersonaModalProps {
  open: boolean;
  editing: Persona | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function PersonaModal({ open, editing, onClose, onSaved }: PersonaModalProps) {
  const [nombre, setNombre] = useState('');
  const [relacion, setRelacion] = useState(RELACIONES_PERSONA[0]);
  const [telefono, setTelefono] = useState('');
  const [notas, setNotas] = useState('');
  const [activo, setActivo] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setNombre(editing.nombre);
      setRelacion(editing.relacion || RELACIONES_PERSONA[0]);
      setTelefono(editing.telefono);
      setNotas(editing.notas);
      setActivo(editing.activo);
    } else {
      setNombre('');
      setRelacion(RELACIONES_PERSONA[0]);
      setTelefono('');
      setNotas('');
      setActivo(true);
    }
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      await savePersona({
        id: editing?.id,
        nombre,
        relacion,
        telefono,
        notas,
        activo,
      });
      onSaved(editing ? 'Persona actualizada.' : 'Persona agregada.');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      title={editing ? 'Editar persona' : 'Nueva persona'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Nombre *</label>
          <input
            type="text"
            required
            placeholder="Ej. Camila Rojas"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Relación</label>
            <select
              value={relacion}
              onChange={(e) => setRelacion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            >
              {RELACIONES_PERSONA.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              WhatsApp / Teléfono
            </label>
            <input
              type="tel"
              placeholder="+56 9 1234 5678"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Notas</label>
          <textarea
            rows={2}
            placeholder="Dirección, referencia, tipo de eventos..."
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Agregar persona'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
