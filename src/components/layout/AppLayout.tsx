import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  PlusCircle,
  BarChart3,
  UserCog,
  Settings,
  KeyRound,
  LogOut,
  Menu,
  X,
  Search,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { TeesZoneLogo } from './TeesZoneLogo';
import { NotificationsBell } from '@/components/notifications/NotificationsBell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'My Leads', to: '/leads', icon: Users },
  { label: 'Follow-ups', to: '/followups', icon: CalendarClock },
  { label: 'Add New Lead', to: '/leads/new', icon: PlusCircle },
  { label: 'Reports', to: '/reports', icon: BarChart3 },
  { label: 'Team Management', to: '/users', icon: UserCog, adminOnly: true },
  { label: 'Settings', to: '/settings', icon: Settings, adminOnly: true },
  { label: 'Profile & Password', to: '/profile', icon: KeyRound },
];

export function AppLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const isAdmin = profile?.role === 'admin';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearch.trim();
    if (q) {
      navigate(`/leads?q=${encodeURIComponent(q)}`);
      setMobileDrawerOpen(false);
    }
  };

  // Build simple breadcrumbs
  const pathSegments = location.pathname.split('/').filter(Boolean);
  const breadcrumbMap: Record<string, string> = {
    dashboard: 'Dashboard',
    leads: 'Leads',
    new: 'Add New Lead',
    followups: 'Follow-ups',
    reports: 'Reports',
    users: 'Team Management',
    settings: 'Settings',
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop / Tablet Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r bg-white transition-all duration-200 shrink-0 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b px-4">
          <Link to="/dashboard" className="overflow-hidden">
            <TeesZoneLogo compact={sidebarCollapsed} />
          </Link>
          <button
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/leads'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-navy text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t p-3">
          {!sidebarCollapsed && profile && (
            <div className="mb-2 rounded-md bg-slate-50 px-3 py-2">
              <p className="truncate text-xs font-semibold text-slate-900">{profile.full_name}</p>
              <p className="truncate text-[11px] text-slate-500">{profile.contact_email}</p>
            </div>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => signOut()}
            className="w-full justify-start gap-3 text-slate-600 hover:text-rose-700 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Logout</span>}
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl flex flex-col">
            <div className="flex h-16 items-center justify-between border-b px-4">
              <TeesZoneLogo />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close navigation"
                onClick={() => setMobileDrawerOpen(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/leads'}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-md px-3 py-3 text-sm font-medium min-h-[44px] ${
                        isActive
                          ? 'bg-brand-navy text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="border-t p-4 space-y-3">
              {profile && (
                <div>
                  <p className="text-sm font-semibold text-slate-900">{profile.full_name}</p>
                  <p className="text-xs text-slate-500">{profile.contact_email}</p>
                  <Badge variant="secondary" className="mt-1 capitalize">
                    {profile.role === 'admin' ? 'Managing Director / Admin' : 'Sales Executive'}
                  </Badge>
                </div>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => signOut()}
                className="w-full justify-center gap-2 text-rose-700 border-rose-200 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-white px-4 md:px-6">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Open menu"
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <form onSubmit={handleSearchSubmit} className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search company, contact, or mobile..."
                className="pl-9 bg-slate-50 border-slate-200 h-9 min-h-[38px]"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <NotificationsBell />
            <div className="hidden sm:flex items-center gap-2.5 border-l pl-3">
              <div className="text-right leading-tight">
                <p className="text-xs font-semibold text-slate-900">{profile?.full_name}</p>
                <p className="text-[11px] text-slate-500">
                  {profile?.role === 'admin' ? 'Admin' : 'Sales Executive'}
                </p>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-navy text-xs font-bold text-white">
                {profile?.full_name?.slice(0, 2).toUpperCase() || 'TZ'}
              </div>
            </div>
          </div>
        </header>

        {/* Breadcrumbs */}
        {pathSegments.length > 0 && (
          <div className="border-b bg-white/70 px-4 md:px-6 py-2 flex items-center gap-1.5 text-xs text-slate-500 overflow-x-auto">
            <Link to="/dashboard" className="hover:text-slate-900 shrink-0">
              TeesZone CRM
            </Link>
            {pathSegments.map((seg, idx) => {
              const path = '/' + pathSegments.slice(0, idx + 1).join('/');
              const label = breadcrumbMap[seg] || (seg.length > 20 ? 'Lead Details' : seg);
              const isLast = idx === pathSegments.length - 1;
              return (
                <span key={path} className="flex items-center gap-1.5 shrink-0">
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  {isLast ? (
                    <span className="font-medium text-slate-900">{label}</span>
                  ) : (
                    <Link to={path} className="hover:text-slate-900">
                      {label}
                    </Link>
                  )}
                </span>
              );
            })}
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile Primary Navigation"
          className="fixed bottom-0 inset-x-0 z-30 flex md:hidden items-center justify-around border-t bg-white px-1 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
        >
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                isActive ? 'text-brand-navy font-semibold' : 'text-slate-500'
              }`
            }
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Home</span>
          </NavLink>
          <NavLink
            to="/leads"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                isActive ? 'text-brand-navy font-semibold' : 'text-slate-500'
              }`
            }
          >
            <Users className="h-5 w-5" />
            <span>Leads</span>
          </NavLink>
          <NavLink
            to="/leads/new"
            className="flex flex-col items-center justify-center gap-0.5 rounded-full bg-brand-navy text-white px-3.5 py-1.5 text-[11px] font-medium min-h-[44px] shadow-sm"
          >
            <PlusCircle className="h-5 w-5" />
            <span>Add</span>
          </NavLink>
          <NavLink
            to="/followups"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                isActive ? 'text-brand-navy font-semibold' : 'text-slate-500'
              }`
            }
          >
            <CalendarClock className="h-5 w-5" />
            <span>Follow-ups</span>
          </NavLink>
          <NavLink
            to="/reports"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                isActive ? 'text-brand-navy font-semibold' : 'text-slate-500'
              }`
            }
          >
            <BarChart3 className="h-5 w-5" />
            <span>Reports</span>
          </NavLink>
        </nav>
      </div>
    </div>
  );
}
