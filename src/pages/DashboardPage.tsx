import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { getDashboardStats, getRecentComplaints, getPendingPayments, getEmployeeLeaderboard } from '@/lib/services';
import { supabase } from '@/lib/supabase';
import { formatCurrency, timeAgo } from '@/lib/utils';
import { STATUS_COLORS, PRIORITY_COLORS } from '@/lib/constants';
import type { Complaint, Customer, Payment } from '@/types/database';
import {
  Calendar, CalendarClock, AlertTriangle, CheckCircle2,
  TrendingUp, TrendingDown, Wallet, Plus, Search, RefreshCw,
  Clock, ArrowRight, Trophy, Zap, Target, Flame, Crown,
} from 'lucide-react';

type Stats = {
  todayJobs: number;
  tomorrowJobs: number;
  overdue: number;
  completedToday: number;
  incomeToday: number;
  incomeYesterday: number;
  expenseToday: number;
  expenseYesterday: number;
  netProfit: number;
  netProfitYesterday: number;
};

export function DashboardPage() {
  const { user, profile, hasPermission, hasRole } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<(Complaint & { customer: Customer | null })[]>([]);
  const [pendingPmts, setPendingPmts] = useState<Payment[]>([]);
  const [leaderboard, setLeaderboard] = useState<{ name: string; amount: number; count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const companyId = user?.companyId || profile?.company_id;
  const userId = user?.profileId || profile?.id;
  const isSuperAdmin = hasRole('Super Admin') || hasRole('Admin');

  const load = useCallback(async () => {
    if (!companyId) return;
    try {
      const [s, r, p, lb] = await Promise.all([
        getDashboardStats(companyId, isSuperAdmin ? null : userId),
        getRecentComplaints(companyId, 5),
        getPendingPayments(companyId),
        isSuperAdmin ? getEmployeeLeaderboard(companyId) : Promise.resolve([]),
      ]);
      setStats(s);
      setRecent(r);
      setPendingPmts(p as Payment[]);
      setLeaderboard(lb);
    } catch {
      // silent
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [companyId, userId, isSuperAdmin]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase
      .channel('dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'complaints', filter: `company_id=eq.${companyId}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `company_id=eq.${companyId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId, load]);

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      </div>
    );
  }

  const incomeChange = stats ? ((stats.incomeToday - stats.incomeYesterday) / Math.max(stats.incomeYesterday, 1)) * 100 : 0;

  return (
    <div className="p-4 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => { setRefreshing(true); load(); }} disabled={refreshing}>
          <RefreshCw className={'w-5 h-5 ' + (refreshing ? 'animate-spin' : '')} />
        </Button>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-3 gap-2">
        {hasPermission('create_complaint') && (
          <Button size="sm" onClick={() => navigate('/complaints/new')} className="flex-col h-auto py-3">
            <Plus className="w-5 h-5 mb-1" />
            <span className="text-xs">New Complaint</span>
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => navigate('/customers')} className="flex-col h-auto py-3">
          <Search className="w-5 h-5 mb-1" />
          <span className="text-xs">Search Customer</span>
        </Button>
        {hasPermission('add_expense') && (
          <Button size="sm" variant="outline" onClick={() => navigate('/finance')} className="flex-col h-auto py-3">
            <Wallet className="w-5 h-5 mb-1" />
            <span className="text-xs">Add Expense</span>
          </Button>
        )}
      </div>

      {/* Today's Collection Hero Card */}
      <Card className="bg-gradient-to-br from-blue-600 to-blue-800 border-0 overflow-hidden">
        <CardBody className="p-5 relative">
          <div className="absolute -top-8 -right-8 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
          <div className="absolute -bottom-8 -left-8 w-24 h-24 bg-cyan-400/20 rounded-full blur-2xl" />
          <div className="relative">
            <div className="flex items-center gap-2 mb-1">
              <Zap className="w-4 h-4 text-blue-200" />
              <span className="text-sm text-blue-100 font-medium">{isSuperAdmin ? "Today's Total Collection" : "Your Collection Today"}</span>
            </div>
            <p className="text-3xl font-bold text-white mb-2">{formatCurrency(stats?.incomeToday ?? 0)}</p>
            <div className="flex items-center gap-2">
              {incomeChange !== 0 && (
                <span className={'flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ' + (incomeChange > 0 ? 'bg-green-400/20 text-green-200' : 'bg-red-400/20 text-red-200')}>
                  {incomeChange > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {Math.abs(incomeChange).toFixed(0)}% vs yesterday
                </span>
              )}
              <span className="text-xs text-blue-200">Yesterday: {formatCurrency(stats?.incomeYesterday ?? 0)}</span>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={<Calendar className="w-5 h-5" />} label="Today's Jobs" value={stats?.todayJobs ?? 0} color="bg-blue-50 text-blue-600" onClick={() => navigate('/complaints?filter=today')} />
        <StatCard icon={<CalendarClock className="w-5 h-5" />} label="Tomorrow" value={stats?.tomorrowJobs ?? 0} color="bg-cyan-50 text-cyan-600" />
        <StatCard icon={<AlertTriangle className="w-5 h-5" />} label="Overdue" value={stats?.overdue ?? 0} color="bg-red-50 text-red-600" onClick={() => navigate('/complaints?filter=overdue')} />
        <StatCard icon={<CheckCircle2 className="w-5 h-5" />} label="Completed Today" value={stats?.completedToday ?? 0} color="bg-green-50 text-green-600" />
      </div>

      {/* Profit/Loss Cards */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-100">
          <CardBody className="p-3">
            <div className="flex items-center gap-1.5 text-green-700 mb-1">
              <TrendingUp className="w-4 h-4" />
              <span className="text-xs font-medium">Income</span>
            </div>
            <p className="text-lg font-bold text-green-900">{formatCurrency(stats?.incomeToday ?? 0)}</p>
            <p className="text-xs text-green-600 mt-0.5">Y: {formatCurrency(stats?.incomeYesterday ?? 0)}</p>
          </CardBody>
        </Card>
        <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-100">
          <CardBody className="p-3">
            <div className="flex items-center gap-1.5 text-red-700 mb-1">
              <TrendingDown className="w-4 h-4" />
              <span className="text-xs font-medium">Expense</span>
            </div>
            <p className="text-lg font-bold text-red-900">{formatCurrency(stats?.expenseToday ?? 0)}</p>
            <p className="text-xs text-red-600 mt-0.5">Y: {formatCurrency(stats?.expenseYesterday ?? 0)}</p>
          </CardBody>
        </Card>
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-100">
          <CardBody className="p-3">
            <div className="flex items-center gap-1.5 text-blue-700 mb-1">
              <Wallet className="w-4 h-4" />
              <span className="text-xs font-medium">Net Profit</span>
            </div>
            <p className={'text-lg font-bold ' + ((stats?.netProfit ?? 0) >= 0 ? 'text-blue-900' : 'text-red-900')}>{formatCurrency(stats?.netProfit ?? 0)}</p>
            <p className="text-xs text-blue-600 mt-0.5">Y: {formatCurrency(stats?.netProfitYesterday ?? 0)}</p>
          </CardBody>
        </Card>
      </div>

      {/* Employee Leaderboard - Super Admin only */}
      {isSuperAdmin && leaderboard.length > 0 && (
        <Card>
          <div className="px-4 pt-4 pb-2 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-gray-900">Top Collectors (30 days)</h3>
          </div>
          <div className="px-4 pb-4 space-y-2">
            {leaderboard.slice(0, 5).map((entry, idx) => (
              <div key={entry.name} className="flex items-center gap-3">
                <div className={'w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ' + (
                  idx === 0 ? 'bg-amber-100 text-amber-700' :
                  idx === 1 ? 'bg-gray-200 text-gray-600' :
                  idx === 2 ? 'bg-orange-100 text-orange-700' :
                  'bg-gray-50 text-gray-400'
                )}>
                  {idx === 0 ? <Crown className="w-4 h-4" /> : idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{entry.name}</p>
                  <p className="text-xs text-gray-500">{entry.count} collections</p>
                </div>
                <p className="text-sm font-bold text-gray-900">{formatCurrency(entry.amount)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent Complaints */}
      <Card>
        <div className="px-4 pt-4 pb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Recent Complaints</h3>
          <button onClick={() => navigate('/complaints')} className="text-xs text-blue-600 font-medium flex items-center gap-1">
            View All <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        {recent.length === 0 ? (
          <EmptyState title="No complaints yet" description="Create your first complaint to get started" icon={<Zap className="w-8 h-8" />} />
        ) : (
          <div className="divide-y divide-gray-50">
            {recent.map((c) => (
              <button key={c.id} onClick={() => navigate('/complaints/' + c.id)} className="w-full flex items-center gap-3 p-4 hover:bg-gray-50 transition-colors text-left">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-semibold text-gray-900">{c.complaint_number}</span>
                    <Badge className={STATUS_COLORS[c.status]}>{c.status}</Badge>
                  </div>
                  <p className="text-sm text-gray-600 truncate">{c.issue_category} — {c.customer?.customer_name || c.phone}</p>
                  <p className="text-xs text-gray-400">{timeAgo(c.created_at)}</p>
                </div>
                <Badge className={PRIORITY_COLORS[c.priority]}>{c.priority}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Pending Payments */}
      {pendingPmts.length > 0 && (
        <Card>
          <div className="px-4 pt-4 pb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">Pending Payments</h3>
            <button onClick={() => navigate('/finance')} className="text-xs text-blue-600 font-medium flex items-center gap-1">
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-gray-50">
            {pendingPmts.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-4">
                <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center text-amber-600">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{formatCurrency(p.amount)}</p>
                  <p className="text-xs text-gray-500">{p.payment_method} — {p.payment_status}</p>
                </div>
                {p.complaint_id && <Button size="sm" variant="outline" onClick={() => navigate('/complaints/' + p.complaint_id)}>View</Button>}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, color, onClick }: { icon: React.ReactNode; label: string; value: number; color: string; onClick?: () => void }) {
  return (
    <Card className={'hover:shadow-md transition-shadow ' + (onClick ? 'cursor-pointer' : 'pointer-events-none')} onClick={onClick}>
      <CardBody className="p-4">
        <div className={'w-10 h-10 rounded-xl flex items-center justify-center mb-2 ' + color}>{icon}</div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-xs text-gray-500">{label}</p>
      </CardBody>
    </Card>
  );
}
