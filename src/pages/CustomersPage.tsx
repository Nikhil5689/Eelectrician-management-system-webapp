import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { supabase } from '@/lib/supabase';
import { searchCustomers } from '@/lib/services';
import { timeAgo } from '@/lib/utils';
import type { Customer } from '@/types/database';
import { Search, Users, Phone, MapPin, ArrowRight } from 'lucide-react';

export function CustomersPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('q') || '');

  const companyId = user?.companyId || profile?.company_id;

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      if (search.trim()) {
        const results = await searchCustomers(companyId, search.trim());
        setCustomers(results);
      } else {
        const { data, error } = await supabase
          .from('customers')
          .select('*')
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
          .limit(50);
        if (error) throw error;
        setCustomers(data as Customer[]);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [companyId, search]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <div className="p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Customers</h1>
        <p className="text-sm text-gray-500">{customers.length} customers</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
        <input
          type="text"
          placeholder="Search by phone, name, building, area..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {loading ? (
        <div className="space-y-2">
          <SkeletonRow /><SkeletonRow /><SkeletonRow />
        </div>
      ) : customers.length === 0 ? (
        <EmptyState title="No customers found" description={search ? 'Try a different search term' : 'Customers are created automatically when you register complaints'} icon={<Users className="w-8 h-8" />} />
      ) : (
        <div className="space-y-2">
          {customers.map((c) => (
            <Card key={c.id} className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate(`/customers/${c.id}`)}>
              <div className="p-4">
                <div className="flex items-start justify-between mb-1">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{c.customer_name || 'Unknown'}</p>
                    <p className="text-sm text-gray-600 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-gray-400" />{c.phone}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-gray-400" />
                </div>
                {(c.building_name || c.area) && (
                  <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                    <MapPin className="w-3 h-3 text-gray-400" />
                    {[c.building_name, c.flat_number, c.area].filter(Boolean).join(', ')}
                  </p>
                )}
                <p className="text-xs text-gray-400 mt-1">{timeAgo(c.created_at)}</p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
