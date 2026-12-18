import type {
  LayawayItem,
  LayawayRecord,
  LayawayStatus,
  PaperWidth,
  PaymentMethod,
  PosUser,
  PresenceTerminal,
  PrintJob,
  PrinterConnectionType,
  Product,
  ProductUnit,
  RemoteScan,
  RepairNote,
  RepairStatus,
  SaleLineItem,
  SaleRecord,
  StaffRole,
  StoreConfig,
  TerminalType,
  ThermalPrinter,
} from '../types/pos';

const SERVER_URL_STORAGE_KEY = 'zebrapos_server_base_url';

export function getServerBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const saved = window.localStorage.getItem(SERVER_URL_STORAGE_KEY)?.trim() || '';
  return saved.replace(/\/+$/, '');
}

export function setServerBaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) {
    window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
  } else {
    window.localStorage.setItem(SERVER_URL_STORAGE_KEY, clean);
  }
}

export function getWebSocketUrl(): string {
  const customBase = getServerBaseUrl();
  if (customBase) {
    const wsBase = customBase.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return `${wsBase}/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  userId?: string
): Promise<T> {
  const base = getServerBaseUrl();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (userId) {
    headers['x-user-id'] = userId;
  }

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Error del servidor (${res.status})`);
  }
  return data;
}

export interface FullStoreSnapshot {
  products: Product[];
  sales: SaleRecord[];
  layaways: LayawayRecord[];
  repairs: RepairNote[];
  printers: ThermalPrinter[];
  printJobs: PrintJob[];
  remoteScans: RemoteScan[];
  users: PosUser[];
  storeConfig: StoreConfig;
  presence: PresenceTerminal[];
}

export interface ProductInput {
  barcode: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  unit: ProductUnit;
  sku: string;
  active?: boolean;
}

export interface PrinterInput {
  id?: string;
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
}

export const posApi = {
  getLoginUsers() {
    return apiRequest<{ users: Array<{ id: string; name: string; role: StaffRole }>; storeName: string }>(
      '/api/auth/users'
    );
  },

  loginWithPin(userId: string | undefined, pin: string) {
    return apiRequest<{ user: PosUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ userId, pin }),
    });
  },

  getFullState(userId: string) {
    return apiRequest<FullStoreSnapshot>('/api/state', { method: 'GET' }, userId);
  },

  createProduct(input: ProductInput, userId: string) {
    return apiRequest<{ product: Product }>(
      '/api/products',
      { method: 'POST', body: JSON.stringify(input) },
      userId
    );
  },

  updateProduct(productId: string, input: ProductInput, userId: string) {
    return apiRequest<{ product: Product }>(
      `/api/products/${encodeURIComponent(productId)}`,
      { method: 'PUT', body: JSON.stringify(input) },
      userId
    );
  },

  adjustStock(productId: string, delta: number, userId: string) {
    return apiRequest<{ product: Product }>(
      `/api/products/${encodeURIComponent(productId)}/stock`,
      { method: 'PATCH', body: JSON.stringify({ delta }) },
      userId
    );
  },

  deleteProduct(productId: string, userId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/products/${encodeURIComponent(productId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  seedCatalog(userId: string) {
    return apiRequest<{ added: number; products: Product[] }>(
      '/api/seed',
      { method: 'POST' },
      userId
    );
  },

  completeSale(
    payload: {
      items: SaleLineItem[];
      subtotal: number;
      discount: number;
      total: number;
      paymentMethod: PaymentMethod;
      amountReceived: number;
      changeGiven: number;
      paymentReference: string;
      terminalType: TerminalType;
      terminalName: string;
      sendToPcPrinter: boolean;
      targetPcTerminal: string;
      paperWidth: PaperWidth;
      storeHeader: string;
      storeSubheader: string;
      footerMessage: string;
    },
    userId: string
  ) {
    return apiRequest<{ sale: SaleRecord; printJob: PrintJob | null }>(
      '/api/sales',
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    );
  },

  cancelSale(saleId: string, userId: string) {
    return apiRequest<{ sale: SaleRecord }>(
      `/api/sales/${encodeURIComponent(saleId)}/cancel`,
      { method: 'PATCH' },
      userId
    );
  },

  sendRemoteScan(
    payload: { targetTerminal: string; barcode: string; qty: number },
    userId: string
  ) {
    return apiRequest<{ scan: RemoteScan }>(
      '/api/remote-scans',
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    );
  },

  consumeRemoteScan(scanId: string, userId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/remote-scans/${encodeURIComponent(scanId)}/consume`,
      { method: 'PATCH' },
      userId
    );
  },

  queuePrintJob(payload: Partial<PrintJob>, userId: string) {
    return apiRequest<{ printJob: PrintJob }>(
      '/api/print-jobs',
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    );
  },

  updatePrintJobStatus(jobId: string, status: 'printed' | 'failed', userId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/print-jobs/${encodeURIComponent(jobId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      userId
    );
  },

  savePrinter(input: PrinterInput, userId: string) {
    if (input.id) {
      return apiRequest<{ printer: ThermalPrinter }>(
        `/api/printers/${encodeURIComponent(input.id)}`,
        { method: 'PUT', body: JSON.stringify(input) },
        userId
      );
    }
    return apiRequest<{ printer: ThermalPrinter }>(
      '/api/printers',
      { method: 'POST', body: JSON.stringify(input) },
      userId
    );
  },

  deletePrinter(printerId: string, userId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/printers/${encodeURIComponent(printerId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  createUser(payload: { name: string; role: StaffRole; pin: string }, userId: string) {
    return apiRequest<{ user: PosUser }>(
      '/api/users',
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    );
  },

  updateUser(
    targetUserId: string,
    payload: { name?: string; role?: StaffRole; pin?: string; active?: boolean },
    userId: string
  ) {
    return apiRequest<{ user: PosUser }>(
      `/api/users/${encodeURIComponent(targetUserId)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      userId
    );
  },

  deleteUser(targetUserId: string, userId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/users/${encodeURIComponent(targetUserId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  saveStoreConfig(config: StoreConfig, userId: string) {
    return apiRequest<{ storeConfig: StoreConfig }>(
      '/api/config',
      { method: 'PUT', body: JSON.stringify(config) },
      userId
    );
  },

  // Apartados de mercancía
  createLayaway(
    payload: {
      customerName: string;
      customerPhone: string;
      items: LayawayItem[];
      totalAmount: number;
      depositAmount: number;
      notes: string;
      reserveStock?: boolean;
    },
    userId: string
  ) {
    return apiRequest<{ layaway: LayawayRecord }>(
      '/api/layaways',
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    );
  },

  addLayawayPayment(layawayId: string, amount: number, userId: string) {
    return apiRequest<{ layaway: LayawayRecord }>(
      `/api/layaways/${encodeURIComponent(layawayId)}/payment`,
      { method: 'POST', body: JSON.stringify({ amount }) },
      userId
    );
  },

  updateLayawayStatus(layawayId: string, status: LayawayStatus, userId: string) {
    return apiRequest<{ layaway: LayawayRecord }>(
      `/api/layaways/${encodeURIComponent(layawayId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      userId
    );
  },

  deleteLayaway(layawayId: string, userId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/layaways/${encodeURIComponent(layawayId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  // Sempire Technology · Notas de servicio / reparación
  createRepairNote(
    payload: {
      customerName: string;
      customerPhone: string;
      device: string;
      workDone: string;
      totalAmount: number;
      depositAmount: number;
      repairTime: string;
    },
    userId: string
  ) {
    return apiRequest<{ repair: RepairNote }>(
      '/api/repairs',
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    );
  },

  updateRepairNote(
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
    }>,
    userId: string
  ) {
    return apiRequest<{ repair: RepairNote }>(
      `/api/repairs/${encodeURIComponent(repairId)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      userId
    );
  },

  addRepairPayment(repairId: string, amount: number, userId: string) {
    return apiRequest<{ repair: RepairNote }>(
      `/api/repairs/${encodeURIComponent(repairId)}/payment`,
      { method: 'POST', body: JSON.stringify({ amount }) },
      userId
    );
  },

  deleteRepairNote(repairId: string, userId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/repairs/${encodeURIComponent(repairId)}`,
      { method: 'DELETE' },
      userId
    );
  },
};
