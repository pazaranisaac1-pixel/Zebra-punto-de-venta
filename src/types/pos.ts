export type StaffRole = 'admin' | 'cajero';
export type TerminalType = 'pc' | 'zebra_tc22';
export type PaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta';
export type DiscountMode = 'amount' | 'percent';
export type ProductUnit = 'pza' | 'kg' | 'lt' | 'caja' | 'paq';
export type PaperWidth = '58mm' | '80mm';
export type PrinterConnectionType = 'system_driver' | 'webusb' | 'webserial';
export type LayawayStatus = 'active' | 'completed' | 'cancelled';
export type RepairStatus = 'received' | 'in_progress' | 'ready' | 'delivered';

export interface LayawayItem {
  productId?: string;
  barcode?: string;
  name: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
}

export interface LayawayRecord {
  id: string;
  folio: string;
  customerName: string;
  customerPhone: string;
  items: LayawayItem[];
  totalAmount: number;
  depositAmount: number;
  remainingBalance: number;
  notes: string;
  status: LayawayStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RepairNote {
  id: string;
  folio: string;
  customerName: string;
  customerPhone: string;
  device: string;
  workDone: string;
  totalAmount: number;
  depositAmount: number;
  remainingBalance: number;
  repairTime: string;
  status: RepairStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PosUser {
  id: string;
  name: string;
  role: StaffRole;
  active: boolean;
  pin?: string;
  createdAt?: string;
}

export interface Product {
  id: string;
  barcode: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  unit: ProductUnit;
  sku: string;
  active: boolean;
  updatedBy: string;
  updatedAt?: string;
}

export interface CartItem {
  productId: string;
  barcode: string;
  name: string;
  unit: ProductUnit;
  qty: number;
  unitPrice: number;
  subtotal: number;
  maxStock: number;
}

export interface SaleLineItem {
  productId: string;
  barcode: string;
  name: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
}

export interface SaleRecord {
  id: string;
  folio: string;
  terminalType: TerminalType;
  terminalName: string;
  cashierId: string;
  cashierName: string;
  cashierRole: StaffRole;
  items: SaleLineItem[];
  itemCount: number;
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  changeGiven: number;
  paymentReference: string;
  status: 'completed' | 'cancelled';
  createdAt?: string;
}

export interface PrintJob {
  id: string;
  saleId: string;
  folio: string;
  sourceTerminal: TerminalType;
  targetTerminal: string;
  storeHeader: string;
  storeSubheader: string;
  footerMessage: string;
  cashierName: string;
  items: SaleLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  changeGiven: number;
  paymentReference: string;
  paperWidth: PaperWidth;
  status: 'pending' | 'printed' | 'failed';
  createdAt?: string;
}

export interface RemoteScan {
  id: string;
  targetTerminal: string;
  barcode: string;
  qty: number;
  scannedByName: string;
  status: 'pending' | 'consumed';
  createdAt?: string;
}

export interface ThermalPrinter {
  id: string;
  name: string;
  connectionType: PrinterConnectionType;
  paperWidth: PaperWidth;
  autoPrintRemote: boolean;
  autoCut: boolean;
  openDrawer: boolean;
  terminalCode: string;
  storeHeader: string;
  storeSubheader: string;
  footerMessage: string;
  isDefault: boolean;
  updatedAt?: string;
}

export interface StoreConfig {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  ticketFooter: string;
}

export interface PresenceTerminal {
  terminalType: TerminalType;
  terminalCode: string;
  userName: string;
}

export interface ToastNotice {
  id: string;
  title: string;
  detail?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
};

export const UNIT_LABELS: Record<ProductUnit, string> = {
  pza: 'Pieza',
  kg: 'Kilogramo',
  lt: 'Litro',
  caja: 'Caja',
  paq: 'Paquete',
};

export const CONNECTION_LABELS: Record<PrinterConnectionType, string> = {
  system_driver: 'Cable USB (Controlador PC)',
  webusb: 'WebUSB Directo (ESC/POS)',
  webserial: 'Puerto Serial / COM (ESC/POS)',
};

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatTimestamp(iso?: string | null): string {
  if (!iso) return 'Ahora';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Ahora';
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function sanitizeBarcode(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_\-.]/g, '')
    .slice(0, 64);
}

export function sanitizeCodeId(raw: string, maxLen = 32): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLen);
  return cleaned || 'PC-01';
}
