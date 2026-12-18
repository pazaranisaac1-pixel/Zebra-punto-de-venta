import { PAYMENT_LABELS, type PaperWidth, type PaymentMethod, type SaleLineItem } from '../types/pos';

export interface TicketPayload {
  folio: string;
  storeHeader: string;
  storeSubheader: string;
  footerMessage: string;
  cashierName: string;
  sourceTerminal: 'pc' | 'zebra_tc22';
  items: SaleLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  changeGiven: number;
  paymentReference: string;
  paperWidth: PaperWidth;
  timestampLabel: string;
  autoCut?: boolean;
  openDrawer?: boolean;
  documentTitle?: string;
  extraLines?: Array<{ label: string; value: string }>;
  depositSummary?: { paid: number; remaining: number };
}

// Browser WebUSB / WebSerial handles held in memory on the PC station
interface UsbDeviceLike {
  productName?: string;
  opened: boolean;
  open(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<unknown>;
  configuration?: {
    interfaces: Array<{
      interfaceNumber: number;
      alternate: {
        endpoints: Array<{ direction: string; endpointNumber: number }>;
      };
    }>;
  };
}

interface SerialPortLike {
  readable: unknown;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
}

let activeUsbDevice: UsbDeviceLike | null = null;
let activeUsbEndpoint = 1;
let activeSerialPort: SerialPortLike | null = null;

function stripAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function padLine(left: string, right: string, width: number): string {
  const cleanL = stripAccents(left);
  const cleanR = stripAccents(right);
  const maxLeft = Math.max(4, width - cleanR.length - 1);
  const clippedL = cleanL.length > maxLeft ? cleanL.slice(0, maxLeft) : cleanL;
  const spaces = Math.max(1, width - clippedL.length - cleanR.length);
  return `${clippedL}${' '.repeat(spaces)}${cleanR}`;
}

export function buildEscPosReceiptBytes(ticket: TicketPayload): Uint8Array<ArrayBuffer> {
  const cols = ticket.paperWidth === '58mm' ? 32 : 48;
  const divider = '-'.repeat(cols);
  const eqDivider = '='.repeat(cols);
  const chunks: number[] = [];

  const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
  const pushText = (str: string) => {
    const clean = stripAccents(str);
    for (let i = 0; i < clean.length; i++) {
      chunks.push(clean.charCodeAt(i));
    }
    chunks.push(0x0a);
  };

  // ESC @ (Initialize printer)
  pushBytes(0x1b, 0x40);

  // Center align + double size for store header
  pushBytes(0x1b, 0x61, 0x01);
  pushBytes(0x1b, 0x45, 0x01);
  pushBytes(0x1d, 0x21, 0x11);
  pushText(ticket.storeHeader || 'ZEBRAPOS TIENDA');
  pushBytes(0x1d, 0x21, 0x00);
  pushBytes(0x1b, 0x45, 0x00);

  if (ticket.storeSubheader) {
    pushText(ticket.storeSubheader);
  }
  if (ticket.documentTitle) {
    pushBytes(0x1b, 0x45, 0x01);
    pushText(ticket.documentTitle.toUpperCase());
    pushBytes(0x1b, 0x45, 0x00);
  }
  pushText(divider);

  // Left align metadata
  pushBytes(0x1b, 0x61, 0x00);
  pushText(padLine(`Folio: ${ticket.folio}`, ticket.timestampLabel, cols));
  pushText(`Atendio: ${ticket.cashierName}`);
  pushText(`Origen: ${ticket.sourceTerminal === 'zebra_tc22' ? 'Zebra TC22' : 'PC Caja'}`);
  if (ticket.extraLines && ticket.extraLines.length > 0) {
    pushText(divider);
    for (const line of ticket.extraLines) {
      pushText(`${line.label}: ${line.value}`);
    }
  }
  pushText(divider);

  // Items
  pushBytes(0x1b, 0x45, 0x01);
  pushText(padLine('CANT  DESCRIPCION', 'IMPORTE', cols));
  pushBytes(0x1b, 0x45, 0x00);

  for (const item of ticket.items) {
    const qtyPrefix = `${item.qty}x `;
    const amtStr = `$${item.subtotal.toFixed(2)}`;
    pushText(padLine(`${qtyPrefix}${item.name}`, amtStr, cols));
    if (item.qty > 1) {
      pushText(`   $${item.unitPrice.toFixed(2)} c/u`);
    }
  }

  pushText(divider);
  if (ticket.discount > 0) {
    pushText(padLine('Subtotal:', `$${ticket.subtotal.toFixed(2)}`, cols));
    pushText(padLine('Descuento:', `-$${ticket.discount.toFixed(2)}`, cols));
  }

  // Bold Total
  pushBytes(0x1b, 0x45, 0x01);
  pushBytes(0x1d, 0x21, 0x01);
  pushText(padLine('TOTAL:', `$${ticket.total.toFixed(2)}`, cols));
  pushBytes(0x1d, 0x21, 0x00);
  pushBytes(0x1b, 0x45, 0x00);
  pushText(eqDivider);

  // Payment or Deposit breakdown
  if (ticket.depositSummary) {
    pushText(padLine('Anticipo / Deja:', `$${ticket.depositSummary.paid.toFixed(2)}`, cols));
    pushBytes(0x1b, 0x45, 0x01);
    pushText(padLine('RESTANTE:', `$${ticket.depositSummary.remaining.toFixed(2)}`, cols));
    pushBytes(0x1b, 0x45, 0x00);
  } else {
    pushText(padLine('Metodo:', PAYMENT_LABELS[ticket.paymentMethod], cols));
    if (ticket.paymentMethod === 'efectivo') {
      pushText(padLine('Recibido:', `$${ticket.amountReceived.toFixed(2)}`, cols));
      pushBytes(0x1b, 0x45, 0x01);
      pushText(padLine('Cambio:', `$${ticket.changeGiven.toFixed(2)}`, cols));
      pushBytes(0x1b, 0x45, 0x00);
    } else if (ticket.paymentReference) {
      pushText(padLine('Referencia:', ticket.paymentReference, cols));
    }
  }

  pushText(divider);
  pushBytes(0x1b, 0x61, 0x01);
  pushText(ticket.footerMessage || 'Gracias por su compra');
  pushBytes(0x0a, 0x0a, 0x0a);

  if (ticket.openDrawer) {
    // ESC p 0 25 250 (Kick cash drawer)
    pushBytes(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }

  if (ticket.autoCut !== false) {
    // GS V 65 3 (Partial cut)
    pushBytes(0x1d, 0x56, 0x41, 0x03);
  }

  const out = new Uint8Array(new ArrayBuffer(chunks.length));
  out.set(chunks);
  return out;
}

export function isWebUsbSupported(): boolean {
  return typeof navigator !== 'undefined' && 'usb' in navigator;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function getConnectedHardwareLabel(): string | null {
  if (activeUsbDevice?.opened) {
    return `WebUSB: ${activeUsbDevice.productName || 'Impresora Térmica USB'}`;
  }
  if (activeSerialPort?.writable) {
    return 'Puerto Serial COM conectado';
  }
  return null;
}

export async function connectWebUsbPrinter(): Promise<string> {
  const nav = navigator as unknown as {
    usb?: { requestDevice(opts: { filters: unknown[] }): Promise<UsbDeviceLike> };
  };
  if (!nav.usb) {
    throw new Error('Este navegador no soporta WebUSB. Usa Chrome/Edge en PC o selecciona "Cable USB (Controlador PC)".');
  }
  // Filter class 7 (Printer) or allow user to pick thermal USB printer
  const device = await nav.usb.requestDevice({ filters: [] });
  await device.open();
  await device.selectConfiguration(1);
  const iface = device.configuration?.interfaces[0];
  const ifaceNum = iface?.interfaceNumber ?? 0;
  await device.claimInterface(ifaceNum);
  const outEndpoint = iface?.alternate.endpoints.find((ep) => ep.direction === 'out');
  activeUsbEndpoint = outEndpoint?.endpointNumber ?? 1;
  activeUsbDevice = device;
  return device.productName || 'Impresora Térmica USB';
}

export async function connectWebSerialPrinter(): Promise<string> {
  const nav = navigator as unknown as {
    serial?: { requestPort(): Promise<SerialPortLike> };
  };
  if (!nav.serial) {
    throw new Error('Este navegador no soporta WebSerial. Usa Chrome/Edge en PC o selecciona "Cable USB (Controlador PC)".');
  }
  const port = await nav.serial.requestPort();
  await port.open({ baudRate: 9600 });
  activeSerialPort = port;
  return 'Impresora Térmica Serial/COM (9600 bps)';
}

export async function sendRawEscPosToHardware(
  ticket: TicketPayload,
  preferredMode: 'system_driver' | 'webusb' | 'webserial'
): Promise<'webusb' | 'webserial' | 'system_driver'> {
  const bytes = buildEscPosReceiptBytes(ticket);

  if (preferredMode === 'webusb' && activeUsbDevice?.opened) {
    await activeUsbDevice.transferOut(activeUsbEndpoint, bytes);
    return 'webusb';
  }

  if (preferredMode === 'webserial' && activeSerialPort?.writable) {
    const writer = activeSerialPort.writable.getWriter();
    try {
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
    return 'webserial';
  }

  return 'system_driver';
}
