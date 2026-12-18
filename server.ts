import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const APP_DIR =
  process.env.POS_APP_DIR ||
  (typeof import.meta !== 'undefined' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd());
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type UserRole = 'admin' | 'cajero';
type TerminalType = 'pc' | 'zebra_tc22';
type PaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta';
type ProductUnit = 'pza' | 'kg' | 'lt' | 'caja' | 'paq';
type PaperWidth = '58mm' | '80mm';
type PrinterConnectionType = 'system_driver' | 'webusb' | 'webserial';
type LayawayStatus = 'active' | 'completed' | 'cancelled';
type RepairStatus = 'received' | 'in_progress' | 'ready' | 'delivered';

interface LayawayItem {
  productId?: string;
  barcode?: string;
  name: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
}

interface LayawayRecord {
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

interface RepairNote {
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

interface PosUser {
  id: string;
  name: string;
  role: UserRole;
  pin: string;
  active: boolean;
  createdAt: string;
}

interface Product {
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
  updatedAt: string;
}

interface SaleLineItem {
  productId: string;
  barcode: string;
  name: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
}

interface SaleRecord {
  id: string;
  folio: string;
  terminalType: TerminalType;
  terminalName: string;
  cashierId: string;
  cashierName: string;
  cashierRole: UserRole;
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
  createdAt: string;
}

interface PrintJob {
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
  createdAt: string;
}

interface RemoteScan {
  id: string;
  targetTerminal: string;
  barcode: string;
  qty: number;
  scannedByName: string;
  status: 'pending' | 'consumed';
  createdAt: string;
}

interface ThermalPrinter {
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
  updatedAt: string;
}

interface StoreConfig {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  ticketFooter: string;
}

interface StoreData {
  users: PosUser[];
  products: Product[];
  sales: SaleRecord[];
  layaways: LayawayRecord[];
  repairs: RepairNote[];
  printers: ThermalPrinter[];
  printJobs: PrintJob[];
  remoteScans: RemoteScan[];
  storeConfig: StoreConfig;
}

interface ConnectedClient {
  ws: WebSocket;
  terminalType: TerminalType;
  terminalCode: string;
  userName: string;
}

const DATA_DIR = process.env.POS_DATA_DIR || path.resolve(APP_DIR, 'data');
const DATA_FILE = path.join(DATA_DIR, 'pos-store.json');

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function genFolio(prefix = 'VTA'): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${y}${m}${d}-${seq}`;
}

function sanitizeBarcode(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-.]/g, '')
    .slice(0, 64);
}

function sanitizeTerminalCode(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return cleaned || 'PC-01';
}

function createDefaultProducts(): Product[] {
  const now = new Date().toISOString();
  const seed: Array<Omit<Product, 'id' | 'active' | 'updatedBy' | 'updatedAt'>> = [
    { barcode: '7509001000011', name: 'Serie LED Decorativa 10m', category: 'Temporada', price: 145.0, cost: 85.0, stock: 20, minStock: 5, unit: 'pza', sku: 'TMP-001' },
    { barcode: '7509001000028', name: 'Taza Térmica de Regalo', category: 'Temporada', price: 120.0, cost: 68.0, stock: 15, minStock: 4, unit: 'pza', sku: 'TMP-002' },
    { barcode: '7509001000035', name: 'Funda Uso Rudo Celular', category: 'Celulares', price: 110.0, cost: 52.0, stock: 25, minStock: 6, unit: 'pza', sku: 'CEL-003' },
    { barcode: '7509001000042', name: 'Mica Cristal Templado 9D', category: 'Celulares', price: 60.0, cost: 18.0, stock: 40, minStock: 10, unit: 'pza', sku: 'CEL-004' },
    { barcode: '7509001000059', name: 'Cable USB-C Carga Rápida 1m', category: 'Electrónica', price: 95.0, cost: 42.0, stock: 30, minStock: 8, unit: 'pza', sku: 'ELE-005' },
    { barcode: '7509001000066', name: 'Audífonos Inalámbricos BT', category: 'Electrónica', price: 240.0, cost: 135.0, stock: 12, minStock: 4, unit: 'pza', sku: 'ELE-006' },
    { barcode: '7509001000073', name: 'Control Inalámbrico Gamer', category: 'Videojuegos', price: 480.0, cost: 290.0, stock: 8, minStock: 3, unit: 'pza', sku: 'VID-007' },
    { barcode: '7509001000080', name: 'Mouse Óptico Gamer RGB', category: 'Cómputo', price: 195.0, cost: 105.0, stock: 10, minStock: 3, unit: 'pza', sku: 'CMP-008' },
  ];
  return seed.map((item, idx) => ({
    ...item,
    id: `prod_seed_${idx + 1}`,
    active: true,
    updatedBy: 'Sistema',
    updatedAt: now,
  }));
}

function createInitialStore(): StoreData {
  const now = new Date().toISOString();
  return {
    users: [
      { id: 'usr_admin', name: 'Administrador', role: 'admin', pin: '1234', active: true, createdAt: now },
      { id: 'usr_cajero_1', name: 'Cajero 1', role: 'cajero', pin: '0000', active: true, createdAt: now },
    ],
    products: [],
    sales: [],
    layaways: [],
    repairs: [],
    printers: [
      {
        id: 'prt_pc_default',
        name: 'Impresora Térmica Caja PC',
        connectionType: 'system_driver',
        paperWidth: '80mm',
        autoPrintRemote: true,
        autoCut: true,
        openDrawer: false,
        terminalCode: 'PC-01',
        storeHeader: 'Sempire Ecatepec',
        storeSubheader: 'Artículos de temporada · Ecatepec, Edo. de México',
        footerMessage: '¡Gracias por su compra! Conserve su ticket.',
        isDefault: true,
        updatedAt: now,
      },
    ],
    printJobs: [],
    remoteScans: [],
    storeConfig: {
      storeName: 'Sempire Ecatepec',
      storeAddress: 'Artículos de temporada · Ecatepec, Edo. de México',
      storePhone: '',
      ticketFooter: '¡Gracias por su compra! Conserve su ticket.',
    },
  };
}

function loadStore(): StoreData {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as Partial<StoreData>;
      const fallback = createInitialStore();
      return {
        users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : fallback.users,
        products: Array.isArray(parsed.products) ? parsed.products : fallback.products,
        sales: Array.isArray(parsed.sales) ? parsed.sales : [],
        layaways: Array.isArray(parsed.layaways) ? parsed.layaways : [],
        repairs: Array.isArray(parsed.repairs) ? parsed.repairs : [],
        printers: Array.isArray(parsed.printers) && parsed.printers.length > 0 ? parsed.printers : fallback.printers,
        printJobs: Array.isArray(parsed.printJobs) ? parsed.printJobs : [],
        remoteScans: Array.isArray(parsed.remoteScans) ? parsed.remoteScans : [],
        storeConfig: parsed.storeConfig || fallback.storeConfig,
      };
    }
  } catch (err) {
    console.error('Error cargando pos-store.json, usando estado inicial:', err);
  }
  const initial = createInitialStore();
  saveStore(initial);
  return initial;
}

function saveStore(data: StoreData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error guardando pos-store.json:', err);
  }
}

const store: StoreData = loadStore();
const clients = new Set<ConnectedClient>();

function getPresenceSummary() {
  const terminals: Array<{ terminalType: TerminalType; terminalCode: string; userName: string }> = [];
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) {
      terminals.push({
        terminalType: c.terminalType,
        terminalCode: c.terminalCode,
        userName: c.userName,
      });
    }
  }
  return terminals;
}

function broadcast(type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload, ts: Date.now() });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(message);
    }
  }
}

function sanitizeUsersForClient(includePins: boolean) {
  return store.users.map((u) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    ...(includePins ? { pin: u.pin } : {}),
  }));
}

function getRequesterUser(req: express.Request): PosUser | null {
  const userId = req.header('x-user-id');
  if (!userId) return null;
  return store.users.find((u) => u.id === userId && u.active) || null;
}

function requireAdmin(req: express.Request, res: express.Response): PosUser | null {
  const user = getRequesterUser(req);
  if (!user || user.role !== 'admin') {
    res.status(403).json({ error: 'Acción permitida solo para Administrador.' });
    return null;
  }
  return user;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      ws,
      terminalType: 'pc',
      terminalCode: 'PC-01',
      userName: 'Conectando...',
    };
    clients.add(client);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          terminalType?: TerminalType;
          terminalCode?: string;
          userName?: string;
        };
        if (msg.type === 'presence:hello') {
          client.terminalType = msg.terminalType === 'zebra_tc22' ? 'zebra_tc22' : 'pc';
          client.terminalCode = sanitizeTerminalCode(msg.terminalCode || 'PC-01');
          client.userName = String(msg.userName || 'Usuario').slice(0, 60);
          broadcast('presence:updated', getPresenceSummary());
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      clients.delete(client);
      broadcast('presence:updated', getPresenceSummary());
    });

    ws.send(
      JSON.stringify({
        type: 'presence:updated',
        payload: getPresenceSummary(),
        ts: Date.now(),
      })
    );
  });

  // ==================== REST API ====================

  // Public list of active accounts (name + role only, no PINs) for quick login screen
  app.get('/api/auth/users', (_req, res) => {
    res.json({
      users: store.users
        .filter((u) => u.active)
        .map((u) => ({ id: u.id, name: u.name, role: u.role })),
      storeName: store.storeConfig.storeName,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { userId, pin } = req.body as { userId?: string; pin?: string };
    const cleanPin = String(pin || '').trim();
    const user = userId
      ? store.users.find((u) => u.id === userId && u.active)
      : store.users.find((u) => u.pin === cleanPin && u.active);

    if (!user || user.pin !== cleanPin) {
      res.status(401).json({ error: 'PIN incorrecto. Verifica e intenta de nuevo.' });
      return;
    }

    res.json({
      user: { id: user.id, name: user.name, role: user.role, active: user.active },
    });
  });

  // Full store state sync (used on initial boot and WebSocket reconnect)
  app.get('/api/state', (req, res) => {
    const requester = getRequesterUser(req);
    const isAdmin = requester?.role === 'admin';
    res.json({
      products: store.products,
      sales: store.sales.slice(0, 120),
      layaways: store.layaways.slice(0, 150),
      repairs: store.repairs.slice(0, 150),
      printers: store.printers,
      printJobs: store.printJobs.slice(0, 50),
      remoteScans: store.remoteScans.slice(0, 40),
      users: sanitizeUsersForClient(isAdmin),
      storeConfig: store.storeConfig,
      presence: getPresenceSummary(),
    });
  });

  // Products
  app.post('/api/products', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const body = req.body as Partial<Product>;
    const barcode = sanitizeBarcode(body.barcode);
    const name = String(body.name || '').trim().slice(0, 120);
    if (!barcode || !name) {
      res.status(400).json({ error: 'Código de barras y nombre son obligatorios.' });
      return;
    }
    if (store.products.some((p) => p.barcode.toLowerCase() === barcode.toLowerCase())) {
      res.status(409).json({ error: `Ya existe un producto con el código ${barcode}.` });
      return;
    }

    const product: Product = {
      id: genId('prod'),
      barcode,
      name,
      category: String(body.category || 'General').trim().slice(0, 60) || 'General',
      price: Math.max(0, Number(body.price) || 0),
      cost: Math.max(0, Number(body.cost) || 0),
      stock: Math.max(0, Number(body.stock) || 0),
      minStock: Math.max(0, Number(body.minStock) || 0),
      unit: (['pza', 'kg', 'lt', 'caja', 'paq'].includes(String(body.unit)) ? body.unit : 'pza') as ProductUnit,
      sku: String(body.sku || '').trim().slice(0, 40),
      active: true,
      updatedBy: user.name,
      updatedAt: new Date().toISOString(),
    };

    store.products.unshift(product);
    saveStore(store);
    broadcast('product:created', product);
    res.status(201).json({ product });
  });

  app.put('/api/products/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const idx = store.products.findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    const body = req.body as Partial<Product>;
    const barcode = sanitizeBarcode(body.barcode || store.products[idx].barcode);
    const updated: Product = {
      ...store.products[idx],
      barcode,
      name: String(body.name || store.products[idx].name).trim().slice(0, 120),
      category: String(body.category || store.products[idx].category).trim().slice(0, 60),
      price: Math.max(0, Number(body.price ?? store.products[idx].price)),
      cost: Math.max(0, Number(body.cost ?? store.products[idx].cost)),
      stock: Math.max(0, Number(body.stock ?? store.products[idx].stock)),
      minStock: Math.max(0, Number(body.minStock ?? store.products[idx].minStock)),
      unit: (['pza', 'kg', 'lt', 'caja', 'paq'].includes(String(body.unit))
        ? body.unit
        : store.products[idx].unit) as ProductUnit,
      sku: String(body.sku ?? store.products[idx].sku).trim().slice(0, 40),
      updatedBy: admin.name,
      updatedAt: new Date().toISOString(),
    };
    store.products[idx] = updated;
    saveStore(store);
    broadcast('product:updated', updated);
    res.json({ product: updated });
  });

  app.patch('/api/products/:id/stock', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const idx = store.products.findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    const delta = Number((req.body as { delta?: number }).delta || 0);
    const nextStock = Math.max(0, Number((store.products[idx].stock + delta).toFixed(3)));
    store.products[idx] = {
      ...store.products[idx],
      stock: nextStock,
      updatedBy: user.name,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    broadcast('product:updated', store.products[idx]);
    res.json({ product: store.products[idx] });
  });

  app.delete('/api/products/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const prevLen = store.products.length;
    store.products = store.products.filter((p) => p.id !== req.params.id);
    if (store.products.length !== prevLen) {
      saveStore(store);
      broadcast('product:deleted', { id: req.params.id });
    }
    res.json({ ok: true });
  });

  app.post('/api/seed', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const defaults = createDefaultProducts();
    let added = 0;
    for (const item of defaults) {
      if (!store.products.some((p) => p.barcode === item.barcode)) {
        store.products.push(item);
        added++;
      }
    }
    saveStore(store);
    broadcast('products:synced', store.products);
    res.json({ added, products: store.products });
  });

  // Sales Checkout (Atomic stock deduction + print job dispatch + WS broadcast)
  app.post('/api/sales', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }

    const body = req.body as {
      items?: SaleLineItem[];
      subtotal?: number;
      discount?: number;
      total?: number;
      paymentMethod?: PaymentMethod;
      amountReceived?: number;
      changeGiven?: number;
      paymentReference?: string;
      terminalType?: TerminalType;
      terminalName?: string;
      sendToPcPrinter?: boolean;
      targetPcTerminal?: string;
      paperWidth?: PaperWidth;
      storeHeader?: string;
      storeSubheader?: string;
      footerMessage?: string;
    };

    const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'El carrito está vacío.' });
      return;
    }

    const now = new Date().toISOString();
    const saleId = genId('sale');
    const folio = genFolio();
    const paymentMethod: PaymentMethod = ['efectivo', 'transferencia', 'tarjeta'].includes(
      String(body.paymentMethod)
    )
      ? (body.paymentMethod as PaymentMethod)
      : 'efectivo';

    const subtotal = Math.max(0, Number(body.subtotal || 0));
    const discount = Math.max(0, Number(body.discount || 0));
    const total = Math.max(0, Number(body.total ?? Math.max(0, subtotal - discount)));
    const amountReceived =
      paymentMethod === 'efectivo' ? Math.max(0, Number(body.amountReceived || 0)) : total;
    const changeGiven =
      paymentMethod === 'efectivo'
        ? Math.max(0, Number((amountReceived - total).toFixed(2)))
        : 0;

    if (paymentMethod === 'efectivo' && amountReceived + 0.001 < total) {
      res.status(400).json({ error: 'El monto recibido en efectivo es menor al total.' });
      return;
    }

    const sale: SaleRecord = {
      id: saleId,
      folio,
      terminalType: body.terminalType === 'zebra_tc22' ? 'zebra_tc22' : 'pc',
      terminalName: String(body.terminalName || 'PC-01').slice(0, 60),
      cashierId: user.id,
      cashierName: user.name,
      cashierRole: user.role,
      items,
      itemCount: items.reduce((acc, it) => acc + Math.max(1, it.qty), 0),
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(discount.toFixed(2)),
      total: Number(total.toFixed(2)),
      paymentMethod,
      amountReceived: Number(amountReceived.toFixed(2)),
      changeGiven: Number(changeGiven.toFixed(2)),
      paymentReference: String(body.paymentReference || '').trim().slice(0, 80),
      status: 'completed',
      createdAt: now,
    };

    // Deduct stock atomically
    const updatedProducts: Product[] = [];
    for (const line of items) {
      const idx = store.products.findIndex((p) => p.id === line.productId);
      if (idx >= 0) {
        store.products[idx] = {
          ...store.products[idx],
          stock: Math.max(0, Number((store.products[idx].stock - line.qty).toFixed(3))),
          updatedBy: user.name,
          updatedAt: now,
        };
        updatedProducts.push(store.products[idx]);
      }
    }

    store.sales.unshift(sale);
    if (store.sales.length > 500) store.sales.length = 500;

    // Dispatch Thermal Print Job to wired PC printer
    let printJob: PrintJob | null = null;
    if (body.sendToPcPrinter !== false) {
      printJob = {
        id: genId('pjob'),
        saleId,
        folio,
        sourceTerminal: sale.terminalType,
        targetTerminal: sanitizeTerminalCode(body.targetPcTerminal || 'PC-01'),
        storeHeader: String(body.storeHeader || store.storeConfig.storeName).slice(0, 120),
        storeSubheader: String(
          body.storeSubheader ??
            [store.storeConfig.storeAddress, store.storeConfig.storePhone].filter(Boolean).join('\n')
        ).slice(0, 160),
        footerMessage: String(body.footerMessage || store.storeConfig.ticketFooter).slice(0, 160),
        cashierName: user.name,
        items,
        subtotal: sale.subtotal,
        discount: sale.discount,
        total: sale.total,
        paymentMethod: sale.paymentMethod,
        amountReceived: sale.amountReceived,
        changeGiven: sale.changeGiven,
        paymentReference: sale.paymentReference,
        paperWidth: body.paperWidth === '58mm' ? '58mm' : '80mm',
        status: 'pending',
        createdAt: now,
      };
      store.printJobs.unshift(printJob);
      if (store.printJobs.length > 100) store.printJobs.length = 100;
    }

    saveStore(store);

    broadcast('sale:created', sale);
    if (updatedProducts.length > 0) {
      broadcast('products:batchUpdated', updatedProducts);
    }
    if (printJob) {
      broadcast('printJob:created', printJob);
    }

    res.status(201).json({ sale, printJob });
  });

  app.patch('/api/sales/:id/cancel', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const idx = store.sales.findIndex((s) => s.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Venta no encontrada.' });
      return;
    }
    store.sales[idx] = { ...store.sales[idx], status: 'cancelled' };
    saveStore(store);
    broadcast('sale:updated', store.sales[idx]);
    res.json({ sale: store.sales[idx] });
  });

  // ==================== APARTADOS DE MERCANCÍA (Sempire Ecatepec) ====================
  app.post('/api/layaways', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const body = req.body as {
      customerName?: string;
      customerPhone?: string;
      items?: LayawayItem[];
      totalAmount?: number;
      depositAmount?: number;
      notes?: string;
      reserveStock?: boolean;
    };

    const customerName = String(body.customerName || '').trim().slice(0, 100);
    const items = Array.isArray(body.items) ? body.items.slice(0, 60) : [];
    if (!customerName || items.length === 0) {
      res.status(400).json({ error: 'Nombre del cliente y al menos un artículo son obligatorios.' });
      return;
    }

    const computedTotal = items.reduce((acc, it) => acc + Math.max(0, Number(it.subtotal) || 0), 0);
    const totalAmount = Math.max(0, Number(body.totalAmount ?? computedTotal));
    const depositAmount = Math.min(totalAmount, Math.max(0, Number(body.depositAmount) || 0));
    const remainingBalance = Math.max(0, Number((totalAmount - depositAmount).toFixed(2)));
    const now = new Date().toISOString();

    const layaway: LayawayRecord = {
      id: genId('apa'),
      folio: genFolio('APA'),
      customerName,
      customerPhone: String(body.customerPhone || '').trim().slice(0, 30),
      items,
      totalAmount: Number(totalAmount.toFixed(2)),
      depositAmount: Number(depositAmount.toFixed(2)),
      remainingBalance,
      notes: String(body.notes || '').trim().slice(0, 240),
      status: remainingBalance <= 0 ? 'completed' : 'active',
      createdBy: user.name,
      createdAt: now,
      updatedAt: now,
    };

    const updatedProducts: Product[] = [];
    if (body.reserveStock !== false) {
      for (const line of items) {
        if (!line.productId) continue;
        const idx = store.products.findIndex((p) => p.id === line.productId);
        if (idx >= 0) {
          store.products[idx] = {
            ...store.products[idx],
            stock: Math.max(0, Number((store.products[idx].stock - Math.max(1, line.qty)).toFixed(3))),
            updatedBy: user.name,
            updatedAt: now,
          };
          updatedProducts.push(store.products[idx]);
        }
      }
    }

    store.layaways.unshift(layaway);
    if (store.layaways.length > 300) store.layaways.length = 300;
    saveStore(store);

    broadcast('layaway:created', layaway);
    if (updatedProducts.length > 0) {
      broadcast('products:batchUpdated', updatedProducts);
    }
    res.status(201).json({ layaway });
  });

  app.post('/api/layaways/:id/payment', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const idx = store.layaways.findIndex((l) => l.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Apartado no encontrado.' });
      return;
    }
    const amount = Math.max(0, Number((req.body as { amount?: number }).amount || 0));
    if (amount <= 0) {
      res.status(400).json({ error: 'Ingresa un monto de abono válido.' });
      return;
    }
    const current = store.layaways[idx];
    const nextDeposit = Math.min(current.totalAmount, Number((current.depositAmount + amount).toFixed(2)));
    const nextRemaining = Math.max(0, Number((current.totalAmount - nextDeposit).toFixed(2)));
    const updated: LayawayRecord = {
      ...current,
      depositAmount: nextDeposit,
      remainingBalance: nextRemaining,
      status: nextRemaining <= 0 ? 'completed' : current.status,
      updatedAt: new Date().toISOString(),
    };
    store.layaways[idx] = updated;
    saveStore(store);
    broadcast('layaway:updated', updated);
    res.json({ layaway: updated });
  });

  app.patch('/api/layaways/:id/status', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const idx = store.layaways.findIndex((l) => l.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Apartado no encontrado.' });
      return;
    }
    const status = (req.body as { status?: LayawayStatus }).status;
    if (status !== 'active' && status !== 'completed' && status !== 'cancelled') {
      res.status(400).json({ error: 'Estado de apartado inválido.' });
      return;
    }
    const updated: LayawayRecord = {
      ...store.layaways[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    store.layaways[idx] = updated;
    saveStore(store);
    broadcast('layaway:updated', updated);
    res.json({ layaway: updated });
  });

  app.delete('/api/layaways/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    store.layaways = store.layaways.filter((l) => l.id !== req.params.id);
    saveStore(store);
    broadcast('layaway:deleted', { id: req.params.id });
    res.json({ ok: true });
  });

  // ==================== SEMPIRE TECHNOLOGY · NOTAS DE SERVICIO / REPARACIÓN ====================
  app.post('/api/repairs', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const body = req.body as Partial<RepairNote>;
    const customerName = String(body.customerName || '').trim().slice(0, 100);
    const device = String(body.device || '').trim().slice(0, 120);
    const workDone = String(body.workDone || '').trim().slice(0, 320);

    if (!customerName || !device || !workDone) {
      res.status(400).json({ error: 'Cliente, equipo y trabajo/falla son obligatorios.' });
      return;
    }

    const totalAmount = Math.max(0, Number(body.totalAmount) || 0);
    const depositAmount = Math.min(totalAmount, Math.max(0, Number(body.depositAmount) || 0));
    const remainingBalance = Math.max(0, Number((totalAmount - depositAmount).toFixed(2)));
    const now = new Date().toISOString();

    const repair: RepairNote = {
      id: genId('srv'),
      folio: genFolio('SRV'),
      customerName,
      customerPhone: String(body.customerPhone || '').trim().slice(0, 30),
      device,
      workDone,
      totalAmount: Number(totalAmount.toFixed(2)),
      depositAmount: Number(depositAmount.toFixed(2)),
      remainingBalance,
      repairTime: String(body.repairTime || 'Por confirmar').trim().slice(0, 80) || 'Por confirmar',
      status: 'received',
      createdBy: user.name,
      createdAt: now,
      updatedAt: now,
    };

    store.repairs.unshift(repair);
    if (store.repairs.length > 300) store.repairs.length = 300;
    saveStore(store);
    broadcast('repair:created', repair);
    res.status(201).json({ repair });
  });

  app.put('/api/repairs/:id', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const idx = store.repairs.findIndex((r) => r.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Nota de reparación no encontrada.' });
      return;
    }
    const current = store.repairs[idx];
    const body = req.body as Partial<RepairNote>;
    const totalAmount = Math.max(0, Number(body.totalAmount ?? current.totalAmount));
    const depositAmount = Math.min(totalAmount, Math.max(0, Number(body.depositAmount ?? current.depositAmount)));
    const remainingBalance = Math.max(0, Number((totalAmount - depositAmount).toFixed(2)));
    const validStatuses: RepairStatus[] = ['received', 'in_progress', 'ready', 'delivered'];
    const status = validStatuses.includes(body.status as RepairStatus)
      ? (body.status as RepairStatus)
      : current.status;

    const updated: RepairNote = {
      ...current,
      customerName: String(body.customerName ?? current.customerName).trim().slice(0, 100),
      customerPhone: String(body.customerPhone ?? current.customerPhone).trim().slice(0, 30),
      device: String(body.device ?? current.device).trim().slice(0, 120),
      workDone: String(body.workDone ?? current.workDone).trim().slice(0, 320),
      totalAmount: Number(totalAmount.toFixed(2)),
      depositAmount: Number(depositAmount.toFixed(2)),
      remainingBalance,
      repairTime: String(body.repairTime ?? current.repairTime).trim().slice(0, 80),
      status,
      updatedAt: new Date().toISOString(),
    };

    store.repairs[idx] = updated;
    saveStore(store);
    broadcast('repair:updated', updated);
    res.json({ repair: updated });
  });

  app.post('/api/repairs/:id/payment', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const idx = store.repairs.findIndex((r) => r.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Nota de reparación no encontrada.' });
      return;
    }
    const amount = Math.max(0, Number((req.body as { amount?: number }).amount || 0));
    if (amount <= 0) {
      res.status(400).json({ error: 'Ingresa un monto válido.' });
      return;
    }
    const current = store.repairs[idx];
    const nextDeposit = Math.min(current.totalAmount, Number((current.depositAmount + amount).toFixed(2)));
    const nextRemaining = Math.max(0, Number((current.totalAmount - nextDeposit).toFixed(2)));
    const updated: RepairNote = {
      ...current,
      depositAmount: nextDeposit,
      remainingBalance: nextRemaining,
      updatedAt: new Date().toISOString(),
    };
    store.repairs[idx] = updated;
    saveStore(store);
    broadcast('repair:updated', updated);
    res.json({ repair: updated });
  });

  app.delete('/api/repairs/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    store.repairs = store.repairs.filter((r) => r.id !== req.params.id);
    saveStore(store);
    broadcast('repair:deleted', { id: req.params.id });
    res.json({ ok: true });
  });

  // Remote Scans Bridge (Zebra TC22 -> PC active cart)
  app.post('/api/remote-scans', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const body = req.body as { targetTerminal?: string; barcode?: string; qty?: number };
    const barcode = sanitizeBarcode(body.barcode);
    if (!barcode) {
      res.status(400).json({ error: 'Código de barras inválido.' });
      return;
    }
    const scan: RemoteScan = {
      id: genId('scan'),
      targetTerminal: sanitizeTerminalCode(body.targetTerminal || 'PC-01'),
      barcode,
      qty: Math.max(1, Math.min(999, Math.round(Number(body.qty) || 1))),
      scannedByName: user.name,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.remoteScans.unshift(scan);
    if (store.remoteScans.length > 80) store.remoteScans.length = 80;
    saveStore(store);
    broadcast('remoteScan:created', scan);
    res.status(201).json({ scan });
  });

  app.patch('/api/remote-scans/:id/consume', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const idx = store.remoteScans.findIndex((s) => s.id === req.params.id);
    if (idx >= 0) {
      store.remoteScans[idx] = { ...store.remoteScans[idx], status: 'consumed' };
      saveStore(store);
      broadcast('remoteScan:updated', store.remoteScans[idx]);
    }
    res.json({ ok: true });
  });

  // Print Jobs Queue
  app.post('/api/print-jobs', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const body = req.body as Partial<PrintJob>;
    const job: PrintJob = {
      id: genId('pjob'),
      saleId: String(body.saleId || 'reprint'),
      folio: String(body.folio || genFolio()).slice(0, 32),
      sourceTerminal: body.sourceTerminal === 'zebra_tc22' ? 'zebra_tc22' : 'pc',
      targetTerminal: sanitizeTerminalCode(body.targetTerminal || 'PC-01'),
      storeHeader: String(body.storeHeader || store.storeConfig.storeName).slice(0, 120),
      storeSubheader: String(body.storeSubheader || '').slice(0, 160),
      footerMessage: String(body.footerMessage || store.storeConfig.ticketFooter).slice(0, 160),
      cashierName: String(body.cashierName || user.name).slice(0, 80),
      items: Array.isArray(body.items) ? body.items.slice(0, 100) : [],
      subtotal: Number(body.subtotal || 0),
      discount: Number(body.discount || 0),
      total: Number(body.total || 0),
      paymentMethod: (body.paymentMethod || 'efectivo') as PaymentMethod,
      amountReceived: Number(body.amountReceived || 0),
      changeGiven: Number(body.changeGiven || 0),
      paymentReference: String(body.paymentReference || '').slice(0, 80),
      paperWidth: body.paperWidth === '58mm' ? '58mm' : '80mm',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.printJobs.unshift(job);
    if (store.printJobs.length > 100) store.printJobs.length = 100;
    saveStore(store);
    broadcast('printJob:created', job);
    res.status(201).json({ printJob: job });
  });

  app.patch('/api/print-jobs/:id/status', (req, res) => {
    const user = getRequesterUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    const status = (req.body as { status?: string }).status;
    if (status !== 'printed' && status !== 'failed') {
      res.status(400).json({ error: 'Estado inválido.' });
      return;
    }
    const idx = store.printJobs.findIndex((j) => j.id === req.params.id);
    if (idx >= 0) {
      store.printJobs[idx] = { ...store.printJobs[idx], status };
      saveStore(store);
      broadcast('printJob:updated', store.printJobs[idx]);
    }
    res.json({ ok: true });
  });

  // Thermal Printers CRUD
  app.post('/api/printers', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const body = req.body as Partial<ThermalPrinter>;
    const isDefault = Boolean(body.isDefault);
    if (isDefault) {
      store.printers = store.printers.map((p) => ({ ...p, isDefault: false }));
    }
    const printer: ThermalPrinter = {
      id: genId('prt'),
      name: String(body.name || 'Impresora Térmica').trim().slice(0, 80),
      connectionType: (['system_driver', 'webusb', 'webserial'].includes(String(body.connectionType))
        ? body.connectionType
        : 'system_driver') as PrinterConnectionType,
      paperWidth: body.paperWidth === '58mm' ? '58mm' : '80mm',
      autoPrintRemote: body.autoPrintRemote !== false,
      autoCut: body.autoCut !== false,
      openDrawer: Boolean(body.openDrawer),
      terminalCode: sanitizeTerminalCode(body.terminalCode || 'PC-01'),
      storeHeader: String(body.storeHeader || store.storeConfig.storeName).trim().slice(0, 120),
      storeSubheader: String(body.storeSubheader || '').trim().slice(0, 160),
      footerMessage: String(body.footerMessage || '').trim().slice(0, 160),
      isDefault,
      updatedAt: new Date().toISOString(),
    };
    store.printers.push(printer);
    saveStore(store);
    broadcast('printers:synced', store.printers);
    res.status(201).json({ printer });
  });

  app.put('/api/printers/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const idx = store.printers.findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Impresora no encontrada.' });
      return;
    }
    const body = req.body as Partial<ThermalPrinter>;
    const isDefault = Boolean(body.isDefault);
    if (isDefault) {
      store.printers = store.printers.map((p) => ({ ...p, isDefault: false }));
    }
    store.printers[idx] = {
      ...store.printers[idx],
      name: String(body.name || store.printers[idx].name).trim().slice(0, 80),
      connectionType: (['system_driver', 'webusb', 'webserial'].includes(String(body.connectionType))
        ? body.connectionType
        : store.printers[idx].connectionType) as PrinterConnectionType,
      paperWidth: body.paperWidth === '58mm' ? '58mm' : '80mm',
      autoPrintRemote: Boolean(body.autoPrintRemote),
      autoCut: Boolean(body.autoCut),
      openDrawer: Boolean(body.openDrawer),
      terminalCode: sanitizeTerminalCode(body.terminalCode || store.printers[idx].terminalCode),
      storeHeader: String(body.storeHeader || store.storeConfig.storeName).trim().slice(0, 120),
      storeSubheader: String(body.storeSubheader || '').trim().slice(0, 160),
      footerMessage: String(body.footerMessage || '').trim().slice(0, 160),
      isDefault,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    broadcast('printers:synced', store.printers);
    res.json({ printer: store.printers[idx] });
  });

  app.delete('/api/printers/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    store.printers = store.printers.filter((p) => p.id !== req.params.id);
    saveStore(store);
    broadcast('printers:synced', store.printers);
    res.json({ ok: true });
  });

  // Users (Admin & Cajeros)
  app.post('/api/users', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const body = req.body as { name?: string; role?: UserRole; pin?: string };
    const name = String(body.name || '').trim().slice(0, 80);
    const pin = String(body.pin || '').replace(/[^0-9]/g, '').slice(0, 6);
    if (!name || pin.length < 4) {
      res.status(400).json({ error: 'Nombre y PIN de 4 a 6 dígitos son obligatorios.' });
      return;
    }
    const newUser: PosUser = {
      id: genId('usr'),
      name,
      role: body.role === 'admin' ? 'admin' : 'cajero',
      pin,
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.users.push(newUser);
    saveStore(store);
    broadcast('users:synced', sanitizeUsersForClient(false));
    res.status(201).json({ user: newUser });
  });

  app.put('/api/users/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const idx = store.users.findIndex((u) => u.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const body = req.body as Partial<PosUser>;
    const cleanPin = body.pin ? String(body.pin).replace(/[^0-9]/g, '').slice(0, 6) : store.users[idx].pin;
    store.users[idx] = {
      ...store.users[idx],
      name: String(body.name || store.users[idx].name).trim().slice(0, 80),
      role: body.role === 'admin' ? 'admin' : body.role === 'cajero' ? 'cajero' : store.users[idx].role,
      pin: cleanPin.length >= 4 ? cleanPin : store.users[idx].pin,
      active: typeof body.active === 'boolean' ? body.active : store.users[idx].active,
    };
    saveStore(store);
    broadcast('users:synced', sanitizeUsersForClient(false));
    res.json({ user: store.users[idx] });
  });

  app.delete('/api/users/:id', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    if (req.params.id === admin.id) {
      res.status(400).json({ error: 'No puedes eliminar tu propio usuario activo.' });
      return;
    }
    store.users = store.users.filter((u) => u.id !== req.params.id);
    saveStore(store);
    broadcast('users:synced', sanitizeUsersForClient(false));
    res.json({ ok: true });
  });

  // Store Config
  app.put('/api/config', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const body = req.body as Partial<StoreConfig>;
    store.storeConfig = {
      storeName: String(body.storeName || store.storeConfig.storeName).trim().slice(0, 100),
      storeAddress: String(body.storeAddress ?? store.storeConfig.storeAddress).trim().slice(0, 160),
      storePhone: String(body.storePhone ?? store.storeConfig.storePhone).trim().slice(0, 40),
      ticketFooter: String(body.ticketFooter ?? store.storeConfig.ticketFooter).trim().slice(0, 160),
    };
    saveStore(store);
    broadcast('config:updated', store.storeConfig);
    res.json({ storeConfig: store.storeConfig });
  });

  // Frontend Vite middleware (dev) or static dist (prod)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = process.env.POS_DIST_DIR || path.resolve(APP_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ZebraPOS server running on http://0.0.0.0:${PORT} (REST + WebSocket /ws)`);
  });
}

void startServer();
