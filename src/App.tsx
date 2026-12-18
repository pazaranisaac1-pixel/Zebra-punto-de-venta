import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getWebSocketUrl, posApi, type PrinterInput, type ProductInput } from './lib/posApi';
import {
  formatTimestamp,
  sanitizeCodeId,
  type CartItem,
  type DiscountMode,
  type LayawayItem,
  type LayawayRecord,
  type LayawayStatus,
  type PaymentMethod,
  type PosUser,
  type PresenceTerminal,
  type PrintJob,
  type Product,
  type RemoteScan,
  type RepairNote,
  type RepairStatus,
  type SaleRecord,
  type StaffRole,
  type StoreConfig,
  type TerminalType,
  type ThermalPrinter,
  type ToastNotice,
} from './types/pos';
import { sendRawEscPosToHardware, type TicketPayload } from './lib/escpos';
import { playErrorBeep, playScanBeep, playSuccessChime } from './lib/sound';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { PcPosWorkspace } from './components/PcPosWorkspace';
import { ZebraTc22Workspace } from './components/ZebraTc22Workspace';
import { CheckoutModal } from './components/CheckoutModal';
import { ProductFormModal } from './components/ProductFormModal';
import { ThermalReceipt } from './components/ThermalReceipt';

const SESSION_KEY = 'zebrapos_user_session';

function detectInitialTerminal(): TerminalType {
  if (typeof window === 'undefined') return 'pc';
  const saved = window.localStorage.getItem('zebrapos_terminal_mode');
  if (saved === 'pc' || saved === 'zebra_tc22') return saved;
  return window.innerWidth < 768 ? 'zebra_tc22' : 'pc';
}

function loadSavedUser(): PosUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PosUser;
    if (parsed && parsed.id && parsed.name && parsed.role) return parsed;
  } catch {
    // ignore corrupt session
  }
  return null;
}

function PosApplication() {
  const [currentUser, setCurrentUser] = useState<PosUser | null>(loadSavedUser);
  const [terminalType, setTerminalType] = useState<TerminalType>(detectInitialTerminal);
  const [pcTerminalCode, setPcTerminalCode] = useState<string>(() => {
    if (typeof window === 'undefined') return 'PC-01';
    return sanitizeCodeId(window.localStorage.getItem('zebrapos_pc_code') || 'PC-01');
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [zebraBridgeActive, setZebraBridgeActive] = useState(true);
  const [autoPrintEnabled, setAutoPrintEnabled] = useState(true);

  // Synced server state
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [layaways, setLayaways] = useState<LayawayRecord[]>([]);
  const [repairs, setRepairs] = useState<RepairNote[]>([]);
  const [printers, setPrinters] = useState<ThermalPrinter[]>([]);
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [remoteScans, setRemoteScans] = useState<RemoteScan[]>([]);
  const [users, setUsers] = useState<PosUser[]>([]);
  const [presence, setPresence] = useState<PresenceTerminal[]>([]);
  const [storeConfig, setStoreConfig] = useState<StoreConfig>({
    storeName: 'Sempire Ecatepec',
    storeAddress: 'Artículos de temporada · Ecatepec, Edo. de México',
    storePhone: 'WhatsApp / Tel. Ecatepec',
    ticketFooter: '¡Gracias por su preferencia! Sempire Ecatepec.',
  });

  // Cart & Modals
  const [cart, setCart] = useState<CartItem[]>([]);
  const [layawayDraftCart, setLayawayDraftCart] = useState<CartItem[] | null>(null);
  const [discount, setDiscount] = useState(0);
  const [discountMode, setDiscountMode] = useState<DiscountMode>('amount');
  const [selectedPrinterId, setSelectedPrinterId] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newProductBarcode, setNewProductBarcode] = useState('');
  const [activePrintTicket, setActivePrintTicket] = useState<TicketPayload | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const processedScanIdsRef = useRef<Set<string>>(new Set());
  const processedPrintJobIdsRef = useRef<Set<string>>(new Set());
  const productsRef = useRef<Product[]>([]);
  const printersRef = useRef<ThermalPrinter[]>([]);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    printersRef.current = printers;
  }, [printers]);

  const notify = useCallback(
    (title: string, detail?: string, tone: ToastNotice['tone'] = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, title, detail, tone }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const handleSetTerminalType = useCallback((next: TerminalType) => {
    setTerminalType(next);
    window.localStorage.setItem('zebrapos_terminal_mode', next);
  }, []);

  const handleChangePcCode = useCallback((code: string) => {
    const clean = sanitizeCodeId(code);
    setPcTerminalCode(clean);
    window.localStorage.setItem('zebrapos_pc_code', clean);
  }, []);

  const handleAuthenticated = useCallback((user: PosUser) => {
    setCurrentUser(user);
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }, []);

  const handleLogout = useCallback(() => {
    setCurrentUser(null);
    window.localStorage.removeItem(SESSION_KEY);
    setCart([]);
    setDiscount(0);
  }, []);

  // Load authoritative snapshot from local/remote Express server
  const syncFullState = useCallback(async (userId: string) => {
    try {
      const snap = await posApi.getFullState(userId);
      setProducts(snap.products);
      setSales(snap.sales);
      setLayaways(snap.layaways || []);
      setRepairs(snap.repairs || []);
      setPrinters(snap.printers);
      setPrintJobs(snap.printJobs);
      setRemoteScans(snap.remoteScans);
      setUsers(snap.users);
      setStoreConfig(snap.storeConfig);
      setPresence(snap.presence || []);
    } catch (err) {
      notify(
        'Error al sincronizar',
        err instanceof Error ? err.message : 'Verifica que el servidor esté encendido.',
        'error'
      );
    }
  }, [notify]);

  // Cart helpers
  const addToCart = useCallback((product: Product, qty = 1) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id);
      if (idx >= 0) {
        const next = [...prev];
        const updatedQty = next[idx].qty + qty;
        next[idx] = {
          ...next[idx],
          qty: updatedQty,
          subtotal: Number((updatedQty * next[idx].unitPrice).toFixed(2)),
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          barcode: product.barcode,
          name: product.name,
          unit: product.unit,
          qty,
          unitPrice: product.price,
          subtotal: Number((qty * product.price).toFixed(2)),
          maxStock: product.stock,
        },
      ];
    });
  }, []);

  const updateCartQty = useCallback((productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? {
              ...item,
              qty: nextQty,
              subtotal: Number((nextQty * item.unitPrice).toFixed(2)),
            }
          : item
      )
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setDiscount(0);
  }, []);

  // Thermal Printer Execution Handler
  const executePrintTicket = useCallback(
    async (ticket: TicketPayload, printer?: ThermalPrinter, jobId?: string) => {
      const mode = printer?.connectionType || 'system_driver';
      try {
        const executedVia = await sendRawEscPosToHardware(ticket, mode);

        if (executedVia === 'system_driver') {
          setActivePrintTicket(ticket);
          await new Promise<void>((resolve) => {
            window.setTimeout(() => {
              window.print();
              resolve();
            }, 140);
          });
        }

        if (jobId && currentUser) {
          await posApi.updatePrintJobStatus(jobId, 'printed', currentUser.id);
        }

        notify(
          `Ticket ${ticket.folio} impreso`,
          executedVia === 'system_driver'
            ? `Enviado a impresora térmica USB (${ticket.paperWidth}).`
            : `Impreso vía ${executedVia.toUpperCase()} (${ticket.paperWidth}).`,
          'success'
        );
      } catch (err) {
        if (jobId && currentUser) {
          await posApi.updatePrintJobStatus(jobId, 'failed', currentUser.id);
        }
        notify(
          'Error de impresión térmica',
          err instanceof Error ? err.message : 'Verifica el cable USB de la impresora.',
          'error'
        );
      }
    },
    [currentUser, notify]
  );

  // Real-time WebSocket connection + auto-reconnect + idempotent event handling
  useEffect(() => {
    if (!currentUser) return;

    let ws: WebSocket | null = null;
    let reconnectTimer = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const wsUrl = getWebSocketUrl();
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        if (disposed) return;
        setWsConnected(true);
        ws?.send(
          JSON.stringify({
            type: 'presence:hello',
            terminalType,
            terminalCode: pcTerminalCode,
            userName: currentUser.name,
          })
        );
        void syncFullState(currentUser.id);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as { type: string; payload: unknown };
          switch (msg.type) {
            case 'presence:updated':
              setPresence(msg.payload as PresenceTerminal[]);
              break;
            case 'product:created': {
              const prod = msg.payload as Product;
              setProducts((prev) => (prev.some((p) => p.id === prod.id) ? prev : [prod, ...prev]));
              break;
            }
            case 'product:updated': {
              const prod = msg.payload as Product;
              setProducts((prev) => prev.map((p) => (p.id === prod.id ? prod : p)));
              break;
            }
            case 'products:batchUpdated': {
              const batch = msg.payload as Product[];
              const byId = new Map(batch.map((p) => [p.id, p]));
              setProducts((prev) => prev.map((p) => byId.get(p.id) || p));
              break;
            }
            case 'products:synced':
              setProducts(msg.payload as Product[]);
              break;
            case 'product:deleted': {
              const { id } = msg.payload as { id: string };
              setProducts((prev) => prev.filter((p) => p.id !== id));
              break;
            }
            case 'sale:created': {
              const sale = msg.payload as SaleRecord;
              setSales((prev) => (prev.some((s) => s.id === sale.id) ? prev : [sale, ...prev]));
              break;
            }
            case 'sale:updated': {
              const sale = msg.payload as SaleRecord;
              setSales((prev) => prev.map((s) => (s.id === sale.id ? sale : s)));
              break;
            }
            case 'layaway:created': {
              const lay = msg.payload as LayawayRecord;
              setLayaways((prev) => (prev.some((l) => l.id === lay.id) ? prev : [lay, ...prev]));
              break;
            }
            case 'layaway:updated': {
              const lay = msg.payload as LayawayRecord;
              setLayaways((prev) => prev.map((l) => (l.id === lay.id ? lay : l)));
              break;
            }
            case 'layaway:deleted': {
              const { id } = msg.payload as { id: string };
              setLayaways((prev) => prev.filter((l) => l.id !== id));
              break;
            }
            case 'repair:created': {
              const rep = msg.payload as RepairNote;
              setRepairs((prev) => (prev.some((r) => r.id === rep.id) ? prev : [rep, ...prev]));
              break;
            }
            case 'repair:updated': {
              const rep = msg.payload as RepairNote;
              setRepairs((prev) => prev.map((r) => (r.id === rep.id ? rep : r)));
              break;
            }
            case 'repair:deleted': {
              const { id } = msg.payload as { id: string };
              setRepairs((prev) => prev.filter((r) => r.id !== id));
              break;
            }
            case 'printJob:created': {
              const job = msg.payload as PrintJob;
              setPrintJobs((prev) => (prev.some((j) => j.id === job.id) ? prev : [job, ...prev]));
              break;
            }
            case 'printJob:updated': {
              const job = msg.payload as PrintJob;
              setPrintJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)));
              break;
            }
            case 'remoteScan:created': {
              const scan = msg.payload as RemoteScan;
              setRemoteScans((prev) =>
                prev.some((s) => s.id === scan.id) ? prev : [scan, ...prev]
              );
              break;
            }
            case 'remoteScan:updated': {
              const scan = msg.payload as RemoteScan;
              setRemoteScans((prev) => prev.map((s) => (s.id === scan.id ? scan : s)));
              break;
            }
            case 'printers:synced':
              setPrinters(msg.payload as ThermalPrinter[]);
              break;
            case 'users:synced':
              void syncFullState(currentUser.id);
              break;
            case 'config:updated':
              setStoreConfig(msg.payload as StoreConfig);
              break;
            default:
              break;
          }
        } catch {
          // ignore invalid JSON frame
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        reconnectTimer = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [currentUser, terminalType, pcTerminalCode, syncFullState]);

  // PC Receiver: Auto-add incoming Zebra TC22 remote scans to PC checkout cart
  useEffect(() => {
    if (!currentUser || terminalType !== 'pc' || !zebraBridgeActive || remoteScans.length === 0) {
      return;
    }
    const pending = remoteScans.filter(
      (s) =>
        s.status === 'pending' &&
        s.targetTerminal === pcTerminalCode &&
        !processedScanIdsRef.current.has(s.id)
    );
    if (pending.length === 0) return;

    for (const scan of pending) {
      processedScanIdsRef.current.add(scan.id);
      const found = productsRef.current.find(
        (p) => p.barcode.toLowerCase() === scan.barcode.toLowerCase()
      );
      if (found) {
        playScanBeep();
        addToCart(found, scan.qty);
        notify(
          'Escaneo recibido del Zebra TC22',
          `${scan.qty}× ${found.name} agregado al carrito PC.`,
          'success'
        );
      } else {
        playErrorBeep();
        notify(
          'Código del Zebra no registrado',
          `Código ${scan.barcode} enviado por ${scan.scannedByName}.`,
          'warning'
        );
      }
      void posApi.consumeRemoteScan(scan.id, currentUser.id);
    }
  }, [currentUser, terminalType, zebraBridgeActive, remoteScans, pcTerminalCode, addToCart, notify]);

  // PC Print Server: Auto-print incoming pending PrintJobs (from Zebra TC22 or PC)
  useEffect(() => {
    if (!currentUser || terminalType !== 'pc' || !autoPrintEnabled || printJobs.length === 0) {
      return;
    }
    const pendingJobs = printJobs.filter(
      (j) =>
        j.status === 'pending' &&
        j.targetTerminal === pcTerminalCode &&
        !processedPrintJobIdsRef.current.has(j.id)
    );
    if (pendingJobs.length === 0) return;

    const matchingPrinter =
      printersRef.current.find((p) => p.terminalCode === pcTerminalCode && p.isDefault) ||
      printersRef.current.find((p) => p.terminalCode === pcTerminalCode) ||
      printersRef.current.find((p) => p.isDefault) ||
      printersRef.current[0];

    for (const job of pendingJobs) {
      processedPrintJobIdsRef.current.add(job.id);
      playSuccessChime();
      void executePrintTicket(
        {
          folio: job.folio,
          storeHeader: job.storeHeader,
          storeSubheader: job.storeSubheader,
          footerMessage: job.footerMessage,
          cashierName: job.cashierName,
          sourceTerminal: job.sourceTerminal,
          items: job.items,
          subtotal: job.subtotal,
          discount: job.discount,
          total: job.total,
          paymentMethod: job.paymentMethod,
          amountReceived: job.amountReceived,
          changeGiven: job.changeGiven,
          paymentReference: job.paymentReference,
          paperWidth: matchingPrinter?.paperWidth || job.paperWidth,
          timestampLabel: formatTimestamp(job.createdAt),
          autoCut: matchingPrinter?.autoCut ?? true,
          openDrawer: matchingPrinter?.openDrawer ?? false,
        },
        matchingPrinter,
        job.id
      );
    }
  }, [currentUser, terminalType, autoPrintEnabled, printJobs, pcTerminalCode, executePrintTicket]);

  const activePrinter = useMemo(
    () =>
      printers.find((p) => p.id === selectedPrinterId) ||
      printers.find((p) => p.isDefault) ||
      printers[0],
    [printers, selectedPrinterId]
  );

  const cartSubtotal = useMemo(() => cart.reduce((acc, i) => acc + i.subtotal, 0), [cart]);
  const safeDiscount = useMemo(() => {
    if (discountMode === 'percent') {
      const pct = Math.min(100, Math.max(0, discount));
      return Number(((cartSubtotal * pct) / 100).toFixed(2));
    }
    return Math.min(cartSubtotal, Math.max(0, discount));
  }, [cartSubtotal, discount, discountMode]);
  const cartTotal = Math.max(0, Number((cartSubtotal - safeDiscount).toFixed(2)));

  const handleConfirmSale = async (payload: {
    paymentMethod: PaymentMethod;
    amountReceived: number;
    changeGiven: number;
    paymentReference: string;
    sendToPcPrinter: boolean;
  }) => {
    if (!currentUser || cart.length === 0) return;

    const targetPc = activePrinter?.terminalCode || pcTerminalCode;
    const paperWidth = activePrinter?.paperWidth || '80mm';
    const storeHeader = activePrinter?.storeHeader || storeConfig.storeName;
    const storeSubheader =
      activePrinter?.storeSubheader ||
      [storeConfig.storeAddress, storeConfig.storePhone].filter(Boolean).join('\n');
    const footerMessage = activePrinter?.footerMessage || storeConfig.ticketFooter;

    const res = await posApi.completeSale(
      {
        items: cart.map((c) => ({
          productId: c.productId,
          barcode: c.barcode,
          name: c.name,
          qty: c.qty,
          unitPrice: c.unitPrice,
          subtotal: c.subtotal,
        })),
        subtotal: cartSubtotal,
        discount: safeDiscount,
        total: cartTotal,
        paymentMethod: payload.paymentMethod,
        amountReceived: payload.amountReceived,
        changeGiven: payload.changeGiven,
        paymentReference: payload.paymentReference,
        terminalType,
        terminalName: terminalType === 'zebra_tc22' ? 'Zebra TC22' : pcTerminalCode,
        sendToPcPrinter: payload.sendToPcPrinter,
        targetPcTerminal: targetPc,
        paperWidth,
        storeHeader,
        storeSubheader,
        footerMessage,
      },
      currentUser.id
    );

    playSuccessChime();
    clearCart();
    setCheckoutOpen(false);

    if (terminalType === 'zebra_tc22' && payload.sendToPcPrinter) {
      notify(
        `Venta ${res.sale.folio} cobrada`,
        `Ticket enviado automáticamente a la impresora térmica en ${targetPc}.`,
        'success'
      );
    } else {
      notify(
        `Venta ${res.sale.folio} completada`,
        payload.paymentMethod === 'efectivo'
          ? `Cambio entregado: $${payload.changeGiven.toFixed(2)}`
          : 'Pago confirmado correctamente.',
        'success'
      );
    }
  };

  const handleSaveProduct = async (input: ProductInput, editingId?: string) => {
    if (!currentUser) return;
    if (editingId) {
      await posApi.updateProduct(editingId, input, currentUser.id);
      notify('Producto actualizado', `${input.name} sincronizado en todas las terminales.`, 'success');
    } else {
      await posApi.createProduct(input, currentUser.id);
      notify('Producto agregado', `${input.name} ya está disponible en PC y Zebra TC22.`, 'success');
    }
  };

  const handleAdjustStock = async (product: Product, delta: number) => {
    if (!currentUser) return;
    const res = await posApi.adjustStock(product.id, delta, currentUser.id);
    playScanBeep();
    notify('Inventario actualizado', `${product.name}: ahora ${res.product.stock} ${product.unit}.`, 'success');
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!currentUser) return;
    await posApi.deleteProduct(productId, currentUser.id);
    notify('Producto eliminado', 'Se retiró del catálogo.', 'info');
  };

  const handleSeedCatalog = async () => {
    if (!currentUser) return;
    const res = await posApi.seedCatalog(currentUser.id);
    notify('Catálogo cargado', `${res.added} productos agregados.`, 'success');
  };

  const handleReprintSale = async (sale: SaleRecord) => {
    if (!currentUser) return;
    const targetPc = activePrinter?.terminalCode || pcTerminalCode;
    const paperWidth = activePrinter?.paperWidth || '80mm';
    const storeHeader = activePrinter?.storeHeader || storeConfig.storeName;
    const storeSubheader =
      activePrinter?.storeSubheader ||
      [storeConfig.storeAddress, storeConfig.storePhone].filter(Boolean).join('\n');
    const footerMessage = activePrinter?.footerMessage || storeConfig.ticketFooter;

    if (terminalType === 'pc') {
      await executePrintTicket(
        {
          folio: sale.folio,
          storeHeader,
          storeSubheader,
          footerMessage,
          cashierName: sale.cashierName,
          sourceTerminal: sale.terminalType,
          items: sale.items,
          subtotal: sale.subtotal,
          discount: sale.discount,
          total: sale.total,
          paymentMethod: sale.paymentMethod,
          amountReceived: sale.amountReceived,
          changeGiven: sale.changeGiven,
          paymentReference: sale.paymentReference,
          paperWidth,
          timestampLabel: formatTimestamp(sale.createdAt),
          autoCut: activePrinter?.autoCut ?? true,
          openDrawer: false,
        },
        activePrinter
      );
    } else {
      await posApi.queuePrintJob(
        {
          saleId: sale.id,
          folio: sale.folio,
          sourceTerminal: sale.terminalType,
          targetTerminal: targetPc,
          storeHeader,
          storeSubheader,
          footerMessage,
          cashierName: sale.cashierName,
          items: sale.items,
          subtotal: sale.subtotal,
          discount: sale.discount,
          total: sale.total,
          paymentMethod: sale.paymentMethod,
          amountReceived: sale.amountReceived,
          changeGiven: sale.changeGiven,
          paymentReference: sale.paymentReference,
          paperWidth,
        },
        currentUser.id
      );
      notify('Reimpresión enviada', `Ticket ${sale.folio} enviado a ${targetPc}.`, 'success');
    }
  };

  const handleCancelSale = async (saleId: string) => {
    if (!currentUser) return;
    await posApi.cancelSale(saleId, currentUser.id);
    notify('Venta cancelada', 'El estado quedó actualizado en el historial.', 'warning');
  };

  const handleSendRemoteScan = async (barcode: string, qty: number) => {
    if (!currentUser) return;
    await posApi.sendRemoteScan(
      { targetTerminal: pcTerminalCode, barcode, qty },
      currentUser.id
    );
    notify('Enviado a PC', `Código ${barcode} (×${qty}) enviado a ${pcTerminalCode}.`, 'success');
  };

  // Apartados de Mercancía (Sempire Ecatepec)
  const handleStartLayawayFromCart = useCallback(() => {
    if (cart.length === 0) return;
    setLayawayDraftCart([...cart]);
    clearCart();
  }, [cart, clearCart]);

  const handleCreateLayaway = async (payload: {
    customerName: string;
    customerPhone: string;
    items: LayawayItem[];
    totalAmount: number;
    depositAmount: number;
    notes: string;
    reserveStock: boolean;
  }) => {
    if (!currentUser) return;
    await posApi.createLayaway(payload, currentUser.id);
    playSuccessChime();
  };

  const handleAddLayawayPayment = async (layawayId: string, amount: number) => {
    if (!currentUser) return;
    await posApi.addLayawayPayment(layawayId, amount, currentUser.id);
    playSuccessChime();
  };

  const handleUpdateLayawayStatus = async (layawayId: string, status: LayawayStatus) => {
    if (!currentUser) return;
    await posApi.updateLayawayStatus(layawayId, status, currentUser.id);
  };

  const handleDeleteLayaway = async (layawayId: string) => {
    if (!currentUser) return;
    await posApi.deleteLayaway(layawayId, currentUser.id);
    notify('Apartado eliminado', 'El registro fue retirado del historial.', 'info');
  };

  const handlePrintLayaway = async (layaway: LayawayRecord) => {
    const paperWidth = activePrinter?.paperWidth || '80mm';
    const storeHeader = activePrinter?.storeHeader || storeConfig.storeName;
    const storeSubheader =
      activePrinter?.storeSubheader ||
      [storeConfig.storeAddress, storeConfig.storePhone].filter(Boolean).join('\n');
    const footerMessage = activePrinter?.footerMessage || storeConfig.ticketFooter;

    const statusLabel =
      layaway.status === 'completed'
        ? 'LIQUIDADO'
        : layaway.status === 'cancelled'
        ? 'CANCELADO'
        : 'ACTIVO';

    const extraLines: Array<{ label: string; value: string }> = [
      { label: 'Cliente', value: layaway.customerName },
      ...(layaway.customerPhone ? [{ label: 'Teléfono', value: layaway.customerPhone }] : []),
      { label: 'Estado', value: statusLabel },
      ...(layaway.notes ? [{ label: 'Notas', value: layaway.notes }] : []),
    ];

    const ticket: TicketPayload = {
      folio: layaway.folio,
      storeHeader,
      storeSubheader,
      footerMessage,
      cashierName: layaway.createdBy || currentUser?.name || 'Cajero',
      sourceTerminal: terminalType,
      documentTitle: 'COMPROBANTE DE APARTADO',
      extraLines,
      items: layaway.items.map((it, idx) => ({
        productId: it.productId || `lay_${idx}`,
        barcode: it.barcode || 'APARTADO',
        name: it.name,
        qty: it.qty,
        unitPrice: it.unitPrice,
        subtotal: it.subtotal,
      })),
      subtotal: layaway.totalAmount,
      discount: 0,
      total: layaway.totalAmount,
      paymentMethod: 'efectivo',
      amountReceived: layaway.depositAmount,
      changeGiven: 0,
      paymentReference: '',
      depositSummary: {
        paid: layaway.depositAmount,
        remaining: layaway.remainingBalance,
      },
      paperWidth,
      timestampLabel: formatTimestamp(layaway.createdAt),
      autoCut: activePrinter?.autoCut ?? true,
      openDrawer: false,
    };

    await executePrintTicket(ticket, activePrinter);
  };

  // Sempire Technology · Notas de Reparación
  const handleCreateRepair = async (payload: {
    customerName: string;
    customerPhone: string;
    device: string;
    workDone: string;
    totalAmount: number;
    depositAmount: number;
    repairTime: string;
  }) => {
    if (!currentUser) return;
    await posApi.createRepairNote(payload, currentUser.id);
    playSuccessChime();
  };

  const handleUpdateRepair = async (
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
  ) => {
    if (!currentUser) return;
    await posApi.updateRepairNote(repairId, payload, currentUser.id);
  };

  const handleAddRepairPayment = async (repairId: string, amount: number) => {
    if (!currentUser) return;
    await posApi.addRepairPayment(repairId, amount, currentUser.id);
    playSuccessChime();
  };

  const handleDeleteRepair = async (repairId: string) => {
    if (!currentUser) return;
    await posApi.deleteRepairNote(repairId, currentUser.id);
    notify('Nota eliminada', 'La nota de servicio fue eliminada.', 'info');
  };

  const handlePrintRepairNote = async (repair: RepairNote) => {
    const paperWidth = activePrinter?.paperWidth || '80mm';
    const statusMap: Record<RepairStatus, string> = {
      received: 'Recibido',
      in_progress: 'En reparación',
      ready: 'Listo para entregar',
      delivered: 'Entregado',
    };

    const extraLines: Array<{ label: string; value: string }> = [
      { label: 'Cliente', value: repair.customerName },
      ...(repair.customerPhone ? [{ label: 'Teléfono', value: repair.customerPhone }] : []),
      { label: 'Equipo', value: repair.device },
      { label: 'Trabajo', value: repair.workDone },
      { label: 'Tiempo est.', value: repair.repairTime },
      { label: 'Estado', value: statusMap[repair.status] },
    ];

    const ticket: TicketPayload = {
      folio: repair.folio,
      storeHeader: 'SEMPIRE TECHNOLOGY',
      storeSubheader: 'Servicio Técnico · Celulares, Videojuegos y Cómputo\nEcatepec, Edo. de México',
      footerMessage: 'Conserve esta nota para recoger su equipo. Garantía sujeta a diagnóstico.',
      cashierName: repair.createdBy || currentUser?.name || 'Técnico',
      sourceTerminal: terminalType,
      documentTitle: 'NOTA DE REPARACIÓN',
      extraLines,
      items: [
        {
          productId: repair.id,
          barcode: repair.folio,
          name: `${repair.device} - ${repair.workDone}`.slice(0, 60),
          qty: 1,
          unitPrice: repair.totalAmount,
          subtotal: repair.totalAmount,
        },
      ],
      subtotal: repair.totalAmount,
      discount: 0,
      total: repair.totalAmount,
      paymentMethod: 'efectivo',
      amountReceived: repair.depositAmount,
      changeGiven: 0,
      paymentReference: '',
      depositSummary: {
        paid: repair.depositAmount,
        remaining: repair.remainingBalance,
      },
      paperWidth,
      timestampLabel: formatTimestamp(repair.createdAt),
      autoCut: activePrinter?.autoCut ?? true,
      openDrawer: false,
    };

    await executePrintTicket(ticket, activePrinter);
  };

  if (!currentUser) {
    return (
      <AuthGate
        initialTerminal={terminalType}
        onSelectTerminal={handleSetTerminalType}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const connectedPcCount = presence.filter((p) => p.terminalType === 'pc').length;

  return (
    <>
      {terminalType === 'zebra_tc22' ? (
        <ZebraTc22Workspace
          operatorName={currentUser.name}
          operatorRole={currentUser.role}
          wsConnected={wsConnected}
          connectedPcCount={connectedPcCount}
          products={products}
          cart={cart}
          targetPcCode={pcTerminalCode}
          onChangeTargetPcCode={handleChangePcCode}
          recentRemoteScans={remoteScans}
          onAddToCart={addToCart}
          onUpdateCartQty={updateCartQty}
          onRemoveFromCart={removeFromCart}
          onClearCart={clearCart}
          onOpenCheckout={() => setCheckoutOpen(true)}
          onOpenNewProduct={(code) => {
            setEditingProduct(null);
            setNewProductBarcode(code);
            setProductModalOpen(true);
          }}
          onOpenEditProduct={(prod) => {
            setEditingProduct(prod);
            setNewProductBarcode(prod.barcode);
            setProductModalOpen(true);
          }}
          onAdjustStock={handleAdjustStock}
          onSendRemoteScan={handleSendRemoteScan}
          onSwitchToPcMode={() => handleSetTerminalType('pc')}
          onLogout={handleLogout}
          onNotify={notify}
        />
      ) : (
        <PcPosWorkspace
          currentUser={currentUser}
          wsConnected={wsConnected}
          presence={presence}
          pcTerminalCode={pcTerminalCode}
          onChangePcTerminalCode={handleChangePcCode}
          zebraBridgeActive={zebraBridgeActive}
          onToggleZebraBridge={setZebraBridgeActive}
          autoPrintEnabled={autoPrintEnabled}
          onToggleAutoPrint={setAutoPrintEnabled}
          products={products}
          sales={sales}
          layaways={layaways}
          repairs={repairs}
          printers={printers}
          printJobs={printJobs}
          users={users}
          storeConfig={storeConfig}
          cart={cart}
          layawayDraftCart={layawayDraftCart}
          onClearLayawayDraft={() => setLayawayDraftCart(null)}
          onStartLayawayFromCart={handleStartLayawayFromCart}
          discount={discount}
          discountMode={discountMode}
          onChangeDiscount={setDiscount}
          onChangeDiscountMode={setDiscountMode}
          onAddToCart={addToCart}
          onUpdateCartQty={updateCartQty}
          onRemoveFromCart={removeFromCart}
          onClearCart={clearCart}
          onOpenCheckout={() => setCheckoutOpen(true)}
          onOpenNewProduct={(code = '') => {
            setEditingProduct(null);
            setNewProductBarcode(code);
            setProductModalOpen(true);
          }}
          onOpenEditProduct={(prod) => {
            setEditingProduct(prod);
            setNewProductBarcode(prod.barcode);
            setProductModalOpen(true);
          }}
          onAdjustStock={handleAdjustStock}
          onDeleteProduct={handleDeleteProduct}
          onSeedCatalog={handleSeedCatalog}
          onCancelSale={handleCancelSale}
          onReprintSale={handleReprintSale}
          onCreateLayaway={handleCreateLayaway}
          onAddLayawayPayment={handleAddLayawayPayment}
          onUpdateLayawayStatus={handleUpdateLayawayStatus}
          onDeleteLayaway={handleDeleteLayaway}
          onPrintLayaway={handlePrintLayaway}
          onCreateRepair={handleCreateRepair}
          onUpdateRepair={handleUpdateRepair}
          onAddRepairPayment={handleAddRepairPayment}
          onDeleteRepair={handleDeleteRepair}
          onPrintRepairNote={handlePrintRepairNote}
          onSavePrinter={async (input: PrinterInput) => {
            await posApi.savePrinter(input, currentUser.id);
          }}
          onDeletePrinter={async (id) => {
            await posApi.deletePrinter(id, currentUser.id);
          }}
          onExecutePrintTicket={executePrintTicket}
          onCreateUser={async (params: { name: string; role: StaffRole; pin: string }) => {
            await posApi.createUser(params, currentUser.id);
          }}
          onUpdateUser={async (userId, updates) => {
            await posApi.updateUser(userId, updates, currentUser.id);
          }}
          onDeleteUser={async (userId) => {
            await posApi.deleteUser(userId, currentUser.id);
          }}
          onSaveStoreConfig={async (cfg) => {
            await posApi.saveStoreConfig(cfg, currentUser.id);
          }}
          onSwitchToZebraMode={() => handleSetTerminalType('zebra_tc22')}
          onLogout={handleLogout}
          onNotify={notify}
        />
      )}

      {/* Checkout Modal */}
      <CheckoutModal
        open={checkoutOpen}
        items={cart}
        subtotal={cartSubtotal}
        discount={safeDiscount}
        total={cartTotal}
        terminalType={terminalType}
        printers={printers}
        selectedPrinterId={selectedPrinterId || activePrinter?.id || ''}
        onSelectPrinterId={setSelectedPrinterId}
        onClose={() => setCheckoutOpen(false)}
        onConfirmSale={handleConfirmSale}
      />

      {/* Product Modal (Pure Laser DataWedge, No Camera) */}
      <ProductFormModal
        open={productModalOpen}
        editingProduct={editingProduct}
        initialBarcode={newProductBarcode}
        isAdmin={currentUser.role === 'admin'}
        onClose={() => setProductModalOpen(false)}
        onSave={handleSaveProduct}
      />

      {/* Hidden Thermal Receipt Print Frame */}
      {activePrintTicket && (
        <div className="hidden print:block">
          <ThermalReceipt
            ticket={activePrintTicket}
            printContainerId="thermal-receipt-print-area"
          />
        </div>
      )}

      {/* Live Sync Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-xs w-[calc(100vw-2rem)] pointer-events-none print:hidden">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg bg-white text-xs ${
                toast.tone === 'success'
                  ? 'border-emerald-200'
                  : toast.tone === 'warning'
                  ? 'border-amber-200'
                  : toast.tone === 'error'
                  ? 'border-red-200'
                  : 'border-slate-200'
              }`}
            >
              <div
                className={`font-bold ${
                  toast.tone === 'success'
                    ? 'text-emerald-800'
                    : toast.tone === 'warning'
                    ? 'text-amber-800'
                    : toast.tone === 'error'
                    ? 'text-red-800'
                    : 'text-slate-900'
                }`}
              >
                {toast.title}
              </div>
              {toast.detail && <div className="text-slate-600 mt-0.5">{toast.detail}</div>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PosApplication />
    </ErrorBoundary>
  );
}
