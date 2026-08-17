import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { supabase } from '@/lib/supabase';
import { bulkAssignComplaints, bulkUpdateStatus } from '@/lib/services';
import { timeAgo } from '@/lib/utils';
import { STATUS_COLORS, PRIORITY_COLORS, COMPLAINT_STATUSES } from '@/lib/constants';
import type { Complaint, Customer, ComplaintStatus } from '@/types/database';
import { Search, Wrench, Filter, ChevronDown, CheckSquare, Square, X, UserCog, Plus } from 'lucide-react';

export function ComplaintsListPage() {
  const { user, profile, hasRole, hasPermission } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [complaints, setComplaints] = useState<(Complaint & { customer: Customer | null })[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkModal, setBulkModal] = useState<'assign' | 'status' | null>(null);
  const [assignTarget, setAssignTarget] = useState('');
  const [assignTargetName, setAssignTargetName] = useState('');
  const [statusTarget, setStatusTarget] = useState<ComplaintStatus>('Assigned');
  const [employees, setEmployees] = useState<{ id: string; name: string; mobile?: string }[]>([]);

  const companyId = user?.companyId || profile?.company_id;
  const isTechnician = hasRole('Technician') && !hasRole('Manager') && !hasRole('Admin') && !hasRole('Super Admin');
  const filterParam = searchParams.get('filter');

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      let q = supabase
        .from('complaints')
        .select('*, customer:customers(*)')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (isTechnician && (user?.profileId || profile?.id)) {
        q = q.eq('assigned_to', user?.profileId || profile?.id);
      }

      if (filterParam === 'today') {
        const today = new Date().toISOString().split('T')[0];
        q = q.eq('preferred_date', today);
      } else if (filterParam === 'overdue') {
        const today = new Date().toISOString().split('T')[0];
        q = q.lt('preferred_date', today).not('status', 'in', '("Completed","Closed","Cancelled")');
      }

      if (statusFilter && statusFilter !== 'overdue') {
        q = q.eq('status', statusFilter);
      }

      const { data, error } = await q;
      if (error) throw error;
      setComplaints(data as (Complaint & { customer: Customer | null })[]);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [companyId, isTechnician, user?.profileId, profile?.id, filterParam, statusFilter]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (bulkMode && employees.length === 0 && companyId) {
      supabase.from('employees').select('id,user_id,full_name,mobile_number').eq('company_id', companyId).eq('status', 'Active').then(({ data }) => {
        setEmployees((data || []).map((e: { id: string; user_id: string; full_name: string; mobile_number: string }) => ({
          id: e.user_id || e.id,
          name: e.full_name,
          mobile: e.mobile_number || undefined
        })));
      });
    }
  }, [bulkMode, companyId, employees.length]);

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase
      .channel('complaints-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'complaints', filter: `company_id=eq.${companyId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId, load]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const filtered = search
    ? complaints.filter((c) => {
        const s = search.toLowerCase();
        return (
          c.complaint_number.toLowerCase().includes(s) ||
          c.phone.includes(s) ||
          c.issue_category.toLowerCase().includes(s) ||
          c.issue_description?.toLowerCase().includes(s) ||
          c.customer?.customer_name?.toLowerCase().includes(s) ||
          c.assigned_to_name?.toLowerCase().includes(s)
        );
      })
    : complaints;

  const handleBulkAssign = async () => {
    if (!companyId || !user || !assignTarget) return;
    try {
      await bulkAssignComplaints(companyId, Array.from(selected), assignTarget, assignTargetName, user.profileId, user.fullName);
      toast.success(`Assigned ${selected.size} complaints to ${assignTargetName}`);
      
      const emp = employees.find((e) => e.id === assignTarget);
      if (emp && emp.mobile) {
        const message = `Hi ${assignTargetName},\n\nYou have been assigned ${selected.size} new tasks. Please check the app for details.`;
        const url = `https://wa.me/${emp.mobile.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
        window.open(url, '_blank');
      }

      setBulkModal(null);
      setSelected(new Set());
      setBulkMode(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk assign failed');
    }
  };

  const handleBulkStatus = async () => {
    if (!companyId || !user) return;
    try {
      await bulkUpdateStatus(companyId, Array.from(selected), statusTarget, user.profileId, user.fullName);
      toast.success(`Updated ${selected.size} complaints to ${statusTarget}`);
      setBulkModal(null);
      setSelected(new Set());
      setBulkMode(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk update failed');
    }
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Complaints</h1>
          <p className="text-sm text-gray-500">{filtered.length} {isTechnician ? 'assigned to you' : 'total'}</p>
        </div>
        <div className="flex items-center gap-2">
          {hasPermission('create_complaint') && (
            <Button size="sm" onClick={() => navigate('/complaints/new')}>
              <Plus className="w-4 h-4" /> New
            </Button>
          )}
          {hasPermission('assign_complaint') && (
            <button
              onClick={() => { setBulkMode(!bulkMode); setSelected(new Set()); }}
              className={'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ' + (bulkMode ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200')}
            >
              <CheckSquare className="w-4 h-4" />
              {bulkMode ? 'Exit' : 'Select'}
            </button>
          )}
        </div>
      </div>

      {bulkMode && selected.size > 0 && (
        <div className="sticky top-0 z-10 bg-blue-600 text-white rounded-xl p-3 flex items-center gap-2 shadow-lg">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <div className="flex-1" />
          <button onClick={() => setBulkModal('assign')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/20 text-sm font-medium hover:bg-white/30">
            <UserCog className="w-3.5 h-3.5" /> Assign
          </button>
          <button onClick={() => setBulkModal('status')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/20 text-sm font-medium hover:bg-white/30">
            Status
          </button>
          <button onClick={() => { setSelected(new Set()); setBulkMode(false); }} className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center hover:bg-white/30">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
        <input
          type="text"
          placeholder="Search by ID, phone, name, issue..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
        >
          <Filter className="w-4 h-4" />
          {statusFilter ? statusFilter : 'All Status'}
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        {statusFilter && (
          <button onClick={() => setStatusFilter('')} className="text-xs text-blue-600 font-medium">Clear</button>
        )}
      </div>

      {showFilters && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => { setStatusFilter(''); setShowFilters(false); }}
            className={'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ' + (!statusFilter ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
          >
            All
          </button>
          {COMPLAINT_STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => { setStatusFilter(s); setShowFilters(false); }}
              className={'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ' + (statusFilter === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-2"><SkeletonRow /><SkeletonRow /><SkeletonRow /></div>
      ) : filtered.length === 0 ? (
        <EmptyState title="No complaints found" description="Create a new complaint or adjust your filters" icon={<Wrench className="w-8 h-8" />} />
      ) : (
        <div className="space-y-2">
          {filtered.map((c) => (
            <Card
              key={c.id}
              className={'cursor-pointer hover:shadow-md transition-shadow ' + (selected.has(c.id) ? 'ring-2 ring-blue-500' : '')}
              onClick={() => bulkMode ? toggleSelect(c.id) : navigate('/complaints/' + c.id)}
            >
              <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {bulkMode && (
                      <span className="shrink-0">
                        {selected.has(c.id) ? <CheckSquare className="w-5 h-5 text-blue-600" /> : <Square className="w-5 h-5 text-gray-400" />}
                      </span>
                    )}
                    <span className="text-sm font-bold text-gray-900">{c.complaint_number}</span>
                    <Badge className={PRIORITY_COLORS[c.priority]}>{c.priority}</Badge>
                  </div>
                  <Badge className={STATUS_COLORS[c.status]}>{c.status}</Badge>
                </div>
                <p className="text-sm text-gray-600 mt-0.5">{c.issue_category}</p>
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <span>{c.customer?.customer_name || c.phone}</span>
                  <span>{timeAgo(c.created_at)}</span>
                </div>
                {c.assigned_to_name && <p className="text-xs text-gray-400 mt-1">Assigned: {c.assigned_to_name}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={bulkModal === 'assign'} onClose={() => setBulkModal(null)} title={'Assign ' + selected.size + ' Complaints'}>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1.5 block">Assign to</label>
            <select
              value={assignTarget}
              onChange={(e) => {
                setAssignTarget(e.target.value);
                const emp = employees.find((emp) => emp.id === e.target.value);
                setAssignTargetName(emp?.name || '');
              }}
              className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select employee...</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setBulkModal(null)}>Cancel</Button>
            <Button className="flex-1" onClick={handleBulkAssign} disabled={!assignTarget}>Assign</Button>
          </div>
        </div>
      </Modal>

      <Modal open={bulkModal === 'status'} onClose={() => setBulkModal(null)} title={'Update Status for ' + selected.size + ' Complaints'}>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1.5 block">New Status</label>
            <select
              value={statusTarget}
              onChange={(e) => setStatusTarget(e.target.value as ComplaintStatus)}
              className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setBulkModal(null)}>Cancel</Button>
            <Button className="flex-1" onClick={handleBulkStatus}>Update</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
