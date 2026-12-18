import { useState } from 'react';
import {
  Cable,
  CheckCircle2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Usb,
} from 'lucide-react';
import {
  CONNECTION_LABELS,
  formatCurrency,
  formatTimestamp,
  sanitizeCodeId,
  type PaperWidth,
  type PrintJob,
  type PrinterConnectionType,
  type StoreConfig,
  type ThermalPrinter,
} from '../types/pos';
import {
  connectWebSerialPrinter,
  connectWebUsbPrinter,
  getConnectedHardwareLabel,
  isWebSerialSupported,
  isWebUsbSupported,
  type TicketPayload,
} from '../lib/escpos';
import { ThermalReceipt } from './ThermalReceipt';
import type { PrinterInput } from '../lib/posApi';

interface PrinterManagerPanelProps {
  isAdmin: boolean;
  pcTerminalCode: string;
  onChangePcTerminalCode: (code: string) => void;
  printers: ThermalPrinter[];
  printJobs: PrintJob[];
  storeConfig: StoreConfig;
  autoPrintEnabled: boolean;
  onToggleAutoPrint: (enabled: boolean) => void;
  onSavePrinter: (input: PrinterInput) => Promise<void>;
  onDeletePrinter: (id: string) => Promise<void>;
  onExecutePrintTicket: (ticket: TicketPayload, printer?: ThermalPrinter, jobId?: string) => Promise<void>;
  onNotify: (title: string, detail?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function PrinterManagerPanel({
  isAdmin,
  pcTerminalCode,
  onChangePcTerminalCode,
  printers,
  printJobs,
  storeConfig,
  autoPrintEnabled,
  onToggleAutoPrint,
  onSavePrinter,
  onDeletePrinter,
  onExecutePrintTicket,
  onNotify,
}: PrinterManagerPanelProps) {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('Impresora Térmica Caja 1');
  const [connectionType, setConnectionType] = useState<PrinterConnectionType>('system_driver');
  const [paperWidth, setPaperWidth] = useState<PaperWidth>('80mm');
  const [autoPrintRemote, setAutoPrintRemote] = useState(true);
  const [autoCut, setAutoCut] = useState(true);
  const [openDrawer, setOpenDrawer] = useState(false);
  const [terminalCode, setTerminalCode] = useState(pcTerminalCode);
  const [storeHeader, setStoreHeader] = useState(storeConfig.storeName);
  const [storeSubheader, setStoreSubheader] = useState(
    [storeConfig.storeAddress, storeConfig.storePhone].filter(Boolean).join('\n')
  );
  const [footerMessage, setFooterMessage] = useState(storeConfig.ticketFooter);
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hardwareLabel, setHardwareLabel] = useState<string | null>(getConnectedHardwareLabel());

  const activePrinter = printers.find((p) => p.isDefault) || printers[0];

  const openNewForm = () => {
    setEditingId(undefined);
    setName(`Térmica ${pcTerminalCode}`);
    setConnectionType('system_driver');
    setPaperWidth('80mm');
    setAutoPrintRemote(true);
    setAutoCut(true);
    setOpenDrawer(false);
    setTerminalCode(pcTerminalCode);
    setStoreHeader(storeConfig.storeName);
    setStoreSubheader([storeConfig.storeAddress, storeConfig.storePhone].filter(Boolean).join('\n'));
    setFooterMessage(storeConfig.ticketFooter);
    setIsDefault(printers.length === 0);
    setShowForm(true);
  };

  const openEditForm = (prt: ThermalPrinter) => {
    setEditingId(prt.id);
    setName(prt.name);
    setConnectionType(prt.connectionType);
    setPaperWidth(prt.paperWidth);
    setAutoPrintRemote(prt.autoPrintRemote);
    setAutoCut(prt.autoCut);
    setOpenDrawer(prt.openDrawer);
    setTerminalCode(prt.terminalCode);
    setStoreHeader(prt.storeHeader);
    setStoreSubheader(prt.storeSubheader);
    setFooterMessage(prt.footerMessage);
    setIsDefault(prt.isDefault);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSavePrinter({
        id: editingId,
        name: name.trim(),
        connectionType,
        paperWidth,
        autoPrintRemote,
        autoCut,
        openDrawer,
        terminalCode: sanitizeCodeId(terminalCode || pcTerminalCode),
        storeHeader: storeHeader.trim() || storeConfig.storeName,
        storeSubheader: storeSubheader.trim(),
        footerMessage: footerMessage.trim(),
        isDefault,
      });
      setShowForm(false);
      onNotify('Impresora guardada', `${name.trim()} lista para recibir tickets de PC y Zebra TC22.`, 'success');
    } catch (err) {
      onNotify('Error al guardar', err instanceof Error ? err.message : 'Verifica permisos de Administrador.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePairUsb = async () => {
    try {
      const label = await connectWebUsbPrinter();
      setHardwareLabel(`WebUSB: ${label}`);
      onNotify('Impresora USB vinculada', `${label} lista para comandos ESC/POS directos.`, 'success');
    } catch (err) {
      onNotify('No se vinculó WebUSB', err instanceof Error ? err.message : 'Operación cancelada.', 'warning');
    }
  };

  const handlePairSerial = async () => {
    try {
      const label = await connectWebSerialPrinter();
      setHardwareLabel(label);
      onNotify('Puerto Serial vinculado', `${label} listo para ESC/POS.`, 'success');
    } catch (err) {
      onNotify('No se vinculó Serial', err instanceof Error ? err.message : 'Operación cancelada.', 'warning');
    }
  };

  const sampleTicket: TicketPayload = {
    folio: 'TEST-001',
    storeHeader: activePrinter?.storeHeader || storeConfig.storeName,
    storeSubheader:
      activePrinter?.storeSubheader ||
      [storeConfig.storeAddress, storeConfig.storePhone].filter(Boolean).join('\n'),
    footerMessage: activePrinter?.footerMessage || storeConfig.ticketFooter,
    cashierName: 'Prueba de Sistema',
    sourceTerminal: 'zebra_tc22',
    items: [
      {
        productId: 'sample-1',
        barcode: '7509001000059',
        name: 'Cable USB-C Carga Rápida 1m',
        qty: 1,
        unitPrice: 95,
        subtotal: 95,
      },
      {
        productId: 'sample-2',
        barcode: '7509001000042',
        name: 'Mica Cristal Templado 9D',
        qty: 1,
        unitPrice: 60,
        subtotal: 60,
      },
    ],
    subtotal: 155,
    discount: 0,
    total: 155,
    paymentMethod: 'efectivo',
    amountReceived: 200,
    changeGiven: 45,
    paymentReference: '',
    paperWidth: activePrinter?.paperWidth || paperWidth,
    timestampLabel: 'Hoy · Prueba',
    autoCut: activePrinter?.autoCut ?? true,
    openDrawer: activePrinter?.openDrawer ?? false,
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Impresora Térmica y Cola de Tickets</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Conecta tu impresora térmica por cable USB a esta PC para imprimir ventas locales y cobros remotos del Zebra TC22.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void onExecutePrintTicket(sampleTicket, activePrinter)}
            className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4 text-blue-700" />
            Imprimir prueba
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openNewForm}
              className="min-h-[42px] px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Añadir impresora
            </button>
          )}
        </div>
      </div>

      {/* PC Print Bridge Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-3 gap-5 items-center">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-500">Estación PC (código receptor)</div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={pcTerminalCode}
              onChange={(e) => onChangePcTerminalCode(sanitizeCodeId(e.target.value))}
              className="w-36 min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-500">
              Usa este código en el Zebra TC22
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-500">Impresión automática desde Zebra TC22</div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoPrintEnabled}
              onChange={(e) => onToggleAutoPrint(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-sm font-semibold text-slate-900">
              {autoPrintEnabled ? 'Activada en esta PC' : 'En pausa (impresión manual)'}
            </span>
          </label>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-500">
            Vínculo directo por cable (ESC/POS)
          </div>
          <div className="flex flex-wrap gap-2">
            {isWebUsbSupported() && (
              <button
                type="button"
                onClick={handlePairUsb}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Usb className="w-3.5 h-3.5 text-blue-700" />
                Vincular USB
              </button>
            )}
            {isWebSerialSupported() && (
              <button
                type="button"
                onClick={handlePairSerial}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Cable className="w-3.5 h-3.5 text-blue-700" />
                Vincular Serial
              </button>
            )}
          </div>
          {hardwareLabel && (
            <div className="text-xs font-medium text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{hardwareLabel}</span>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Printer Form */}
      {showForm && isAdmin && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              {editingId ? 'Editar impresora térmica' : 'Añadir nueva impresora térmica'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Cerrar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Nombre de impresora</label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Epson TM-T20III / Xprinter 58mm"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Tipo de conexión por cable</label>
              <select
                value={connectionType}
                onChange={(e) => setConnectionType(e.target.value as PrinterConnectionType)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="system_driver">Cable USB (Controlador Windows/Mac)</option>
                <option value="webusb">WebUSB Directo (ESC/POS sin diálogo)</option>
                <option value="webserial">Puerto Serial / COM (ESC/POS)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">Ancho papel</label>
                <select
                  value={paperWidth}
                  onChange={(e) => setPaperWidth(e.target.value as PaperWidth)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="80mm">80 mm</option>
                  <option value="58mm">58 mm</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">Estación PC</label>
                <input
                  type="text"
                  required
                  value={terminalCode}
                  onChange={(e) => setTerminalCode(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Encabezado del ticket</label>
              <input
                type="text"
                required
                maxLength={120}
                value={storeHeader}
                onChange={(e) => setStoreHeader(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Dirección / Teléfono</label>
              <input
                type="text"
                maxLength={160}
                value={storeSubheader}
                onChange={(e) => setStoreSubheader(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Pie de ticket</label>
              <input
                type="text"
                maxLength={160}
                value={footerMessage}
                onChange={(e) => setFooterMessage(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs font-medium text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              Impresora predeterminada
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPrintRemote}
                onChange={(e) => setAutoPrintRemote(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              Auto-imprimir tickets del Zebra TC22
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCut}
                onChange={(e) => setAutoCut(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              Corte automático de papel
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={openDrawer}
                onChange={(e) => setOpenDrawer(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700"
              />
              Abrir cajón de dinero
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[42px] px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:bg-slate-400 cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar impresora'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Configured Printers + Live Queue | Thermal Receipt Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* Configured Printers List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Impresoras registradas</h2>
              <span className="text-xs text-slate-500 tabular-nums">{printers.length} configuradas</span>
            </div>

            {printers.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  Aún no has añadido una impresora térmica. Puedes imprimir con el controlador USB de tu PC por defecto o añadir tu modelo 58mm/80mm.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openNewForm}
                    className="min-h-[40px] px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    Añadir primera impresora térmica
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {printers.map((prt) => (
                  <div
                    key={prt.id}
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-bold text-slate-900">
                        {prt.name}
                        {prt.isDefault && (
                          <span className="ml-2 text-xs font-semibold text-blue-700">
                            · Predeterminada
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{CONNECTION_LABELS[prt.connectionType]}</span>
                        <span>·</span>
                        <span className="font-mono">{prt.paperWidth}</span>
                        <span>·</span>
                        <span className="font-mono">Estación {prt.terminalCode}</span>
                        {prt.autoPrintRemote && (
                          <>
                            <span>·</span>
                            <span className="text-emerald-700 font-medium">Auto-imprime Zebra</span>
                          </>
                        )}
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(prt)}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeletePrinter(prt.id)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label="Eliminar impresora"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Remote Print Queue */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Cola de impresión en tiempo real</h2>
                <p className="text-xs text-slate-500">
                  Tickets enviados desde Zebra TC22 y PC hacia la estación {pcTerminalCode}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {printJobs.filter((j) => j.status === 'pending').length} pendientes
              </span>
            </div>

            {printJobs.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No hay tickets en la cola todavía. Cuando cobres en el Zebra TC22 o en la PC, aparecerán aquí automáticamente.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/70">
                      <th className="py-2.5 px-4">Folio</th>
                      <th className="py-2.5 px-4">Origen / Destino</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4">Estado</th>
                      <th className="py-2.5 px-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {printJobs.map((job) => (
                      <tr key={job.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                          <div>{job.folio}</div>
                          <div className="text-[11px] font-sans font-normal text-slate-500">
                            {formatTimestamp(job.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div>{job.sourceTerminal === 'zebra_tc22' ? 'Zebra TC22' : 'PC Caja'}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            → {job.targetTerminal} · {job.paperWidth}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(job.total)}
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {job.status === 'printed' && (
                            <span className="text-emerald-700">Impreso</span>
                          )}
                          {job.status === 'pending' && (
                            <span className="text-amber-700">Pendiente</span>
                          )}
                          {job.status === 'failed' && (
                            <span className="text-red-700">Error</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void onExecutePrintTicket(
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
                                  paperWidth: job.paperWidth,
                                  timestampLabel: formatTimestamp(job.createdAt),
                                  autoCut: activePrinter?.autoCut ?? true,
                                  openDrawer: activePrinter?.openDrawer ?? false,
                                },
                                activePrinter,
                                job.status === 'pending' ? job.id : undefined
                              )
                            }
                            className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-blue-700" />
                            Imprimir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Live Thermal Ticket Preview */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Vista previa del ticket</h2>
            <span className="text-xs font-mono text-slate-500">
              {sampleTicket.paperWidth}
            </span>
          </div>
          <div className="bg-slate-100 rounded-xl p-4 overflow-x-auto">
            <ThermalReceipt ticket={sampleTicket} />
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Consejo para PC: si usas <strong>Controlador Windows/Mac</strong>, establece tu impresora térmica como predeterminada y activa impresión silenciosa en Chrome (<code className="font-mono text-[11px]">--kiosk-printing</code>) o vincula directo vía <strong>WebUSB / Serial</strong> para imprimir sin cuadros de diálogo.
          </p>
        </div>
      </div>
    </div>
  );
}
