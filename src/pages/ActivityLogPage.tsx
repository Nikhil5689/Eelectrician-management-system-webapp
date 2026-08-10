import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Card } from '@/components/ui/Card';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { supabase } from '@/lib/supabase';
import { getAuditLogs } from '@/lib/services';
import { formatDate, formatTime } from '@/lib/utils';
import type { AuditLog } from '@/types/database';
import { Activity, User, Edit, Trash2, Plus, Check } from 'lucide-react';

const actionIcons: Record<string, typeof User> = {
  create: Plus,
  update: Edit,
  delete: Trash2,
  create_employee: Plus,
  create_complaint: Plus,
  status_change: Check,
};

export function ActivityLogPage() {
  const { user, profile } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const companyId = user?.companyId || profile?.company_id;

  const load = useCallback(async () => {
    if (!companyId) return;
    try {
      const data = await getAuditLogs(companyId, 50);
      setLogs(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase.channel('audit').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audit_logs', filter: `company_id=eq.${companyId}` }, () => load()).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId, load]);

  return (
    <div className="p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Activity Log</h1>
        <p className="text-sm text-gray-500">Recent system activity</p>
      </div>

      {loading ? (
        <div className="space-y-2"><SkeletonRow /><SkeletonRow /><SkeletonRow /></div>
      ) : logs.length === 0 ? (
        <EmptyState title="No activity yet" icon={<Activity className="w-8 h-8" />} />
      ) : (
        <div className="space-y-2">
          {logs.map((log) => {
            const Icon = actionIcons[log.action] || Activity;
            return (
              <Card key={log.id}>
                <div className="p-4 flex items-start gap-3">
                  <div className="w-10 h-10 bg-blue-50 rounded-full flex items-center justify-center text-blue-600 shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">{log.action.replace(/_/g, ' ')}</p>
                    {log.entity_type && <p className="text-xs text-gray-500 capitalize">{log.entity_type}</p>}
                    <div className="flex items-center gap-2 mt-1">
                      {log.user_name && <p className="text-xs text-gray-400">by {log.user_name}</p>}
                      <p className="text-xs text-gray-400">{formatDate(log.created_at)} {formatTime(log.created_at)}</p>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
