import { useEffect, useState } from 'react';
import { PackagePlus, Save, ScanBarcode, X } from 'lucide-react';
import {
  UNIT_LABELS,
  sanitizeBarcode,
  type Product,
  type ProductUnit,
} from '../types/pos';
import type { ProductInput } from '../lib/posApi';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  initialBarcode?: string;
  isAdmin: boolean;
  onClose: () => void;
  onSave: (input: ProductInput, editingId?: string) => Promise<void>;
}

export function ProductFormModal({
  open,
  editingProduct,
  initialBarcode = '',
  isAdmin,
  onClose,
  onSave,
}: ProductFormModalProps) {
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('1');
  const [minStock, setMinStock] = useState('5');
  const [unit, setUnit] = useState<ProductUnit>('pza');
  const [sku, setSku] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingProduct) {
      setBarcode(editingProduct.barcode);
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setPrice(String(editingProduct.price));
      setCost(String(editingProduct.cost));
      setStock(String(editingProduct.stock));
      setMinStock(String(editingProduct.minStock));
      setUnit(editingProduct.unit);
      setSku(editingProduct.sku || '');
    } else {
      setBarcode(sanitizeBarcode(initialBarcode));
      setName('');
      setCategory('General');
      setPrice('');
      setCost('0');
      setStock('10');
      setMinStock('5');
      setUnit('pza');
      setSku('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingProduct]);

  useEffect(() => {
    if (open && !editingProduct && initialBarcode) {
      setBarcode(sanitizeBarcode(initialBarcode));
    }
  }, [open, editingProduct, initialBarcode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedBarcode = sanitizeBarcode(barcode);
    if (!cleanedBarcode) {
      setErrorMsg('Escanea con el Zebra TC22 o ingresa un código de barras válido.');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Ingresa el nombre del producto.');
      return;
    }
    const numPrice = Number.parseFloat(price);
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      setErrorMsg('Ingresa un precio de venta válido.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(
        {
          barcode: cleanedBarcode,
          name: name.trim(),
          category: category.trim() || 'General',
          price: numPrice,
          cost: Math.max(0, Number.parseFloat(cost) || 0),
          stock: Math.max(0, Number.parseFloat(stock) || 0),
          minStock: Math.max(0, Number.parseFloat(minStock) || 0),
          unit,
          sku: sku.trim(),
          active: true,
        },
        editingProduct?.id
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[94vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <PackagePlus className="w-5 h-5 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">
              {editingProduct ? 'Editar producto' : 'Nuevo producto en inventario'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Cerrar formulario"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600">
              Código de barras (dispara con escáner láser Zebra TC22 o lector USB)
            </label>
            <div className="relative">
              <ScanBarcode className="w-4 h-4 text-blue-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                autoFocus={!initialBarcode}
                data-barcode-capture="true"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Presiona el gatillo del Zebra TC22..."
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600">
              Nombre del producto
            </label>
            <input
              type="text"
              required
              autoFocus={Boolean(initialBarcode) && !editingProduct}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Serie LED, Funda Celular, Control Gamer..."
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Categoría</label>
              <input
                type="text"
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Temporada, Celulares, Videojuegos, Cómputo..."
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Unidad</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProductUnit)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {(Object.keys(UNIT_LABELS) as ProductUnit[]).map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABELS[u]} ({u})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">
                Precio de venta (MXN)
              </label>
              <input
                type="number"
                required
                step="0.01"
                min="0"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {isAdmin ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">
                  Costo compra (MXN)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">SKU interno</label>
                <input
                  type="text"
                  maxLength={40}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Existencia</label>
              <input
                type="number"
                required
                step="any"
                min="0"
                inputMode="decimal"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Stock mínimo</label>
              <input
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {isAdmin && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">SKU</label>
                <input
                  type="text"
                  maxLength={40}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="OPC"
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] px-5 rounded-xl bg-blue-700 text-white text-sm font-bold hover:bg-blue-800 disabled:bg-slate-300 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Guardando...' : editingProduct ? 'Guardar cambios' : 'Agregar al inventario'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
