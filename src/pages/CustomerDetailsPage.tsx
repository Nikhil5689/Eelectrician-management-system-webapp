import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatDate, timeAgo } from '@/lib/utils';
import { STATUS_COLORS, PRIORITY_COLORS } from '@/lib/constants';
import type { Customer, Complaint, Payment } from '@/types/database';
import { ArrowLeft, Phone, MapPin, Wrench, CheckCircle, TrendingUp, Clock, MessageCircle } from 'lucide-react';

export function CustomerDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [complaints, setComplaints] = useState<(Complaint & { customer: Customer | null })[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  const companyId = user?.companyId || profile?.company_id;

  useEffect(() => {
    if (!id || !companyId) return;
    (async () => {
      try {
        const { data: cust } = await supabase.from('customers').select('*').eq('id', id).single();
        setCustomer(cust as Customer);

        const { data: comps } = await supabase
          .from('complaints')
          .select('*, customer:customers(*)')
          .eq('customer_id', id)
          .eq('company_id', companyId)
          .order('created_at', { ascending: false });
        setComplaints((comps || []) as (Complaint & { customer: Customer | null })[]);

        const { data: pmts } = await supabase
          .from('payments')
          .select('*')
          .eq('customer_id', id)
          .eq('company_id', companyId)
          .order('created_at', { ascending: false });
        setPayments((pmts || []) as Payment[]);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    })();
  }, [id, companyId]);

  if (loading) {
    return <div className="p-4 space-y-4"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-32 rounded-2xl" /></div>;
  }

  if (!customer) {
    return <div className="p-4"><EmptyState title="Customer not found" /></div>;
  }

  const totalPaid = payments.filter((p) => p.payment_status === 'Received').reduce((s, p) => s + p.amount, 0);
  const pendingAmount = payments.filter((p) => p.payment_status !== 'Received').reduce((s, p) => s + p.amount, 0);
  const completedJobs = complaints.filter((c) => c.status === 'Completed' || c.status === 'Closed').length;
  const repeatVisits = complaints.length > 1 ? complaints.length - 1 : 0;

  return (
    <div className="p-4 space-y-4">
      <button onClick={() => navigate('/customers')} className="flex items-center gap-1 text-sm text-gray-500">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <Card>
        <CardBody className="p-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 text-lg font-bold">
              {(customer.customer_name || customer.phone).charAt(0).toUpperCase()}
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-bold text-gray-900">{customer.customer_name || 'Unknown'}</h2>
              <p className="text-sm text-gray-600">{customer.phone}</p>
              {customer.alternate_number && <p className="text-xs text-gray-500">Alt: {customer.alternate_number}</p>}
            </div>
          </div>
          {(customer.building_name || customer.area || customer.map_location) && (
            <div className="text-sm text-gray-600 flex items-start gap-1.5 mt-3">
              <MapPin className="w-4 h-4 text-gray-400 mt-0.5" />
              <div>
                {customer.building_name && <p>{customer.building_name}{customer.flat_number ? `, ${customer.flat_number}` : ''}</p>}
                {customer.address && <p>{customer.address}</p>}
                {customer.area && <p>{customer.area}{customer.landmark ? ` — ${customer.landmark}` : ''}</p>}
                {customer.map_location && (
                  <a href={customer.map_location} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline text-xs mt-1 inline-block">View on Google Maps</a>
                )}
              </div>
            </div>
          )}
          {customer.whatsapp_number && (
            <a href={`https://wa.me/${customer.whatsapp_number}`} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-1.5 text-sm text-green-600">
              <MessageCircle className="w-4 h-4" /> WhatsApp: {customer.whatsapp_number}
            </a>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-blue-50 border-blue-100"><CardBody className="p-3 text-center"><Wrench className="w-5 h-5 text-blue-600 mx-auto mb-1" /><p className="text-xl font-bold text-gray-900">{complaints.length}</p><p className="text-xs text-gray-500">Total Jobs</p></CardBody></Card>
        <Card className="bg-green-50 border-green-100"><CardBody className="p-3 text-center"><CheckCircle className="w-5 h-5 text-green-600 mx-auto mb-1" /><p className="text-xl font-bold text-gray-900">{completedJobs}</p><p className="text-xs text-gray-500">Completed Jobs</p></CardBody></Card>
        <Card className="bg-emerald-50 border-emerald-100"><CardBody className="p-3 text-center"><TrendingUp className="w-5 h-5 text-emerald-600 mx-auto mb-1" /><p className="text-lg font-bold text-gray-900">{formatCurrency(totalPaid)}</p><p className="text-xs text-gray-500">Lifetime Revenue</p></CardBody></Card>
        <Card className="bg-amber-50 border-amber-100"><CardBody className="p-3 text-center"><Clock className="w-5 h-5 text-amber-600 mx-auto mb-1" /><p className="text-xl font-bold text-gray-900">{repeatVisits}</p><p className="text-xs text-gray-500">Repeat Visits</p></CardBody></Card>
      </div>

      {pendingAmount > 0 && (
        <Card className="bg-amber-50 border-amber-100">
          <CardBody className="p-3 text-center">
            <p className="text-lg font-bold text-amber-900">{formatCurrency(pendingAmount)}</p>
            <p className="text-xs text-amber-700">Pending Payment</p>
          </CardBody>
        </Card>
      )}

      <Card>
        <div className="px-4 pt-4 pb-2"><h3 className="text-sm font-semibold text-gray-900">Service History</h3></div>
        {complaints.length === 0 ? (
          <EmptyState title="No complaints yet" />
        ) : (
          <div className="divide-y divide-gray-50">
            {complaints.map((c) => (
              <button key={c.id} onClick={() => navigate('/complaints/' + c.id)} className="w-full flex items-center gap-3 p-4 hover:bg-gray-50 text-left">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-semibold text-gray-900">{c.complaint_number}</span>
                    <Badge className={STATUS_COLORS[c.status]}>{c.status}</Badge>
                  </div>
                  <p className="text-sm text-gray-600 truncate">{c.issue_category}</p>
                  <p className="text-xs text-gray-400">{formatDate(c.preferred_date)} — {timeAgo(c.created_at)}</p>
                </div>
                <Badge className={PRIORITY_COLORS[c.priority]}>{c.priority}</Badge>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
