import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Printer,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  type CartItem,
  type PaymentMethod,
  type TerminalType,
  type ThermalPrinter,
} from '../types/pos';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
  terminalType: TerminalType;
  printers: ThermalPrinter[];
  selectedPrinterId: string;
  onSelectPrinterId: (id: string) => void;
  onClose: () => void;
  onConfirmSale: (payload: {
    paymentMethod: PaymentMethod;
    amountReceived: number;
    changeGiven: number;
    paymentReference: string;
    sendToPcPrinter: boolean;
  }) => Promise<void>;
}

const QUICK_BILLS = [20, 50, 100, 200, 500, 1000];

export function CheckoutModal({
  open,
  items,
  subtotal,
  discount,
  total,
  terminalType,
  printers,
  selectedPrinterId,
  onSelectPrinterId,
  onClose,
  onConfirmSale,
}: CheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('efectivo');
  const [receivedInput, setReceivedInput] = useState<string>('');
  const [cardType, setCardType] = useState<'Débito' | 'Crédito'>('Débito');
  const [referenceInput, setReferenceInput] = useState<string>('');
  const [sendToPcPrinter, setSendToPcPrinter] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMethod('efectivo');
      setReceivedInput(total > 0 ? total.toFixed(2) : '');
      setReferenceInput('');
      setErrorMsg(null);
      setSendToPcPrinter(true);
    }
  }, [open, total]);

  if (!open) return null;

  const parsedReceived = Number.parseFloat(receivedInput) || 0;
  const amountReceived = method === 'efectivo' ? parsedReceived : total;
  const changeGiven = method === 'efectivo' ? Math.max(0, Number((amountReceived - total).toFixed(2))) : 0;
  const shortfall = method === 'efectivo' ? Math.max(0, Number((total - amountReceived).toFixed(2))) : 0;
  const canConfirm = !submitting && items.length > 0 && (method !== 'efectivo' || amountReceived + 0.001 >= total);

  const activePrinter = printers.find((p) => p.id === selectedPrinterId) || printers.find((p) => p.isDefault) || printers[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) {
      setErrorMsg('El monto recibido es menor al total a cobrar.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const paymentReference =
        method === 'tarjeta'
          ? `${cardType}${referenceInput.trim() ? ` · ${referenceInput.trim()}` : ''}`
          : method === 'transferencia'
          ? referenceInput.trim() || 'SPEI Confirmada'
          : '';

      await onConfirmSale({
        paymentMethod: method,
        amountReceived,
        changeGiven,
        paymentReference,
        sendToPcPrinter,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar el cobro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[94vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Cobrar venta</h2>
            <p className="text-xs text-slate-500">
              {items.reduce((acc, i) => acc + i.qty, 0)} artículos · {terminalType === 'zebra_tc22' ? 'Terminal Zebra TC22' : 'Terminal PC Caja'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Cerrar cobro"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5 flex-1">
          {/* Total Summary */}
          <div className="bg-slate-900 text-white rounded-xl p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-300">Total a cobrar</div>
              {discount > 0 && (
                <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                  Subtotal {formatCurrency(subtotal)} · Desc. -{formatCurrency(discount)}
                </div>
              )}
            </div>
            <div className="text-3xl font-bold font-mono tabular-nums tracking-tight">
              {formatCurrency(total)}
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              Método de pago
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'efectivo', label: 'Efectivo', Icon: Banknote },
                  { id: 'tarjeta', label: 'Tarjeta', Icon: CreditCard },
                  { id: 'transferencia', label: 'Transferencia', Icon: ArrowLeftRight },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = method === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMethod(id);
                      setErrorMsg(null);
                    }}
                    className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="whitespace-nowrap">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Method-Specific Controls */}
          {method === 'efectivo' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">
                  Monto recibido en efectivo
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-mono font-semibold text-slate-400">
                    $
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={receivedInput}
                    onChange={(e) => setReceivedInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[52px] pl-9 pr-4 rounded-xl border border-slate-300 text-xl font-mono font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Quick Bills */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setReceivedInput(total.toFixed(2))}
                  className="min-h-[42px] px-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  Exacto
                </button>
                {QUICK_BILLS.map((bill) => (
                  <button
                    key={bill}
                    type="button"
                    onClick={() => setReceivedInput(bill.toFixed(2))}
                    className="min-h-[42px] px-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-mono font-semibold hover:bg-slate-100 transition-colors cursor-pointer tabular-nums"
                  >
                    ${bill}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setReceivedInput(String((parsedReceived + 50).toFixed(2)))}
                  className="min-h-[42px] px-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-xs font-mono font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  +$50
                </button>
              </div>

              {/* Change Display */}
              <div
                className={`rounded-2xl p-5 border-2 flex items-center justify-between ${
                  shortfall > 0
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : 'bg-emerald-50 border-emerald-400 text-emerald-950'
                }`}
              >
                <div>
                  <div className="text-sm font-extrabold">
                    {shortfall > 0 ? 'Falta por pagar' : 'CAMBIO A DAR'}
                  </div>
                  <div className="text-xs opacity-80 tabular-nums mt-0.5">
                    Te dieron: {formatCurrency(amountReceived)}
                  </div>
                </div>
                <div className="text-3xl font-extrabold font-mono tabular-nums">
                  {formatCurrency(shortfall > 0 ? shortfall : changeGiven)}
                </div>
              </div>
            </div>
          )}

          {method === 'tarjeta' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['Débito', 'Crédito'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setCardType(kind)}
                    className={`min-h-[44px] rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                      cardType === kind
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Tarjeta de {kind}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">
                  Últimos 4 dígitos o número de autorización (opcional)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={referenceInput}
                  onChange={(e) => setReferenceInput(e.target.value)}
                  placeholder="Ej. Term. 4821 / Aut. 092314"
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          {method === 'transferencia' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600">
                Folio / Clave de rastreo SPEI o banco (opcional)
              </label>
              <input
                type="text"
                maxLength={70}
                value={referenceInput}
                onChange={(e) => setReferenceInput(e.target.value)}
                placeholder="Ej. SPEI BBVA #849201"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-xs text-slate-500">
                Confirma que la transferencia haya sido acreditada antes de finalizar el cobro.
              </p>
            </div>
          )}

          {/* Thermal Printer Dispatch to Wired PC */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={sendToPcPrinter}
                onChange={(e) => setSendToPcPrinter(e.target.checked)}
                className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Printer className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>
                    {terminalType === 'zebra_tc22'
                      ? 'Imprimir ticket automáticamente en impresora de la PC'
                      : 'Imprimir ticket en impresora térmica conectada'}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {activePrinter
                    ? `Destino: ${activePrinter.name} (${activePrinter.terminalCode} · ${activePrinter.paperWidth})`
                    : 'Destino: Estación PC-01 · Papel térmico 80mm'}
                </div>
              </div>
            </label>

            {sendToPcPrinter && printers.length > 1 && (
              <select
                value={activePrinter?.id || ''}
                onChange={(e) => onSelectPrinterId(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {printers.map((prt) => (
                  <option key={prt.id} value={prt.id}>
                    {prt.name} — {prt.terminalCode} ({prt.paperWidth})
                  </option>
                ))}
              </select>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canConfirm}
              className="flex-1 min-h-[54px] px-5 rounded-xl bg-emerald-600 text-white text-base font-extrabold hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>
                {submitting
                  ? 'Guardando...'
                  : sendToPcPrinter
                  ? `COBRAR Y SACAR TICKET (${formatCurrency(total)})`
                  : `CONFIRMAR COBRO (${formatCurrency(total)})`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
