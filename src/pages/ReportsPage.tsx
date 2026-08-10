import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatDate } from '@/lib/utils';
import { STATUS_COLORS } from '@/lib/constants';
import type { Complaint, Expense, Payment } from '@/types/database';
import { FileText, Download, TrendingUp, TrendingDown, Wallet, Wrench } from 'lucide-react';

export function ReportsPage() {
  const { user, profile } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<'today' | 'week' | 'month' | 'all'>('month');

  const companyId = user?.companyId || profile?.company_id;

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      let dateFilter = '';
      const now = new Date();
      if (period === 'today') dateFilter = now.toISOString().split('T')[0];
      else if (period === 'week') {
        const weekAgo = new Date(now.getTime() - 7 * 86400000);
        dateFilter = weekAgo.toISOString().split('T')[0];
      } else if (period === 'month') {
        const monthAgo = new Date(now.getTime() - 30 * 86400000);
        dateFilter = monthAgo.toISOString().split('T')[0];
      }

      const [c, e, p] = await Promise.all([
        supabase.from('complaints').select('*').eq('company_id', companyId).gte('created_at', dateFilter || '1970-01-01').order('created_at', { ascending: false }),
        supabase.from('expenses').select('*').eq('company_id', companyId).gte('expense_date', dateFilter || '1970-01-01').order('expense_date', { ascending: false }),
        supabase.from('payments').select('*').eq('company_id', companyId).gte('created_at', dateFilter || '1970-01-01').order('created_at', { ascending: false }),
      ]);
      setComplaints(c.data as Complaint[]);
      setExpenses(e.data as Expense[]);
      setPayments(p.data as Payment[]);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [companyId, period]);

  useEffect(() => { load(); }, [load]);

  const totalIncome = payments.filter((p) => p.payment_status === 'Received').reduce((s, p) => s + p.amount, 0);
  const totalExpense = expenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = totalIncome - totalExpense;
  const completedCount = complaints.filter((c) => c.status === 'Completed' || c.status === 'Closed').length;
  const pendingCount = complaints.filter((c) => !['Completed', 'Closed', 'Cancelled'].includes(c.status)).length;
  const cancelledCount = complaints.filter((c) => c.status === 'Cancelled').length;

  const statusBreakdown: Record<string, number> = {};
  complaints.forEach((c) => { statusBreakdown[c.status] = (statusBreakdown[c.status] || 0) + 1; });

  const handleExportCSV = () => {
    const rows = [
      ['Complaint Number', 'Status', 'Priority', 'Category', 'Date', 'Assigned To'],
      ...complaints.map((c) => [c.complaint_number, c.status, c.priority, c.issue_category, formatDate(c.preferred_date), c.assigned_to_name || '']),
    ];
    const csv = rows.map((r) => r.map((c) => '"' + (c || '') + '"').join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'complaints-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div className="p-4 space-y-4"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>;
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">Reports</h1>
        <Button size="sm" variant="outline" onClick={handleExportCSV}><Download className="w-4 h-4" /> Export CSV</Button>
      </div>

      <div className="flex gap-2">
        {(['today', 'week', 'month', 'all'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ' + (period === p ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
          >
            {p === 'today' ? 'Today' : p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : 'All Time'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card className="bg-green-50 border-green-100"><CardBody className="p-3">
          <div className="flex items-center gap-1.5 text-green-700 mb-1"><TrendingUp className="w-4 h-4" /><span className="text-xs font-medium">Income</span></div>
          <p className="text-lg font-bold text-green-900">{formatCurrency(totalIncome)}</p>
        </CardBody></Card>
        <Card className="bg-red-50 border-red-100"><CardBody className="p-3">
          <div className="flex items-center gap-1.5 text-red-700 mb-1"><TrendingDown className="w-4 h-4" /><span className="text-xs font-medium">Expense</span></div>
          <p className="text-lg font-bold text-red-900">{formatCurrency(totalExpense)}</p>
        </CardBody></Card>
        <Card className="bg-blue-50 border-blue-100"><CardBody className="p-3">
          <div className="flex items-center gap-1.5 text-blue-700 mb-1"><Wallet className="w-4 h-4" /><span className="text-xs font-medium">Net Profit</span></div>
          <p className="text-lg font-bold text-blue-900">{formatCurrency(netProfit)}</p>
        </CardBody></Card>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card><CardBody className="p-3 text-center"><Wrench className="w-5 h-5 text-blue-600 mx-auto mb-1" /><p className="text-xl font-bold text-gray-900">{complaints.length}</p><p className="text-xs text-gray-500">Total</p></CardBody></Card>
        <Card><CardBody className="p-3 text-center"><p className="text-xl font-bold text-green-600 mt-5">{completedCount}</p><p className="text-xs text-gray-500">Completed</p></CardBody></Card>
        <Card><CardBody className="p-3 text-center"><p className="text-xl font-bold text-amber-600 mt-5">{pendingCount}</p><p className="text-xs text-gray-500">Pending</p></CardBody></Card>
      </div>

      <Card>
        <div className="px-4 pt-4 pb-2"><h3 className="text-sm font-semibold text-gray-900">Status Breakdown</h3></div>
        <div className="p-4 space-y-2">
          {Object.entries(statusBreakdown).map(([status, count]) => (
            <div key={status} className="flex items-center justify-between">
              <span className={'text-xs font-medium px-2 py-0.5 rounded-full border ' + (STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-gray-100 text-gray-700 border-gray-200')}>{status}</span>
              <span className="text-sm font-bold text-gray-900">{count}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="px-4 pt-4 pb-2"><h3 className="text-sm font-semibold text-gray-900">Recent Complaints</h3></div>
        <div className="divide-y divide-gray-50">
          {complaints.slice(0, 20).map((c) => (
            <div key={c.id} className="flex items-center gap-3 p-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900">{c.complaint_number}</p>
                <p className="text-xs text-gray-500">{c.issue_category} — {formatDate(c.preferred_date)}</p>
              </div>
              <span className={'text-xs font-medium px-2 py-0.5 rounded-full border ' + (STATUS_COLORS[c.status] || 'bg-gray-100 text-gray-700 border-gray-200')}>{c.status}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
