import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import {
  LayoutDashboard, Wrench, Users, Wallet, UserCog,
  FileText, Activity, Settings, LogOut, Menu, X,
} from 'lucide-react';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', perm: 'view_dashboard' },
  { to: '/complaints', icon: Wrench, label: 'Complaints', perm: 'view_complaints' },
  { to: '/customers', icon: Users, label: 'Customers', perm: 'manage_customers' },
  { to: '/finance', icon: Wallet, label: 'Finance', perm: 'view_finance' },
  { to: '/employees', icon: UserCog, label: 'Employees', perm: 'manage_employees' },
  { to: '/reports', icon: FileText, label: 'Reports', perm: 'view_reports' },
  { to: '/activity', icon: Activity, label: 'Activity Log', perm: 'view_audit_logs' },
  { to: '/settings', icon: Settings, label: 'Settings', perm: 'manage_settings' },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, profile, roles, hasPermission, signOut } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleNav = navItems.filter((n) => hasPermission(n.perm));

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 flex-col bg-white border-r border-gray-100 fixed h-full">
        <div className="p-4 border-b border-gray-100">
          <h1 className="text-lg font-bold text-gray-900 truncate">Sai Ram</h1>
          <p className="text-xs text-gray-500">Service Manager</p>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-100">
          <div className="flex items-center gap-2 px-3 py-2">
            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 text-sm font-bold">
              {(user?.fullName || profile?.full_name)?.charAt(0) || 'A'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{user?.fullName || profile?.full_name || 'Admin'}</p>
              <p className="text-xs text-gray-500 truncate">{roles[0] || 'User'}</p>
            </div>
            <button onClick={handleSignOut} className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center">
              <LogOut className="w-4 h-4 text-gray-500" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-white flex flex-col">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h1 className="text-lg font-bold text-gray-900">Sai Ram</h1>
                <p className="text-xs text-gray-500">Service Manager</p>
              </div>
              <button onClick={() => setSidebarOpen(false)} className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'
                    }`
                  }
                >
                  <item.icon className="w-5 h-5" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="p-3 border-t border-gray-100">
              <button onClick={handleSignOut} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 w-full">
                <LogOut className="w-5 h-5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 md:ml-64 min-w-0">
        {/* Mobile header */}
        <header className="md:hidden sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between">
          <button onClick={() => setSidebarOpen(true)} className="w-9 h-9 rounded-lg hover:bg-gray-100 flex items-center justify-center">
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-gray-900">Sai Ram Service</h1>
          <div className="w-9" />
        </header>

        <main className="min-h-screen">
          {children}
        </main>
      </div>
    </div>
  );
}
