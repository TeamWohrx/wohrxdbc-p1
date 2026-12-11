import React, { useMemo, useState } from 'react';
import { ArrowRight, Lock, Search } from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { AreaName } from '../types/bdc';
import { ALL_AREAS } from '../utils/calculations';
import { formatUserFunctions } from '../utils/permissions';

type AreaFilterOption = 'Todas' | 'Sin área / Sistema' | AreaName;
const AREAS: AreaFilterOption[] = ['Todas', 'Sin área / Sistema', ...ALL_AREAS];

export const LoginView: React.FC = () => {
  const { db, loginAsUser } = useBdc();
  const [emailInput, setEmailInput] = useState('alvaro.vargas@wohrx.com');
  const [errorMsg, setErrorMsg] = useState('');
  const [areaFilter, setAreaFilter] = useState<AreaFilterOption>('Todas');
  const [search, setSearch] = useState('');

  const filteredUsers = useMemo(() => {
    return db.users.filter((u) => {
      if (!u.active) return false;
      if (areaFilter === 'Sin área / Sistema') {
        if (u.area !== null) return false;
      } else if (areaFilter !== 'Todas' && u.area !== areaFilter) {
        return false;
      }
      if (
        search.trim() &&
        !u.name.toLowerCase().includes(search.toLowerCase()) &&
        !u.email.toLowerCase().includes(search.toLowerCase()) &&
        !u.title.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [db.users, areaFilter, search]);

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const match = db.users.find(
      (u) => u.active && u.email.toLowerCase() === emailInput.trim().toLowerCase()
    );
    if (!match) {
      setErrorMsg('No encontramos una cuenta activa con ese correo de Wohrx.');
      return;
    }
    setErrorMsg('');
    loginAsUser(match.id);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Columna izquierda: Acceso institucional */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="mb-6">
            <p className="text-xs font-medium text-teal-700 tracking-wide">Wohrx · Personas y Desarrollo</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 tracking-tight">
              Wohrx BDC
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Conversaciones mensuales de desarrollo y desempeño. Simple, concreto y orientado a compromisos reales.
            </p>
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Correo corporativo
              </label>
              <input
                id="login-email"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="nombre.apellido@wohrx.com"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
            >
              <span>Ingresar a Wohrx BDC</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-500">
            <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Capa de datos local persistente activa. Cada función accede únicamente a la información que le corresponde por política de privacidad.
            </p>
          </div>
        </div>

        {/* Columna derecha: Acceso rápido de prueba (18 personas + cuenta Administrador) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Acceso rápido de prueba (18 personas + cuenta Administrador)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Elegí cualquier cuenta para probar permisos, autoevaluaciones, liderazgo directo, RR. HH. o Administración.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, correo o cargo..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg mb-4">
            {AREAS.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => setAreaFilter(area)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  areaFilter === area
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {area}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto pr-1">
            {filteredUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => loginAsUser(user.id)}
                className="w-full py-3 px-2 flex items-center justify-between gap-4 text-left hover:bg-slate-50 rounded-lg transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">
                    {user.avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate group-hover:text-teal-700">
                      {user.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {user.isSystemAccount ? 'Cuenta de sistema' : user.area ?? 'Sin área'} ·{' '}
                      {formatUserFunctions(user)}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-teal-700 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
                  Entrar →
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
