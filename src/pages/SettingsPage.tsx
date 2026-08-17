import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { supabase } from '@/lib/supabase';
import type { Role, Permission, Employee } from '@/types/database';
import { Settings, Shield, Users, Check, X, Phone } from 'lucide-react';

export function SettingsPage() {
  const { user, profile, roles } = useAuth();
  const { toast } = useToast();

  const [rolesData, setRolesData] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [rolePerms, setRolePerms] = useState<Record<string, Set<string>>>({});
  const [loading, setLoading] = useState(true);
  const [reviewLinks, setReviewLinks] = useState({ link1: '', link2: '' });

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empLoading, setEmpLoading] = useState(true);

  const companyId = user?.companyId || profile?.company_id;

  // Load roles, permissions, role permissions, review links, and employees
  useEffect(() => {
    if (!companyId) return;
    (async () => {
      try {
        const [r, p, empRes] = await Promise.all([
          supabase.from('roles').select('*').eq('company_id', companyId).order('name'),
          supabase.from('permissions').select('*').order('module, code'),
          supabase.from('employees').select('*').eq('company_id', companyId).eq('status', 'Active')
        ]);
        setRolesData(r.data as Role[]);
        setPermissions(p.data as Permission[]);

        // role permissions map
        const { data: rp } = await supabase.from('role_permissions').select('role_id, permission_id');
        const map: Record<string, Set<string>> = {};
        for (const role of (r.data as Role[])) {
          map[role.id] = new Set(
            (rp || []).filter((x: { role_id: string }) => x.role_id === role.id).map((x: { permission_id: string }) => x.permission_id)
          );
        }
        setRolePerms(map);

        // review links
        const { data: settingData } = await supabase
          .from('settings')
          .select('value')
          .eq('company_id', companyId)
          .eq('key', 'review_links')
          .maybeSingle();
        if (settingData?.value) {
          setReviewLinks(settingData.value as { link1: string; link2: string });
        }

        // employees
        setEmployees((empRes.data as Employee[]) ?? []);
      } catch {
        // silent
      } finally {
        setLoading(false);
        setEmpLoading(false);
      }
    })();
  }, [companyId]);

  const togglePerm = async (roleId: string, permId: string, enabled: boolean) => {
    if (enabled) {
      await supabase.from('role_permissions').insert({ role_id: roleId, permission_id: permId });
      setRolePerms(prev => ({ ...prev, [roleId]: new Set([...(prev[roleId] || []), permId]) }));
    } else {
      await supabase.from('role_permissions').delete().eq('role_id', roleId).eq('permission_id', permId);
      setRolePerms(prev => {
        const next = new Set(prev[roleId] || []);
        next.delete(permId);
        return { ...prev, [roleId]: next };
      });
    }
  };

  const handleSaveReviewLinks = async (links: { link1: string; link2: string }) => {
    if (!companyId) return;
    try {
      const { error } = await supabase
        .from('settings')
        .upsert(
          {
            company_id: companyId,
            key: 'review_links',
            value: links,
            updated_by: user?.profileId || profile?.id || null,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'company_id,key' }
        );
      if (error) throw error;
      setReviewLinks(links);
      toast.success('Review links saved successfully');
    } catch {
      toast.error('Failed to save review links');
    }
  };

  const modules = [...new Set(permissions.map(p => p.module))].sort();

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  const isSuperAdmin = roles.includes('Super Admin');

  return (
    <div className="p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500">Manage roles & permissions</p>
      </div>

      {/* Review Links Section */}
      {isSuperAdmin && (
        <Card>
          <CardBody className="p-4 space-y-4">
            <div className="flex items-center gap-2 mb-1">
              <Settings className="w-5 h-5 text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-900">Google Maps Review Links</h3>
            </div>
            <p className="text-xs text-gray-500">
              Configure the links that will be sent to customers when requesting feedback on completed jobs.
            </p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-gray-600 block mb-1">Google Maps Review Link 1</label>
                <input
                  type="url"
                  placeholder="https://g.page/r/your-review-id-1/review"
                  value={reviewLinks.link1}
                  onChange={e => setReviewLinks(prev => ({ ...prev, link1: e.target.value }))}
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 block mb-1">Google Maps Review Link 2 (Optional)</label>
                <input
                  type="url"
                  placeholder="https://g.page/r/your-review-id-2/review"
                  value={reviewLinks.link2}
                  onChange={e => setReviewLinks(prev => ({ ...prev, link2: e.target.value }))}
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                onClick={() => handleSaveReviewLinks(reviewLinks)}
                className="h-10 px-4 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-all"
              >
                Save Review Links
              </button>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Employees Contact Section */}
      {isSuperAdmin && (
        <Card>
          <CardBody className="p-4 space-y-4">
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-5 h-5 text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-900">Team Contacts</h3>
            </div>
            <p className="text-xs text-gray-500">Phone numbers for technicians and managers used for WhatsApp notifications.</p>
            {empLoading ? (
              <Skeleton className="h-20 rounded-2xl" />
            ) : (
              <div className="space-y-2">
                {employees
                  .filter(e => e.role === 'Technician' || e.role === 'Manager')
                  .map(e => (
                    <div key={e.id} className="flex items-center justify-between p-2 border rounded-md">
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-gray-600" />
                        <span className="text-sm font-medium">{e.full_name}</span>
                        <span className="text-xs text-gray-500">({e.role})</span>
                      </div>
                      <span className="text-sm">{e.mobile_number || '—'}</span>
                    </div>
                  ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Role Permissions Section */}
      {isSuperAdmin && (
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Shield className="w-5 h-5 text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-900">Role Permissions</h3>
            </div>
            <div className="space-y-4">
              {rolesData.map(role => (
                <div key={role.id} className="border border-gray-100 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-gray-900">{role.name}</span>
                    {role.is_system && <Badge className="bg-gray-100 text-gray-600 border-gray-200">System</Badge>}
                  </div>
                  <div className="space-y-2">
                    {modules.map(mod => (
                      <div key={mod}>
                        <p className="text-xs text-gray-500 mb-1 capitalize">{mod}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {permissions
                            .filter(p => p.module === mod)
                            .map(p => {
                              const enabled = rolePerms[role.id]?.has(p.id);
                              return (
                                <button
                                  key={p.id}
                                  onClick={() => togglePerm(role.id, p.id, !enabled)}
                                  className={
                                    'flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-colors ' +
                                    (enabled
                                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                                      : 'bg-white text-gray-400 border-gray-200 hover:bg-gray-50')
                                  }
                                >
                                  {enabled ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                                  {p.name}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Non-super admin view */}
      {!isSuperAdmin && (
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Settings className="w-5 h-5 text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-900">Your Permissions</h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {permissions.map(p => {
                const hasAny = rolesData.some(r => rolePerms[r.id]?.has(p.id));
                return hasAny ? (
                  <Badge key={p.id} className="bg-blue-100 text-blue-700 border-blue-200">
                    {p.name}
                  </Badge>
                ) : null;
              })}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
