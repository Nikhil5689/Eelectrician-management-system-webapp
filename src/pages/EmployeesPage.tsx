import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { supabase } from '@/lib/supabase';
import { createEmployee, createEmployeeCredential, logAction } from '@/lib/services';
import { formatCurrency, getInitials } from '@/lib/utils';
import { EMPLOYEE_ROLES, EMPLOYEE_STATUSES } from '@/lib/constants';
import type { Employee } from '@/types/database';
import { UserCog, Plus, Phone, Mail, Search, Lock, TrendingUp, Award, Eye, EyeOff, KeyRound, CheckCircle2 } from 'lucide-react';

type CredentialInfo = { email: string; has_credential: boolean };

export function EmployeesPage() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [credentials, setCredentials] = useState<Record<string, CredentialInfo>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetTarget, setResetTarget] = useState<{ email: string; name: string } | null>(null);

  const companyId = user?.companyId || profile?.company_id;

  const load = useCallback(async () => {
    if (!companyId) return;
    try {
      const [empRes, credRes] = await Promise.all([
        supabase.from('employees').select('*').eq('company_id', companyId).order('created_at', { ascending: false }),
        supabase.from('user_credentials').select('email, employee_id').eq('company_id', companyId),
      ]);
      if (empRes.error) throw empRes.error;
      setEmployees(empRes.data as Employee[]);

      const credMap: Record<string, CredentialInfo> = {};
      for (const c of (credRes.data || []) as { email: string; employee_id: string | null }[]) {
        if (c.employee_id) credMap[c.employee_id] = { email: c.email, has_credential: true };
      }
      setCredentials(credMap);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!companyId) return;
    const channel = supabase
      .channel('employees')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'employees', filter: `company_id=eq.${companyId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [companyId, load]);

  const filtered = employees.filter((e) => {
    const s = search.toLowerCase();
    return !search || e.full_name.toLowerCase().includes(s) || e.role?.toLowerCase().includes(s) || e.mobile_number?.includes(s);
  });

  const handleAdd = async (data: {
    full_name: string;
    mobile_number: string | null;
    email: string | null;
    address: string | null;
    emergency_contact: string | null;
    role: string | null;
    status: string;
    joining_date: string;
    salary: number;
    skills: string[] | null;
    notes: string | null;
    password: string;
  }) => {
    if (!companyId || !user) return;
    if (!data.email || !data.password) {
      toast.error('Email and password are required for employee login');
      return;
    }
    setSaving(true);
    try {
      const { password, ...empData } = data;
      const emp = await createEmployee({ company_id: companyId, ...empData });
      try {
        await createEmployeeCredential({
          company_id: companyId,
          employee_id: emp.id,
          email: data.email,
          password: data.password,
          full_name: data.full_name,
          role: data.role || 'Technician',
        });
      } catch (credErr) {
        // Credential creation failed - employee still created
        const msg = credErr instanceof Error ? credErr.message : 'Unknown error';
        toast.error('Employee created but login setup failed: ' + msg + '. You can reset the password later.');
        setSaving(false);
        setShowAdd(false);
        load();
        return;
      }
      // Non-blocking audit log
      logAction({
        company_id: companyId, user_id: user.profileId, user_name: user.fullName,
        user_role: user.role, action: 'create_employee', entity_type: 'employee', entity_id: emp.id,
        new_value: { name: data.full_name, role: data.role },
      }).catch(() => {});
      toast.success('Employee added with login credentials');
      setShowAdd(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add employee');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (email: string, newPassword: string) => {
    const { error } = await supabase.rpc('reset_user_password', {
      target_email: email,
      new_password: newPassword,
    });
    if (error) throw error;
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Team</h1>
          <p className="text-sm text-gray-500">{employees.length} members</p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)}><Plus className="w-4 h-4" /> Add Member</Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
        <input
          type="text"
          placeholder="Search by name, role, phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {loading ? (
        <div className="space-y-2"><SkeletonRow /><SkeletonRow /><SkeletonRow /></div>
      ) : filtered.length === 0 ? (
        <EmptyState title="No team members yet" description="Add your first team member to get started" icon={<UserCog className="w-8 h-8" />} />
      ) : (
        <div className="space-y-2">
          {filtered.map((e, idx) => {
            const cred = credentials[e.id];
            return (
              <Card key={e.id} className="hover:shadow-md transition-shadow">
                <div className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white text-sm font-bold">
                        {getInitials(e.full_name)}
                      </div>
                      {idx === 0 && e.status === 'Active' && (
                        <div className="absolute -top-1 -right-1 w-5 h-5 bg-amber-400 rounded-full flex items-center justify-center">
                          <Award className="w-3 h-3 text-white" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{e.full_name}</p>
                      {e.role && <p className="text-xs text-blue-600 font-medium">{e.role}</p>}
                      {e.mobile_number && (
                        <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5"><Phone className="w-3 h-3" /> {e.mobile_number}</p>
                      )}
                      {cred?.email && (
                        <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5"><Mail className="w-3 h-3" /> {cred.email}</p>
                      )}
                      {(e.salary ?? 0) > 0 && <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> {formatCurrency(e.salary ?? 0)}/mo</p>}
                      {cred?.has_credential && (
                        <p className="text-xs text-green-600 flex items-center gap-1 mt-1"><CheckCircle2 className="w-3 h-3" /> Login enabled</p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Badge className={
                        e.status === 'Active' ? 'bg-green-100 text-green-700 border-green-200' :
                        e.status === 'On Leave' ? 'bg-amber-100 text-amber-700 border-amber-200' :
                        e.status === 'Suspended' ? 'bg-red-100 text-red-700 border-red-200' :
                        'bg-gray-100 text-gray-700 border-gray-200'
                      }>{e.status}</Badge>
                      {cred?.email && (
                        <button
                          onClick={() => setResetTarget({ email: cred.email, name: e.full_name })}
                          className="text-xs text-blue-600 font-medium flex items-center gap-1 hover:text-blue-700"
                        >
                          <KeyRound className="w-3 h-3" /> Reset Password
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AddEmployeeModal open={showAdd} onClose={() => setShowAdd(false)} onSubmit={handleAdd} saving={saving} />
      <ResetPasswordModal
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onReset={handleResetPassword}
        onResetDone={() => { setResetTarget(null); load(); }}
      />
    </div>
  );
}

function AddEmployeeModal({
  open, onClose, onSubmit, saving,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    full_name: string;
    mobile_number: string | null;
    email: string | null;
    address: string | null;
    emergency_contact: string | null;
    role: string | null;
    status: string;
    joining_date: string;
    salary: number;
    skills: string[] | null;
    notes: string | null;
    password: string;
  }) => void;
  saving: boolean;
}) {
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [address, setAddress] = useState('');
  const [emergency, setEmergency] = useState('');
  const [role, setRole] = useState('Technician');
  const [status, setStatus] = useState('Active');
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().split('T')[0]);
  const [salary, setSalary] = useState('');
  const [skills, setSkills] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = () => {
    if (!fullName || !email || !password) return;
    onSubmit({
      full_name: fullName,
      mobile_number: mobile || null,
      email: email || null,
      address: address || null,
      emergency_contact: emergency || null,
      role: role || null,
      status,
      joining_date: joiningDate,
      salary: parseFloat(salary) || 0,
      skills: skills ? skills.split(',').map((s) => s.trim()) : null,
      notes: notes || null,
      password,
    });
    setFullName(''); setMobile(''); setEmail(''); setPassword(''); setAddress(''); setEmergency(''); setRole('Technician'); setSalary(''); setSkills(''); setNotes('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Add Team Member" size="md">
      <div className="space-y-3">
        <Input label="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Employee name" />

        <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 space-y-3">
          <p className="text-xs font-medium text-blue-700 flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Login Credentials</p>
          <Input label="Login Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="employee@sairam.com" />
          <div className="relative">
            <Input label="Login Password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Set a password" />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-9 text-gray-400 hover:text-gray-600"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-xs text-blue-600">This employee will use these credentials to sign in.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input label="Mobile Number" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Phone" />
          <Input label="Salary" type="number" value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="0.00" />
        </div>
        <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
            {EMPLOYEE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {EMPLOYEE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </div>
        <Input label="Joining Date" type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
        <Input label="Emergency Contact" value={emergency} onChange={(e) => setEmergency(e.target.value)} placeholder="Contact" />
        <Input label="Skills (comma separated)" value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Fan, Light, Wiring" />
        <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" rows={2} />
        <Button className="w-full" onClick={handleSubmit} disabled={saving || !fullName || !email || !password}>
          {saving ? 'Adding...' : 'Add Team Member'}
        </Button>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({
  target, onClose, onReset, onResetDone,
}: {
  target: { email: string; name: string } | null;
  onClose: () => void;
  onReset: (_email: string, _password: string) => Promise<void>;
  onResetDone: () => void;
}) {
  const { toast } = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!target || !newPassword) return;
    setSaving(true);
    try {
      await onReset(target.email, newPassword);
      toast.success('Password reset for ' + target.name);
      setNewPassword('');
      onResetDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!target} onClose={onClose} title="Reset Password" size="sm">
      {target && (
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Reset login password for <span className="font-semibold">{target.name}</span></p>
          <p className="text-xs text-gray-400">{target.email}</p>
          <div className="relative">
            <Input label="New Password" type={showPassword ? 'text' : 'password'} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Enter new password" />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-9 text-gray-400 hover:text-gray-600"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <Button className="w-full" onClick={handleSubmit} disabled={saving || !newPassword}>
            {saving ? 'Resetting...' : 'Reset Password'}
          </Button>
        </div>
      )}
    </Modal>
  );
}
