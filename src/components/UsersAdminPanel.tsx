import { useState } from 'react';
import { HardDriveDownload, KeyRound, Save, ShieldCheck, Store, Trash2, UserPlus } from 'lucide-react';
import type { PosUser, StaffRole, StoreConfig } from '../types/pos';

interface UsersAdminPanelProps {
  currentUserId: string;
  users: PosUser[];
  storeConfig: StoreConfig;
  onCreateUser: (params: { name: string; role: StaffRole; pin: string }) => Promise<void>;
  onUpdateUser: (userId: string, updates: { name?: string; role?: StaffRole; pin?: string; active?: boolean }) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onSaveStoreConfig: (cfg: StoreConfig) => Promise<void>;
  onNotify: (title: string, detail?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function UsersAdminPanel({
  currentUserId,
  users,
  storeConfig,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onSaveStoreConfig,
  onNotify,
}: UsersAdminPanelProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffRole>('cajero');
  const [pin, setPin] = useState('');
  const [creating, setCreating] = useState(false);

  const [storeName, setStoreName] = useState(storeConfig.storeName);
  const [storeAddress, setStoreAddress] = useState(storeConfig.storeAddress);
  const [storePhone, setStorePhone] = useState(storeConfig.storePhone);
  const [ticketFooter, setTicketFooter] = useState(storeConfig.ticketFooter);
  const [savingStore, setSavingStore] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || pin.length < 4) return;
    setCreating(true);
    try {
      await onCreateUser({ name: name.trim(), role, pin });
      setName('');
      setPin('');
      onNotify('Usuario creado', 'Ya puede iniciar sesión con su PIN en PC o Zebra TC22.', 'success');
    } catch (err) {
      onNotify('No se pudo crear usuario', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleStoreSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) return;
    setSavingStore(true);
    try {
      await onSaveStoreConfig({
        storeName: storeName.trim(),
        storeAddress: storeAddress.trim(),
        storePhone: storePhone.trim(),
        ticketFooter: ticketFooter.trim(),
      });
      onNotify('Sucursal actualizada', 'Los próximos tickets térmicos mostrarán estos datos.', 'success');
    } catch (err) {
      onNotify('Error al guardar', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSavingStore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Usuarios, Cajeros y Empaquetado</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Gestiona accesos por PIN para Administradores y Cajeros sincronizados en red local o remota.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6">
          {/* Create User */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">Crear nuevo Cajero o Administrador</h2>
            </div>

            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre (Ej. María Caja 2)"
                className="sm:col-span-5 min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="sm:col-span-3 min-h-[42px] px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="cajero">Cajero</option>
                <option value="admin">Administrador</option>
              </select>
              <input
                type="text"
                required
                inputMode="numeric"
                minLength={4}
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="PIN 4-6"
                className="sm:col-span-2 min-h-[42px] px-3 rounded-lg border border-slate-300 font-mono text-sm"
              />
              <button
                type="submit"
                disabled={creating || pin.length < 4}
                className="sm:col-span-2 min-h-[42px] px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:bg-slate-400 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Crear</span>
              </button>
            </form>
          </div>

          {/* Registered Users List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <h2 className="text-sm font-bold text-slate-900">Usuarios registrados</h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">{users.length} cuentas</span>
            </div>

            <div className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <div key={u.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {u.name}
                        {isSelf && <span className="ml-2 text-xs font-medium text-blue-700">· En sesión</span>}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span>{u.role === 'admin' ? 'Administrador' : 'Cajero'}</span>
                        <span>·</span>
                        {u.pin && <span className="font-mono text-slate-700">PIN {u.pin}</span>}
                        <span>·</span>
                        <span className={u.active ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                          {u.active ? 'Activo' : 'Suspendido'}
                        </span>
                      </div>
                    </div>

                    {!isSelf && (
                      <div className="flex items-center gap-2">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            void onUpdateUser(u.id, { role: e.target.value as StaffRole })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="cajero">Cajero</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void onUpdateUser(u.id, { active: !u.active })}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {u.active ? 'Suspender' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteUser(u.id)}
                          className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                          aria-label="Eliminar usuario"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Native .APK & .EXE Packaging Guide */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <HardDriveDownload className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Compilar instaladores .EXE (Windows PC) y .APK (Zebra TC22)
              </h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Este proyecto incluye un flujo automático (<code className="font-mono">.github/workflows/build-installers.yml</code>): al subir el proyecto a <strong>GitHub</strong>, compila automáticamente el <strong>.EXE de Windows</strong> y el <strong>.APK para Zebra TC22</strong> en la pestaña <strong>Actions</strong> sin instalar Android Studio ni programas en tu PC. También puedes compilarlos localmente:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="font-bold text-slate-900">1. Instalador PC (.exe)</div>
                <div className="font-mono text-[11px] text-slate-700 leading-relaxed">
                  npm install -D electron electron-builder<br />
                  npm run build:exe
                </div>
                <div className="text-[11px] text-slate-500">
                  Genera el instalador y versión portable en <code className="font-mono">release/</code> con servidor local en puerto 3000 incluido.
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="font-bold text-slate-900">2. App Zebra TC22 (.apk)</div>
                <div className="font-mono text-[11px] text-slate-700 leading-relaxed">
                  npm install @capacitor/core @capacitor/cli @capacitor/android<br />
                  npm run build &amp;&amp; npx cap add android<br />
                  npx cap sync android
                </div>
                <div className="text-[11px] text-slate-500">
                  Compila con <code className="font-mono">./gradlew assembleDebug</code> o descarga el <code className="font-mono">ZebraPOS-TC22.apk</code> directo desde GitHub Actions.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Store Metadata */}
        <div className="xl:col-span-5">
          <form
            onSubmit={handleStoreSave}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">Datos del negocio para tickets</h2>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Nombre comercial</label>
              <input
                type="text"
                required
                maxLength={100}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Dirección</label>
              <input
                type="text"
                maxLength={160}
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Teléfono</label>
              <input
                type="text"
                maxLength={40}
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Mensaje al pie del ticket</label>
              <input
                type="text"
                maxLength={160}
                value={ticketFooter}
                onChange={(e) => setTicketFooter(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingStore}
              className="w-full min-h-[42px] px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingStore ? 'Guardando...' : 'Guardar datos de sucursal'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
