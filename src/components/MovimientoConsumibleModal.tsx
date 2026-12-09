import { useEffect, useState } from 'react';
import { saveMovimientoConsumible } from '../db/database';
import type {
  Consumible,
  MovimientoConsumible,
  Persona,
  TipoMovimientoConsumible,
} from '../types/models';
import { formatCurrency, todayISO } from '../utils/format';
import { formatQuantityWithUnit, type ConsumibleBalance } from '../utils/inventory';
import { ModalSheet } from './ModalSheet';

interface MovimientoConsumibleModalProps {
  open: boolean;
  editing: MovimientoConsumible | null;
  defaultTipo: TipoMovimientoConsumible;
  preselectedConsumibleId?: string | null;
  consumibles: Consumible[];
  consumibleBalanceMap: Map<string, ConsumibleBalance>;
  personas: Persona[];
  currencyCode: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function MovimientoConsumibleModal({
  open,
  editing,
  defaultTipo,
  preselectedConsumibleId,
  consumibles,
  consumibleBalanceMap,
  personas,
  currencyCode,
  onClose,
  onSaved,
}: MovimientoConsumibleModalProps) {
  const [tipo, setTipo] = useState<TipoMovimientoConsumible>(defaultTipo);
  const [fecha, setFecha] = useState(todayISO());
  const [consumibleId, setConsumibleId] = useState('');
  const [cantidadEmpaques, setCantidadEmpaques] = useState('1');
  const [contenidoEmpaque, setContenidoEmpaque] = useState('1');
  const [costoUnitario, setCostoUnitario] = useState('0');
  const [proveedor, setProveedor] = useState('');
  const [personaId, setPersonaId] = useState('');
  const [evento, setEvento] = useState('');
  const [notas, setNotas] = useState('');
  const [saving, setSaving] = useState(false);

  const activeConsumibles = consumibles.filter((c) => c.activo);
  const activePersonas = personas.filter((p) => p.activo);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTipo(editing.tipo);
      setFecha(editing.fecha || todayISO());
      setConsumibleId(editing.consumible_id);
      setCantidadEmpaques(String(editing.cantidad_empaques));
      setContenidoEmpaque(String(editing.contenido_por_empaque));
      setCostoUnitario(String(editing.costo_unitario));
      setProveedor(editing.proveedor);
      setPersonaId(editing.persona_id);
      setEvento(editing.evento);
      setNotas(editing.notas);
    } else {
      const initialId = preselectedConsumibleId || activeConsumibles[0]?.id || '';
      const initialCons = consumibles.find((c) => c.id === initialId);
      setTipo(defaultTipo);
      setFecha(todayISO());
      setConsumibleId(initialId);
      setCantidadEmpaques('1');
      setContenidoEmpaque('1');
      setCostoUnitario(String(initialCons?.costo_referencia || 0));
      setProveedor('');
      setPersonaId('');
      setEvento('');
      setNotas('');
    }
  }, [open, editing, defaultTipo, preselectedConsumibleId]);

  const selectedConsumible = consumibles.find((c) => c.id === consumibleId);
  const selectedBalance = selectedConsumible
    ? consumibleBalanceMap.get(selectedConsumible.id)
    : undefined;

  const cantNum = Math.max(0, Number(cantidadEmpaques) || 0);
  const contNum = Math.max(0, Number(contenidoEmpaque) || 0);
  const totalStockDelta = Math.round(cantNum * contNum * 1000) / 1000;
  const totalDinero = tipo === 'Ingreso' ? cantNum * (Number(costoUnitario) || 0) : 0;

  const handleConsumibleChange = (nextId: string) => {
    setConsumibleId(nextId);
    const found = consumibles.find((c) => c.id === nextId);
    if (found && tipo === 'Ingreso' && !editing) {
      setCostoUnitario(String(found.costo_referencia || 0));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConsumible || totalStockDelta <= 0) return;
    setSaving(true);
    try {
      const pMatch = personas.find((p) => p.id === personaId);
      await saveMovimientoConsumible({
        id: editing?.id,
        fecha,
        tipo,
        consumible_id: selectedConsumible.id,
        consumible_nombre: selectedConsumible.nombre,
        categoria: selectedConsumible.categoria,
        cantidad_empaques: cantNum,
        contenido_por_empaque: tipo === 'Ingreso' ? contNum : 1,
        unidad_stock: selectedConsumible.unidad,
        cantidad_stock: tipo === 'Ingreso' ? totalStockDelta : cantNum,
        costo_unitario: tipo === 'Ingreso' ? Number(costoUnitario) || 0 : 0,
        total: totalDinero,
        persona_id: tipo === 'Uso' ? personaId : '',
        persona_nombre: tipo === 'Uso' ? pMatch?.nombre || 'Uso propio' : '',
        evento: tipo === 'Uso' ? evento : '',
        proveedor: tipo === 'Ingreso' ? proveedor : '',
        notas,
      });

      onSaved(
        tipo === 'Ingreso'
          ? `Stock sumado (+${formatQuantityWithUnit(totalStockDelta, selectedConsumible.unidad)}).`
          : `Uso registrado (-${formatQuantityWithUnit(cantNum, selectedConsumible.unidad)}).`
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      title={
        editing
          ? 'Editar movimiento consumible'
          : tipo === 'Ingreso'
            ? 'Comprar / Ingresar stock'
            : 'Registrar uso / entrega'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          {(['Uso', 'Ingreso'] as TipoMovimientoConsumible[]).map((opt) => (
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
              {opt === 'Uso' ? '🧴 Uso / Salida (-)' : '🛒 Compra / Ingreso (+)'}
            </button>
          ))}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Producto *</label>
          <select
            required
            value={consumibleId}
            onChange={(e) => handleConsumibleChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
          >
            {activeConsumibles.length === 0 && <option value="">Sin consumibles creados</option>}
            {activeConsumibles.map((c) => {
              const bal = consumibleBalanceMap.get(c.id);
              const stockTxt = bal ? formatQuantityWithUnit(bal.stockActual, c.unidad) : '0';
              return (
                <option key={c.id} value={c.id}>
                  {c.nombre} (Stock: {stockTxt})
                </option>
              );
            })}
          </select>
          {selectedBalance && (
            <p className="mt-1 text-[11px] text-slate-500">
              Disponible actual:{' '}
              <strong className="text-slate-800">
                {formatQuantityWithUnit(selectedBalance.stockActual, selectedBalance.consumible.unidad)}
              </strong>
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Fecha</label>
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
              {tipo === 'Ingreso'
                ? 'Cant. envases / packs *'
                : `Cantidad usada (${selectedConsumible?.unidad || 'unid'}) *`}
            </label>
            <input
              type="number"
              min="0.01"
              step="any"
              required
              value={cantidadEmpaques}
              onChange={(e) => setCantidadEmpaques(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-teal-500"
            />
          </div>
        </div>

        {tipo === 'Ingreso' ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Contenido por envase ({selectedConsumible?.unidad || 'unid'})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={contenidoEmpaque}
                  onChange={(e) => setContenidoEmpaque(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Costo por envase ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={costoUnitario}
                  onChange={(e) => setCostoUnitario(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Proveedor / Comercio (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej. Supermercado, Distribuidora..."
                value={proveedor}
                onChange={(e) => setProveedor(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>

            {selectedConsumible && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs flex items-center justify-between text-emerald-900">
                <span>
                  Ingresará:{' '}
                  <strong>
                    +{formatQuantityWithUnit(totalStockDelta, selectedConsumible.unidad)}
                  </strong>
                </span>
                <span>
                  Total: <strong>{formatCurrency(totalDinero, currencyCode)}</strong>
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ¿Quién usó / retiró?
              </label>
              <select
                value={personaId}
                onChange={(e) => setPersonaId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="">Uso propio</option>
                {activePersonas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Evento / Motivo
              </label>
              <input
                type="text"
                placeholder="Ej. Lavado manteles"
                value={evento}
                onChange={(e) => setEvento(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Notas</label>
          <input
            type="text"
            placeholder="Detalle opcional..."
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
            disabled={saving || !selectedConsumible}
            className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-50"
          >
            {saving
              ? 'Guardando...'
              : tipo === 'Ingreso'
                ? 'Sumar al stock'
                : 'Descontar stock'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
