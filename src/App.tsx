import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  Calendar,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  LayoutList,
  LogOut,
  Menu,
  RefreshCw,
  Target,
  UserCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { AdminGeneralView } from './components/AdminGeneralView';
import { AdminView } from './components/AdminView';
import { DashboardsView } from './components/DashboardsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HrWorkspaceView } from './components/HrWorkspaceView';
import { LeaderWorkspaceView } from './components/LeaderWorkspaceView';
import { LoginView } from './components/LoginView';
import { NotificationsPanel } from './components/NotificationsPanel';
import { ObjectivesAndCommitmentsView } from './components/ObjectivesAndCommitmentsView';
import { PersonalProfileView } from './components/PersonalProfileView';
import { SelfAssessmentView } from './components/SelfAssessmentView';
import { ThemeToggleButton } from './components/ThemeToggleButton';
import { WohrxLogoMark } from './components/WohrxLogo';
import { BdcProvider, useBdc } from './context/BdcContext';
import { ThemeProvider } from './context/ThemeContext';
import {
  canAccessGeneralReports,
  formatUserFunctions,
  hasHrPermissions,
  hasRole,
  isDelegatedAdmin,
  isPrimaryAdmin,
  isSystemAccount,
} from './utils/permissions';

type NavSection =
  | 'self_assessment'
  | 'autoevaluacion'
  | 'leader'
  | 'objectives'
  | 'dashboards'
  | 'profile'
  | 'hr_evaluations'
  | 'hr_supervisors'
  | 'hr_cycles'
  | 'hr_forms'
  | 'hr_reports'
  | 'admin_general'
  | 'admin_users'
  | 'admin_cycles'
  | 'admin_forms'
  | 'admin_reports'
  | 'admin_audit';

const WohrxShell: React.FC = () => {
  const {
    db,
    currentUser,
    workspaceStatus,
    syncError,
    clearSyncError,
    syncing,
    refreshWorkspace,
    switchAccountAsPrimaryAdmin,
    logout,
  } = useBdc();
  const [section, setSection] = useState<NavSection>('self_assessment');
  const [assessmentFormOpen, setAssessmentFormOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const handleSelectNavSection = (next: NavSection) => {
    setSection(next);
    if (next === 'autoevaluacion') {
      setAssessmentFormOpen(false);
    }
  };

  const activeUsers = useMemo(
    () => db.users.filter((u) => u.active),
    [db.users]
  );

  const navItems = useMemo(() => {
    if (!currentUser) return [];
    const items: Array<{
      id: NavSection;
      label: string;
      Icon: React.ElementType;
      group?: 'bdc' | 'hr' | 'admin';
    }> = [];

    // El Administrador principal (cuenta de sistema) accede a todas las secciones administrativas
    if (isPrimaryAdmin(currentUser)) {
      items.push({ id: 'admin_general', label: 'General', Icon: LayoutDashboard, group: 'admin' });
      items.push({ id: 'admin_users', label: 'Usuarios y líderes', Icon: Users, group: 'admin' });
      items.push({ id: 'admin_cycles', label: 'Períodos y estados', Icon: Calendar, group: 'admin' });
      items.push({ id: 'admin_forms', label: 'Formularios', Icon: FileSpreadsheet, group: 'admin' });
      items.push({ id: 'admin_reports', label: 'Reportes RR. HH.', Icon: FileText, group: 'admin' });
      items.push({ id: 'admin_audit', label: 'Auditoría', Icon: History, group: 'admin' });
      return items;
    }

    if (hasRole(currentUser, 'collaborator')) {
      items.push({ id: 'self_assessment', label: 'Mi BDC', Icon: LayoutList, group: 'bdc' });
      items.push({ id: 'autoevaluacion', label: 'Autoevaluación', Icon: ClipboardCheck, group: 'bdc' });
      items.push({ id: 'objectives', label: 'Objetivos y acuerdos', Icon: Target, group: 'bdc' });
    }
    if (hasRole(currentUser, 'leader')) {
      items.push({ id: 'leader', label: 'Mi equipo (Líder)', Icon: UserCheck, group: 'bdc' });
    }
    if (hasRole(currentUser, 'collaborator') || canAccessGeneralReports(currentUser)) {
      items.push({ id: 'dashboards', label: 'Dashboards y reportes', Icon: BarChart3, group: 'bdc' });
    }
    if (hasRole(currentUser, 'collaborator')) {
      items.push({ id: 'profile', label: 'Mi perfil e historial', Icon: UserCircle2, group: 'bdc' });
    }

    // RR. HH. (integrantes activos de RRHH y Operaciones)
    if (hasHrPermissions(currentUser)) {
      items.push({
        id: 'hr_evaluations',
        label: 'Evaluaciones (RR. HH.)',
        Icon: ClipboardCheck,
        group: 'hr',
      });
      items.push({
        id: 'hr_supervisors',
        label: 'Supervisores',
        Icon: Users,
        group: 'hr',
      });
      items.push({
        id: 'hr_cycles',
        label: 'Ciclos y plazos',
        Icon: Calendar,
        group: 'hr',
      });
      items.push({
        id: 'hr_forms',
        label: 'Formularios y criterios',
        Icon: FileSpreadsheet,
        group: 'hr',
      });
      items.push({
        id: 'hr_reports',
        label: 'Informes RR. HH.',
        Icon: BarChart3,
        group: 'hr',
      });
    }

    // Administradores delegados conservan su BDC y suman acceso limitado de administración
    if (isDelegatedAdmin(currentUser)) {
      items.push({ id: 'admin_users', label: 'Usuarios y líderes', Icon: Users, group: 'admin' });
      items.push({ id: 'admin_cycles', label: 'Períodos y estados', Icon: Calendar, group: 'admin' });
      items.push({ id: 'admin_audit', label: 'Auditoría', Icon: History, group: 'admin' });
    }

    return items;
  }, [currentUser]);

  if (workspaceStatus !== 'ready' || !currentUser) {
    return <LoginView />;
  }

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
    <div className="min-h-screen bg-[#f5f7fb] flex flex-col lg:flex-row">
      {/* Sidebar Desktop (Identidad Wohrx V6: Negro -> Azul) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-wohrx-sidebar text-white border-r border-[#141313]">
        <div className="px-5 py-4 border-b border-white/10 flex items-center gap-3 relative">
          <div className="w-9 h-9 rounded-lg bg-white wohrx-logo-chip flex items-center justify-center shrink-0 shadow-xs">
            <WohrxLogoMark className="w-6 h-6 text-[#003f9b]" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="text-[10px] font-bold tracking-wider uppercase text-blue-200/80">
              Portal interno
            </p>
            <p className="text-sm font-bold tracking-tight text-white truncate">
              Wohrx BDC
            </p>
          </div>
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#003f9b] via-[#5e47df] to-[#ff3282]"
          />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Navegación principal">
          <p className="px-3 pb-2 text-[10px] font-semibold tracking-wider uppercase text-blue-200/60">
            {isPrimaryAdmin(currentUser) ? 'Administración principal' : 'Menú'}
          </p>
          {navItems.map(({ id, label, Icon, group }, idx) => {
            const isActive = activeSection === id;
            const prevGroup = idx > 0 ? navItems[idx - 1].group : undefined;
            const showHrHeader = group === 'hr' && prevGroup !== 'hr';
            const showDelegatedHeader =
              group === 'admin' &&
              (prevGroup === 'bdc' || prevGroup === 'hr') &&
              isDelegatedAdmin(currentUser);
            const unreadReportsCount =
              id === 'admin_reports'
                ? db.notifications.filter(
                    (n) =>
                      n.userId === currentUser.id && n.type === 'hr_report' && !n.read
                  ).length
                : 0;
            return (
              <React.Fragment key={id}>
                {showHrHeader && (
                  <p className="px-3 pt-4 pb-1.5 text-[10px] font-semibold tracking-wider uppercase text-blue-200/60 border-t border-white/10 mt-3">
                    Recursos Humanos
                  </p>
                )}
                {showDelegatedHeader && (
                  <p className="px-3 pt-4 pb-1.5 text-[10px] font-semibold tracking-wider uppercase text-blue-200/60 border-t border-white/10 mt-3">
                    Admin delegado
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => handleSelectNavSection(id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors text-left ${
                    isActive
                      ? 'bg-white/15 text-white'
                      : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#ff3282]' : 'text-blue-200/70'
                      }`}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {unreadReportsCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[#ff3282] text-white tabular-nums shrink-0">
                      {unreadReportsCount}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Cambio rápido de cuenta (solo Administrador principal) + sincronización */}
        <div className="p-4 border-t border-white/10 space-y-3 bg-[#141313]/55">
          {isPrimaryAdmin(currentUser) && (
            <div className="space-y-1.5">
              <label
                htmlFor="desktop-account-switcher"
                className="text-[11px] font-medium text-blue-200/80 flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5 text-[#ff3282]" />
                <span>Cambiar cuenta</span>
              </label>
              <select
                id="desktop-account-switcher"
                value={currentUser.id}
                onChange={(e) => switchAccountAsPrimaryAdmin(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#003078] border border-white/15 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-[#ff3282]/70"
              >
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id} className="bg-[#002863] text-white">
                    {u.isSystemAccount
                      ? `${u.name} (Principal)`
                      : `${u.name} · ${formatUserFunctions(u)}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={syncing}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-1 text-xs text-blue-200/80 hover:text-white disabled:opacity-50"
              title="Actualizar datos desde Firestore"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-100 hover:text-white"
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
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-[#003f9b] hover:bg-[#eef3fb] rounded-lg"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#8f9193] leading-none mb-1 hidden sm:block">
                Portal de desarrollo · Wohrx
              </p>
              <p className="text-sm font-bold text-[#003f9b] truncate leading-tight">
                {activeSectionTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden sm:block text-right mr-1">
              <p className="text-xs font-semibold text-[#141313]">
                {currentUser.name}
                {currentUser.legajo && (
                  <span className="ml-1.5 font-mono text-[11px] font-normal text-[#8f9193]">
                    ({currentUser.legajo})
                  </span>
                )}
              </p>
              <p className="text-xs text-slate-500">
                {currentAreaLabel} · {formatUserFunctions(currentUser)}
              </p>
            </div>

            <ThemeToggleButton compact />

            {!isSystemAccount(currentUser) && (
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                className="relative inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#c8175f] bg-[#fff0f6] hover:bg-[#ffe0ec] border border-[#ffc2da] rounded-lg whitespace-nowrap shrink-0 transition-colors"
                aria-label="Abrir recordatorios y avisos"
              >
                <Bell className="w-4 h-4 text-[#ff3282]" />
                <span className="hidden sm:inline">Avisos</span>
                {unreadCount > 0 && (
                  <span className="font-mono font-bold text-[#a0114b] tabular-nums">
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
            className="fixed inset-0 z-50 lg:hidden flex bg-[#141313]/60"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="w-72 max-w-[85vw] bg-wohrx-sidebar text-white h-full flex flex-col border-r border-[#141313]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between relative">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-white wohrx-logo-chip flex items-center justify-center shrink-0">
                    <WohrxLogoMark className="w-6 h-6 text-[#003f9b]" />
                  </div>
                  <span className="text-sm font-bold text-white">Wohrx BDC</span>
                </div>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#003f9b] via-[#5e47df] to-[#ff3282]"
                />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-blue-200 hover:text-white"
                  aria-label="Cerrar menú"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {navItems.map(({ id, label, Icon, group }, idx) => {
                  const isActive = activeSection === id;
                  const prevGroup = idx > 0 ? navItems[idx - 1].group : undefined;
                  const showHrHeader = group === 'hr' && prevGroup !== 'hr';
                  const showDelegatedHeader =
                    group === 'admin' &&
                    (prevGroup === 'bdc' || prevGroup === 'hr') &&
                    isDelegatedAdmin(currentUser);
                  const unreadReportsCount =
                    id === 'admin_reports'
                      ? db.notifications.filter(
                          (n) =>
                            n.userId === currentUser.id && n.type === 'hr_report' && !n.read
                        ).length
                      : 0;
                  return (
                    <React.Fragment key={id}>
                      {showHrHeader && (
                        <p className="px-3 pt-4 pb-1.5 text-[10px] font-semibold tracking-wider uppercase text-blue-200/60 border-t border-white/10 mt-3">
                          Recursos Humanos
                        </p>
                      )}
                      {showDelegatedHeader && (
                        <p className="px-3 pt-4 pb-1.5 text-[10px] font-semibold tracking-wider uppercase text-blue-200/60 border-t border-white/10 mt-3">
                          Admin delegado
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectNavSection(id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-3 text-sm font-medium rounded-lg text-left ${
                          isActive
                            ? 'bg-white/15 text-white'
                            : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? 'text-[#ff3282]' : 'text-blue-200/70'
                            }`}
                          />
                          <span className="truncate">{label}</span>
                        </span>
                        {unreadReportsCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[#ff3282] text-white tabular-nums shrink-0">
                            {unreadReportsCount}
                          </span>
                        )}
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>

              <div className="p-4 border-t border-white/10 space-y-3 bg-[#141313]/55">
                {isPrimaryAdmin(currentUser) && (
                  <div className="space-y-1">
                    <label
                      htmlFor="mobile-account-switcher"
                      className="text-[11px] font-medium text-blue-200/80"
                    >
                      Cambiar cuenta
                    </label>
                    <select
                      id="mobile-account-switcher"
                      value={currentUser.id}
                      onChange={(e) => {
                        switchAccountAsPrimaryAdmin(e.target.value);
                        setMobileMenuOpen(false);
                      }}
                      className="w-full px-2.5 py-2 text-xs bg-[#003078] border border-white/15 rounded-lg text-white"
                    >
                      {activeUsers.map((u) => (
                        <option key={u.id} value={u.id} className="bg-[#002863] text-white">
                          {u.isSystemAccount
                            ? `${u.name} (Principal)`
                            : `${u.name} · ${formatUserFunctions(u)}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      void refreshWorkspace();
                      setMobileMenuOpen(false);
                    }}
                    className="text-xs text-blue-200/80 hover:text-white"
                  >
                    Actualizar datos
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="text-xs font-medium text-white"
                  >
                    Salir
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Aviso discreto si falla alguna sincronización */}
        {syncError && (
          <div className="px-4 sm:px-8 pt-4 max-w-6xl w-full mx-auto">
            <div
              role="alert"
              className="flex items-start justify-between gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{syncError}</span>
              </div>
              <button
                type="button"
                onClick={clearSyncError}
                className="text-amber-700 hover:text-amber-900 font-medium shrink-0"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {/* Contenido principal */}
        <main className="flex-1 px-4 sm:px-8 py-8 max-w-6xl w-full mx-auto">
          {(activeSection === 'self_assessment' || activeSection === 'autoevaluacion') && (
            <SelfAssessmentView
              mode={activeSection === 'autoevaluacion' ? 'autoevaluacion' : 'general'}
              formOpen={assessmentFormOpen}
              onOpenForm={() => setAssessmentFormOpen(true)}
              onCloseForm={() => setAssessmentFormOpen(false)}
              onGoToAssessment={() => {
                setAssessmentFormOpen(true);
                setSection('autoevaluacion');
              }}
              onGoToGeneral={() => setSection('self_assessment')}
            />
          )}
          {activeSection === 'leader' && <LeaderWorkspaceView />}
          {activeSection === 'objectives' && <ObjectivesAndCommitmentsView />}
          {activeSection === 'dashboards' && <DashboardsView />}
          {activeSection === 'profile' && <PersonalProfileView />}
          {activeSection.startsWith('hr_') && (
            <HrWorkspaceView
              activeTab={
                activeSection === 'hr_supervisors'
                  ? 'supervisors'
                  : activeSection === 'hr_cycles'
                    ? 'cycles'
                    : activeSection === 'hr_forms'
                      ? 'forms'
                      : activeSection === 'hr_reports'
                        ? 'reports'
                        : 'evaluations'
              }
            />
          )}
          {activeSection === 'admin_general' && <AdminGeneralView />}
          {activeSection.startsWith('admin_') && activeSection !== 'admin_general' && (
            <AdminView
              activeTab={
                activeSection === 'admin_cycles'
                  ? 'cycles'
                  : activeSection === 'admin_forms'
                    ? 'forms'
                    : activeSection === 'admin_reports'
                      ? 'reports'
                      : activeSection === 'admin_audit'
                        ? 'audit'
                        : 'users'
              }
              onSelectTab={(nextTab) => {
                const map = {
                  users: 'admin_users',
                  cycles: 'admin_cycles',
                  forms: 'admin_forms',
                  reports: 'admin_reports',
                  audit: 'admin_audit',
                } as const;
                setSection(map[nextTab]);
              }}
            />
          )}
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
    <ErrorBoundary>
      <ThemeProvider>
        <BdcProvider>
          <WohrxShell />
        </BdcProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
