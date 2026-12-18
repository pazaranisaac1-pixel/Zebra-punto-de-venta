import { PAYMENT_LABELS, formatCurrency } from '../types/pos';
import type { TicketPayload } from '../lib/escpos';

interface ThermalReceiptProps {
  ticket: TicketPayload;
  printContainerId?: string;
}

export function ThermalReceipt({ ticket, printContainerId }: ThermalReceiptProps) {
  const is58 = ticket.paperWidth === '58mm';

  return (
    <div
      id={printContainerId}
      data-width={ticket.paperWidth}
      className={`bg-white text-black font-mono mx-auto border border-dashed border-slate-300 p-4 leading-snug select-text ${
        is58 ? 'w-[240px] text-[11px]' : 'w-[320px] text-[12px]'
      }`}
    >
      <div className="text-center space-y-0.5 pb-2 border-b border-dashed border-slate-400">
        <div className="font-bold text-sm uppercase tracking-tight">
          {ticket.storeHeader || 'ZebraPOS'}
        </div>
        {ticket.storeSubheader && (
          <div className="text-[10px] text-slate-700 whitespace-pre-line">
            {ticket.storeSubheader}
          </div>
        )}
        {ticket.documentTitle && (
          <div className="pt-1 font-bold text-[11px] uppercase tracking-wide text-black">
            {ticket.documentTitle}
          </div>
        )}
      </div>

      <div className="py-2 space-y-0.5 border-b border-dashed border-slate-400 text-[10px]">
        <div className="flex justify-between gap-2">
          <span>Folio:</span>
          <span className="font-semibold tabular-nums">{ticket.folio}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Fecha:</span>
          <span className="tabular-nums">{ticket.timestampLabel}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Atendió:</span>
          <span className="truncate max-w-[140px]">{ticket.cashierName}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Terminal:</span>
          <span>{ticket.sourceTerminal === 'zebra_tc22' ? 'Zebra TC22' : 'PC Caja'}</span>
        </div>
      </div>

      {ticket.extraLines && ticket.extraLines.length > 0 && (
        <div className="py-2 space-y-1 border-b border-dashed border-slate-400 text-[10px]">
          {ticket.extraLines.map((line, i) => (
            <div key={i} className="leading-snug">
              <span className="font-bold">{line.label}: </span>
              <span className="break-words">{line.value}</span>
            </div>
          ))}
        </div>
      )}

      <div className="py-2 border-b border-dashed border-slate-400 space-y-1.5">
        <div className="flex justify-between font-bold text-[10px]">
          <span>CANT / PRODUCTO</span>
          <span>IMPORTE</span>
        </div>
        {ticket.items.map((item, idx) => (
          <div key={`${item.productId}-${idx}`} className="space-y-0.5">
            <div className="flex justify-between gap-2">
              <span className="break-words">
                {item.qty}x {item.name}
              </span>
              <span className="font-semibold tabular-nums shrink-0">
                {formatCurrency(item.subtotal)}
              </span>
            </div>
            {item.qty > 1 && (
              <div className="text-[10px] text-slate-600 pl-3 tabular-nums">
                {formatCurrency(item.unitPrice)} c/u
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="py-2 space-y-1 border-b border-dashed border-slate-400">
        {ticket.discount > 0 && (
          <>
            <div className="flex justify-between tabular-nums">
              <span>Subtotal:</span>
              <span>{formatCurrency(ticket.subtotal)}</span>
            </div>
            <div className="flex justify-between tabular-nums">
              <span>Descuento:</span>
              <span>-{formatCurrency(ticket.discount)}</span>
            </div>
          </>
        )}
        <div className="flex justify-between font-bold text-sm tabular-nums pt-0.5">
          <span>TOTAL:</span>
          <span>{formatCurrency(ticket.total)}</span>
        </div>
      </div>

      <div className="py-2 space-y-0.5 border-b border-dashed border-slate-400 text-[11px]">
        {ticket.depositSummary ? (
          <>
            <div className="flex justify-between tabular-nums">
              <span>Anticipo / Deja:</span>
              <span className="font-semibold">{formatCurrency(ticket.depositSummary.paid)}</span>
            </div>
            <div className="flex justify-between font-bold text-xs tabular-nums">
              <span>RESTANTE:</span>
              <span>{formatCurrency(ticket.depositSummary.remaining)}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between">
              <span>Método de pago:</span>
              <span className="font-semibold">{PAYMENT_LABELS[ticket.paymentMethod]}</span>
            </div>
            {ticket.paymentMethod === 'efectivo' && (
              <>
                <div className="flex justify-between tabular-nums">
                  <span>Recibido:</span>
                  <span>{formatCurrency(ticket.amountReceived)}</span>
                </div>
                <div className="flex justify-between font-bold tabular-nums">
                  <span>Cambio:</span>
                  <span>{formatCurrency(ticket.changeGiven)}</span>
                </div>
              </>
            )}
            {ticket.paymentReference && (
              <div className="flex justify-between gap-2">
                <span>Referencia:</span>
                <span className="font-semibold truncate max-w-[140px]">{ticket.paymentReference}</span>
              </div>
            )}
          </>
        )}
      </div>

      <div className="pt-2.5 text-center text-[10px] text-slate-700 space-y-1">
        <div>{ticket.footerMessage || '¡Gracias por su compra!'}</div>
        <div className="text-[9px] text-slate-500">Ancho térmico: {ticket.paperWidth}</div>
      </div>
    </div>
  );
}
