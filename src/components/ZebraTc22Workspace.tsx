import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Keyboard,
  LogOut,
  Minus,
  Monitor,
  PackagePlus,
  Plus,
  Radio,
  ScanBarcode,
  ShoppingCart,
  Tag,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  formatCurrency,
  sanitizeBarcode,
  sanitizeCodeId,
  type CartItem,
  type Product,
  type RemoteScan,
  type StaffRole,
} from '../types/pos';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { playErrorBeep, playScanBeep } from '../lib/sound';

export type ZebraTab = 'sell' | 'inventory' | 'price' | 'bridge';

interface ZebraTc22WorkspaceProps {
  operatorName: string;
  operatorRole: StaffRole;
  wsConnected: boolean;
  connectedPcCount: number;
  products: Product[];
  cart: CartItem[];
  targetPcCode: string;
  onChangeTargetPcCode: (code: string) => void;
  recentRemoteScans: RemoteScan[];
  onAddToCart: (product: Product, qty?: number) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  onOpenCheckout: () => void;
  onOpenNewProduct: (barcode: string) => void;
  onOpenEditProduct: (product: Product) => void;
  onAdjustStock: (product: Product, delta: number) => Promise<void>;
  onSendRemoteScan: (barcode: string, qty: number) => Promise<void>;
  onSwitchToPcMode: () => void;
  onLogout: () => void;
  onNotify: (title: string, detail?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function ZebraTc22Workspace({
  operatorName,
  operatorRole,
  wsConnected,
  connectedPcCount,
  products,
  cart,
  targetPcCode,
  onChangeTargetPcCode,
  recentRemoteScans,
  onAddToCart,
  onUpdateCartQty,
  onRemoveFromCart,
  onClearCart,
  onOpenCheckout,
  onOpenNewProduct,
  onOpenEditProduct,
  onAdjustStock,
  onSendRemoteScan,
  onSwitchToPcMode,
  onLogout,
  onNotify,
}: ZebraTc22WorkspaceProps) {
  const [activeTab, setActiveTab] = useState<ZebraTab>('sell');
  const [scanInput, setScanInput] = useState('');
  const [suppressSoftKeyboard, setSuppressSoftKeyboard] = useState(true);
  const [checkedProduct, setCheckedProduct] = useState<Product | null>(null);
  const [lastUnknownBarcode, setLastUnknownBarcode] = useState<string | null>(null);
  const [invSelectedProduct, setInvSelectedProduct] = useState<Product | null>(null);
  const [customRestock, setCustomRestock] = useState('1');
  const [bridgeQty, setBridgeQty] = useState(1);
  const [busyStock, setBusyStock] = useState(false);
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  // Keep laser DataWedge capture input focused on tab change
  useEffect(() => {
    scanInputRef.current?.focus();
  }, [activeTab]);

  const productsByBarcode = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      map.set(p.barcode.toLowerCase(), p);
    }
    return map;
  }, [products]);

  const cartTotal = useMemo(
    () => cart.reduce((acc, it) => acc + it.subtotal, 0),
    [cart]
  );
  const cartCount = useMemo(
    () => cart.reduce((acc, it) => acc + it.qty, 0),
    [cart]
  );

  const handleBarcodeAction = async (rawCode: string) => {
    const code = sanitizeBarcode(rawCode);
    if (!code) return;
    setLastUnknownBarcode(null);

    const found = productsByBarcode.get(code.toLowerCase());

    if (activeTab === 'sell') {
      if (found) {
        playScanBeep();
        onAddToCart(found, 1);
      } else {
        playErrorBeep();
        setLastUnknownBarcode(code);
        onNotify('Producto no encontrado', `Código ${code}. Puedes darlo de alta ahora mismo.`, 'warning');
      }
      return;
    }

    if (activeTab === 'price') {
      if (found) {
        playScanBeep();
        setCheckedProduct(found);
      } else {
        playErrorBeep();
        setCheckedProduct(null);
        setLastUnknownBarcode(code);
        onNotify('Sin registro de precio', `El código ${code} no existe en el inventario.`, 'warning');
      }
      return;
    }

    if (activeTab === 'inventory') {
      if (found) {
        playScanBeep();
        setInvSelectedProduct(found);
      } else {
        playScanBeep();
        setInvSelectedProduct(null);
        onOpenNewProduct(code);
      }
      return;
    }

    if (activeTab === 'bridge') {
      playScanBeep();
      try {
        await onSendRemoteScan(code, bridgeQty);
      } catch (err) {
        playErrorBeep();
        onNotify('No se pudo enviar escaneo', err instanceof Error ? err.message : 'Error', 'error');
      }
    }
  };

  // Global Zebra TC22 DataWedge hardware laser scanner listener
  useBarcodeScanner({
    enabled: true,
    onScan: (code) => {
      void handleBarcodeAction(code);
    },
  });

  const filteredQuickProducts = useMemo(() => {
    const q = scanInput.trim().toLowerCase();
    if (!q) return products.slice(0, 14);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [products, scanInput]);

  const handleManualScanForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = scanInput.trim();
    if (!trimmed) return;
    const exact = productsByBarcode.get(sanitizeBarcode(trimmed).toLowerCase());
    if (exact) {
      void handleBarcodeAction(exact.barcode);
      setScanInput('');
      return;
    }
    if (activeTab === 'bridge' || /^[a-zA-Z0-9_\-.]{4,}$/.test(trimmed)) {
      void handleBarcodeAction(trimmed);
      setScanInput('');
    }
  };

  const handleQuickRestock = async (product: Product, delta: number) => {
    setBusyStock(true);
    try {
      await onAdjustStock(product, delta);
      setInvSelectedProduct({
        ...product,
        stock: Math.max(0, product.stock + delta),
      });
    } finally {
      setBusyStock(false);
    }
  };

  const tabTitle: Record<ZebraTab, string> = {
    sell: 'Vender · Zebra',
    inventory: 'Productos · Zebra',
    price: 'Ver Precio',
    bridge: 'Enviar a la PC',
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col">
      {/* Compact Sticky Top Bar (<= 52px for 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 h-[52px] bg-slate-900 text-white px-3.5 flex items-center justify-between gap-2 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <ScanBarcode className="w-5 h-5 text-blue-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold leading-none truncate">{tabTitle[activeTab]}</div>
            <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
              {wsConnected ? (
                <span className="text-emerald-400 inline-flex items-center gap-1">
                  <Wifi className="w-3 h-3" /> En vivo ({connectedPcCount} PC)
                </span>
              ) : (
                <span className="text-amber-400 inline-flex items-center gap-1">
                  <WifiOff className="w-3 h-3" /> Reconectando
                </span>
              )}
              <span>·</span>
              <span className="truncate">{operatorName}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onSwitchToPcMode}
            className="min-h-[36px] px-2.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Cambiar a vista PC"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>PC</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            title="Cambiar usuario / Salir"
            aria-label="Salir"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-3.5 pt-3.5 pb-24 space-y-3.5">
        {/* Dedicated Zebra TC22 DataWedge Laser Input Bar (NO Camera) */}
        <form onSubmit={handleManualScanForm} className="space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <ScanBarcode className="w-4 h-4 text-blue-700 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={scanInputRef}
                type="text"
                inputMode={suppressSoftKeyboard ? 'none' : 'text'}
                data-barcode-capture="true"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder={
                  activeTab === 'bridge'
                    ? 'Escanea aquí para mandar a la PC...'
                    : 'Escanea el código o escribe el nombre...'
                }
                className="w-full min-h-[50px] pl-10 pr-3 rounded-xl border-2 border-blue-600 bg-white text-base font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setSuppressSoftKeyboard((prev) => !prev);
                window.setTimeout(() => scanInputRef.current?.focus(), 40);
              }}
              className={`min-h-[50px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                suppressSoftKeyboard
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              <span className="whitespace-nowrap">{suppressSoftKeyboard ? 'Gatillo' : 'Teclado'}</span>
            </button>
          </div>
        </form>

        {/* Unknown barcode prompt */}
        {lastUnknownBarcode && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-950">Código no registrado</div>
              <div className="text-xs font-mono text-amber-800 truncate">{lastUnknownBarcode}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onOpenNewProduct(lastUnknownBarcode);
                setLastUnknownBarcode(null);
              }}
              className="min-h-[40px] px-3.5 rounded-lg bg-amber-700 text-white text-xs font-bold hover:bg-amber-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              + Alta rápida
            </button>
          </div>
        )}

        {/* ==================== TAB 1: VENDER ==================== */}
        {activeTab === 'sell' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div className="text-sm font-bold text-slate-900">
                  Ticket actual ({cartCount})
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    Vaciar
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <ScanBarcode className="w-8 h-8 text-blue-700 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">Gatillo Zebra TC22 listo</p>
                  <p className="text-xs text-slate-500">
                    Presiona el gatillo amarillo del Zebra TC22 para agregar productos al ticket y cobrar.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {cart.map((item) => (
                    <div key={item.productId} className="p-3.5 flex items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatCurrency(item.unitPrice)} · {item.barcode}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateCartQty(item.productId, item.qty - 1)}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
                          aria-label="Restar cantidad"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center font-mono text-sm font-bold tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateCartQty(item.productId, item.qty + 1)}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
                          aria-label="Sumar cantidad"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFromCart(item.productId)}
                          className="min-h-[38px] min-w-[36px] rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer"
                          aria-label="Quitar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {cart.length > 0 && (
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-500">TOTAL</div>
                    <div className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                      {formatCurrency(cartTotal)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenCheckout}
                    className="min-h-[54px] px-6 rounded-xl bg-emerald-600 text-white text-base font-extrabold hover:bg-emerald-700 active:scale-[0.98] transition-transform cursor-pointer shadow-sm"
                  >
                    COBRAR
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-slate-500">Catálogo rápido</span>
                <span className="text-xs text-slate-400 tabular-nums">{products.length} productos</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredQuickProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      playScanBeep();
                      onAddToCart(p, 1);
                    }}
                    className="min-h-[64px] bg-white border border-slate-200 rounded-xl p-3 text-left flex items-center justify-between gap-3 hover:border-blue-400 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{p.name}</div>
                      <div className="text-xs text-slate-500 font-mono truncate">
                        {p.barcode} · Stock {p.stock} {p.unit}
                      </div>
                    </div>
                    <div className="text-sm font-bold font-mono text-blue-700 tabular-nums shrink-0">
                      {formatCurrency(p.price)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: INVENTARIO ==================== */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                Dispara el escáner del Zebra TC22: si existe suma stock; si es nuevo abre el alta.
              </div>
              <button
                type="button"
                onClick={() => onOpenNewProduct('')}
                className="min-h-[42px] px-3.5 rounded-xl bg-blue-700 text-white text-xs font-bold hover:bg-blue-800 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <PackagePlus className="w-4 h-4" />
                Nuevo
              </button>
            </div>

            {invSelectedProduct && (
              <div className="bg-white border border-blue-200 rounded-2xl p-4 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-slate-500">{invSelectedProduct.barcode}</div>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">
                      {invSelectedProduct.name}
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {invSelectedProduct.category} · {formatCurrency(invSelectedProduct.price)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-slate-500">Stock actual</div>
                    <div className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                      {invSelectedProduct.stock}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-600">Recibir mercancía (se refleja en PC al instante)</div>
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 5, 10, 24].map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={busyStock}
                        onClick={() => void handleQuickRestock(invSelectedProduct, n)}
                        className="min-h-[44px] rounded-xl bg-emerald-700 text-white font-mono text-sm font-bold hover:bg-emerald-800 disabled:bg-slate-300 cursor-pointer"
                      >
                        +{n}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="number"
                      min="1"
                      value={customRestock}
                      onChange={(e) => setCustomRestock(e.target.value)}
                      className="w-24 min-h-[42px] px-3 rounded-lg border border-slate-300 font-mono text-sm font-bold text-center"
                    />
                    <button
                      type="button"
                      disabled={busyStock}
                      onClick={() =>
                        void handleQuickRestock(
                          invSelectedProduct,
                          Math.max(1, Number.parseFloat(customRestock) || 1)
                        )
                      }
                      className="flex-1 min-h-[42px] rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                    >
                      Sumar al inventario
                    </button>
                    {operatorRole === 'admin' && (
                      <button
                        type="button"
                        onClick={() => onOpenEditProduct(invSelectedProduct)}
                        className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Editar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
              {filteredQuickProducts.map((p) => {
                const low = p.stock <= p.minStock;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setInvSelectedProduct(p)}
                    className="w-full min-h-[62px] px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{p.name}</div>
                      <div className="text-xs text-slate-500 font-mono truncate">
                        {p.barcode} · {formatCurrency(p.price)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-bold font-mono tabular-nums ${
                          p.stock <= 0
                            ? 'text-red-700'
                            : low
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {p.stock} {p.unit}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {p.stock <= 0 ? 'Agotado' : low ? 'Stock bajo' : 'Disponible'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: CHECAR PRECIO ==================== */}
        {activeTab === 'price' && (
          <div className="space-y-4">
            {checkedProduct ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-slate-500">{checkedProduct.barcode}</div>
                  <h2 className="text-xl font-bold text-slate-900 leading-snug">
                    {checkedProduct.name}
                  </h2>
                  <div className="text-xs text-slate-500">
                    {checkedProduct.category} · Unidad: {checkedProduct.unit}
                  </div>
                </div>

                <div className="bg-slate-900 text-white rounded-2xl p-5 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Precio público</span>
                  <span className="text-4xl font-extrabold font-mono tabular-nums">
                    {formatCurrency(checkedProduct.price)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm py-2 border-y border-slate-100">
                  <span className="text-slate-600">Existencia en tienda</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      checkedProduct.stock <= 0
                        ? 'text-red-700'
                        : checkedProduct.stock <= checkedProduct.minStock
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {checkedProduct.stock} {checkedProduct.unit}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onAddToCart(checkedProduct, 1);
                      setActiveTab('sell');
                    }}
                    className="min-h-[48px] rounded-xl bg-blue-700 text-white text-sm font-bold hover:bg-blue-800 cursor-pointer"
                  >
                    Agregar a venta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInvSelectedProduct(checkedProduct);
                      setActiveTab('inventory');
                    }}
                    className="min-h-[48px] rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    Surtir stock
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                <Tag className="w-10 h-10 text-blue-700 mx-auto" />
                <h2 className="text-base font-bold text-slate-900">Verificador de precios</h2>
                <p className="text-sm text-slate-500">
                  Presiona el gatillo del escáner láser del Zebra TC22 sobre cualquier código de barras para ver su precio y stock.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: ESCÁNER REMOTO PARA PC ==================== */}
        {activeTab === 'bridge' && (
          <div className="space-y-4">
            <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-4">
              <div>
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                  <Radio className="w-4 h-4" />
                  <span>Conectado a la PC de Caja</span>
                </div>
                <h2 className="text-lg font-extrabold mt-1">
                  Escanea aquí y cobra en la PC
                </h2>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Todo lo que escanees con el Zebra aparece al instante en la pantalla de la computadora.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-400">
                    Código estación PC
                  </label>
                  <input
                    type="text"
                    value={targetPcCode}
                    onChange={(e) => onChangeTargetPcCode(sanitizeCodeId(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-400">
                    Cantidad por disparo
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 6, 12].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setBridgeQty(q)}
                        className={`min-h-[42px] rounded-lg font-mono text-xs font-bold cursor-pointer ${
                          bridgeQty === q
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        x{q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {products.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-600">
                  Enviar artículo manualmente a {targetPcCode}
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto">
                  {filteredQuickProducts.slice(0, 6).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void handleBarcodeAction(p.barcode)}
                      className="min-h-[46px] px-3 py-2 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 flex items-center justify-between text-left cursor-pointer"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-semibold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{p.barcode}</div>
                      </div>
                      <span className="text-xs font-bold text-blue-700 shrink-0">
                        Enviar x{bridgeQty} →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Últimos escaneos enviados a PC</span>
                <span className="text-xs font-mono text-slate-400">{targetPcCode}</span>
              </div>
              {recentRemoteScans.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500">
                  Dispara el escáner del Zebra TC22 para enviar productos directo a la PC.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentRemoteScans.slice(0, 8).map((s) => (
                    <div key={s.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono font-bold text-slate-900">{s.barcode}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-mono text-slate-600">x{s.qty}</span>
                      </div>
                      <div className="flex items-center gap-1 font-semibold">
                        {s.status === 'consumed' ? (
                          <span className="text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            En PC ({s.targetTerminal})
                          </span>
                        ) : (
                          <span className="text-amber-700">Enviando...</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Navigation Tab Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200">
        <div className="max-w-2xl mx-auto h-full grid grid-cols-4">
          {(
            [
              { id: 'sell', label: 'Vender', Icon: ShoppingCart, badge: cartCount > 0 ? cartCount : 0 },
              { id: 'inventory', label: 'Inventario', Icon: PackagePlus, badge: 0 },
              { id: 'price', label: 'Precio', Icon: Tag, badge: 0 },
              { id: 'bridge', label: 'Escáner PC', Icon: Radio, badge: 0 },
            ] as const
          ).map(({ id, label, Icon, badge }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-blue-700 font-bold' : 'text-slate-500 hover:text-slate-800 font-medium'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-700 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                      {badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-none whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
