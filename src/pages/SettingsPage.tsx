import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { supabase } from '@/lib/supabase';
import type { Role, Permission } from '@/types/database';
import { Settings, Shield, Users, Check, X } from 'lucide-react';

export function SettingsPage() {
  const { user, profile, roles } = useAuth();
  const [rolesData, setRolesData] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [rolePerms, setRolePerms] = useState<Record<string, Set<string>>>({});
  const [loading, setLoading] = useState(true);

  const companyId = user?.companyId || profile?.company_id;

  useEffect(() => {
    if (!companyId) return;
    (async () => {
      try {
        const [r, p] = await Promise.all([
          supabase.from('roles').select('*').eq('company_id', companyId).order('name'),
          supabase.from('permissions').select('*').order('module, code'),
        ]);
        setRolesData(r.data as Role[]);
        setPermissions(p.data as Permission[]);

        const { data: rp } = await supabase
          .from('role_permissions')
          .select('role_id, permission_id');

        const map: Record<string, Set<string>> = {};
        for (const role of (r.data as Role[])) {
          map[role.id] = new Set(
            (rp || []).filter((x: { role_id: string }) => x.role_id === role.id).map((x: { permission_id: string }) => x.permission_id)
          );
        }
        setRolePerms(map);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    })();
  }, [companyId]);

  const togglePerm = async (roleId: string, permId: string, enabled: boolean) => {
    if (enabled) {
      await supabase.from('role_permissions').insert({ role_id: roleId, permission_id: permId });
      setRolePerms((prev) => ({ ...prev, [roleId]: new Set([...(prev[roleId] || []), permId]) }));
    } else {
      await supabase.from('role_permissions').delete().eq('role_id', roleId).eq('permission_id', permId);
      setRolePerms((prev) => {
        const next = new Set(prev[roleId] || []);
        next.delete(permId);
        return { ...prev, [roleId]: next };
      });
    }
  };

  const modules = [...new Set(permissions.map((p) => p.module))].sort();

  if (loading) {
    return <div className="p-4 space-y-4"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>;
  }

  const isSuperAdmin = roles.includes('Super Admin');

  return (
    <div className="p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500">Manage roles & permissions</p>
      </div>

      <Card>
        <CardBody className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-5 h-5 text-gray-400" />
            <h3 className="text-sm font-semibold text-gray-900">Your Profile</h3>
          </div>
          <p className="text-sm text-gray-900 font-medium">{user?.fullName || profile?.full_name}</p>
          <div className="flex gap-1 mt-1">
            {roles.map((r) => <Badge key={r} className="bg-blue-100 text-blue-700 border-blue-200">{r}</Badge>)}
          </div>
        </CardBody>
      </Card>

      {isSuperAdmin && (
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Shield className="w-5 h-5 text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-900">Role Permissions</h3>
            </div>
            <div className="space-y-4">
              {rolesData.map((role) => (
                <div key={role.id} className="border border-gray-100 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-gray-900">{role.name}</span>
                    {role.is_system && <Badge className="bg-gray-100 text-gray-600 border-gray-200">System</Badge>}
                  </div>
                  <div className="space-y-2">
                    {modules.map((mod) => (
                      <div key={mod}>
                        <p className="text-xs text-gray-500 mb-1 capitalize">{mod}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {permissions.filter((p) => p.module === mod).map((p) => {
                            const enabled = rolePerms[role.id]?.has(p.id);
                            return (
                              <button
                                key={p.id}
                                onClick={() => togglePerm(role.id, p.id, !enabled)}
                                className={'flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-colors ' + (enabled ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-white text-gray-400 border-gray-200 hover:bg-gray-50')}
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

      {!isSuperAdmin && (
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Settings className="w-5 h-5 text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-900">Your Permissions</h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {permissions.map((p) => {
                const hasAny = rolesData.some((r) => rolePerms[r.id]?.has(p.id));
                return hasAny ? <Badge key={p.id} className="bg-blue-100 text-blue-700 border-blue-200">{p.name}</Badge> : null;
              })}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
