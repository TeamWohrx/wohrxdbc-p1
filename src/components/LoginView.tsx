import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Database,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  ACTIVE_FIRESTORE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  setCustomFirestoreDatabaseId,
} from '../firebase';
import { ALL_AREAS } from '../utils/calculations';
import { formatUserFunctions, isSystemAccount } from '../utils/permissions';
import { WohrxLogoMark } from './WohrxLogo';

export const LoginView: React.FC = () => {
  const {
    db,
    workspaceStatus,
    workspaceError,
    syncing,
    initializeWorkspace,
    refreshWorkspace,
    loginAsUser,
  } = useBdc();

  const [emailInput, setEmailInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<string>('todas');
  const [customDbInput, setCustomDbInput] = useState(
    ACTIVE_FIRESTORE_DATABASE_ID === '(default)' ? '' : ACTIVE_FIRESTORE_DATABASE_ID
  );

  const activeUsers = useMemo(
    () => db.users.filter((u) => u.active),
    [db.users]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeUsers.filter((u) => {
      if (areaFilter !== 'todas') {
        if (areaFilter === 'sistema') {
          if (!isSystemAccount(u)) return false;
        } else if (areaFilter === 'sin_area') {
          if (isSystemAccount(u) || u.area !== null) return false;
        } else if (u.area !== areaFilter) {
          return false;
        }
      }
      if (!q) return true;
      const haystack = `${u.name} ${u.email} ${u.title} ${u.area ?? ''} ${formatUserFunctions(u)}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [activeUsers, areaFilter, searchQuery]);

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const normalized = emailInput.trim().toLowerCase();
    if (!normalized) {
      setLoginError('Ingresá un correo para continuar o elegí una cuenta de la lista.');
      return;
    }
    const found = activeUsers.find((u) => u.email.toLowerCase() === normalized);
    if (!found) {
      setLoginError(
        `No encontramos una cuenta activa con el correo "${normalized}". Probá seleccionarla desde el listado.`
      );
      return;
    }
    loginAsUser(found.id);
  };

  if (workspaceStatus === 'loading') {
    return (
      <div className="min-h-screen bg-[#f4f6fa] flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-8 py-7 flex flex-col items-center gap-3 max-w-sm w-full text-center shadow-xs">
          <WohrxLogoMark className="w-8 h-8 text-[#0b4da2]" />
          <Loader2 className="w-5 h-5 text-[#0b4da2] animate-spin" />
          <p className="text-sm font-semibold text-[#0f2a5c]">Conectando con Wohrx BDC</p>
          <p className="text-xs text-slate-500">
            Cargando la base compartida en <span className="font-mono">{FIREBASE_PROJECT_ID}</span>…
          </p>
        </div>
      </div>
    );
  }

  if (workspaceStatus === 'needs_bootstrap') {
    return (
      <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <WohrxLogoMark className="w-9 h-9 text-[#0b4da2] mb-3" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b4da2]">
              Portal interno de Wohrx · Configuración inicial única
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#0f2a5c] tracking-tight">
              Inicializar base compartida Wohrx BDC
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              La base de Firestore del proyecto{' '}
              <span className="font-mono text-xs text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                {FIREBASE_PROJECT_ID}
              </span>{' '}
              todavía está vacía. Elegí cómo querés cargarla por única vez para todo el equipo:
            </p>
          </div>

          {workspaceError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{workspaceError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void initializeWorkspace('demo')}
              className="text-left p-5 border-2 border-teal-700 bg-teal-50/40 hover:bg-teal-50 rounded-xl transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-2 text-teal-800 font-semibold text-sm">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Cargar con 3 meses de ejemplo</span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-teal-700">
                Recomendado para probar
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Carga las 19 cuentas (18 personas + Administrador), la plantilla BDC mensual v1.0 y 3 ciclos poblados para probar autoevaluaciones, bienestar, compromisos, dashboards y reportes.
              </p>
            </button>

            <button
              type="button"
              disabled={syncing}
              onClick={() => void initializeWorkspace('clean')}
              className="text-left p-5 border border-slate-300 bg-white hover:bg-slate-50 rounded-xl transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Database className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Arrancar en limpio</span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                19 cuentas + BDC v1.0 + 1 período abierto
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Carga las 19 cuentas, asignación de líderes, catálogo de 5 escalas, plantilla BDC mensual v1.0 y 1 período abierto sin respuestas previas.
              </p>
            </button>
          </div>

          {syncing && (
            <div className="flex items-center gap-2 text-xs text-teal-800 font-medium">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Creando colecciones y datos iniciales en {FIREBASE_PROJECT_ID}…</span>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>Sin login de Google · Prototipo compartido en Firestore</span>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Volver a verificar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (workspaceStatus === 'error') {
    return (
      <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-xl w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
          <div>
            <WohrxLogoMark className="w-8 h-8 text-[#0b4da2] mb-2.5" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b4da2]">
              Wohrx BDC · Base compartida ({FIREBASE_PROJECT_ID} · {ACTIVE_FIRESTORE_DATABASE_ID})
            </p>
            <h1 className="mt-1 text-xl font-bold text-[#0f2a5c]">
              Falta terminar la configuración de Firestore
            </h1>
          </div>

          <div
            role="alert"
            className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{workspaceError || 'Error al consultar la base compartida.'}</span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-2 leading-relaxed">
            <p className="font-semibold text-slate-800">Checklist rápido en Firebase Console:</p>
            <p>
              1. Entrá al proyecto{' '}
              <span className="font-mono text-slate-800">{FIREBASE_PROJECT_ID}</span> →{' '}
              <span className="font-medium text-slate-800">Compilación → Firestore Database</span>.
            </p>
            <p>
              2. Si todavía no la creaste, hacé clic en{' '}
              <span className="font-medium text-slate-800">Crear base de datos</span>, dejá el ID{' '}
              <span className="font-mono text-slate-800">(default)</span>, elegí una región (por ejemplo{' '}
              <span className="font-mono text-slate-800">nam5</span> o{' '}
              <span className="font-mono text-slate-800">southamerica-east1</span>) y modo producción.
            </p>
            <p>
              3. En la pestaña <span className="font-medium text-slate-800">Reglas</span>, pegá el contenido del archivo{' '}
              <span className="font-mono text-slate-800">firestore.rules</span> y hacé clic en{' '}
              <span className="font-medium text-slate-800">Publicar</span>.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCustomFirestoreDatabaseId(customDbInput || '(default)');
            }}
            className="border-t border-slate-200 pt-4 space-y-2"
          >
            <label
              htmlFor="custom-db-id"
              className="block text-xs font-medium text-slate-700"
            >
              ¿Creaste la base en <span className="font-mono">{FIREBASE_PROJECT_ID}</span> con un ID distinto de <span className="font-mono">(default)</span>?
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="custom-db-id"
                type="text"
                value={customDbInput}
                onChange={(e) => setCustomDbInput(e.target.value)}
                placeholder="(default)"
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                Usar este ID
              </button>
            </div>
          </form>

          <div className="pt-1">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Reintentar conexión</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] py-10 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna izquierda: Ingreso por correo + contexto */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <WohrxLogoMark className="w-10 h-10 text-[#0b4da2]" />
            <p className="mt-5 text-[11px] font-bold text-[#0b4da2] tracking-wider uppercase">
              Portal interno de Wohrx
            </p>
            <h1 className="mt-1.5 text-2xl font-bold text-[#0f2a5c] tracking-tight">
              Bienvenido/a a Wohrx BDC.
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Conversaciones mensuales de desarrollo y desempeño. Ingresá con tu correo corporativo o elegí tu cuenta en el panel para acceder a tu espacio.
            </p>
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-3.5">
            <div>
              <label
                htmlFor="wohrx-email-input"
                className="block text-xs font-semibold text-[#0f2a5c] mb-1.5"
              >
                Correo corporativo
              </label>
              <input
                id="wohrx-email-input"
                type="email"
                autoComplete="email"
                placeholder="nombre.apellido@wohrx.com"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (loginError) setLoginError('');
                }}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-[#eef2fa] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b4da2] focus:border-[#0b4da2] transition-colors"
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0b4da2] hover:bg-[#083c82] rounded-xl transition-colors"
            >
              <span>Ingresar al portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-5 border-t border-slate-200 space-y-2.5 text-xs text-slate-500">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#0b4da2] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Cada rol respeta las reglas de confidencialidad: bienestar solo visible para la persona y su líder directo; RR. HH. ve agregados con mínimo 3 respuestas.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-pink-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Datos compartidos en vivo en Firestore (<span className="font-mono">{FIREBASE_PROJECT_ID}</span>) entre dispositivos y navegadores.
              </p>
            </div>
          </div>
        </section>

        {/* Columna derecha: Selector rápido de las 19 cuentas */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0f2a5c]">
                Acceso rápido ({activeUsers.length} cuentas)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Seleccioná una persona o la cuenta de sistema Administrador para entrar directamente.
              </p>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0f2a5c] hover:bg-blue-50 bg-slate-100 rounded-lg self-start sm:self-auto transition-colors"
              title="Recargar usuarios desde Firestore"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-7 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar por nombre, correo o función…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-[#eef2fa] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
              />
            </div>
            <div className="sm:col-span-5">
              <select
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                aria-label="Filtrar cuentas por área"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-[#eef2fa] text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
              >
                <option value="todas">Todas las áreas ({activeUsers.length})</option>
                {ALL_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
                <option value="sin_area">Dirección / Solo Líder</option>
                <option value="sistema">Cuenta de sistema</option>
              </select>
            </div>
          </div>

          <div className="max-h-[430px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hay cuentas que coincidan con el filtro aplicado.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const sys = isSystemAccount(u);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => loginAsUser(u.id)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#eef4ff] transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 ${
                          sys
                            ? 'bg-[#0f2a5c] text-white'
                            : 'bg-[#eef4ff] text-[#0b4da2] border border-blue-200/70'
                        }`}
                      >
                        {sys ? <Shield className="w-4 h-4" /> : u.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate group-hover:text-[#0b4da2]">
                          {u.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {sys ? 'Cuenta de sistema' : u.area ?? 'Sin área'} · {formatUserFunctions(u)}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono truncate">
                          {u.email}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#0b4da2] shrink-0 transition-colors" />
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
