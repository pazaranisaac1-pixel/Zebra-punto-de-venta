import { useMemo, useState } from 'react';
import {
  Clock,
  Pencil,
  Printer,
  Search,
  Smartphone,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  formatTimestamp,
  type RepairNote,
  type RepairStatus,
} from '../types/pos';

interface RepairNotesPanelProps {
  isAdmin: boolean;
  repairs: RepairNote[];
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
  onNotify: (title: string, detail?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  received: 'Recibido',
  in_progress: 'En reparación',
  ready: 'Listo para entregar',
  delivered: 'Entregado',
};

const QUICK_REPAIR_TIMES = ['Mismo día', '2 a 4 horas', '24 horas', '2 a 3 días', '1 semana'];

export function RepairNotesPanel({
  isAdmin,
  repairs,
  onCreateRepair,
  onUpdateRepair,
  onAddRepairPayment,
  onDeleteRepair,
  onPrintRepairNote,
  onNotify,
}: RepairNotesPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [device, setDevice] = useState('');
  const [workDone, setWorkDone] = useState('');
  const [totalInput, setTotalInput] = useState('');
  const [depositInput, setDepositInput] = useState('');
  const [repairTime, setRepairTime] = useState('Mismo día');
  const [saving, setSaving] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RepairStatus>('all');
  const [paymentModalNote, setPaymentModalNote] = useState<RepairNote | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [busyPayment, setBusyPayment] = useState(false);

  const totalAmount = Math.max(0, Number.parseFloat(totalInput) || 0);
  const depositAmount = Math.min(totalAmount, Math.max(0, Number.parseFloat(depositInput) || 0));
  const remainingBalance = Math.max(0, Number((totalAmount - depositAmount).toFixed(2)));

  const stats = useMemo(() => {
    const open = repairs.filter((r) => r.status !== 'delivered');
    return {
      openCount: open.length,
      readyCount: repairs.filter((r) => r.status === 'ready').length,
      pendingBalance: open.reduce((acc, r) => acc + r.remainingBalance, 0),
    };
  }, [repairs]);

  const filteredRepairs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return repairs.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.device.toLowerCase().includes(q) ||
        r.workDone.toLowerCase().includes(q) ||
        r.folio.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [repairs, searchQuery, statusFilter]);

  const resetForm = () => {
    setEditingId(null);
    setCustomerName('');
    setCustomerPhone('');
    setDevice('');
    setWorkDone('');
    setTotalInput('');
    setDepositInput('');
    setRepairTime('Mismo día');
  };

  const startEditing = (note: RepairNote) => {
    setEditingId(note.id);
    setCustomerName(note.customerName);
    setCustomerPhone(note.customerPhone);
    setDevice(note.device);
    setWorkDone(note.workDone);
    setTotalInput(String(note.totalAmount));
    setDepositInput(String(note.depositAmount));
    setRepairTime(note.repairTime);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !device.trim() || !workDone.trim()) {
      onNotify(
        'Campos obligatorios',
        'Completa nombre del cliente, equipo y qué se le va a hacer.',
        'warning'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        device: device.trim(),
        workDone: workDone.trim(),
        totalAmount,
        depositAmount,
        repairTime: repairTime.trim() || 'Por confirmar',
      };

      if (editingId) {
        await onUpdateRepair(editingId, payload);
      } else {
        await onCreateRepair(payload);
      }
      resetForm();
    } catch (err) {
      onNotify(
        'Error al guardar nota',
        err instanceof Error ? err.message : 'No se pudo registrar la nota de reparación.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalNote) return;
    const amt = Number.parseFloat(paymentAmountInput) || 0;
    if (amt <= 0) return;
    setBusyPayment(true);
    try {
      await onAddRepairPayment(paymentModalNote.id, amt);
      setPaymentModalNote(null);
      setPaymentAmountInput('');
    } catch (err) {
      onNotify(
        'Error al abonar',
        err instanceof Error ? err.message : 'Intenta de nuevo.',
        'error'
      );
    } finally {
      setBusyPayment(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sempire Technology Header Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-blue-400 text-xs font-bold uppercase tracking-wider">
            <Wrench className="w-4 h-4" />
            <span>Sempire Technology · Servicio Técnico</span>
          </div>
          <h1 className="text-xl font-extrabold tracking-tight">
            Notas de Reparación (Celulares, Videojuegos y Cómputo)
          </h1>
          <p className="text-xs text-slate-300">
            Control de equipos recibidos, diagnóstico, anticipos, tiempo estimado e impresión de nota térmica.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-right">
          <div className="bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2">
            <div className="text-[11px] text-slate-400">En taller</div>
            <div className="text-lg font-extrabold font-mono text-white tabular-nums">
              {stats.openCount}
            </div>
          </div>
          <div className="bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2">
            <div className="text-[11px] text-slate-400">Listos</div>
            <div className="text-lg font-extrabold font-mono text-emerald-400 tabular-nums">
              {stats.readyCount}
            </div>
          </div>
          <div className="bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2">
            <div className="text-[11px] text-slate-400">Por cobrar</div>
            <div className="text-lg font-extrabold font-mono text-blue-400 tabular-nums">
              {formatCurrency(stats.pendingBalance)}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Repair Note Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-blue-700" />
              <h2 className="text-base font-bold text-slate-900">
                {editingId ? 'Editar nota de servicio' : 'Nueva nota de servicio'}
              </h2>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancelar edición
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Nombre del cliente *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ej. Carlos Mendoza"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Teléfono / WhatsApp
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="55 0000 0000"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Equipo (celular, consola o cómputo) *
            </label>
            <input
              type="text"
              required
              value={device}
              onChange={(e) => setDevice(e.target.value)}
              placeholder="Ej. Samsung A54 / PlayStation 5 / Laptop Lenovo"
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Qué se le hizo / Falla y servicio *
            </label>
            <textarea
              required
              rows={3}
              value={workDone}
              onChange={(e) => setWorkDone(e.target.value)}
              placeholder="Ej. Cambio de display original, mantenimiento interno y pasta térmica..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Tiempo de reparación
            </label>
            <input
              type="text"
              value={repairTime}
              onChange={(e) => setRepairTime(e.target.value)}
              placeholder="Ej. 24 horas, Mismo día 6:00 PM..."
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {QUICK_REPAIR_TIMES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRepairTime(preset)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    repairTime === preset
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Pricing breakdown */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Total (MXN)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={totalInput}
                  onChange={(e) => setTotalInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-right font-mono text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Cuánto deja (Anticipo)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={depositInput}
                  onChange={(e) => setDepositInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-right font-mono text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-xs font-bold text-slate-800">Resta al entregar</span>
              <span className="font-mono text-lg font-extrabold text-blue-700 tabular-nums">
                {formatCurrency(remainingBalance)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white text-sm font-bold cursor-pointer transition-colors"
          >
            {saving
              ? 'Guardando nota...'
              : editingId
              ? 'Actualizar nota de servicio'
              : 'Guardar nota de servicio'}
          </button>
        </form>

        {/* Right: Repair Notes List */}
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por cliente, equipo, trabajo o folio..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | RepairStatus)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">Estado: Todos</option>
              <option value="received">Recibido</option>
              <option value="in_progress">En reparación</option>
              <option value="ready">Listo para entregar</option>
              <option value="delivered">Entregado</option>
            </select>
          </div>

          {filteredRepairs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <Wrench className="w-9 h-9 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">Sin notas de reparación</div>
              <p className="text-xs text-slate-500">
                Crea una nota de Sempire Technology para celulares, videojuegos o cómputo recibidos a servicio.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRepairs.map((note) => (
                <div
                  key={note.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-500">{note.folio}</span>
                        <span
                          className={`font-bold ${
                            note.status === 'delivered'
                              ? 'text-slate-500'
                              : note.status === 'ready'
                              ? 'text-emerald-700'
                              : note.status === 'in_progress'
                              ? 'text-amber-700'
                              : 'text-blue-700'
                          }`}
                        >
                          · {REPAIR_STATUS_LABELS[note.status]}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {note.customerName}
                        {note.customerPhone && (
                          <span className="ml-2 text-xs font-mono font-normal text-slate-500">
                            {note.customerPhone}
                          </span>
                        )}
                      </h3>
                      <div className="text-xs font-semibold text-blue-700">
                        Equipo: {note.device}
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs text-slate-500">
                        Total: <strong className="text-slate-900">{formatCurrency(note.totalAmount)}</strong>
                      </div>
                      <div className="text-xs text-emerald-700 font-semibold">
                        Deja: {formatCurrency(note.depositAmount)}
                      </div>
                      <div className="text-base font-extrabold text-slate-900">
                        Resta: {formatCurrency(note.remainingBalance)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-1.5 text-xs">
                    <div className="text-slate-800 whitespace-pre-line">
                      <span className="font-bold text-slate-600">Trabajo / Servicio: </span>
                      {note.workDone}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-blue-700" />
                        Tiempo estimado: {note.repairTime}
                      </span>
                      <span>
                        {formatTimestamp(note.createdAt)} · Recibió: {note.createdBy}
                      </span>
                    </div>
                  </div>

                  {/* Quick controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={note.status}
                        onChange={(e) =>
                          void onUpdateRepair(note.id, { status: e.target.value as RepairStatus })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 cursor-pointer"
                      >
                        <option value="received">Recibido</option>
                        <option value="in_progress">En reparación</option>
                        <option value="ready">Listo para entregar</option>
                        <option value="delivered">Entregado</option>
                      </select>

                      {note.remainingBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentModalNote(note);
                            setPaymentAmountInput(String(note.remainingBalance));
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                        >
                          Abonar / Liquidar
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onPrintRepairNote(note)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Imprimir nota
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(note)}
                        className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                        title="Editar nota"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void onDeleteRepair(note.id)}
                          className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 hover:bg-red-50 text-red-600 inline-flex items-center justify-center cursor-pointer"
                          title="Eliminar nota"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Repair Payment Modal */}
      {paymentModalNote && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Pago · {paymentModalNote.folio}
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModalNote(null)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="text-sm">
                <div className="font-bold text-slate-900">
                  {paymentModalNote.customerName} · {paymentModalNote.device}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  Saldo pendiente: {formatCurrency(paymentModalNote.remainingBalance)}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Monto que paga (MXN)
                </label>
                <input
                  type="number"
                  min="1"
                  max={paymentModalNote.remainingBalance}
                  step="0.5"
                  required
                  autoFocus
                  value={paymentAmountInput}
                  onChange={(e) => setPaymentAmountInput(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-right font-mono text-lg font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPaymentModalNote(null)}
                  className="min-h-[42px] px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyPayment}
                  className="min-h-[42px] px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  {busyPayment ? 'Guardando...' : 'Confirmar pago'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
