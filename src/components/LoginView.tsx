import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  ACTIVE_FIRESTORE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  setCustomFirestoreDatabaseId,
} from '../firebase';
import { ThemeToggleButton } from './ThemeToggleButton';
import { WohrxLogoMark } from './WohrxLogo';

export const LoginView: React.FC = () => {
  const {
    workspaceStatus,
    workspaceError,
    syncing,
    initializeWorkspace,
    refreshWorkspace,
    loginWithCredentials,
  } = useBdc();

  const [legajoInput, setLegajoInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [customDbInput, setCustomDbInput] = useState(
    ACTIVE_FIRESTORE_DATABASE_ID === '(default)' ? '' : ACTIVE_FIRESTORE_DATABASE_ID
  );

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!legajoInput.trim()) {
      setLoginError('Ingresá tu número de legajo.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginWithCredentials(legajoInput, passwordInput);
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
    <div className="min-h-screen bg-[#f5f7fb] py-10 px-4 sm:px-6 flex items-center justify-center">
      <section className="w-full max-w-[440px] bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
        {/* Franja superior con degradado oficial Wohrx V6 */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-r from-[#003f9b] via-[#5e47df] to-[#ff3282]"
        />

        <div className="p-7 sm:p-8 space-y-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <img
                src="/assets/aistudio/logo-wohrx-v6.png"
                alt="Wohrx"
                className="h-8 w-auto object-contain shrink-0 dark:brightness-0 dark:invert"
              />
              <div className="flex items-center gap-2 shrink-0">
                <ThemeToggleButton compact />
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void refreshWorkspace()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 h-8 text-xs font-medium text-[#002863] bg-[#f4f7fc] hover:bg-[#eef3fb] border border-[#d6e0ee] rounded-lg transition-colors disabled:opacity-60"
                  title="Actualizar datos desde Firestore"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#003f9b] ${syncing ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
              </div>
            </div>

            <p className="mt-6 text-[11px] font-bold text-[#003f9b] tracking-wider uppercase">
              Portal interno de Wohrx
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
                placeholder="Ej. WHX4817 o Mario"
                value={legajoInput}
                onChange={(e) => {
                  setLegajoInput(e.target.value);
                  if (loginError) setLoginError('');
                }}
                className="w-full px-3.5 py-2.5 text-sm border border-[#c9d7ec] rounded-xl bg-[#eef3fb] text-[#141313] placeholder:text-slate-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b] transition-colors"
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
                  placeholder="Dejá vacío si aún no tenés contraseña"
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (loginError) setLoginError('');
                  }}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-[#c9d7ec] rounded-xl bg-[#eef3fb] text-[#141313] placeholder:text-slate-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8f9193] hover:text-[#002863] rounded"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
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
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#003f9b] via-[#5e47df] to-[#ff3282] hover:brightness-105 active:brightness-95 rounded-xl transition-all disabled:opacity-60 mt-1 shadow-xs"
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

          <div className="pt-5 border-t border-slate-200/80 space-y-3 text-xs text-slate-600">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#003f9b] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Cada rol respeta las reglas de confidencialidad: bienestar solo visible para la persona y su líder directo; RR. HH. ve agregados con mínimo 3 respuestas.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#ff3282] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Si todavía no te generaron una contraseña, podés ingresar solo con tu legajo dejando la contraseña vacía. Si ya tenés clave y necesitás restablecerla, solicitala al Administrador principal.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
