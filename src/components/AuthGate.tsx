import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Delete,
  Monitor,
  ScanBarcode,
  Settings,
  Smartphone,
} from 'lucide-react';
import { getServerBaseUrl, posApi, setServerBaseUrl } from '../lib/posApi';
import type { PosUser, StaffRole, TerminalType } from '../types/pos';

interface AuthGateProps {
  initialTerminal: TerminalType;
  onSelectTerminal: (t: TerminalType) => void;
  onAuthenticated: (user: PosUser) => void;
}

export function AuthGate({
  initialTerminal,
  onSelectTerminal,
  onAuthenticated,
}: AuthGateProps) {
  const [users, setUsers] = useState<Array<{ id: string; name: string; role: StaffRole }>>([]);
  const [storeName, setStoreName] = useState('Sempire Ecatepec');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(getServerBaseUrl());

  const loadAccounts = async () => {
    setErrorMsg(null);
    try {
      const data = await posApi.getLoginUsers();
      setUsers(data.users);
      setStoreName(data.storeName || 'Sempire Ecatepec');
      if (data.users.length > 0) {
        setSelectedUserId((prev) => prev || data.users[0].id);
      }
    } catch {
      setErrorMsg('No se encontró la PC principal. Revisa el Wi-Fi o toca "Conectar a otra PC".');
    }
  };

  useEffect(() => {
    void loadAccounts();
  }, []);

  const handleDigit = (d: string) => {
    setErrorMsg(null);
    setPin((prev) => (prev.length < 6 ? prev + d : prev));
  };

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (pin.length < 4) {
      setErrorMsg('Toca los 4 números de tu clave.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await posApi.loginWithPin(selectedUserId || undefined, pin);
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Clave incorrecta. Intenta de nuevo.');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveServerUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerBaseUrl(serverUrlInput);
    setShowServerConfig(false);
    await loadAccounts();
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between py-1">
        <div className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-slate-900">
          <div className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center">
            <ScanBarcode className="w-5 h-5" />
          </div>
          <div>
            <div className="leading-none">{storeName}</div>
            <div className="text-[11px] font-medium text-slate-500 mt-0.5">Punto de Venta</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowServerConfig((v) => !v)}
          className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-slate-500" />
          <span>Conectar a otra PC</span>
        </button>
      </header>

      <main className="max-w-4xl w-full mx-auto my-auto py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Step 1 & 2 */}
        <div className="lg:col-span-6 space-y-5">
          {showServerConfig && (
            <form
              onSubmit={handleSaveServerUrl}
              className="bg-white border-2 border-blue-200 rounded-2xl p-4 space-y-2.5"
            >
              <label className="block text-xs font-bold text-slate-800">
                Dirección IP de la PC principal (solo si usas el Zebra TC22)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  placeholder="Ej. http://192.168.1.50:3000"
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  Guardar
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Déjalo vacío si estás abriendo la caja directamente en la PC.
              </p>
            </form>
          )}

          {/* Step 1: Device */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center">
                1
              </span>
              <h2 className="text-base font-bold text-slate-900">¿Qué equipo estás usando?</h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onSelectTerminal('pc')}
                className={`min-h-[96px] p-4 rounded-2xl border-2 text-left flex flex-col justify-between transition-all cursor-pointer ${
                  initialTerminal === 'pc'
                    ? 'bg-blue-700 text-white border-blue-700 shadow-md'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-blue-300'
                }`}
              >
                <Monitor className={`w-7 h-7 ${initialTerminal === 'pc' ? 'text-white' : 'text-blue-700'}`} />
                <div>
                  <div className="text-sm font-extrabold">Computadora (PC)</div>
                  <div className={`text-xs mt-0.5 ${initialTerminal === 'pc' ? 'text-blue-100' : 'text-slate-500'}`}>
                    Caja, apartados y tickets
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectTerminal('zebra_tc22')}
                className={`min-h-[96px] p-4 rounded-2xl border-2 text-left flex flex-col justify-between transition-all cursor-pointer ${
                  initialTerminal === 'zebra_tc22'
                    ? 'bg-blue-700 text-white border-blue-700 shadow-md'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-blue-300'
                }`}
              >
                <Smartphone className={`w-7 h-7 ${initialTerminal === 'zebra_tc22' ? 'text-white' : 'text-blue-700'}`} />
                <div>
                  <div className="text-sm font-extrabold">Escáner Zebra TC22</div>
                  <div className={`text-xs mt-0.5 ${initialTerminal === 'zebra_tc22' ? 'text-blue-100' : 'text-slate-500'}`}>
                    Escanear, surtir y cobrar
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Step 2: Who is signing in */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center">
                2
              </span>
              <h2 className="text-base font-bold text-slate-900">¿Quién va a trabajar?</h2>
            </div>

            {users.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5">
                {users.map((u) => {
                  const selected = selectedUserId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedUserId(u.id);
                        setErrorMsg(null);
                      }}
                      className={`min-h-[60px] px-4 py-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        selected
                          ? 'border-blue-700 bg-blue-50 text-blue-950'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{u.name}</div>
                        <div className="text-xs text-slate-500">
                          {u.role === 'admin' ? 'Administrador' : 'Cajero'}
                        </div>
                      </div>
                      {selected && <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-2">Cargando usuarios...</div>
            )}

            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              Claves iniciales: <strong>Admin: 1234</strong> · <strong>Cajero: 0000</strong>
            </div>
          </div>
        </div>

        {/* Right: Step 3 PIN Keypad */}
        <div className="lg:col-span-6">
          <form
            onSubmit={handleLogin}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center">
                3
              </span>
              <h2 className="text-base font-bold text-slate-900">Escribe tu clave y entra</h2>
            </div>

            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/[^0-9]/g, ''));
                setErrorMsg(null);
              }}
              placeholder="• • • •"
              className="w-full min-h-[56px] px-4 rounded-xl border-2 border-slate-300 text-center text-2xl font-mono tracking-[0.45em] font-extrabold text-slate-900 focus:outline-none focus:border-blue-700"
            />

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="min-h-[56px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-[0.97] font-mono text-xl font-extrabold text-slate-900 cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPin('')}
                className="min-h-[56px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Borrar todo
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="min-h-[56px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-[0.97] font-mono text-xl font-extrabold text-slate-900 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((prev) => prev.slice(0, -1))}
                className="min-h-[56px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
                aria-label="Borrar último número"
              >
                <Delete className="w-6 h-6" />
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || pin.length < 4}
              className="w-full min-h-[56px] rounded-xl bg-emerald-600 text-white text-base font-extrabold hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 transition-colors cursor-pointer"
            >
              {loading ? 'Entrando...' : 'ENTRAR A LA CAJA'}
            </button>
          </form>
        </div>
      </main>

      <footer className="max-w-4xl w-full mx-auto text-center text-xs text-slate-400 py-1">
        Sempire Ecatepec · Sempire Technology
      </footer>
    </div>
  );
}
