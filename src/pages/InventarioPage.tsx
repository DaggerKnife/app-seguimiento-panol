import {
  ArchiveRestore,
  ArrowLeftRight,
  Droplets,
  PackageMinus,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  SprayCan,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  liberarLavanderia,
  softDeleteArticulo,
  softDeleteConsumible,
  softDeleteMovimientoConsumible,
} from '../db/database';
import type { Articulo, Consumible, MovimientoConsumible } from '../types/models';
import { formatCurrency, formatDateShort } from '../utils/format';
import {
  formatQuantityWithUnit,
  type ArticuloBalance,
  type ConsumibleBalance,
} from '../utils/inventory';

type InventorySubTab = 'retornables' | 'consumibles';

interface InventarioPageProps {
  articuloBalances: ArticuloBalance[];
  consumibleBalances: ConsumibleBalance[];
  movimientos: MovimientoConsumible[];
  currencyCode: string;
  isAdmin: boolean;
  onNewArticulo: () => void;
  onEditArticulo: (a: Articulo) => void;
  onPrestarArticulo: (articuloId: string) => void;
  onNewConsumible: () => void;
  onEditConsumible: (c: Consumible) => void;
  onNewUsoConsumible: (consumibleId?: string) => void;
  onNewIngresoConsumible: (consumibleId?: string) => void;
  onEditMovimiento: (m: MovimientoConsumible) => void;
  onChanged: (msg: string) => void;
}

export function InventarioPage({
  articuloBalances,
  consumibleBalances,
  movimientos,
  currencyCode,
  isAdmin,
  onNewArticulo,
  onEditArticulo,
  onPrestarArticulo,
  onNewConsumible,
  onEditConsumible,
  onNewUsoConsumible,
  onNewIngresoConsumible,
  onEditMovimiento,
  onChanged,
}: InventarioPageProps) {
  const [subTab, setSubTab] = useState<InventorySubTab>('retornables');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Todas');
  const [onlyLavanderia, setOnlyLavanderia] = useState(false);

  const q = search.trim().toLowerCase();

  const retCategories = [
    'Todas',
    ...Array.from(new Set(articuloBalances.map((b) => b.articulo.categoria))),
  ];

  const filteredArticulos = articuloBalances.filter((b) => {
    if (catFilter !== 'Todas' && b.articulo.categoria !== catFilter) return false;
    if (onlyLavanderia && b.enLavanderia <= 0) return false;
    if (q) {
      const hit =
        b.articulo.nombre.toLowerCase().includes(q) ||
        b.articulo.codigo.toLowerCase().includes(q) ||
        b.articulo.color_medida.toLowerCase().includes(q) ||
        b.articulo.ubicacion.toLowerCase().includes(q) ||
        b.articulo.tag_id.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const filteredConsumibles = consumibleBalances.filter((b) => {
    if (q) {
      const hit =
        b.consumible.nombre.toLowerCase().includes(q) ||
        b.consumible.codigo.toLowerCase().includes(q) ||
        b.consumible.categoria.toLowerCase().includes(q) ||
        b.consumible.ubicacion.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const handleLiberar = async (bal: ArticuloBalance) => {
    const raw = window.prompt(
      `¿Cuántas unidades de "${bal.articulo.nombre}" ya están limpias y listas? (En lavandería: ${bal.enLavanderia})`,
      String(bal.enLavanderia)
    );
    if (raw === null) return;
    const qty = Math.min(bal.enLavanderia, Math.max(0, Math.round(Number(raw) || 0)));
    if (qty <= 0) return;
    await liberarLavanderia(bal.articulo.id, qty);
    onChanged(`${qty} unid. de ${bal.articulo.nombre} pasaron a disponibles.`);
  };

  const handleDeleteArticulo = async (a: Articulo) => {
    if (!window.confirm(`¿Eliminar "${a.nombre}" del pañol?`)) return;
    await softDeleteArticulo(a.id);
    onChanged('Artículo eliminado.');
  };

  const handleDeleteConsumible = async (c: Consumible) => {
    if (!window.confirm(`¿Eliminar "${c.nombre}" del catálogo de consumibles?`)) return;
    await softDeleteConsumible(c.id);
    onChanged('Consumible eliminado.');
  };

  const handleDeleteMovimiento = async (m: MovimientoConsumible) => {
    if (!window.confirm(`¿Eliminar este movimiento de ${m.consumible_nombre}?`)) return;
    await softDeleteMovimientoConsumible(m.id);
    onChanged('Movimiento eliminado.');
  };

  return (
    <div className="space-y-3.5">
      {/* Selector Retornables vs Consumibles */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => {
            setSubTab('retornables');
            setCatFilter('Todas');
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
            subTab === 'retornables' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          <ArchiveRestore className="h-3.5 w-3.5 shrink-0" />
          <span>Retornables ({articuloBalances.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('consumibles')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
            subTab === 'consumibles' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
          }`}
        >
          <SprayCan className="h-3.5 w-3.5 shrink-0" />
          <span>Limpieza / Consum. ({consumibleBalances.length})</span>
        </button>
      </div>

      {/* Buscador + Botón Nuevo */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={
              subTab === 'retornables'
                ? 'Buscar mantel, código, caja...'
                : 'Buscar detergente, servilletas...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
          />
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={subTab === 'retornables' ? onNewArticulo : onNewConsumible}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm active:scale-95"
          >
            <Plus className="h-4 w-4" />
            Nuevo
          </button>
        )}
      </div>

      {subTab === 'retornables' ? (
        <>
          {/* Filtros categoría + lavandería */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {retCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  catFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOnlyLavanderia((v) => !v)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                onlyLavanderia
                  ? 'bg-sky-600 text-white'
                  : 'border border-sky-200 bg-sky-50 text-sky-700'
              }`}
            >
              <Droplets className="h-3.5 w-3.5" />
              Solo lavandería
            </button>
          </div>

          {filteredArticulos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              No hay artículos retornables cargados. Toca <strong>+ Nuevo</strong> o carga datos de ejemplo en Ajustes.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredArticulos.map((bal) => {
                const a = bal.articulo;
                return (
                  <div
                    key={a.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {a.codigo && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                              {a.codigo}
                            </span>
                          )}
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700">
                            {a.categoria}
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900">{a.nombre}</h3>
                        {(a.color_medida || a.ubicacion) && (
                          <p className="text-[11px] text-slate-500">
                            {[a.color_medida, a.ubicacion].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditArticulo(a)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="Editar"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteArticulo(a)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Eliminar"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Grilla de balance */}
                    <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-slate-50 p-2 text-center">
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-slate-400">Total</p>
                        <p className="text-sm font-extrabold text-slate-900">{bal.stockTotal}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-emerald-600">
                          Disp.
                        </p>
                        <p className="text-sm font-extrabold text-emerald-700">
                          {bal.disponibles}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-amber-600">
                          Afuera
                        </p>
                        <p className="text-sm font-extrabold text-amber-700">{bal.afueraTotal}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-sky-600">Lavand.</p>
                        <p className="text-sm font-extrabold text-sky-700">{bal.enLavanderia}</p>
                      </div>
                    </div>

                    {/* Acciones rápidas del artículo */}
                    <div className="flex items-center justify-end gap-2">
                      {bal.enLavanderia > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleLiberar(bal)}
                          className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-700 active:scale-95"
                        >
                          <Droplets className="h-3.5 w-3.5" />
                          Liberar lavandería
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onPrestarArticulo(a.id)}
                        disabled={bal.disponibles <= 0}
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-[11px] font-bold text-white active:scale-95 disabled:opacity-40"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        Prestar / Usar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {/* Maestro de consumibles */}
          {filteredConsumibles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              No hay consumibles de limpieza cargados aún.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredConsumibles.map((bal) => {
                const c = bal.consumible;
                return (
                  <div
                    key={c.id}
                    className={`rounded-2xl border bg-white p-3.5 shadow-xs space-y-2.5 ${
                      bal.estado === 'critico'
                        ? 'border-rose-200 bg-rose-50/30'
                        : bal.estado === 'bajo'
                          ? 'border-amber-200 bg-amber-50/30'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {c.codigo && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                              {c.codigo}
                            </span>
                          )}
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {c.categoria}
                          </span>
                          {bal.estado !== 'ok' && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                bal.estado === 'critico'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {bal.estado === 'critico' ? 'Agotado' : 'Stock bajo'}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900">{c.nombre}</h3>
                        <p className="text-[11px] text-slate-500">
                          Actual:{' '}
                          <strong className="text-slate-900">
                            {formatQuantityWithUnit(bal.stockActual, c.unidad)}
                          </strong>{' '}
                          · Mín: {formatQuantityWithUnit(c.stock_minimo, c.unidad)}
                          {c.ubicacion ? ` · ${c.ubicacion}` : ''}
                        </p>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditConsumible(c)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteConsumible(c)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onNewUsoConsumible(c.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800 active:scale-95"
                      >
                        <PackageMinus className="h-3.5 w-3.5" />
                        Usar (-)
                      </button>
                      <button
                        type="button"
                        onClick={() => onNewIngresoConsumible(c.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white active:scale-95"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        Comprar (+)
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Historial reciente de consumibles */}
          {movimientos.length > 0 && (
            <section className="space-y-2 pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Movimientos recientes de consumibles
              </h3>
              <div className="space-y-1.5">
                {movimientos.slice(0, 15).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onEditMovimiento(m)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            m.tipo === 'Ingreso'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.tipo === 'Ingreso' ? '+' : '-'}
                          {formatQuantityWithUnit(m.cantidad_stock, m.unidad_stock)}
                        </span>
                        <span className="truncate text-xs font-bold text-slate-900">
                          {m.consumible_nombre}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatDateShort(m.fecha)}
                        {m.tipo === 'Ingreso' && m.total > 0
                          ? ` · ${formatCurrency(m.total, currencyCode)}`
                          : ''}
                        {m.proveedor ? ` · ${m.proveedor}` : ''}
                        {m.evento ? ` · ${m.evento}` : ''}
                        {m.persona_nombre && m.persona_nombre !== 'Uso propio'
                          ? ` · ${m.persona_nombre}`
                          : ''}
                      </p>
                      {m.registrado_por && (
                        <p className="text-[10px] text-slate-400">Por: {m.registrado_por}</p>
                      )}
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMovimiento(m)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
