import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  formatTimestamp,
  type CartItem,
  type LayawayItem,
  type LayawayRecord,
  type LayawayStatus,
  type Product,
} from '../types/pos';

interface LayawaysPanelProps {
  isAdmin: boolean;
  products: Product[];
  layaways: LayawayRecord[];
  draftFromCart: CartItem[] | null;
  onClearDraftFromCart: () => void;
  onCreateLayaway: (payload: {
    customerName: string;
    customerPhone: string;
    items: LayawayItem[];
    totalAmount: number;
    depositAmount: number;
    notes: string;
    reserveStock: boolean;
  }) => Promise<void>;
  onAddPayment: (layawayId: string, amount: number) => Promise<void>;
  onUpdateStatus: (layawayId: string, status: LayawayStatus) => Promise<void>;
  onDeleteLayaway: (layawayId: string) => Promise<void>;
  onPrintLayaway: (layaway: LayawayRecord) => Promise<void>;
  onNotify: (title: string, detail?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const STATUS_LABELS: Record<LayawayStatus, string> = {
  active: 'Activo',
  completed: 'Liquidado',
  cancelled: 'Cancelado',
};

export function LayawaysPanel({
  isAdmin,
  products,
  layaways,
  draftFromCart,
  onClearDraftFromCart,
  onCreateLayaway,
  onAddPayment,
  onUpdateStatus,
  onDeleteLayaway,
  onPrintLayaway,
  onNotify,
}: LayawaysPanelProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [items, setItems] = useState<LayawayItem[]>([]);
  const [depositInput, setDepositInput] = useState('');
  const [notes, setNotes] = useState('');
  const [reserveStock, setReserveStock] = useState(true);
  const [productQuery, setProductQuery] = useState('');
  const [customItemName, setCustomItemName] = useState('');
  const [customItemQty, setCustomItemQty] = useState('1');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [listSearch, setListSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LayawayStatus>('active');
  const [paymentModalItem, setPaymentModalItem] = useState<LayawayRecord | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [busyPayment, setBusyPayment] = useState(false);

  // Pre-fill items when cashier clicks "Apartar carrito" from POS
  useEffect(() => {
    if (draftFromCart && draftFromCart.length > 0) {
      setItems(
        draftFromCart.map((c) => ({
          productId: c.productId,
          barcode: c.barcode,
          name: c.name,
          qty: c.qty,
          unitPrice: c.unitPrice,
          subtotal: c.subtotal,
        }))
      );
      onClearDraftFromCart();
    }
  }, [draftFromCart, onClearDraftFromCart]);

  const matchingProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, productQuery]);

  const totalAmount = useMemo(
    () => Number(items.reduce((acc, it) => acc + it.subtotal, 0).toFixed(2)),
    [items]
  );
  const totalPieces = useMemo(() => items.reduce((acc, it) => acc + it.qty, 0), [items]);
  const depositAmount = Math.min(
    totalAmount,
    Math.max(0, Number.parseFloat(depositInput) || 0)
  );
  const remainingBalance = Math.max(0, Number((totalAmount - depositAmount).toFixed(2)));

  const stats = useMemo(() => {
    const active = layaways.filter((l) => l.status === 'active');
    return {
      activeCount: active.length,
      pendingBalance: active.reduce((acc, l) => acc + l.remainingBalance, 0),
      depositsCollected: active.reduce((acc, l) => acc + l.depositAmount, 0),
    };
  }, [layaways]);

  const filteredLayaways = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return layaways.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.customerName.toLowerCase().includes(q) ||
        l.folio.toLowerCase().includes(q) ||
        l.customerPhone.toLowerCase().includes(q) ||
        l.items.some((it) => it.name.toLowerCase().includes(q))
      );
    });
  }, [layaways, listSearch, statusFilter]);

  const addCatalogProduct = (p: Product) => {
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.productId === p.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].qty + 1;
        next[idx] = {
          ...next[idx],
          qty,
          subtotal: Number((qty * next[idx].unitPrice).toFixed(2)),
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: p.id,
          barcode: p.barcode,
          name: p.name,
          qty: 1,
          unitPrice: p.price,
          subtotal: p.price,
        },
      ];
    });
    setProductQuery('');
  };

  const addCustomItem = () => {
    const name = customItemName.trim();
    const qty = Math.max(1, Math.round(Number.parseFloat(customItemQty) || 1));
    const unitPrice = Math.max(0, Number.parseFloat(customItemPrice) || 0);
    if (!name || unitPrice <= 0) {
      onNotify('Datos incompletos', 'Escribe el nombre del artículo y su precio.', 'warning');
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        name,
        qty,
        unitPrice,
        subtotal: Number((qty * unitPrice).toFixed(2)),
      },
    ]);
    setCustomItemName('');
    setCustomItemQty('1');
    setCustomItemPrice('');
  };

  const updateItemQty = (index: number, nextQty: number) => {
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((_, i) => i !== index));
      return;
    }
    setItems((prev) =>
      prev.map((it, i) =>
        i === index
          ? { ...it, qty: nextQty, subtotal: Number((nextQty * it.unitPrice).toFixed(2)) }
          : it
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      onNotify('Falta el nombre', 'Escribe el nombre del cliente que aparta.', 'warning');
      return;
    }
    if (items.length === 0) {
      onNotify('Sin mercancía', 'Agrega al menos un producto para apartar.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateLayaway({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        items,
        totalAmount,
        depositAmount,
        notes: notes.trim(),
        reserveStock,
      });
      setCustomerName('');
      setCustomerPhone('');
      setItems([]);
      setDepositInput('');
      setNotes('');
    } catch (err) {
      onNotify(
        'No se pudo guardar el apartado',
        err instanceof Error ? err.message : 'Error al registrar.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalItem) return;
    const amt = Number.parseFloat(paymentAmountInput) || 0;
    if (amt <= 0) return;
    setBusyPayment(true);
    try {
      await onAddPayment(paymentModalItem.id, amt);
      setPaymentModalItem(null);
      setPaymentAmountInput('');
    } catch (err) {
      onNotify(
        'Error al registrar abono',
        err instanceof Error ? err.message : 'Intenta de nuevo.',
        'error'
      );
    } finally {
      setBusyPayment(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Apartados de Mercancía · Sempire Ecatepec
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Registra artículos de temporada apartados, anticipos, abonos y saldo pendiente.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-right">
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Activos</div>
            <div className="text-lg font-extrabold font-mono text-slate-900 tabular-nums">
              {stats.activeCount}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Anticipos</div>
            <div className="text-lg font-extrabold font-mono text-emerald-700 tabular-nums">
              {formatCurrency(stats.depositsCollected)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Por cobrar</div>
            <div className="text-lg font-extrabold font-mono text-blue-700 tabular-nums">
              {formatCurrency(stats.pendingBalance)}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: New Layaway Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <BookmarkCheck className="w-5 h-5 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Nuevo apartado</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Nombre del cliente *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ej. María López"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Teléfono (opcional)
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="55 0000 0000"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Add product from catalog */}
          <div className="space-y-2 pt-1">
            <label className="block text-xs font-semibold text-slate-700">
              Buscar mercancía del inventario
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Busca por nombre o código para agregar..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {matchingProducts.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                {matchingProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addCatalogProduct(p)}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 text-left flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <span className="truncate font-medium text-slate-800">{p.name}</span>
                    <span className="font-mono font-bold text-blue-700 shrink-0 tabular-nums">
                      {formatCurrency(p.price)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Add custom merchandise manually */}
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-[11px] font-semibold text-slate-600">
              O agregar artículo manual (sin código)
            </div>
            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={customItemName}
                onChange={(e) => setCustomItemName(e.target.value)}
                placeholder="Descripción de mercancía"
                className="col-span-6 min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <input
                type="number"
                min="1"
                value={customItemQty}
                onChange={(e) => setCustomItemQty(e.target.value)}
                placeholder="Cant"
                className="col-span-2 min-h-[36px] px-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-center"
              />
              <input
                type="number"
                min="0"
                step="0.5"
                value={customItemPrice}
                onChange={(e) => setCustomItemPrice(e.target.value)}
                placeholder="$ Precio"
                className="col-span-2 min-h-[36px] px-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-right"
              />
              <button
                type="button"
                onClick={addCustomItem}
                className="col-span-2 min-h-[36px] rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center cursor-pointer"
                title="Agregar artículo"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Selected items list */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Mercancía apartada</span>
              <span className="font-mono text-slate-500 tabular-nums">
                {totalPieces} {totalPieces === 1 ? 'producto' : 'productos'}
              </span>
            </div>

            {items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                Selecciona productos arriba o usa el botón &quot;Apartar&quot; desde el Punto de Venta.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                {items.map((it, idx) => (
                  <div key={`${it.name}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 truncate">{it.name}</div>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatCurrency(it.unitPrice)} × {it.qty} ={' '}
                        <strong className="text-slate-800">{formatCurrency(it.subtotal)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateItemQty(idx, it.qty - 1)}
                        className="w-7 h-7 rounded border border-slate-200 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-mono font-bold tabular-nums">{it.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateItemQty(idx, it.qty + 1)}
                        className="w-7 h-7 rounded border border-slate-200 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Totals & Deposit */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Total de mercancía</span>
              <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                {formatCurrency(totalAmount)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-700">
                Cuánto deja (Anticipo MXN)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={depositInput}
                onChange={(e) => setDepositInput(e.target.value)}
                placeholder="0.00"
                className="w-32 min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-right font-mono text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-xs font-bold text-slate-800">Resta por pagar</span>
              <span className="font-mono text-lg font-extrabold text-blue-700 tabular-nums">
                {formatCurrency(remainingBalance)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas o fecha límite para liquidar (opcional)"
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={reserveStock}
                onChange={(e) => setReserveStock(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              Descontar automáticamente del inventario al apartar
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || items.length === 0 || !customerName.trim()}
            className="w-full min-h-[46px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-sm font-bold cursor-pointer transition-colors"
          >
            {submitting ? 'Guardando apartado...' : 'Guardar apartado'}
          </button>
        </form>

        {/* Right: Layaways List */}
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Buscar por cliente, folio o artículo..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'active', label: 'Activos' },
                  { id: 'completed', label: 'Liquidados' },
                  { id: 'cancelled', label: 'Cancelados' },
                  { id: 'all', label: 'Todos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredLayaways.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <BookmarkCheck className="w-9 h-9 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">Sin apartados en esta vista</div>
              <p className="text-xs text-slate-500">
                Registra un nuevo apartado a la izquierda para llevar el control de anticipos y entregas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLayaways.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-500">
                          {item.folio}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            item.status === 'completed'
                              ? 'text-emerald-700'
                              : item.status === 'cancelled'
                              ? 'text-red-700'
                              : 'text-blue-700'
                          }`}
                        >
                          · {STATUS_LABELS[item.status]}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5">
                        {item.customerName}
                        {item.customerPhone && (
                          <span className="ml-2 text-xs font-mono font-normal text-slate-500">
                            {item.customerPhone}
                          </span>
                        )}
                      </h3>
                      <div className="text-[11px] text-slate-500">
                        {formatTimestamp(item.createdAt)} · Registró: {item.createdBy}
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs text-slate-500">
                        Total: <strong className="text-slate-800">{formatCurrency(item.totalAmount)}</strong>
                      </div>
                      <div className="text-xs text-emerald-700 font-semibold">
                        Deja: {formatCurrency(item.depositAmount)}
                      </div>
                      <div className="text-base font-extrabold text-slate-900">
                        Resta: {formatCurrency(item.remainingBalance)}
                      </div>
                    </div>
                  </div>

                  {/* Merchandise items */}
                  <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-1 text-xs">
                    {item.items.map((line, i) => (
                      <div key={i} className="flex items-center justify-between gap-2">
                        <span className="text-slate-800">
                          <strong className="font-mono">{line.qty}×</strong> {line.name}
                        </span>
                        <span className="font-mono text-slate-700 tabular-nums shrink-0">
                          {formatCurrency(line.subtotal)}
                        </span>
                      </div>
                    ))}
                    {item.notes && (
                      <div className="pt-1.5 mt-1 border-t border-slate-200 text-slate-600">
                        Nota: {item.notes}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.status === 'active' && item.remainingBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentModalItem(item);
                            setPaymentAmountInput(String(item.remainingBalance));
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                        >
                          Registrar abono
                        </button>
                      )}
                      {item.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void onUpdateStatus(item.id, 'completed')}
                          className="min-h-[36px] px-3 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Liquidar / Entregar
                        </button>
                      )}
                      {item.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void onUpdateStatus(item.id, 'cancelled')}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 hover:bg-red-50 text-red-600 text-xs font-semibold cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onPrintLayaway(item)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Imprimir ticket
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void onDeleteLayaway(item.id)}
                          className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 hover:bg-red-50 text-red-600 inline-flex items-center justify-center cursor-pointer"
                          title="Eliminar registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Payment Modal */}
      {paymentModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Abono · {paymentModalItem.folio}
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModalItem(null)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="text-sm">
                <div className="font-bold text-slate-900">{paymentModalItem.customerName}</div>
                <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  Saldo pendiente: {formatCurrency(paymentModalItem.remainingBalance)}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Monto que abona (MXN)
                </label>
                <input
                  type="number"
                  min="1"
                  max={paymentModalItem.remainingBalance}
                  step="0.5"
                  required
                  autoFocus
                  value={paymentAmountInput}
                  onChange={(e) => setPaymentAmountInput(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-right font-mono text-lg font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPaymentModalItem(null)}
                  className="min-h-[42px] px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyPayment}
                  className="min-h-[42px] px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  {busyPayment ? 'Guardando...' : 'Confirmar abono'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
