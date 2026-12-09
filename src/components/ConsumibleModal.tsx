import { useEffect, useState } from 'react';
import { saveConsumible } from '../db/database';
import {
  CATEGORIAS_CONSUMIBLES,
  UNIDADES_CONSUMIBLE,
  type Consumible,
  type UnidadMedida,
} from '../types/models';
import { suggestNextCode } from '../utils/inventory';
import { ModalSheet } from './ModalSheet';

interface ConsumibleModalProps {
  open: boolean;
  editing: Consumible | null;
  existingCodes: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function ConsumibleModal({
  open,
  editing,
  existingCodes,
  onClose,
  onSaved,
}: ConsumibleModalProps) {
  const [codigo, setCodigo] = useState('');
  const [tagId, setTagId] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState(CATEGORIAS_CONSUMIBLES[0]);
  const [unidad, setUnidad] = useState<UnidadMedida>('unid');
  const [ubicacion, setUbicacion] = useState('');
  const [stockInicial, setStockInicial] = useState('0');
  const [stockMinimo, setStockMinimo] = useState('1');
  const [costoReferencia, setCostoReferencia] = useState('0');
  const [notas, setNotas] = useState('');
  const [activo, setActivo] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setCodigo(editing.codigo);
      setTagId(editing.tag_id);
      setNombre(editing.nombre);
      setCategoria(editing.categoria);
      setUnidad(editing.unidad);
      setUbicacion(editing.ubicacion);
      setStockInicial(String(editing.stock_inicial));
      setStockMinimo(String(editing.stock_minimo));
      setCostoReferencia(String(editing.costo_referencia));
      setNotas(editing.notas);
      setActivo(editing.activo);
    } else {
      setCodigo(suggestNextCode('LMP', existingCodes));
      setTagId('');
      setNombre('');
      setCategoria(CATEGORIAS_CONSUMIBLES[0]);
      setUnidad('unid');
      setUbicacion('');
      setStockInicial('0');
      setStockMinimo('1');
      setCostoReferencia('0');
      setNotas('');
      setActivo(true);
    }
  }, [open, editing, existingCodes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      await saveConsumible({
        id: editing?.id,
        codigo: codigo || suggestNextCode('LMP', existingCodes),
        tag_id: tagId,
        nombre,
        categoria,
        unidad,
        ubicacion,
        stock_inicial: Number(stockInicial) || 0,
        stock_minimo: Number(stockMinimo) || 0,
        costo_referencia: Number(costoReferencia) || 0,
        notas,
        activo,
      });
      onSaved(editing ? 'Consumible actualizado.' : 'Consumible agregado.');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      title={editing ? 'Editar producto consumible' : 'Nuevo consumible / limpieza'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Nombre del producto *
          </label>
          <input
            type="text"
            required
            placeholder="Ej. Detergente líquido, Quitamanchas, Servilletas..."
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Categoría</label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            >
              {CATEGORIAS_CONSUMIBLES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Unidad</label>
            <select
              value={unidad}
              onChange={(e) => setUnidad(e.target.value as UnidadMedida)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            >
              {UNIDADES_CONSUMIBLE.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Stock inicial
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={stockInicial}
              onChange={(e) => setStockInicial(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Stock mínimo
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={stockMinimo}
              onChange={(e) => setStockMinimo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Costo ref. ($)
            </label>
            <input
              type="number"
              min="0"
              step="100"
              value={costoReferencia}
              onChange={(e) => setCostoReferencia(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Código</label>
            <input
              type="text"
              placeholder="Ej. LMP-001"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Ubicación</label>
            <input
              type="text"
              placeholder="Ej. Bodega Limpieza"
              value={ubicacion}
              onChange={(e) => setUbicacion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            ID Etiqueta NFC / QR (opcional)
          </label>
          <input
            type="text"
            placeholder="Para escaneo futuro"
            value={tagId}
            onChange={(e) => setTagId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Notas</label>
          <textarea
            rows={2}
            placeholder="Marca preferida, dosificación, etc."
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
          />
        </div>

        {editing && (
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Producto activo
          </label>
        )}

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
            {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Agregar consumible'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
