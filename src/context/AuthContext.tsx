import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

const ADMIN_PROFILE_ID = '0e90edba-59ce-48f0-9ab6-0f96ae379649';
const ADMIN_COMPANY_ID = '01fb4af2-e818-4882-9d5d-0acd765e0ad1';
const STORAGE_KEY = 'sairam_auth_user';

type LoggedInUser = {
  credentialId: string;
  profileId: string;
  companyId: string;
  fullName: string;
  role: string;
  email: string;
  employeeId: string | null;
};

type AuthContextType = {
  user: LoggedInUser | null;
  profile: Profile | null;
  roles: string[];
  permissions: string[];
  loading: boolean;
  login: (_email: string, _password: string) => Promise<{ success: boolean; error?: string }>;
  signOut: () => void;
  hasPermission: (_code: string) => boolean;
  hasRole: (_role: string) => boolean;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  roles: [],
  permissions: [],
  loading: true,
  login: async () => ({ success: false }),
  signOut: () => {},
  hasPermission: () => false,
  hasRole: () => false,
});

async function loadPermissions(role: string): Promise<string[]> {
  try {
    if (role === 'Super Admin') {
      const { data } = await supabase.from('permissions').select('code');
      return (data || []).map((p: { code: string }) => p.code);
    }
    const { data: roleData } = await supabase
      .from('roles').select('id').eq('name', role).maybeSingle();
    if (!roleData) return [];
    const { data: rolePerms } = await supabase
      .from('role_permissions').select('permission_id').eq('role_id', roleData.id);
    const permIds = (rolePerms || []).map((p: { permission_id: string }) => p.permission_id);
    if (permIds.length === 0) return [];
    const { data: permsData } = await supabase
      .from('permissions').select('code').in('id', permIds);
    return (permsData || []).map((p: { code: string }) => p.code);
  } catch (error) {
    console.error('Error loading permissions:', error);
    return [];
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<LoggedInUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const completeLogin = useCallback(async (authData: {
    id: string; company_id: string; employee_id: string | null;
    email: string; full_name: string; role: string;
  }) => {
    const profileId = authData.employee_id || ADMIN_PROFILE_ID;
    const loggedIn: LoggedInUser = {
      credentialId: authData.id,
      profileId,
      companyId: authData.company_id,
      fullName: authData.full_name,
      role: authData.role,
      email: authData.email,
      employeeId: authData.employee_id,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(loggedIn));
    setUser(loggedIn);
    setRoles([authData.role]);

    setProfile({
      id: profileId,
      company_id: authData.company_id,
      full_name: authData.full_name,
      phone: null,
      avatar_url: null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const perms = await loadPermissions(authData.role);
    setPermissions(perms);
    setLoading(false);
  }, []);

  // Restore session from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as LoggedInUser;
        setUser(parsed);
        setRoles([parsed.role]);
        setProfile({
          id: parsed.profileId,
          company_id: parsed.companyId,
          full_name: parsed.fullName,
          phone: null,
          avatar_url: null,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        loadPermissions(parsed.role).then(setPermissions).finally(() => setLoading(false));
        return;
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    setLoading(false);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { data, error } = await supabase.rpc('authenticate_user', {
        input_email: email,
        input_password: password,
      });

      if (error) {
        return { success: false, error: 'Login failed. Please try again.' };
      }

      if (!data || data.length === 0) {
        return { success: false, error: 'Invalid email or password' };
      }

      const authData = data[0] as {
        id: string; company_id: string; employee_id: string | null;
        email: string; full_name: string; role: string; is_active: boolean;
      };

      await completeLogin(authData);
      return { success: true };
    } catch {
      return { success: false, error: 'Login failed. Please try again.' };
    }
  }, [completeLogin]);

  const signOut = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
    setProfile(null);
    setRoles([]);
    setPermissions([]);
  }, []);

  const hasPermission = useCallback((code: string) => {
    if (roles.includes('Super Admin')) return true;
    return permissions.includes(code);
  }, [roles, permissions]);

  const hasRole = useCallback((role: string) => roles.includes(role), [roles]);

  return (
    <AuthContext.Provider value={{ user, profile, roles, permissions, loading, login, signOut, hasPermission, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export { ADMIN_PROFILE_ID, ADMIN_COMPANY_ID };
