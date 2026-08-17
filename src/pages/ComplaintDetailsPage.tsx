import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { supabase } from '@/lib/supabase';
import { getComplaintTimeline, createPayment, generateReceiptNumber } from '@/lib/services';
import { formatCurrency, formatDate, formatTime, timeAgo } from '@/lib/utils';
import { STATUS_COLORS, PRIORITY_COLORS, STATUS_TRANSITIONS, canTransitionTo, PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/constants';
import type { Complaint, Customer, Payment, ComplaintTimeline, ComplaintStatus } from '@/types/database';
import {
  ArrowLeft, Phone, MapPin, Wrench, Calendar, Clock, User,
  CheckCircle, MessageCircle, CreditCard, History, StickyNote,
  Loader2, ChevronRight, X,
} from 'lucide-react';

export function ComplaintDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [timeline, setTimeline] = useState<ComplaintTimeline[]>([]);
  const [loading, setLoading] = useState(true);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [assigneeMobile, setAssigneeMobile] = useState('');
  const [reviewLinks, setReviewLinks] = useState({ link1: '', link2: '' });

  const companyId = user?.companyId || profile?.company_id;
  const userId = user?.profileId || profile?.id;
  const userFullName = user?.fullName || profile?.full_name;

  const load = useCallback(async () => {
    if (!id || !companyId) return;
    try {
      const { data: comp, error } = await supabase
        .from('complaints')
        .select('*')
        .eq('id', id)
        .eq('company_id', companyId)
        .single();
      if (error || !comp) { setLoading(false); return; }
      setComplaint(comp as Complaint);

      const { data: cust } = await supabase
        .from('customers')
        .select('*')
        .eq('id', comp.customer_id)
        .single();
      setCustomer(cust as Customer);

      const [p, t] = await Promise.all([
        supabase.from('payments').select('*').eq('complaint_id', id).order('created_at', { ascending: false }),
        getComplaintTimeline(id),
      ]);
      setPayments(p.data as Payment[]);
      setTimeline(t);

      // Fetch assignee mobile number
      if (comp.assigned_to) {
        const { data: emp } = await supabase
          .from('employees')
          .select('mobile_number')
          .eq('company_id', companyId)
          .or(`user_id.eq.${comp.assigned_to},id.eq.${comp.assigned_to}`)
          .maybeSingle();
        setAssigneeMobile(emp?.mobile_number || '');
      } else {
        setAssigneeMobile('');
      }

      // Fetch review links
      const { data: settingData } = await supabase
        .from('settings')
        .select('value')
        .eq('company_id', companyId)
        .eq('key', 'review_links')
        .maybeSingle();
      if (settingData?.value) {
        setReviewLinks(settingData.value as { link1: string; link2: string });
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [id, companyId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!id || !companyId) return;
    const channel = supabase
      .channel('complaint-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'complaints', filter: 'id=eq.' + id }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: 'complaint_id=eq.' + id }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'complaint_timeline', filter: 'complaint_id=eq.' + id }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, companyId, load]);

  if (loading) {
    return <div className="p-4 space-y-4"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-32 rounded-2xl" /><Skeleton className="h-32 rounded-2xl" /></div>;
  }

  if (!complaint) {
    return <div className="p-4"><EmptyState title="Complaint not found" /></div>;
  }

  const nextStatuses = STATUS_TRANSITIONS[complaint.status] || [];
  const totalPaid = payments.filter((p) => p.payment_status === 'Received').reduce((s, p) => s + p.amount, 0);
  const pendingAmount = payments.filter((p) => p.payment_status !== 'Received').reduce((s, p) => s + p.amount, 0);

  const handleStatusChange = async (newStatus: ComplaintStatus, workDone?: string, labourAmount?: number, materialAmount?: number) => {
    if (!complaint || !userId) return;
    if (!canTransitionTo(complaint.status, newStatus)) {
      toast.error('Cannot change from ' + complaint.status + ' to ' + newStatus);
      return;
    }

    if (newStatus === 'Completed') {
      if (payments.length === 0) {
        toast.info('Completed work saved. Consider adding a payment if applicable.');
      }
    }

    if (newStatus === 'Closed' && payments.length === 0) {
      toast.info('Closed work saved. Consider adding a payment if applicable.');
    }

    try {
      const updates: Partial<Complaint> = {};
      if (newStatus === 'Accepted') updates.accepted_at = new Date().toISOString();
      if (newStatus === 'Work Started') updates.started_at = new Date().toISOString();
      if (newStatus === 'Completed') {
        updates.completed_at = new Date().toISOString();
        if (workDone) updates.work_done = workDone;
        updates.labour_amount = labourAmount !== undefined ? labourAmount : (complaint.labour_amount || 0);
        updates.material_amount = materialAmount !== undefined ? materialAmount : (complaint.material_amount || 0);
      }
      if (newStatus === 'Closed') updates.closed_at = new Date().toISOString();
      if (newStatus === 'Cancelled') updates.cancelled_at = new Date().toISOString();

      // Clear completed/closed timestamps if re-opened
      if (['New', 'Assigned', 'Accepted', 'Work Started'].includes(newStatus)) {
        updates.completed_at = null;
        updates.closed_at = null;
      }

      await supabase.from('complaints').update({ ...updates, status: newStatus, updated_at: new Date().toISOString() }).eq('id', complaint.id);

      await supabase.from('complaint_timeline').insert({
        company_id: companyId,
        complaint_id: complaint.id,
        action: 'Status Changed',
        description: 'Status changed to ' + newStatus,
        new_value: newStatus,
        performed_by: userId,
        performed_by_name: userFullName,
      });

      toast.success('Status updated to ' + newStatus);
      setShowStatusModal(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleNotifyAssigneeWhatsApp = () => {
    if (!complaint || !assigneeMobile) {
      toast.error('Technician phone number is not available.');
      return;
    }
    const message = `Hi ${complaint.assigned_to_name},\n\nYou have been assigned a new task:\nTask ID: ${complaint.complaint_number}\nCategory: ${complaint.issue_category}\nDate: ${formatDate(complaint.preferred_date)}\nPriority: ${complaint.priority}\n\nPlease check the app for full details.`;
    const url = `https://wa.me/${assigneeMobile.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const handleSendReminderWhatsApp = () => {
    if (!complaint || !assigneeMobile) {
      toast.error('Technician phone number is not available.');
      return;
    }
    const message = `Hi ${complaint.assigned_to_name},\n\nThis is a friendly reminder to complete the task:\nTask ID: ${complaint.complaint_number}\nCategory: ${complaint.issue_category}\nScheduled Date: ${formatDate(complaint.preferred_date)}\nPriority: ${complaint.priority}\n\nPlease ensure the work is completed on time.`;
    const url = `https://wa.me/${assigneeMobile.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };
  const handleSendReviewRequestWhatsApp = () => {
    if (!complaint || !customer) return;
    const phoneNum = customer.whatsapp_number || customer.phone;
    if (!phoneNum) {
      toast.error('Customer phone number is not available.');
      return;
    }
    
    const link1 = reviewLinks.link1 || 'https://google.com';
    const link2 = reviewLinks.link2;
    const linksText = link2 ? `${link1} and ${link2}` : link1;
    
    const message = `Hi, your work has been done. Thanks for choosing us. Please share with us a positive review: ${linksText}`;
    const url = `https://wa.me/${phoneNum.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="p-4 space-y-4">
      <button onClick={() => navigate('/complaints')} className="flex items-center gap-1 text-sm text-gray-500">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <Card>
        <CardBody className="p-4">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h2 className="text-lg font-bold text-gray-900">{complaint.complaint_number}</h2>
              <p className="text-sm text-gray-500">{timeAgo(complaint.created_at)}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <Badge className={STATUS_COLORS[complaint.status]}>{complaint.status}</Badge>
              <Badge className={PRIORITY_COLORS[complaint.priority]}>{complaint.priority}</Badge>
            </div>
          </div>
          <p className="text-sm font-medium text-gray-900">{complaint.issue_category}</p>
          {complaint.issue_description && <p className="text-sm text-gray-600 mt-1">{complaint.issue_description}</p>}
          {complaint.work_done && (
            <div className="mt-3 p-3 bg-green-50 rounded-xl">
              <p className="text-xs font-medium text-green-800 mb-1">Work Done</p>
              <p className="text-sm text-green-700">{complaint.work_done}</p>
            </div>
          )}
          {(complaint.labour_amount || complaint.material_amount) && (
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div className="p-2 bg-blue-50 rounded-lg text-center">
                <p className="text-xs text-blue-600">Labour</p>
                <p className="text-sm font-bold text-blue-900">{formatCurrency(complaint.labour_amount || 0)}</p>
              </div>
              <div className="p-2 bg-cyan-50 rounded-lg text-center">
                <p className="text-xs text-cyan-600">Material</p>
                <p className="text-sm font-bold text-cyan-900">{formatCurrency(complaint.material_amount || 0)}</p>
              </div>
            </div>
          )}
          {['Completed', 'Closed'].includes(complaint.status) && customer && (
            <div className="mt-4 pt-3 border-t border-gray-100 flex flex-col gap-2">
              <p className="text-xs text-gray-500 font-medium">Customer Review Request</p>
              <button
                onClick={handleSendReviewRequestWhatsApp}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-green-600 hover:bg-green-700 text-white shadow-sm transition-all"
              >
                <MessageCircle className="w-4 h-4" />
                Request Review via WhatsApp
              </button>
            </div>
          )}
        </CardBody>
      </Card>

      {customer && (
        <Card>
          <CardBody className="p-4 space-y-2">
            <div className="flex items-center gap-2 mb-1">
              <User className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-900">Customer</span>
            </div>
            <button onClick={() => navigate('/customers/' + customer.id)} className="text-left w-full">
              <p className="text-sm font-medium text-blue-600 hover:underline">{customer.customer_name || 'Unknown'}</p>
              <p className="text-sm text-gray-600 flex items-center gap-1"><Phone className="w-3.5 h-3.5 text-gray-400" />{customer.phone}</p>
            </button>
            {(customer.building_name || customer.area) && (
              <p className="text-xs text-gray-500 flex items-start gap-1">
                <MapPin className="w-3.5 h-3.5 text-gray-400 mt-0.5" />
                {[customer.building_name, customer.flat_number, customer.area, customer.landmark].filter(Boolean).join(', ')}
              </p>
            )}
            {customer.whatsapp_number && (
              <a href={'https://wa.me/' + customer.whatsapp_number} target="_blank" rel="noopener noreferrer" className="text-sm text-green-600 flex items-center gap-1">
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
              </a>
            )}
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card><CardBody className="p-3"><div className="flex items-center gap-1.5 text-gray-500 mb-1"><Calendar className="w-4 h-4" /><span className="text-xs">Date</span></div><p className="text-sm font-medium text-gray-900">{formatDate(complaint.preferred_date)}</p>{complaint.preferred_time && <p className="text-xs text-gray-500">{complaint.preferred_time}</p>}</CardBody></Card>
        {complaint.assigned_to_name && (
          <Card>
            <CardBody className="p-3">
              <div className="flex items-center gap-1.5 text-gray-500 mb-1">
                <Wrench className="w-4 h-4" />
                <span className="text-xs">Assigned To</span>
              </div>
              <p className="text-sm font-medium text-gray-900">{complaint.assigned_to_name}</p>
              {assigneeMobile && (
                <div className="flex flex-col gap-1 mt-2">
                  <button
                    onClick={handleNotifyAssigneeWhatsApp}
                    className="flex items-center gap-1 text-xs text-green-600 hover:text-green-700 font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Notify WhatsApp
                  </button>
                  <button
                    onClick={handleSendReminderWhatsApp}
                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Send Reminder
                  </button>
                </div>
              )}
            </CardBody>
          </Card>
        )}
        {complaint.created_by_name && <Card><CardBody className="p-3"><div className="flex items-center gap-1.5 text-gray-500 mb-1"><User className="w-4 h-4" /><span className="text-xs">Created By</span></div><p className="text-sm font-medium text-gray-900">{complaint.created_by_name}</p></CardBody></Card>}
      </div>

      {complaint.notes && (
        <Card><CardBody className="p-4"><div className="flex items-center gap-2 mb-1"><StickyNote className="w-4 h-4 text-gray-400" /><span className="text-sm font-semibold text-gray-900">Notes</span></div><p className="text-sm text-gray-600">{complaint.notes}</p></CardBody></Card>
      )}

      <Card>
        <div className="px-4 pt-4 pb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Payments</h3>
          <Button size="sm" variant="outline" onClick={() => setShowPaymentModal(true)}><CreditCard className="w-3.5 h-3.5" /> Add</Button>
        </div>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" />
        ) : (
          <div className="divide-y divide-gray-50">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{formatCurrency(p.amount)}</p>
                  <p className="text-xs text-gray-500">{p.payment_method} — {p.receipt_number}</p>
                </div>
                <Badge className={p.payment_status === 'Received' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-amber-100 text-amber-700 border-amber-200'}>{p.payment_status}</Badge>
              </div>
            ))}
            <div className="p-4 flex justify-between text-sm">
              <span className="text-gray-500">Received: <span className="font-medium text-green-600">{formatCurrency(totalPaid)}</span></span>
              {pendingAmount > 0 && <span className="text-gray-500">Pending: <span className="font-medium text-amber-600">{formatCurrency(pendingAmount)}</span></span>}
            </div>
          </div>
        )}
      </Card>

      <Card>
        <div className="px-4 pt-4 pb-2 flex items-center gap-2">
          <History className="w-4 h-4 text-gray-400" />
          <h3 className="text-sm font-semibold text-gray-900">Timeline</h3>
        </div>
        {timeline.length === 0 ? (
          <EmptyState title="No activity yet" />
        ) : (
          <div className="px-4 pb-4 space-y-3">
            {timeline.map((t) => (
              <div key={t.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5" />
                  {timeline.indexOf(t) < timeline.length - 1 && <div className="w-0.5 flex-1 bg-gray-100" />}
                </div>
                <div className="flex-1 pb-3">
                  <p className="text-sm font-medium text-gray-900">{t.action}</p>
                  {t.description && <p className="text-xs text-gray-500">{t.description}</p>}
                  <p className="text-xs text-gray-400">{formatDate(t.created_at)} {formatTime(t.created_at)}</p>
                  {t.performed_by_name && <p className="text-xs text-gray-400">by {t.performed_by_name}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {nextStatuses.length > 0 && (
        <Button className="w-full" onClick={() => setShowStatusModal(true)}>
          Update Status
        </Button>
      )}

      <StatusUpdateModal
        open={showStatusModal}
        onClose={() => setShowStatusModal(false)}
        currentStatus={complaint.status}
        nextStatuses={nextStatuses}
        onSelect={handleStatusChange}
        labourAmount={complaint.labour_amount || 0}
        materialAmount={complaint.material_amount || 0}
      />

      <PaymentModal
        open={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        complaintId={complaint.id}
        customerId={complaint.customer_id}
        companyId={companyId || ''}
        userId={userId || ''}
        userFullName={userFullName || ''}
        onSaved={() => { setShowPaymentModal(false); load(); }}
      />
    </div>
  );
}

function StatusUpdateModal({
  open, onClose, currentStatus, nextStatuses, onSelect, labourAmount, materialAmount,
}: {
  open: boolean;
  onClose: () => void;
  currentStatus: ComplaintStatus;
  nextStatuses: ComplaintStatus[];
  onSelect: (status: ComplaintStatus, workDone?: string, labourAmount?: number, materialAmount?: number) => void;
  labourAmount: number;
  materialAmount: number;
}) {
  const { toast } = useToast();
  const [workDone, setWorkDone] = useState('');
  const [labour, setLabour] = useState(String(labourAmount || ''));
  const [material, setMaterial] = useState(String(materialAmount || ''));
  const canComplete = nextStatuses.includes('Completed');

  return (
    <Modal open={open} onClose={onClose} title="Update Status" size="sm">
      <div className="space-y-4">
        <p className="text-sm text-gray-600">Current: <span className="font-medium">{currentStatus}</span></p>
        <div className="space-y-2">
          {nextStatuses.map((s) => (
            <button
              key={s}
              onClick={() => {
                if (s === 'Completed') {
                  const lAmt = parseFloat(labour) || 0;
                  const mAmt = parseFloat(material) || 0;
                  onSelect(s, workDone || undefined, lAmt, mAmt);
                } else {
                  onSelect(s);
                }
              }}
              className={'w-full flex items-center justify-between p-3 rounded-xl border transition-colors hover:bg-blue-50 ' + STATUS_COLORS[s]}
            >
              <span className="text-sm font-medium">{s}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ))}
        </div>
        {canComplete && (
          <>
            <Textarea label="Work Done" value={workDone} onChange={(e) => setWorkDone(e.target.value)} placeholder="Describe work completed" rows={3} />
            <div className="p-3 bg-amber-50 rounded-xl space-y-3">
              <p className="text-xs font-medium text-amber-800">Completion Requirements (optional)</p>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Labour Amount" type="number" value={labour} onChange={(e) => setLabour(e.target.value)} placeholder="0.00 (optional)" />
                <Input label="Material Amount" type="number" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="0.00 (optional)" />
              </div>
              <p className="text-xs text-amber-700">If no payment is recorded, amounts will default to 0.</p>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function PaymentModal({
  open, onClose, complaintId, customerId, companyId, userId, userFullName, onSaved,
}: {
  open: boolean;
  onClose: () => void;
  complaintId: string;
  customerId: string;
  companyId: string;
  userId: string;
  userFullName: string;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Cash');
  const [status, setStatus] = useState('Received');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) { toast.error('Please enter a valid amount'); return; }
    setSaving(true);
    try {
      await createPayment({
        company_id: companyId,
        complaint_id: complaintId,
        customer_id: customerId,
        receipt_number: generateReceiptNumber(),
        amount: amt,
        payment_method: method,
        payment_status: status,
        notes: notes || null,
        collected_by: userId,
        collected_by_name: userFullName,
      });
      toast.success('Payment added');
      setAmount(''); setNotes('');
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add Payment" size="sm">
      <div className="space-y-3">
        <Input label="Amount" type="number" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        <Select label="Payment Method" value={method} onChange={(e) => setMethod(e.target.value)}>
          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <Select label="Payment Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" rows={2} />
        <Button className="w-full" onClick={handleSubmit} disabled={saving}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Payment'}
        </Button>
      </div>
    </Modal>
  );
}
