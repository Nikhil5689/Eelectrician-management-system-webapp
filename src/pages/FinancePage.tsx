import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { SkeletonRow, SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { supabase } from '@/lib/supabase';
import { createExpense, getExpenseCategories, getPaymentsByMethod, createPayment, generateReceiptNumber } from '@/lib/services';
import { formatCurrency, formatDate } from '@/lib/utils';
import { EXPENSE_CATEGORIES, EXPENSE_TYPES, PAYMENT_METHODS } from '@/lib/constants';
import type { Expense, ExpenseCategory, Payment } from '@/types/database';
import { Wallet, TrendingUp, TrendingDown, Plus, Receipt, Filter, User } from 'lucide-react';

export function FinancePage() {
  const { user, profile, hasPermission, hasRole } = useAuth();
  const { toast } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [showExpense, setShowExpense] = useState(false);
  const [showIncome, setShowIncome] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<string>('');
  const [viewMode, setViewMode] = useState<'mine' | 'all'>('mine');

  const companyId = user?.companyId || profile?.company_id;
  const userId = user?.profileId || profile?.id;
  const isSuperAdmin = hasRole('Super Admin') || hasRole('Admin');

  const load = useCallback(async () => {
    if (!companyId) return;
    try {
      let paymentQuery = supabase.from('payments').select('*').eq('company_id', companyId).order('created_at', { ascending: false }).limit(50);
      let expenseQuery = supabase.from('expenses').select('*').eq('company_id', companyId).order('expense_date', { ascending: false }).limit(50);

      if (viewMode === 'mine' && userId) {
        paymentQuery = paymentQuery.eq('collected_by', userId);
        expenseQuery = expenseQuery.eq('created_by', userId);
      }

      const [exp, pmt, cats] = await Promise.all([
        expenseQuery,
        paymentQuery,
        getExpenseCategories(companyId),
      ]);

      let pmtData = (pmt.data || []) as Payment[];
      if (paymentFilter) {
        pmtData = pmtData.filter((p) => p.payment_method === paymentFilter);
      }

      setExpenses(exp.data as Expense[]);
      setPayments(pmtData);
      setCategories(cats);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [companyId, viewMode, userId, paymentFilter]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase
      .channel('finance')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: `company_id=eq.${companyId}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `company_id=eq.${companyId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId, load]);

  const totalIncome = payments.filter((p) => p.payment_status === 'Received').reduce((s, p) => s + p.amount, 0);
  const totalExpense = expenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = totalIncome - totalExpense;

  const handleAddExpense = async (data: { category_name: string; amount: number; expense_date: string; expense_type: string; notes?: string }) => {
    if (!companyId || !userId) return;
    try {
      await createExpense({
        company_id: companyId,
        category_id: categories.find((c) => c.name === data.category_name)?.id || null,
        category_name: data.category_name,
        amount: data.amount,
        expense_date: data.expense_date,
        expense_type: data.expense_type,
        employee_id: null,
        notes: data.notes || null,
        created_by: userId,
        created_by_name: user?.fullName || profile?.full_name || null,
      });
      toast.success('Expense added');
      setShowExpense(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add expense');
    }
  };

  const handleAddIncome = async (data: { category: string; amount: number; method: string; notes?: string }) => {
    if (!companyId || !userId) return;
    try {
      await createPayment({
        company_id: companyId,
        complaint_id: null,
        customer_id: null,
        receipt_number: generateReceiptNumber(),
        amount: data.amount,
        payment_method: data.method,
        payment_status: 'Received',
        notes: `Category: ${data.category}${data.notes ? ' — ' + data.notes : ''}`,
        collected_by: userId,
        collected_by_name: user?.fullName || profile?.full_name || null,
      });
      toast.success('Income recorded');
      setShowIncome(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record income');
    }
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Finance</h1>
          <p className="text-sm text-gray-500">{viewMode === 'mine' ? 'Your income & expenses' : 'All team income & expenses'}</p>
        </div>
        <div className="flex gap-2">
          {hasPermission('add_payment') && (
            <Button size="sm" onClick={() => setShowIncome(true)} className="bg-green-600 hover:bg-green-700 text-white">
              <Plus className="w-4 h-4" /> Income
            </Button>
          )}
          {hasPermission('add_expense') && (
            <Button size="sm" onClick={() => setShowExpense(true)}><Plus className="w-4 h-4" /> Expense</Button>
          )}
        </div>
      </div>

      {/* View mode toggle */}
      {isSuperAdmin && (
        <div className="flex gap-2">
          <button
            onClick={() => setViewMode('mine')}
            className={'flex-1 h-10 rounded-xl text-sm font-medium border transition-all ' + (viewMode === 'mine' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200')}
          >
            My Records
          </button>
          <button
            onClick={() => setViewMode('all')}
            className={'flex-1 h-10 rounded-xl text-sm font-medium border transition-all ' + (viewMode === 'all' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200')}
          >
            All Team
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-3 gap-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-100">
            <CardBody className="p-3">
              <div className="flex items-center gap-1.5 text-green-700 mb-1"><TrendingUp className="w-4 h-4" /><span className="text-xs font-medium">Income</span></div>
              <p className="text-lg font-bold text-green-900">{formatCurrency(totalIncome)}</p>
            </CardBody>
          </Card>
          <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-100">
            <CardBody className="p-3">
              <div className="flex items-center gap-1.5 text-red-700 mb-1"><TrendingDown className="w-4 h-4" /><span className="text-xs font-medium">Expense</span></div>
              <p className="text-lg font-bold text-red-900">{formatCurrency(totalExpense)}</p>
            </CardBody>
          </Card>
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-100">
            <CardBody className="p-3">
              <div className="flex items-center gap-1.5 text-blue-700 mb-1"><Wallet className="w-4 h-4" /><span className="text-xs font-medium">Net Profit</span></div>
              <p className={'text-lg font-bold ' + (netProfit >= 0 ? 'text-blue-900' : 'text-red-900')}>{formatCurrency(netProfit)}</p>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Payment method filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <Filter className="w-4 h-4 text-gray-400" />
        <button
          onClick={() => setPaymentFilter('')}
          className={'px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ' + (!paymentFilter ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
        >
          All Methods
        </button>
        {PAYMENT_METHODS.map((m) => (
          <button
            key={m}
            onClick={() => setPaymentFilter(m)}
            className={'px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ' + (paymentFilter === m ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
          >
            {m}
          </button>
        ))}
      </div>

      <Card>
        <div className="px-4 pt-4 pb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Recent Income</h3>
          <span className="text-xs text-gray-400">{payments.length} records</span>
        </div>
        {payments.length === 0 ? (
          <EmptyState title="No income recorded" />
        ) : (
          <div className="divide-y divide-gray-50">
            {payments.slice(0, 15).map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-4">
                <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center text-green-600 shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{formatCurrency(p.amount)}</p>
                  <p className="text-xs text-gray-500">{p.payment_method} — {p.receipt_number}</p>
                  {viewMode === 'all' && p.collected_by_name && (
                    <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5"><User className="w-3 h-3" /> {p.collected_by_name}</p>
                  )}
                </div>
                <span className={'text-xs font-medium px-2 py-0.5 rounded-full ' + (p.payment_status === 'Received' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700')}>{p.payment_status}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <div className="px-4 pt-4 pb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Recent Expenses</h3>
          <span className="text-xs text-gray-400">{expenses.length} records</span>
        </div>
        {expenses.length === 0 ? (
          <EmptyState title="No expenses recorded" />
        ) : (
          <div className="divide-y divide-gray-50">
            {expenses.slice(0, 15).map((e) => (
              <div key={e.id} className="flex items-center gap-3 p-4">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center text-red-600 shrink-0">
                  <Receipt className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{formatCurrency(e.amount)}</p>
                  <p className="text-xs text-gray-500">{e.category_name} — {formatDate(e.expense_date)}</p>
                  {viewMode === 'all' && e.created_by_name && (
                    <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5"><User className="w-3 h-3" /> {e.created_by_name}</p>
                  )}
                </div>
                {e.expense_type && <span className="text-xs text-gray-400">{e.expense_type}</span>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <ExpenseModal open={showExpense} onClose={() => setShowExpense(false)} categories={categories} onSubmit={handleAddExpense} />
      <IncomeModal open={showIncome} onClose={() => setShowIncome(false)} onSubmit={handleAddIncome} />
    </div>
  );
}

function ExpenseModal({
  open, onClose, categories, onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  categories: ExpenseCategory[];
  onSubmit: (data: { category_name: string; amount: number; expense_date: string; expense_type: string; notes?: string }) => void;
}) {
  const { toast } = useToast();
  const [category, setCategory] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');

  const handleSubmit = () => {
    const finalCategory = category === 'Other' ? customCategory : category;
    const amt = parseFloat(amount);
    if (!finalCategory) { toast.error('Please select or enter a category'); return; }
    if (!amt || amt <= 0) { toast.error('Please enter a valid amount'); return; }
    onSubmit({ category_name: finalCategory, amount: amt, expense_date: date, expense_type: finalCategory, notes: notes || undefined });
    setCategory(''); setCustomCategory(''); setAmount(''); setNotes('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Add Expense" size="md">
      <div className="space-y-3">
        <div>
          <label className="text-sm font-medium text-gray-700 mb-1.5 block">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select category</option>
            {(categories.length > 0 ? categories : EXPENSE_CATEGORIES.map((name) => ({ name }))).map((c) => (
              <option key={c.name} value={c.name}>{c.name}</option>
            ))}
            <option value="Other">Other (type your own)</option>
          </select>
        </div>
        {category === 'Other' && (
          <Input label="Custom Category" value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} placeholder="Enter custom category" />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Amount" type="number" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          <Input label="Date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" rows={2} />
        <Button className="w-full" onClick={handleSubmit}>Save Expense</Button>
      </div>
    </Modal>
  );
}

function IncomeModal({
  open, onClose, onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { category: string; amount: number; method: string; notes?: string }) => void;
}) {
  const { toast } = useToast();
  const [category, setCategory] = useState('Sales');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Cash');
  const [notes, setNotes] = useState('');

  const handleSubmit = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) { toast.error('Please enter a valid amount'); return; }
    onSubmit({ category, amount: amt, method, notes: notes || undefined });
    setAmount(''); setNotes('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Add Income" size="sm">
      <div className="space-y-3">
        <div>
          <label className="text-sm font-medium text-gray-700 mb-1.5 block">Income Category</label>
          <div className="grid grid-cols-3 gap-2">
            {['Sales', 'Repairing', 'Services'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={'h-10 rounded-xl text-xs font-semibold border transition-all ' + (category === cat ? 'bg-green-600 text-white border-green-600 shadow-sm' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <Input label="Amount" type="number" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        
        <Select label="Payment Method" value={method} onChange={(e) => setMethod(e.target.value)}>
          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>

        <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" rows={2} />
        
        <Button className="w-full bg-green-600 hover:bg-green-700 text-white" onClick={handleSubmit}>
          Done
        </Button>
      </div>
    </Modal>
  );
}
