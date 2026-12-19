import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  ACTIVE_FIRESTORE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  setCustomFirestoreDatabaseId,
} from '../firebase';
import loginEditorialImg from '../assets/images/wohrx_login_editorial_1797639530494.jpg';
import { ThemeToggleButton } from './ThemeToggleButton';
import { WohrxLogoMark } from './WohrxLogo';

const REMEMBERED_LEGAJO_KEY = 'wohrx-bdc-remembered-legajo';

function readRememberedLegajo(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(REMEMBERED_LEGAJO_KEY) ?? '';
  } catch {
    return '';
  }
}

export const LoginView: React.FC = () => {
  const {
    workspaceStatus,
    workspaceError,
    syncing,
    initializeWorkspace,
    refreshWorkspace,
    loginWithCredentials,
  } = useBdc();

  const [legajoInput, setLegajoInput] = useState(readRememberedLegajo);
  const [rememberLegajo, setRememberLegajo] = useState(() => Boolean(readRememberedLegajo()));
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [customDbInput, setCustomDbInput] = useState(
    ACTIVE_FIRESTORE_DATABASE_ID === '(default)' ? '' : ACTIVE_FIRESTORE_DATABASE_ID
  );

  useEffect(() => {
    if (!showHelp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowHelp(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showHelp]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const trimmedLegajo = legajoInput.trim();
    if (!trimmedLegajo) {
      setLoginError('Ingresá tu número de legajo.');
      return;
    }

    try {
      if (rememberLegajo) {
        window.localStorage.setItem(REMEMBERED_LEGAJO_KEY, trimmedLegajo);
      } else {
        window.localStorage.removeItem(REMEMBERED_LEGAJO_KEY);
      }
    } catch {
      // Ignore storage errors
    }

    setSubmitting(true);
    try {
      const result = await loginWithCredentials(trimmedLegajo, passwordInput);
      if (!result.ok) {
        setLoginError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (workspaceStatus === 'loading') {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden max-w-sm w-full text-center shadow-xs">
          <div aria-hidden="true" className="h-1.5 w-full wohrx-top-strip" />
          <div className="px-8 py-7 flex flex-col items-center gap-3">
            <WohrxLogoMark className="w-8 h-8 text-[#003f9b]" />
            <Loader2 className="w-5 h-5 text-[#003f9b] animate-spin" />
            <p className="text-sm font-semibold text-[#002863]">Conectando con Wohrx BDC</p>
            <p className="text-xs text-slate-500">
              Cargando la base compartida en <span className="font-mono">{FIREBASE_PROJECT_ID}</span>…
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (workspaceStatus === 'needs_bootstrap') {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-2xl w-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
          <div aria-hidden="true" className="h-1.5 w-full wohrx-top-strip" />
          <div className="p-6 sm:p-8 space-y-6">
          <div>
            <img
              src="/assets/aistudio/logo-wohrx-v6.png"
              alt="Wohrx"
              className="h-8 w-auto object-contain mb-4 dark:brightness-0 dark:invert"
            />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#c8175f]">
              Portal interno de Wohrx · Configuración inicial única
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#003f9b] tracking-tight">
              Inicializar base compartida Wohrx BDC
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              La base de Firestore del proyecto{' '}
              <span className="font-mono text-xs text-[#141313] bg-[#f5f2f0] px-1.5 py-0.5 rounded">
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
              className="text-left p-5 border-2 border-[#003f9b] bg-[#eef3fb]/60 hover:bg-[#eef3fb] rounded-xl transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-2 text-[#003f9b] font-semibold text-sm">
                <Sparkles className="w-4 h-4 shrink-0 text-[#ff3282]" />
                <span>Cargar con 3 meses de ejemplo</span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-[#003078]">
                Recomendado para probar
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Carga las 18 cuentas (17 personas + Administrador), la plantilla BDC mensual v1.0 y 3 ciclos poblados para probar autoevaluaciones, bienestar, compromisos, dashboards y reportes.
              </p>
            </button>

            <button
              type="button"
              disabled={syncing}
              onClick={() => void initializeWorkspace('clean')}
              className="text-left p-5 border border-slate-300 bg-white hover:bg-[#f5f7fb] rounded-xl transition-colors disabled:opacity-60"
            >
              <div className="flex items-center gap-2 text-[#141313] font-semibold text-sm">
                <Database className="w-4 h-4 text-[#003f9b] shrink-0" />
                <span>Arrancar en limpio</span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                18 cuentas + BDC v1.0 + 1 período abierto
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Carga las 18 cuentas, asignación de líderes, catálogo de 5 escalas, plantilla BDC mensual v1.0 y 1 período abierto sin respuestas previas.
              </p>
            </button>
          </div>

          {syncing && (
            <div className="flex items-center gap-2 text-xs text-[#003f9b] font-medium">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Creando colecciones y datos iniciales en {FIREBASE_PROJECT_ID}…</span>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>Acceso con número de legajo y contraseña · Firestore compartido</span>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-[#141313] disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Volver a verificar</span>
            </button>
          </div>
          </div>
        </div>
      </div>
    );
  }

  if (workspaceStatus === 'error') {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-xl w-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
          <div aria-hidden="true" className="h-1.5 w-full wohrx-top-strip" />
          <div className="p-6 sm:p-8 space-y-5">
          <div>
            <WohrxLogoMark className="w-8 h-8 text-[#003f9b] mb-2.5" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#c8175f]">
              Wohrx BDC · Base compartida ({FIREBASE_PROJECT_ID} · {ACTIVE_FIRESTORE_DATABASE_ID})
            </p>
            <h1 className="mt-1 text-xl font-bold text-[#003f9b]">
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

          <div className="bg-[#f5f7fb] border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-2 leading-relaxed">
            <p className="font-semibold text-[#141313]">Checklist rápido en Firebase Console:</p>
            <p>
              1. Entrá al proyecto{' '}
              <span className="font-mono text-[#141313]">{FIREBASE_PROJECT_ID}</span> →{' '}
              <span className="font-medium text-[#141313]">Compilación → Firestore Database</span>.
            </p>
            <p>
              2. Verificá estar en la base{' '}
              <span className="font-mono text-[#141313]">{ACTIVE_FIRESTORE_DATABASE_ID}</span>.
            </p>
            <p>
              3. En la pestaña <span className="font-medium text-[#141313]">Reglas</span>, pegá el contenido actualizado del archivo{' '}
              <span className="font-mono text-[#141313]">firestore.rules</span> y hacé clic en{' '}
              <span className="font-medium text-[#141313]">Publicar</span>.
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
              className="block text-xs font-medium text-[#141313]"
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
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white text-[#141313] focus:outline-none focus:ring-2 focus:ring-[#003f9b]"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-medium text-[#141313] bg-[#f5f2f0] hover:bg-slate-200 rounded-lg whitespace-nowrap"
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
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Reintentar conexión</span>
            </button>
          </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] py-8 px-4 sm:px-6 flex flex-col items-center justify-center gap-5">
      <section className="w-full max-w-[940px] bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
        {/* Franja superior oficial Wohrx V6 */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#003f9b] via-[#5e47df] to-[#ff3282]"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Panel visual institucional: limpio en móvil y con velo Negro -> Azul en escritorio */}
          <div className="lg:col-span-6 flex flex-col bg-[#141313] lg:relative lg:min-h-[550px] overflow-hidden">
            <div className="relative h-52 sm:h-60 lg:h-auto lg:absolute lg:inset-0">
              <img
                src={loginEditorialImg}
                alt="Conversación individual de desarrollo profesional en una oficina de Wohrx"
                className="w-full h-full object-cover object-[50%_58%]"
                referrerPolicy="no-referrer"
              />
              <div
                aria-hidden="true"
                className="hidden lg:block absolute inset-0 bg-gradient-to-t from-[#141313]/95 via-[#003f9b]/35 to-[#141313]/45"
              />
              <div
                aria-hidden="true"
                className="lg:hidden absolute inset-0 bg-gradient-to-b from-[#141313]/55 via-transparent to-[#141313]/45"
              />

              <div className="absolute top-0 left-0 z-10 p-5 sm:p-7">
                <img
                  src="/assets/aistudio/logo-wohrx-v6.png"
                  alt="Wohrx"
                  className="h-7 w-auto object-contain brightness-0 invert"
                />
              </div>
            </div>

            <div className="relative z-10 px-6 py-5 sm:px-8 sm:py-6 lg:p-9 lg:mt-auto bg-gradient-to-r from-[#141313] via-[#0b2351] to-[#003f9b] lg:bg-none space-y-2.5">
              <div aria-hidden="true" className="h-[2px] w-10 bg-[#ff3282]" />
              <h2 className="text-lg sm:text-2xl font-bold text-white leading-snug tracking-tight max-w-sm">
                Revolucionando el mundo del trabajo.
              </h2>
              <p className="text-sm text-white/90 leading-relaxed max-w-sm">
                Tu espacio mensual para la autoevaluación, la conversación 1:1 con tu líder y el seguimiento de objetivos.
              </p>
              <p className="text-xs text-white/80 pt-1">
                Consultoría legal · Recursos humanos · Data analytics · Coaching
              </p>
            </div>
          </div>

          {/* Formulario de acceso */}
          <div className="lg:col-span-6 p-7 sm:p-9 lg:p-10 flex flex-col justify-center space-y-6">
            <div>
              <p className="text-[11px] font-semibold text-[#003f9b] tracking-wider uppercase">
                Portal interno
              </p>
              <h1 className="mt-1.5 text-2xl font-bold text-[#002863] tracking-tight">
                Te damos la bienvenida a Wohrx BDC
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Ingresá con tu número de legajo y tu contraseña.
              </p>
            </div>

            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="wohrx-legajo-input"
                  className="block text-xs font-semibold text-[#002863] mb-1.5"
                >
                  Número de legajo
                </label>
                <input
                  id="wohrx-legajo-input"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Ej. WHX4817"
                  value={legajoInput}
                  onChange={(e) => {
                    setLegajoInput(e.target.value);
                    if (loginError) setLoginError('');
                  }}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#c9d7ec] rounded-xl bg-[#eef3fb] text-[#141313] placeholder:text-slate-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5e47df]/35 focus:border-[#5e47df] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="wohrx-password-input"
                  className="block text-xs font-semibold text-[#002863] mb-1.5"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    id="wohrx-password-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Ingresá tu contraseña"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (loginError) setLoginError('');
                    }}
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-[#c9d7ec] rounded-xl bg-[#eef3fb] text-[#141313] placeholder:text-slate-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5e47df]/35 focus:border-[#5e47df] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8f9193] hover:text-[#002863] rounded focus:outline-none focus:ring-2 focus:ring-[#5e47df]/40"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberLegajo}
                    onChange={(e) => setRememberLegajo(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 accent-[#003f9b] focus:ring-2 focus:ring-[#5e47df]/35"
                  />
                  <span>Recordar mi legajo</span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowHelp(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#003f9b] hover:text-[#5e47df] transition-colors rounded focus:outline-none focus:ring-2 focus:ring-[#5e47df]/35"
                >
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Ayuda para ingresar</span>
                </button>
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
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#003f9b] via-[#5e47df] to-[#ff3282] hover:brightness-105 active:brightness-95 rounded-xl transition-all disabled:opacity-60 mt-1 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#5e47df]/50 focus:ring-offset-2 dark:focus:ring-offset-[#131a29]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verificando…</span>
                  </>
                ) : (
                  <>
                    <span>Ingresar al portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-200/80 flex items-center gap-2 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-[#003f9b] shrink-0" />
              <p>Acceso confidencial protegido según tu rol.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="w-full max-w-[940px] flex flex-col sm:flex-row items-center justify-between gap-3 px-1">
        <p className="text-xs text-slate-600">
          © 2026 Wohrx Group · Buenos Aires, Argentina
        </p>
        <ThemeToggleButton />
      </footer>

      {/* Diálogo modal de ayuda para ingresar (evita saltos de altura en la tarjeta) */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141313]/60"
          onClick={() => setShowHelp(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wohrx-login-help-title"
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div aria-hidden="true" className="h-1 w-full bg-gradient-to-r from-[#003f9b] via-[#5e47df] to-[#ff3282]" />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="wohrx-login-help-title" className="text-base font-bold text-[#002863]">
                    Ayuda para ingresar
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Información rápida para acceder a Wohrx BDC
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  aria-label="Cerrar ventana de ayuda"
                  className="p-1 text-slate-500 hover:text-[#002863] rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>
                  <span className="font-semibold text-[#002863]">Primer ingreso:</span> si todavía no te asignaron una contraseña, ingresá únicamente tu número de legajo y dejá el campo de contraseña vacío.
                </p>
                <p>
                  <span className="font-semibold text-[#002863]">Restablecimiento de clave:</span> si olvidaste tu contraseña o necesitás ayuda con tu legajo, contactá al equipo de RR. HH. o Administración.
                </p>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  className="no-gradient-btn px-4 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg transition-colors"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
