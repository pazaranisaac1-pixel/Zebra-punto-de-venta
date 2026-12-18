import { useMemo, useState } from 'react';
import {
  Ban,
  BookmarkCheck,
  Database,
  LogOut,
  Minus,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  Radio,
  Receipt,
  ScanBarcode,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import {
  PAYMENT_LABELS,
  formatCurrency,
  formatTimestamp,
  sanitizeBarcode,
  type CartItem,
  type DiscountMode,
  type LayawayItem,
  type LayawayRecord,
  type LayawayStatus,
  type PosUser,
  type PresenceTerminal,
  type PrintJob,
  type Product,
  type RepairNote,
  type RepairStatus,
  type SaleRecord,
  type StaffRole,
  type StoreConfig,
  type ThermalPrinter,
} from '../types/pos';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { playErrorBeep, playScanBeep } from '../lib/sound';
import type { TicketPayload } from '../lib/escpos';
import type { PrinterInput } from '../lib/posApi';
import { PrinterManagerPanel } from './PrinterManagerPanel';
import { UsersAdminPanel } from './UsersAdminPanel';
import { ThermalReceipt } from './ThermalReceipt';
import { LayawaysPanel } from './LayawaysPanel';
import { RepairNotesPanel } from './RepairNotesPanel';

export type PcSection = 'pos' | 'layaways' | 'repairs' | 'inventory' | 'sales' | 'printers' | 'users';

interface PcPosWorkspaceProps {
  currentUser: PosUser;
  wsConnected: boolean;
  presence: PresenceTerminal[];
  pcTerminalCode: string;
  onChangePcTerminalCode: (code: string) => void;
  zebraBridgeActive: boolean;
  onToggleZebraBridge: (active: boolean) => void;
  autoPrintEnabled: boolean;
  onToggleAutoPrint: (enabled: boolean) => void;
  products: Product[];
  sales: SaleRecord[];
  layaways: LayawayRecord[];
  repairs: RepairNote[];
  printers: ThermalPrinter[];
  printJobs: PrintJob[];
  users: PosUser[];
  storeConfig: StoreConfig;
  cart: CartItem[];
  layawayDraftCart: CartItem[] | null;
  onClearLayawayDraft: () => void;
  onStartLayawayFromCart: () => void;
  discount: number;
  discountMode: DiscountMode;
  onChangeDiscount: (val: number) => void;
  onChangeDiscountMode: (mode: DiscountMode) => void;
  onAddToCart: (product: Product, qty?: number) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  onOpenCheckout: () => void;
  onOpenNewProduct: (barcode?: string) => void;
  onOpenEditProduct: (product: Product) => void;
  onAdjustStock: (product: Product, delta: number) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onCancelSale: (saleId: string) => Promise<void>;
  onReprintSale: (sale: SaleRecord) => Promise<void>;
  onCreateLayaway: (payload: {
    customerName: string;
    customerPhone: string;
    items: LayawayItem[];
    totalAmount: number;
    depositAmount: number;
    notes: string;
    reserveStock: boolean;
  }) => Promise<void>;
  onAddLayawayPayment: (layawayId: string, amount: number) => Promise<void>;
  onUpdateLayawayStatus: (layawayId: string, status: LayawayStatus) => Promise<void>;
  onDeleteLayaway: (layawayId: string) => Promise<void>;
  onPrintLayaway: (layaway: LayawayRecord) => Promise<void>;
  onCreateRepair: (payload: {
    customerName: string;
    customerPhone: string;
    device: string;
    workDone: string;
    totalAmount: number;
    depositAmount: number;
    repairTime: string;
  }) => Promise<void>;
  onUpdateRepair: (
    repairId: string,
    payload: Partial<{
      customerName: string;
      customerPhone: string;
      device: string;
      workDone: string;
      totalAmount: number;
      depositAmount: number;
      repairTime: string;
      status: RepairStatus;
    }>
  ) => Promise<void>;
  onAddRepairPayment: (repairId: string, amount: number) => Promise<void>;
  onDeleteRepair: (repairId: string) => Promise<void>;
  onPrintRepairNote: (repair: RepairNote) => Promise<void>;
  onSavePrinter: (input: PrinterInput) => Promise<void>;
  onDeletePrinter: (id: string) => Promise<void>;
  onExecutePrintTicket: (ticket: TicketPayload, printer?: ThermalPrinter, jobId?: string) => Promise<void>;
  onCreateUser: (params: { name: string; role: StaffRole; pin: string }) => Promise<void>;
  onUpdateUser: (userId: string, updates: { name?: string; role?: StaffRole; pin?: string; active?: boolean }) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onSaveStoreConfig: (cfg: StoreConfig) => Promise<void>;
  onSwitchToZebraMode: () => void;
  onLogout: () => void;
  onNotify: (title: string, detail?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function PcPosWorkspace({
  currentUser,
  wsConnected,
  presence,
  pcTerminalCode,
  onChangePcTerminalCode,
  zebraBridgeActive,
  onToggleZebraBridge,
  autoPrintEnabled,
  onToggleAutoPrint,
  products,
  sales,
  layaways,
  repairs,
  printers,
  printJobs,
  users,
  storeConfig,
  cart,
  layawayDraftCart,
  onClearLayawayDraft,
  onStartLayawayFromCart,
  discount,
  discountMode,
  onChangeDiscount,
  onChangeDiscountMode,
  onAddToCart,
  onUpdateCartQty,
  onRemoveFromCart,
  onClearCart,
  onOpenCheckout,
  onOpenNewProduct,
  onOpenEditProduct,
  onAdjustStock,
  onDeleteProduct,
  onSeedCatalog,
  onCancelSale,
  onReprintSale,
  onCreateLayaway,
  onAddLayawayPayment,
  onUpdateLayawayStatus,
  onDeleteLayaway,
  onPrintLayaway,
  onCreateRepair,
  onUpdateRepair,
  onAddRepairPayment,
  onDeleteRepair,
  onPrintRepairNote,
  onSavePrinter,
  onDeletePrinter,
  onExecutePrintTicket,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onSaveStoreConfig,
  onSwitchToZebraMode,
  onLogout,
  onNotify,
}: PcPosWorkspaceProps) {
  const [section, setSection] = useState<PcSection>('pos');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [seeding, setSeeding] = useState(false);

  const canAdmin = currentUser.role === 'admin';
  const connectedZebras = presence.filter((p) => p.terminalType === 'zebra_tc22').length;

  const productsByBarcode = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      map.set(p.barcode.toLowerCase(), p);
    }
    return map;
  }, [products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return ['Todas', ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'Todas' && p.category !== categoryFilter) return false;
      if (lowStockOnly && p.stock > p.minStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, categoryFilter, lowStockOnly]);

  const handlePcScan = (rawCode: string) => {
    const code = sanitizeBarcode(rawCode);
    if (!code) return;
    const found = productsByBarcode.get(code.toLowerCase());
    if (section === 'pos') {
      if (found) {
        playScanBeep();
        onAddToCart(found, 1);
      } else {
        playErrorBeep();
        onNotify('Código no encontrado', `Código ${code} no registrado. Abriendo alta rápida.`, 'warning');
        onOpenNewProduct(code);
      }
    } else if (section === 'inventory') {
      if (found) {
        playScanBeep();
        setSearchQuery(found.barcode);
      } else {
        playScanBeep();
        onOpenNewProduct(code);
      }
    }
  };

  useBarcodeScanner({
    enabled: section === 'pos' || section === 'inventory',
    onScan: handlePcScan,
  });

  const cartSubtotal = useMemo(() => cart.reduce((acc, i) => acc + i.subtotal, 0), [cart]);
  const safeDiscount = useMemo(() => {
    if (discountMode === 'percent') {
      const pct = Math.min(100, Math.max(0, discount));
      return Number(((cartSubtotal * pct) / 100).toFixed(2));
    }
    return Math.min(cartSubtotal, Math.max(0, discount));
  }, [cartSubtotal, discount, discountMode]);
  const cartTotal = Math.max(0, Number((cartSubtotal - safeDiscount).toFixed(2)));
  const pendingJobsCount = printJobs.filter((j) => j.status === 'pending').length;
  const activeLayawaysCount = layaways.filter((l) => l.status === 'active').length;
  const openRepairsCount = repairs.filter((r) => r.status !== 'delivered').length;

  const salesStats = useMemo(() => {
    const valid = sales.filter((s) => s.status === 'completed');
    const totalAmount = valid.reduce((acc, s) => acc + s.total, 0);
    const cashAmount = valid
      .filter((s) => s.paymentMethod === 'efectivo')
      .reduce((acc, s) => acc + s.total, 0);
    const digitalAmount = valid
      .filter((s) => s.paymentMethod !== 'efectivo')
      .reduce((acc, s) => acc + s.total, 0);
    const zebraSalesCount = valid.filter((s) => s.terminalType === 'zebra_tc22').length;
    return {
      totalAmount,
      cashAmount,
      digitalAmount,
      ticketsCount: valid.length,
      zebraSalesCount,
    };
  }, [sales]);

  const activePrinter = printers.find((p) => p.isDefault) || printers[0];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const exact = productsByBarcode.get(sanitizeBarcode(trimmed).toLowerCase());
    if (exact && section === 'pos') {
      playScanBeep();
      onAddToCart(exact, 1);
      setSearchQuery('');
    }
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onSeedCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const navItems: Array<{ id: PcSection; label: string; hint: string; Icon: typeof ShoppingCart; badge?: number; adminOnly?: boolean }> = [
    { id: 'pos', label: 'Cobrar / Vender', hint: 'Caja principal', Icon: ShoppingCart },
    { id: 'layaways', label: 'Apartados', hint: 'Anticipos y saldos', Icon: BookmarkCheck, badge: activeLayawaysCount || undefined },
    { id: 'repairs', label: 'Reparaciones', hint: 'Sempire Technology', Icon: Wrench, badge: openRepairsCount || undefined },
    { id: 'inventory', label: 'Productos', hint: 'Inventario y precios', Icon: Package, badge: products.filter((p) => p.stock <= p.minStock).length || undefined },
    { id: 'sales', label: 'Ventas del día', hint: 'Historial y tickets', Icon: Receipt },
    { id: 'printers', label: 'Impresora', hint: 'Tickets USB', Icon: Printer, badge: pendingJobsCount || undefined },
    { id: 'users', label: 'Ajustes y .EXE/.APK', hint: 'Cajeros y descargas', Icon: Users, adminOnly: true },
  ];

  const sectionBreadcrumbs: Record<PcSection, string> = {
    pos: 'Caja · Cobrar y Vender',
    layaways: 'Apartados de Mercancía',
    repairs: 'Reparaciones · Sempire Technology',
    inventory: 'Productos e Inventario',
    sales: 'Ventas del Día y Tickets',
    printers: 'Impresora de Tickets',
    users: 'Usuarios, Sucursal e Instaladores .EXE / .APK',
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex">
      {/* Left Navigation Rail */}
      <aside className="w-64 bg-slate-900 text-slate-100 hidden md:flex flex-col shrink-0 border-r border-slate-800">
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <ScanBarcode className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight text-white truncate">
                {storeConfig.storeName}
              </div>
              <div className="text-[11px] text-slate-400">Caja {pcTerminalCode}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {navItems
            .filter((item) => !item.adminOnly || canAdmin)
            .map(({ id, label, hint, Icon, badge }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`w-full min-h-[54px] px-3.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold leading-tight truncate">{label}</span>
                      <span className={`block text-[11px] truncate ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                        {hint}
                      </span>
                    </span>
                  </span>
                  {badge ? (
                    <span className={`text-xs font-mono font-extrabold px-2 py-0.5 rounded-md tabular-nums ${
                      active ? 'bg-white text-blue-700' : 'bg-amber-400 text-slate-950'
                    }`}>
                      {badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <button
            type="button"
            onClick={onSwitchToZebraMode}
            className="w-full min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-blue-400" />
            <span>Cambiar a vista Zebra TC22</span>
          </button>

          <div className="px-2 py-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-bold text-slate-100 truncate">{currentUser.name}</div>
              <div className="text-[11px] text-slate-400">
                {currentUser.role === 'admin' ? 'Administrador' : 'Cajero'}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[38px] px-2.5 rounded-lg bg-slate-800 hover:bg-red-700 text-slate-200 hover:text-white inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              title="Salir o cambiar de cajero"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-5 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm font-semibold text-slate-900 truncate">
              {sectionBreadcrumbs[section]}
            </span>
            <span className="hidden lg:inline text-xs text-slate-400">·</span>
            <span className="hidden lg:inline text-xs text-slate-500 truncate">
              {storeConfig.storeName}
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs">
            <div className="flex items-center gap-1.5 font-medium">
              {wsConnected ? (
                <span className="text-emerald-700 inline-flex items-center gap-1">
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Sincronizado ({connectedZebras} Zebra TC22)</span>
                </span>
              ) : (
                <span className="text-amber-700 inline-flex items-center gap-1">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Reconectando...</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              Cambiar usuario
            </button>
          </div>
        </header>

        {/* Mobile/Tablet Horizontal Subnav */}
        <div className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex gap-1.5 overflow-x-auto">
          {navItems
            .filter((item) => !item.adminOnly || canAdmin)
            .map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  section === id ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
        </div>

        <main className="flex-1 p-5 lg:p-6 overflow-y-auto">
          {/* ==================== SECTION 1: PUNTO DE VENTA PC ==================== */}
          {section === 'pos' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 xl:col-span-8 space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <form onSubmit={handleSearchSubmit} className="flex gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-5 h-5 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        data-barcode-capture="true"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Escanea el producto o escribe su nombre aquí..."
                        className="w-full min-h-[50px] pl-11 pr-4 rounded-xl border-2 border-blue-200 focus:border-blue-600 text-base font-medium focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenNewProduct('')}
                      className="min-h-[50px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer shrink-0"
                    >
                      <PackagePlus className="w-5 h-5" />
                      <span>Nuevo producto</span>
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-semibold">
                      <input
                        type="checkbox"
                        checked={zebraBridgeActive}
                        onChange={(e) => onToggleZebraBridge(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-700"
                      />
                      <Radio className="w-4 h-4 text-emerald-600" />
                      <span>Recibir productos escaneados desde el Zebra TC22</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setSection('printers')}
                      className="text-slate-600 hover:text-blue-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-blue-700" />
                      <span>
                        Impresora:{' '}
                        <strong className="text-slate-900">
                          {activePrinter ? activePrinter.name : 'Impresora PC'}
                        </strong>
                      </span>
                    </button>
                  </div>
                </div>

                {/* Categories */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        categoryFilter === cat
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {products.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                    <Package className="w-10 h-10 text-slate-300 mx-auto" />
                    <h2 className="text-base font-bold text-slate-900">Tu inventario está vacío</h2>
                    <p className="text-sm text-slate-500 max-w-md mx-auto">
                      Escanea un código de barras con el Zebra TC22 para dar de alta tu primer producto o carga el catálogo de prueba.
                    </p>
                    <div className="flex items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => onOpenNewProduct('')}
                        className="min-h-[42px] px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer"
                      >
                        Agregar producto
                      </button>
                      {canAdmin && (
                        <button
                          type="button"
                          disabled={seeding}
                          onClick={() => void handleSeedClick()}
                          className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Database className="w-4 h-4 text-blue-700" />
                          <span>{seeding ? 'Cargando...' : 'Cargar catálogo de prueba'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredProducts.map((p) => {
                      const outOfStock = p.stock <= 0;
                      const lowStock = p.stock > 0 && p.stock <= p.minStock;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            playScanBeep();
                            onAddToCart(p, 1);
                          }}
                          className="bg-white border border-slate-200 hover:border-blue-500 rounded-xl p-4 text-left flex flex-col justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer"
                        >
                          <div className="space-y-1">
                            <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                              <span className="truncate">{p.category}</span>
                              <span className="font-mono shrink-0">{p.barcode}</span>
                            </div>
                            <div className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                              {p.name}
                            </div>
                          </div>

                          <div className="flex items-end justify-between gap-2 pt-2 border-t border-slate-100">
                            <div className="text-lg font-extrabold font-mono text-slate-900 tabular-nums">
                              {formatCurrency(p.price)}
                            </div>
                            <div
                              className={`text-xs font-mono font-semibold tabular-nums ${
                                outOfStock
                                  ? 'text-red-700'
                                  : lowStock
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {p.stock} {p.unit}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Active Ticket / Cart */}
              <div className="lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden sticky top-6">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Ticket de venta</h2>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {cart.reduce((acc, i) => acc + i.qty, 0)} artículos · Cajero: {currentUser.name}
                    </p>
                  </div>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearCart}
                      className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                </div>

                {cart.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <ScanBarcode className="w-9 h-9 text-slate-300 mx-auto" />
                    <div className="text-sm font-semibold text-slate-700">Esperando productos</div>
                    <p className="text-xs text-slate-500">
                      Toca un artículo, usa tu lector USB o dispara el escáner del <strong>Zebra TC22</strong> en modo Escáner PC.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                    {cart.map((item) => (
                      <div key={item.productId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {item.name}
                          </div>
                          <div className="text-xs font-mono text-slate-500 tabular-nums">
                            {formatCurrency(item.unitPrice)} × {item.qty} ={' '}
                            <strong className="text-slate-800">{formatCurrency(item.subtotal)}</strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(item.productId, item.qty - 1)}
                            className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                            aria-label="Disminuir"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center font-mono text-xs font-bold tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(item.productId, item.qty + 1)}
                            className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                            aria-label="Aumentar"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFromCart(item.productId)}
                            className="min-h-[34px] min-w-[30px] rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer"
                            aria-label="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-5 bg-slate-50 border-t border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between text-sm text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatCurrency(cartSubtotal)}
                    </span>
                  </div>

                  {/* Quick Discount Presets + Custom $ / % */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="font-semibold">Descuento rápido</span>
                      <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            onChangeDiscountMode('amount');
                            onChangeDiscount(0);
                          }}
                          className={`px-2.5 py-1 text-xs font-bold cursor-pointer ${
                            discountMode === 'amount'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          En $
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeDiscountMode('percent');
                            onChangeDiscount(0);
                          }}
                          className={`px-2.5 py-1 text-xs font-bold cursor-pointer ${
                            discountMode === 'percent'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          En %
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {[0, 5, 10, 15].map((pct) => {
                        const active = discountMode === 'percent' && discount === pct && pct > 0;
                        return (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              if (pct === 0) {
                                onChangeDiscount(0);
                              } else {
                                onChangeDiscountMode('percent');
                                onChangeDiscount(pct);
                              }
                            }}
                            className={`flex-1 min-h-[34px] rounded-lg border text-xs font-bold cursor-pointer ${
                              active
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {pct === 0 ? 'Sin' : `${pct}%`}
                          </button>
                        );
                      })}
                      <input
                        type="number"
                        min="0"
                        max={discountMode === 'percent' ? 100 : undefined}
                        step="1"
                        value={discount || ''}
                        onChange={(e) => {
                          const raw = Math.max(0, Number.parseFloat(e.target.value) || 0);
                          onChangeDiscount(discountMode === 'percent' ? Math.min(100, raw) : raw);
                        }}
                        placeholder={discountMode === 'percent' ? 'Otro %' : 'Otro $'}
                        className="w-20 min-h-[34px] px-2 rounded-lg border border-slate-300 bg-white text-right font-mono text-xs font-bold tabular-nums"
                      />
                    </div>
                    {safeDiscount > 0 && (
                      <div className="text-right font-mono text-xs font-bold text-emerald-700 tabular-nums">
                        Ahorro aplicado: -{formatCurrency(safeDiscount)}
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-slate-200 flex items-baseline justify-between">
                    <span className="text-base font-extrabold text-slate-900">TOTAL</span>
                    <span className="text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
                      {formatCurrency(cartTotal)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={cart.length === 0}
                      onClick={onOpenCheckout}
                      className="w-full min-h-[56px] px-5 rounded-xl bg-emerald-600 text-white text-base font-extrabold hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 transition-colors cursor-pointer shadow-sm"
                    >
                      COBRAR {cart.length > 0 ? formatCurrency(cartTotal) : ''}
                    </button>

                    {cart.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onStartLayawayFromCart();
                          setSection('layaways');
                        }}
                        className="w-full min-h-[44px] px-4 rounded-xl border-2 border-blue-200 bg-blue-50 text-blue-900 text-xs font-extrabold hover:bg-blue-100 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <BookmarkCheck className="w-4 h-4 text-blue-700" />
                        <span>Apartar esta cuenta (dejar anticipo)</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== SECTION 2: INVENTARIO ==================== */}
          {section === 'inventory' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Inventario sincronizado</h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Cualquier alta o surtido con el Zebra TC22 se refleja aquí al instante vía WebSocket.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  {canAdmin && products.length === 0 && (
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={() => void handleSeedClick()}
                      className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Database className="w-4 h-4 text-blue-700" />
                      <span>{seeding ? 'Cargando...' : 'Cargar catálogo de prueba'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenNewProduct('')}
                    className="min-h-[42px] px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <PackagePlus className="w-4 h-4" />
                    <span>Nuevo producto</span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nombre, código de barras o SKU..."
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      Categoría: {c}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer px-2">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => setLowStockOnly(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-700"
                  />
                  Solo stock bajo
                </label>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                        <th className="py-3 px-4">Código de barras</th>
                        <th className="py-3 px-4">Producto</th>
                        <th className="py-3 px-4">Categoría</th>
                        <th className="py-3 px-4 text-right">Precio</th>
                        {canAdmin && <th className="py-3 px-4 text-right">Costo</th>}
                        <th className="py-3 px-4 text-right">Existencia</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredProducts.map((p) => {
                        const low = p.stock <= p.minStock;
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono text-xs text-slate-600">
                              {p.barcode}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900">
                              <div>{p.name}</div>
                              {p.sku && (
                                <div className="text-[11px] font-mono font-normal text-slate-400">
                                  SKU: {p.sku}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">{p.category}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                              {formatCurrency(p.price)}
                            </td>
                            {canAdmin && (
                              <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums">
                                {formatCurrency(p.cost)}
                              </td>
                            )}
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              <span
                                className={`font-bold ${
                                  p.stock <= 0
                                    ? 'text-red-700'
                                    : low
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {p.stock} {p.unit}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void onAdjustStock(p, 1)}
                                  className="min-h-[32px] px-2.5 rounded-md border border-slate-200 hover:bg-emerald-50 hover:border-emerald-300 text-xs font-mono font-semibold text-emerald-800 cursor-pointer"
                                >
                                  +1
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onAdjustStock(p, 10)}
                                  className="min-h-[32px] px-2.5 rounded-md border border-slate-200 hover:bg-emerald-50 hover:border-emerald-300 text-xs font-mono font-semibold text-emerald-800 cursor-pointer"
                                >
                                  +10
                                </button>
                                {canAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onOpenEditProduct(p)}
                                      className="min-h-[32px] min-w-[32px] rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                                      aria-label="Editar producto"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void onDeleteProduct(p.id)}
                                      className="min-h-[32px] min-w-[32px] rounded-md border border-slate-200 hover:bg-red-50 text-red-600 inline-flex items-center justify-center cursor-pointer"
                                      aria-label="Eliminar producto"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredProducts.length === 0 && (
                        <tr>
                          <td colSpan={canAdmin ? 7 : 6} className="py-10 text-center text-sm text-slate-500">
                            No se encontraron productos con los filtros aplicados.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== SECTION 3: VENTAS Y TICKETS ==================== */}
          {section === 'sales' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Ventas y Tickets en Tiempo Real</h1>
                <p className="text-sm text-slate-500 mt-0.5">
                  Registro consolidado de cobros realizados en PC y en el dispositivo Zebra TC22.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-500">Ventas registradas</div>
                  <div className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                    {formatCurrency(salesStats.totalAmount)}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {salesStats.ticketsCount} tickets cobrados
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-500">Cobros en efectivo</div>
                  <div className="text-2xl font-extrabold font-mono text-emerald-700 tabular-nums">
                    {formatCurrency(salesStats.cashAmount)}
                  </div>
                  <div className="text-xs text-slate-500">Caja monetaria</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-500">Tarjeta y Transferencia</div>
                  <div className="text-2xl font-extrabold font-mono text-blue-700 tabular-nums">
                    {formatCurrency(salesStats.digitalAmount)}
                  </div>
                  <div className="text-xs text-slate-500">Pagos electrónicos</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-500">Cobrados en Zebra TC22</div>
                  <div className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                    {salesStats.zebraSalesCount}
                  </div>
                  <div className="text-xs text-slate-500">Sincronizados al instante</div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                        <th className="py-3 px-4">Folio / Fecha</th>
                        <th className="py-3 px-4">Terminal / Cajero</th>
                        <th className="py-3 px-4">Método de pago</th>
                        <th className="py-3 px-4 text-right">Recibido / Cambio</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {sales.map((sale) => (
                        <tr key={sale.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-slate-900">
                              {sale.folio}
                              {sale.status === 'cancelled' && (
                                <span className="ml-2 text-red-700 font-sans font-semibold">
                                  · Cancelada
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500">{formatTimestamp(sale.createdAt)}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {sale.terminalType === 'zebra_tc22' ? 'Zebra TC22' : 'PC Caja'} · {sale.terminalName}
                            </div>
                            <div className="text-slate-500">
                              {sale.cashierName} ({sale.cashierRole === 'admin' ? 'Admin' : 'Cajero'})
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">
                              {PAYMENT_LABELS[sale.paymentMethod]}
                            </div>
                            {sale.paymentReference && (
                              <div className="text-slate-500 font-mono truncate max-w-[160px]">
                                {sale.paymentReference}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                            {sale.paymentMethod === 'efectivo' ? (
                              <>
                                <div>Rec: {formatCurrency(sale.amountReceived)}</div>
                                <div className="text-emerald-700 font-semibold">
                                  Cambio: {formatCurrency(sale.changeGiven)}
                                </div>
                              </>
                            ) : (
                              <span>Exacto</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                            {formatCurrency(sale.total)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedSale(sale)}
                                className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer"
                              >
                                Ver ticket
                              </button>
                              <button
                                type="button"
                                onClick={() => void onReprintSale(sale)}
                                className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-blue-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Reimprimir
                              </button>
                              {canAdmin && sale.status === 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => void onCancelSale(sale.id)}
                                  className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 hover:bg-red-50 text-red-600 inline-flex items-center justify-center cursor-pointer"
                                  title="Cancelar venta"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {sales.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                            Aún no hay ventas registradas. Completa un cobro en PC o Zebra TC22 para verlo aquí.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== SECTION: APARTADOS ==================== */}
          {section === 'layaways' && (
            <LayawaysPanel
              isAdmin={canAdmin}
              products={products}
              layaways={layaways}
              draftFromCart={layawayDraftCart}
              onClearDraftFromCart={onClearLayawayDraft}
              onCreateLayaway={onCreateLayaway}
              onAddPayment={onAddLayawayPayment}
              onUpdateStatus={onUpdateLayawayStatus}
              onDeleteLayaway={onDeleteLayaway}
              onPrintLayaway={onPrintLayaway}
              onNotify={onNotify}
            />
          )}

          {/* ==================== SECTION: REPARACIONES SEMPIRE TECHNOLOGY ==================== */}
          {section === 'repairs' && (
            <RepairNotesPanel
              isAdmin={canAdmin}
              repairs={repairs}
              onCreateRepair={onCreateRepair}
              onUpdateRepair={onUpdateRepair}
              onAddRepairPayment={onAddRepairPayment}
              onDeleteRepair={onDeleteRepair}
              onPrintRepairNote={onPrintRepairNote}
              onNotify={onNotify}
            />
          )}

          {/* ==================== SECTION 4: IMPRESORA TÉRMICA ==================== */}
          {section === 'printers' && (
            <PrinterManagerPanel
              isAdmin={canAdmin}
              pcTerminalCode={pcTerminalCode}
              onChangePcTerminalCode={onChangePcTerminalCode}
              printers={printers}
              printJobs={printJobs}
              storeConfig={storeConfig}
              autoPrintEnabled={autoPrintEnabled}
              onToggleAutoPrint={onToggleAutoPrint}
              onSavePrinter={onSavePrinter}
              onDeletePrinter={onDeletePrinter}
              onExecutePrintTicket={onExecutePrintTicket}
              onNotify={onNotify}
            />
          )}

          {/* ==================== SECTION 5: USUARIOS Y EMPAQUETADO ==================== */}
          {section === 'users' && canAdmin && (
            <UsersAdminPanel
              currentUserId={currentUser.id}
              users={users}
              storeConfig={storeConfig}
              onCreateUser={onCreateUser}
              onUpdateUser={onUpdateUser}
              onDeleteUser={onDeleteUser}
              onSaveStoreConfig={onSaveStoreConfig}
              onNotify={onNotify}
            />
          )}
        </main>
      </div>

      {/* Sale Ticket Detail Modal */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Ticket {selectedSale.folio}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="min-h-[40px] min-w-[40px] -mr-2 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 bg-slate-100 max-h-[65vh] overflow-y-auto">
              <ThermalReceipt
                ticket={{
                  folio: selectedSale.folio,
                  storeHeader: activePrinter?.storeHeader || storeConfig.storeName,
                  storeSubheader:
                    activePrinter?.storeSubheader ||
                    [storeConfig.storeAddress, storeConfig.storePhone].filter(Boolean).join('\n'),
                  footerMessage: activePrinter?.footerMessage || storeConfig.ticketFooter,
                  cashierName: selectedSale.cashierName,
                  sourceTerminal: selectedSale.terminalType,
                  items: selectedSale.items,
                  subtotal: selectedSale.subtotal,
                  discount: selectedSale.discount,
                  total: selectedSale.total,
                  paymentMethod: selectedSale.paymentMethod,
                  amountReceived: selectedSale.amountReceived,
                  changeGiven: selectedSale.changeGiven,
                  paymentReference: selectedSale.paymentReference,
                  paperWidth: activePrinter?.paperWidth || '80mm',
                  timestampLabel: formatTimestamp(selectedSale.createdAt),
                }}
              />
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2.5 bg-white">
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="min-h-[42px] px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  void onReprintSale(selectedSale);
                  setSelectedSale(null);
                }}
                className="min-h-[42px] px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 inline-flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Imprimir en térmica
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
