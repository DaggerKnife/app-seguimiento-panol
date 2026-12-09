import { useEffect, useState } from 'react';
import { saveArticulo } from '../db/database';
import { CATEGORIAS_RETORNABLES, type Articulo } from '../types/models';
import { suggestNextCode } from '../utils/inventory';
import { ModalSheet } from './ModalSheet';

interface ArticuloModalProps {
  open: boolean;
  editing: Articulo | null;
  existingCodes: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function prefixForCategory(cat: string): string {
  const lower = cat.toLowerCase();
  if (lower.includes('mantel')) return 'MNT';
  if (lower.includes('decor')) return 'DEC';
  if (lower.includes('menaje') || lower.includes('cristal')) return 'MNJ';
  if (lower.includes('mobil')) return 'MOB';
  if (lower.includes('ilumin')) return 'ILU';
  return 'ART';
}

export function ArticuloModal({
  open,
  editing,
  existingCodes,
  onClose,
  onSaved,
}: ArticuloModalProps) {
  const [codigo, setCodigo] = useState('');
  const [tagId, setTagId] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState(CATEGORIAS_RETORNABLES[0]);
  const [colorMedida, setColorMedida] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [stockTotal, setStockTotal] = useState('1');
  const [enLavanderia, setEnLavanderia] = useState('0');
  const [danadosBaja, setDanadosBaja] = useState('0');
  const [costoReposicion, setCostoReposicion] = useState('0');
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
      setColorMedida(editing.color_medida);
      setUbicacion(editing.ubicacion);
      setStockTotal(String(editing.stock_total));
      setEnLavanderia(String(editing.en_lavanderia));
      setDanadosBaja(String(editing.danados_baja));
      setCostoReposicion(String(editing.costo_reposicion));
      setNotas(editing.notas);
      setActivo(editing.activo);
    } else {
      const defaultCat = CATEGORIAS_RETORNABLES[0];
      setCodigo(suggestNextCode(prefixForCategory(defaultCat), existingCodes));
      setTagId('');
      setNombre('');
      setCategoria(defaultCat);
      setColorMedida('');
      setUbicacion('');
      setStockTotal('1');
      setEnLavanderia('0');
      setDanadosBaja('0');
      setCostoReposicion('0');
      setNotas('');
      setActivo(true);
    }
  }, [open, editing, existingCodes]);

  const handleCategoryChange = (nextCat: string) => {
    setCategoria(nextCat);
    if (!editing) {
      setCodigo(suggestNextCode(prefixForCategory(nextCat), existingCodes));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      await saveArticulo({
        id: editing?.id,
        codigo: codigo || suggestNextCode(prefixForCategory(categoria), existingCodes),
        tag_id: tagId,
        nombre,
        categoria,
        color_medida: colorMedida,
        ubicacion,
        stock_total: Number(stockTotal) || 0,
        en_lavanderia: Number(enLavanderia) || 0,
        danados_baja: Number(danadosBaja) || 0,
        costo_reposicion: Number(costoReposicion) || 0,
        notas,
        activo,
      });
      onSaved(editing ? 'Artículo actualizado.' : 'Artículo agregado al pañol.');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      title={editing ? 'Editar artículo retornable' : 'Nuevo artículo retornable'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Nombre del artículo *
          </label>
          <input
            type="text"
            required
            placeholder="Ej. Mantel blanco rectangular 3m"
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
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            >
              {CATEGORIAS_RETORNABLES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Código (QR futuro)
            </label>
            <input
              type="text"
              placeholder="Ej. MNT-001"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm uppercase outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Color / Medida
            </label>
            <input
              type="text"
              placeholder="Ej. Blanco · 3 x 1.5m"
              value={colorMedida}
              onChange={(e) => setColorMedida(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ubicación en bodega
            </label>
            <input
              type="text"
              placeholder="Ej. Caja 1 - Estante A"
              value={ubicacion}
              onChange={(e) => setUbicacion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Cantidad total *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={stockTotal}
              onChange={(e) => setStockTotal(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              En lavandería
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={enLavanderia}
              onChange={(e) => setEnLavanderia(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Valor unit. ($)
            </label>
            <input
              type="number"
              min="0"
              step="100"
              value={costoReposicion}
              onChange={(e) => setCostoReposicion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              ID Etiqueta NFC / QR (opcional)
            </label>
            <input
              type="text"
              placeholder="Para uso futuro"
              value={tagId}
              onChange={(e) => setTagId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          {editing && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bajas acumuladas
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={danadosBaja}
                onChange={(e) => setDanadosBaja(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Notas / Cuidados</label>
          <textarea
            rows={2}
            placeholder="Ej. Lavar en ciclo suave, guardar doblado..."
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
            Artículo activo en el catálogo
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
            {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Agregar artículo'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
