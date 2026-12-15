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
  ChevronDown,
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
  const initials = profile?.full_name?.slice(0, 2).toUpperCase() || 'TZ';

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
    profile: 'Profile & Password',
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FB] text-slate-900">
      {/* Top Bar (Desktop & Mobile) */}
      <header className="sticky top-0 z-30 flex h-14 md:h-16 items-center justify-between border-b border-slate-200/80 bg-white">
        {/* Desktop Brand Slot */}
        <div
          className={`hidden md:flex h-full items-center justify-between px-4 border-r border-slate-200/80 transition-all duration-200 shrink-0 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          <Link to="/dashboard" className="overflow-hidden">
            <TeesZoneLogo compact={sidebarCollapsed} />
          </Link>
          <button
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Mobile Left Menu Button */}
        <div className="flex md:hidden items-center pl-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Open menu"
            onClick={() => setMobileDrawerOpen(true)}
            className="shrink-0 text-slate-700"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </div>

        {/* Mobile Centered Logo */}
        <Link to="/dashboard" className="md:hidden flex items-center justify-center">
          <TeesZoneLogo />
        </Link>

        {/* Desktop Search + Right Actions */}
        <div className="flex items-center justify-end md:justify-between flex-none md:flex-1 px-2 md:px-6 gap-2 md:gap-4">
          <form onSubmit={handleSearchSubmit} className="hidden md:block relative w-full max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search company, contact, or mobile..."
              className="pl-10 rounded-full bg-slate-100/80 border-transparent hover:bg-slate-100 focus-visible:bg-white focus-visible:border-slate-200 h-9 min-h-[38px]"
            />
          </form>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <NotificationsBell />
            <Link
              to="/profile"
              className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-1 md:pr-2.5 hover:bg-slate-50 transition-colors"
              aria-label="Profile and password settings"
            >
              <div className="flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-full bg-[#8A122B] text-xs font-bold text-white shadow-xs shrink-0">
                {initials}
              </div>
              <div className="hidden md:block text-left leading-tight">
                <p className="text-xs font-semibold text-slate-900 max-w-[140px] truncate">
                  {profile?.full_name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {isAdmin ? 'Admin' : 'Sales Executive'}
                </p>
              </div>
              <ChevronDown className="hidden md:block h-3.5 w-3.5 text-slate-400" />
            </Link>
          </div>
        </div>
      </header>

      {/* Body Row: Maroon Sidebar + Main Content */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop / Tablet Maroon Sidebar */}
        <aside
          className={`hidden md:flex flex-col relative overflow-hidden bg-gradient-to-b from-[#8A122B] via-[#6F0F23] to-[#4E0918] text-white transition-all duration-200 shrink-0 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          {/* Subtle decorative wave glow matching design reference */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 -left-16 h-64 w-64 rounded-full bg-white/[0.06] blur-xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/3 -right-20 h-56 w-56 rounded-full bg-rose-300/[0.06] blur-2xl"
          />

          <nav className="relative flex-1 space-y-1 p-3 pt-4 overflow-y-auto">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/leads'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                      isActive
                        ? 'bg-white/15 text-white shadow-xs backdrop-blur-xs'
                        : 'text-white/80 hover:bg-white/10 hover:text-white'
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

          <div className="relative border-t border-white/10 p-3 space-y-2">
            {!sidebarCollapsed && profile && (
              <div className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-xs">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#8A122B] text-xs font-bold shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{profile.full_name}</p>
                  <p className="truncate text-[11px] text-white/70">{profile.contact_email}</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => signOut()}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors"
              title={sidebarCollapsed ? 'Logout' : undefined}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>Logout</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Maroon Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-gradient-to-b from-[#8A122B] via-[#6F0F23] to-[#4E0918] text-white shadow-2xl flex flex-col">
              <div className="flex h-14 items-center justify-between border-b border-white/10 px-4 bg-white">
                <TeesZoneLogo />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Close navigation"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="text-slate-700"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className="p-3 border-b border-white/10">
                <form onSubmit={handleSearchSubmit} className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/60" />
                  <input
                    type="search"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder="Search leads..."
                    className="w-full rounded-xl bg-white/10 border border-white/15 pl-9 pr-3 py-2 text-sm text-white placeholder:text-white/60 focus:outline-none focus:bg-white/15"
                  />
                </form>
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
                        `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium min-h-[44px] transition-colors ${
                          isActive
                            ? 'bg-white/15 text-white shadow-xs'
                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>

              <div className="border-t border-white/10 p-4 space-y-3">
                {profile && (
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-sm font-semibold text-white">{profile.full_name}</p>
                    <p className="text-xs text-white/75 truncate">{profile.contact_email}</p>
                    <Badge className="mt-1.5 bg-white/20 text-white border-0 hover:bg-white/25">
                      {isAdmin ? 'Managing Director / Admin' : 'Sales Executive'}
                    </Badge>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 py-2.5 text-sm font-medium text-white hover:bg-white/20 min-h-[44px] transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Breadcrumbs */}
          {pathSegments.length > 0 && (
            <div className="px-3 sm:px-5 md:px-7 pt-3.5 pb-0.5 flex items-center gap-1.5 text-xs text-slate-500 overflow-x-auto">
              <Link to="/dashboard" className="hover:text-slate-900 shrink-0 transition-colors">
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
                      <Link to={path} className="hover:text-slate-900 transition-colors">
                        {label}
                      </Link>
                    )}
                  </span>
                );
              })}
            </div>
          )}

          {/* Page Body */}
          <main className="flex-1 px-3 py-3 sm:px-5 sm:py-4 md:px-7 md:py-5 pb-24 md:pb-8 max-w-[1600px] w-full mx-auto">
            <Outlet />
          </main>

          {/* Mobile Bottom Navigation */}
          <nav
            aria-label="Mobile Primary Navigation"
            className="fixed bottom-0 inset-x-0 z-30 flex md:hidden items-center justify-around border-t border-slate-200/90 bg-white/95 backdrop-blur-md px-1 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
          >
            <NavLink
              to="/dashboard"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                  isActive ? 'text-[#8A122B] font-semibold' : 'text-slate-500'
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
                `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                  isActive ? 'text-[#8A122B] font-semibold' : 'text-slate-500'
                }`
              }
            >
              <Users className="h-5 w-5" />
              <span>Leads</span>
            </NavLink>
            <NavLink
              to="/leads/new"
              className="flex flex-col items-center justify-center gap-0.5 rounded-full bg-[#8A122B] text-white px-3.5 py-1.5 text-[11px] font-medium min-h-[44px] shadow-sm"
            >
              <PlusCircle className="h-5 w-5" />
              <span>Add</span>
            </NavLink>
            <NavLink
              to="/followups"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                  isActive ? 'text-[#8A122B] font-semibold' : 'text-slate-500'
                }`
              }
            >
              <CalendarClock className="h-5 w-5" />
              <span>Follow-ups</span>
            </NavLink>
            <NavLink
              to="/reports"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium min-h-[44px] min-w-[56px] ${
                  isActive ? 'text-[#8A122B] font-semibold' : 'text-slate-500'
                }`
              }
            >
              <BarChart3 className="h-5 w-5" />
              <span>Reports</span>
            </NavLink>
          </nav>
        </div>
      </div>
    </div>
  );
}
