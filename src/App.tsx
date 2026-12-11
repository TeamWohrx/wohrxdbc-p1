import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  ClipboardCheck,
  LogOut,
  Menu,
  RotateCcw,
  Settings,
  Target,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { AdminView } from './components/AdminView';
import { DashboardsView } from './components/DashboardsView';
import { LeaderWorkspaceView } from './components/LeaderWorkspaceView';
import { LoginView } from './components/LoginView';
import { NotificationsPanel } from './components/NotificationsPanel';
import { ObjectivesAndCommitmentsView } from './components/ObjectivesAndCommitmentsView';
import { PersonalProfileView } from './components/PersonalProfileView';
import { SelfAssessmentView } from './components/SelfAssessmentView';
import { BdcProvider, useBdc } from './context/BdcContext';
import {
  canAccessAdmin,
  canAccessGeneralReports,
  formatUserFunctions,
  hasRole,
  isSystemAccount,
} from './utils/permissions';

type NavSection =
  | 'self_assessment'
  | 'leader'
  | 'objectives'
  | 'dashboards'
  | 'profile'
  | 'admin';

const WohrxShell: React.FC = () => {
  const { db, currentUser, loginAsUser, logout, resetDemoData } = useBdc();
  const [section, setSection] = useState<NavSection>('self_assessment');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems = useMemo(() => {
    if (!currentUser) return [];
    const items: Array<{ id: NavSection; label: string; Icon: React.ElementType }> = [];

    // La cuenta de sistema Administrador accede exclusivamente al panel de Administración
    if (isSystemAccount(currentUser)) {
      if (canAccessAdmin(currentUser)) {
        items.push({ id: 'admin', label: 'Administración', Icon: Settings });
      }
      return items;
    }

    if (hasRole(currentUser, 'collaborator')) {
      items.push({ id: 'self_assessment', label: 'Mi BDC', Icon: ClipboardCheck });
      items.push({ id: 'objectives', label: 'Objetivos y acuerdos', Icon: Target });
    }
    if (hasRole(currentUser, 'leader')) {
      items.push({ id: 'leader', label: 'Mi equipo (Líder)', Icon: UserCheck });
    }
    if (hasRole(currentUser, 'collaborator') || canAccessGeneralReports(currentUser)) {
      items.push({ id: 'dashboards', label: 'Dashboards y reportes', Icon: BarChart3 });
    }
    if (hasRole(currentUser, 'collaborator')) {
      items.push({ id: 'profile', label: 'Mi perfil e historial', Icon: UserCircle2 });
    }
    return items;
  }, [currentUser]);

  if (!currentUser) {
    return <LoginView />;
  }

  // Asegurar que al cambiar de usuario se muestre una sección válida para sus funciones
  const activeSection = navItems.some((n) => n.id === section)
    ? section
    : navItems[0]?.id ?? 'leader';

  const unreadCount = db.notifications.filter(
    (n) => n.userId === currentUser.id && !n.read
  ).length;

  const activeSectionTitle = navItems.find((i) => i.id === activeSection)?.label ?? 'Wohrx BDC';
  const currentAreaLabel = currentUser.isSystemAccount
    ? 'Cuenta de sistema'
    : currentUser.area ?? 'Sin área';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-6 py-5 border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Wohrx BDC
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Navegación principal">
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors text-left ${
                  isActive
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Selector de prueba (único lugar donde figura la cuenta Administrador además de la auditoría) */}
        <div className="p-4 border-t border-slate-200 space-y-3 bg-slate-50/70">
          <div>
            <label htmlFor="desktop-user-switcher" className="block text-xs font-medium text-slate-500 mb-1">
              Probar vista como otra cuenta
            </label>
            <select
              id="desktop-user-switcher"
              value={currentUser.id}
              onChange={(e) => {
                loginAsUser(e.target.value);
              }}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {db.users
                .filter((u) => u.active)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.isSystemAccount
                      ? 'Administrador (Cuenta de sistema)'
                      : `${u.name} (${u.area ?? 'Sin área'} · ${formatUserFunctions(u)})`}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
              title="Restaurar datos de ejemplo"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reiniciar demo</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {activeSectionTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-900">{currentUser.name}</p>
              <p className="text-xs text-slate-500">
                {currentAreaLabel} · {formatUserFunctions(currentUser)}
              </p>
            </div>

            {!isSystemAccount(currentUser) && (
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                className="relative inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                aria-label="Abrir recordatorios y avisos"
              >
                <Bell className="w-4 h-4" />
                <span className="hidden sm:inline">Avisos</span>
                {unreadCount > 0 && (
                  <span className="font-mono font-semibold text-teal-700 tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Drawer móvil */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <span className="text-base font-bold text-slate-900">Wohrx BDC</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-slate-500 hover:text-slate-900"
                  aria-label="Cerrar menú"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex-1 p-3 space-y-1">
                {navItems.map(({ id, label, Icon }) => {
                  const isActive = activeSection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSection(id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-lg text-left ${
                        isActive
                          ? 'bg-teal-50 text-teal-800'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="p-4 border-t border-slate-200 space-y-3 bg-slate-50">
                <label className="block text-xs font-medium text-slate-600">
                  Cambiar cuenta de prueba
                </label>
                <select
                  value={currentUser.id}
                  onChange={(e) => {
                    loginAsUser(e.target.value);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {db.users
                    .filter((u) => u.active)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.isSystemAccount
                          ? 'Administrador (Cuenta de sistema)'
                          : `${u.name} (${u.area ?? 'Sin área'})`}
                      </option>
                    ))}
                </select>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={resetDemoData}
                    className="text-xs text-slate-600"
                  >
                    Reiniciar demo
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="text-xs font-medium text-slate-800"
                  >
                    Cerrar sesión
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Contenido principal */}
        <main className="flex-1 px-4 sm:px-8 py-8 max-w-6xl w-full mx-auto">
          {activeSection === 'self_assessment' && <SelfAssessmentView />}
          {activeSection === 'leader' && <LeaderWorkspaceView />}
          {activeSection === 'objectives' && <ObjectivesAndCommitmentsView />}
          {activeSection === 'dashboards' && <DashboardsView />}
          {activeSection === 'profile' && <PersonalProfileView />}
          {activeSection === 'admin' && <AdminView />}
        </main>
      </div>

      {!isSystemAccount(currentUser) && (
        <NotificationsPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      )}
    </div>
  );
};

export default function App() {
  return (
    <BdcProvider>
      <WohrxShell />
    </BdcProvider>
  );
}
