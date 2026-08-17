import { supabase } from './supabase';
import { generateComplaintNumber, generateReceiptNumber } from './utils';
import type {
  Customer, Complaint, Employee, Payment, Expense, ExpenseCategory,
  AuditLog, ComplaintTimeline, ComplaintStatus, IssueCategoryHistory,
} from '@/types/database';

// --- Customers ---
export async function searchCustomers(companyId: string, query: string): Promise<Customer[]> {
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('company_id', companyId)
    .or(`phone.ilike.%${query}%,customer_name.ilike.%${query}%,building_name.ilike.%${query}%,area.ilike.%${query}%`)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return data as Customer[];
}

export async function upsertCustomer(data: {
  company_id: string;
  phone: string;
  customer_name: string | null;
  building_name: string | null;
  flat_number: string | null;
  address: string | null;
  area: string | null;
  landmark: string | null;
  whatsapp_number: string | null;
  alternate_number: string | null;
  map_location: string | null;
  notes: string | null;
}): Promise<Customer> {
  const { data: existing } = await supabase
    .from('customers')
    .select('*')
    .eq('company_id', data.company_id)
    .eq('phone', data.phone)
    .maybeSingle();

  if (existing) {
    const updates: Record<string, unknown> = {};
    if (data.customer_name && !existing.customer_name) updates.customer_name = data.customer_name;
    if (data.building_name && !existing.building_name) updates.building_name = data.building_name;
    if (data.flat_number && !existing.flat_number) updates.flat_number = data.flat_number;
    if (data.address && !existing.address) updates.address = data.address;
    if (data.area && !existing.area) updates.area = data.area;
    if (data.landmark && !existing.landmark) updates.landmark = data.landmark;
    if (data.whatsapp_number && !existing.whatsapp_number) updates.whatsapp_number = data.whatsapp_number;
    if (data.alternate_number && !existing.alternate_number) updates.alternate_number = data.alternate_number;
    if (data.map_location && !existing.map_location) updates.map_location = data.map_location;

    if (Object.keys(updates).length > 0) {
      const { data: updated, error } = await supabase
        .from('customers')
        .update(updates)
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) throw error;
      return updated as Customer;
    }
    return existing as Customer;
  }

  const { data: created, error } = await supabase
    .from('customers')
    .insert(data)
    .select('*')
    .single();
  if (error) throw error;
  return created as Customer;
}

// --- Complaints ---
export async function createComplaint(data: {
  company_id: string;
  complaint_number: string;
  customer_id: string;
  phone: string;
  issue_category: string;
  issue_description: string | null;
  assigned_to: string | null;
  assigned_to_name: string | null;
  preferred_date: string;
  preferred_time: string | null;
  priority: string;
  status: string;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
}): Promise<Complaint> {
  const { data: created, error } = await supabase
    .from('complaints')
    .insert(data)
    .select('*')
    .single();
  if (error) throw error;

  await supabase.from('complaint_timeline').insert({
    company_id: data.company_id,
    complaint_id: created.id,
    action: 'Created',
    description: `Complaint ${data.complaint_number} created`,
    performed_by: data.created_by,
    performed_by_name: data.created_by_name,
  });

  if (data.assigned_to) {
    await supabase.from('notifications').insert({
      company_id: data.company_id,
      user_id: data.assigned_to,
      type: 'Task Assigned',
      title: 'New Task Assigned',
      message: `Task ${data.complaint_number} has been assigned to you. Category: ${data.issue_category}`,
      entity_type: 'complaint',
      entity_id: created.id,
    });
  }

  return created as Complaint;
}

export async function getComplaints(companyId: string): Promise<(Complaint & { customer: Customer | null })[]> {
  const { data, error } = await supabase
    .from('complaints')
    .select('*, customer:customers(*)')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as (Complaint & { customer: Customer | null })[];
}

export async function getRecentComplaints(companyId: string, limit = 5): Promise<(Complaint & { customer: Customer | null })[]> {
  const { data, error } = await supabase
    .from('complaints')
    .select('*, customer:customers(*)')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as (Complaint & { customer: Customer | null })[];
}

export async function updateComplaintStatus(
  complaintId: string,
  status: ComplaintStatus,
  updates: Partial<Complaint>,
  performedBy: string | null,
  performedByName: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('complaints')
    .update({ ...updates, status, updated_at: new Date().toISOString() })
    .eq('id', complaintId);
  if (error) throw error;

  await supabase.from('complaint_timeline').insert({
    company_id: (await supabase.from('complaints').select('company_id').eq('id', complaintId).single()).data?.company_id,
    complaint_id: complaintId,
    action: 'Status Changed',
    description: `Status changed to ${status}`,
    new_value: status,
    performed_by: performedBy,
    performed_by_name: performedByName,
  });
}

export async function getComplaintTimeline(complaintId: string): Promise<ComplaintTimeline[]> {
  const { data, error } = await supabase
    .from('complaint_timeline')
    .select('*')
    .eq('complaint_id', complaintId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as ComplaintTimeline[];
}

export async function bulkAssignComplaints(
  companyId: string,
  complaintIds: string[],
  assigneeId: string,
  assigneeName: string,
  performedBy: string,
  performedByName: string,
): Promise<void> {
  const { error } = await supabase
    .from('complaints')
    .update({ assigned_to: assigneeId, assigned_to_name: assigneeName, status: 'Assigned' })
    .in('id', complaintIds);
  if (error) throw error;

  const timelineEntries = complaintIds.map((id) => ({
    company_id: companyId,
    complaint_id: id,
    action: 'Assigned',
    description: `Assigned to ${assigneeName}`,
    performed_by: performedBy,
    performed_by_name: performedByName,
  }));
  await supabase.from('complaint_timeline').insert(timelineEntries);

  const { data: comps } = await supabase
    .from('complaints')
    .select('id, complaint_number, issue_category')
    .in('id', complaintIds);

  if (comps && comps.length > 0) {
    const notificationEntries = comps.map((c) => ({
      company_id: companyId,
      user_id: assigneeId,
      type: 'Task Assigned',
      title: 'New Task Assigned (Bulk)',
      message: `Task ${c.complaint_number} has been assigned to you. Category: ${c.issue_category}`,
      entity_type: 'complaint',
      entity_id: c.id,
    }));
    await supabase.from('notifications').insert(notificationEntries);
  }
}

export async function bulkUpdateStatus(
  companyId: string,
  complaintIds: string[],
  status: ComplaintStatus,
  performedBy: string,
  performedByName: string,
): Promise<void> {
  const updates: Record<string, any> = {
    status,
    updated_at: new Date().toISOString()
  };

  const now = new Date().toISOString();
  if (status === 'Accepted') updates.accepted_at = now;
  if (status === 'Work Started') updates.started_at = now;
  if (status === 'Completed') updates.completed_at = now;
  if (status === 'Closed') updates.closed_at = now;
  if (status === 'Cancelled') updates.cancelled_at = now;

  if (['New', 'Assigned', 'Accepted', 'Work Started'].includes(status)) {
    updates.completed_at = null;
    updates.closed_at = null;
  }

  const { error } = await supabase
    .from('complaints')
    .update(updates)
    .in('id', complaintIds);
  if (error) throw error;

  const timelineEntries = complaintIds.map((id) => ({
    company_id: companyId,
    complaint_id: id,
    action: 'Status Changed',
    description: `Status changed to ${status}`,
    new_value: status,
    performed_by: performedBy,
    performed_by_name: performedByName,
  }));
  await supabase.from('complaint_timeline').insert(timelineEntries);
}

// --- Payments ---
export async function createPayment(data: {
  company_id: string;
  complaint_id: string | null;
  customer_id: string | null;
  receipt_number: string;
  amount: number;
  payment_method: string;
  payment_status: string;
  notes: string | null;
  collected_by: string | null;
  collected_by_name: string | null;
}): Promise<Payment> {
  const { data: created, error } = await supabase
    .from('payments')
    .insert(data)
    .select('*')
    .single();
  if (error) throw error;
  return created as Payment;
}

export async function getPaymentsForComplaint(complaintId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('complaint_id', complaintId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Payment[];
}

export async function getPendingPayments(companyId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('company_id', companyId)
    .neq('payment_status', 'Received')
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  return data as Payment[];
}

// --- Employees ---
export async function getEmployees(companyId: string): Promise<Employee[]> {
  const { data, error } = await supabase
    .from('employees')
    .select('*')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Employee[];
}

export async function createEmployee(data: {
  company_id: string;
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
}): Promise<Employee> {
  const { data: created, error } = await supabase
    .from('employees')
    .insert(data)
    .select('*')
    .single();
  if (error) throw error;
  return created as Employee;
}

export async function createEmployeeCredential(data: {
  company_id: string;
  employee_id: string;
  email: string;
  password: string;
  full_name: string;
  role: string;
}): Promise<void> {
  const { error } = await supabase.rpc('create_user_credential', {
    p_company_id: data.company_id,
    p_employee_id: data.employee_id,
    p_email: data.email,
    p_password: data.password,
    p_full_name: data.full_name,
    p_role: data.role,
  });
  if (error) throw error;
}

// --- Expenses ---
export async function getExpenses(companyId: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('company_id', companyId)
    .order('expense_date', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data as Expense[];
}

export async function createExpense(data: {
  company_id: string;
  category_id: string | null;
  category_name: string;
  amount: number;
  expense_date: string;
  expense_type: string;
  employee_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
}): Promise<Expense> {
  const { data: created, error } = await supabase
    .from('expenses')
    .insert(data)
    .select('*')
    .single();
  if (error) throw error;
  return created as Expense;
}

export async function getExpenseCategories(companyId: string): Promise<ExpenseCategory[]> {
  const { data, error } = await supabase
    .from('expense_categories')
    .select('*')
    .eq('company_id', companyId)
    .order('name');
  if (error) throw error;
  return data as ExpenseCategory[];
}

// --- Dashboard ---
export async function getDashboardStats(companyId: string, userId?: string | null) {
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const pmtToday = supabase.from('payments').select('amount').eq('company_id', companyId).eq('payment_status', 'Received').gte('created_at', today);
  const pmtYesterday = supabase.from('payments').select('amount').eq('company_id', companyId).eq('payment_status', 'Received').gte('created_at', yesterday).lt('created_at', today);
  const expToday = supabase.from('expenses').select('amount').eq('company_id', companyId).gte('expense_date', today);
  const expYesterday = supabase.from('expenses').select('amount').eq('company_id', companyId).gte('expense_date', yesterday).lt('expense_date', today);

  if (userId) {
    pmtToday.eq('collected_by', userId);
    pmtYesterday.eq('collected_by', userId);
    expToday.eq('created_by', userId);
    expYesterday.eq('created_by', userId);
  }

  const [todayJobs, tomorrowJobs, overdue, completedToday, paymentsToday, paymentsYesterday, expensesToday, expensesYesterday] = await Promise.all([
    supabase.from('complaints').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('preferred_date', today),
    supabase.from('complaints').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('preferred_date', tomorrow),
    supabase.from('complaints').select('*', { count: 'exact', head: true }).eq('company_id', companyId).lt('preferred_date', today).not('status', 'in', '("Completed","Closed","Cancelled")'),
    supabase.from('complaints').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'Completed').gte('completed_at', today),
    pmtToday,
    pmtYesterday,
    expToday,
    expYesterday,
  ]);

  const incomeToday = (paymentsToday.data || []).reduce((s: number, p: { amount: number }) => s + p.amount, 0);
  const incomeYesterday = (paymentsYesterday.data || []).reduce((s: number, p: { amount: number }) => s + p.amount, 0);
  const expTodayTotal = (expensesToday.data || []).reduce((s: number, e: { amount: number }) => s + e.amount, 0);
  const expYesterdayTotal = (expensesYesterday.data || []).reduce((s: number, e: { amount: number }) => s + e.amount, 0);

  return {
    todayJobs: todayJobs.count || 0,
    tomorrowJobs: tomorrowJobs.count || 0,
    overdue: overdue.count || 0,
    completedToday: completedToday.count || 0,
    incomeToday,
    incomeYesterday,
    expenseToday: expTodayTotal,
    expenseYesterday: expYesterdayTotal,
    netProfit: incomeToday - expTodayTotal,
    netProfitYesterday: incomeYesterday - expYesterdayTotal,
  };
}

export async function getEmployeeLeaderboard(companyId: string): Promise<{ name: string; amount: number; count: number }[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('amount, collected_by_name, collected_by')
    .eq('company_id', companyId)
    .eq('payment_status', 'Received')
    .gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString());
  if (error) return [];

  const byUser: Record<string, { name: string; amount: number; count: number }> = {};
  for (const p of (data || []) as { amount: number; collected_by_name: string | null; collected_by: string | null }[]) {
    const key = p.collected_by_name || 'Unknown';
    if (!byUser[key]) byUser[key] = { name: key, amount: 0, count: 0 };
    byUser[key].amount += p.amount;
    byUser[key].count += 1;
  }
  return Object.values(byUser).sort((a, b) => b.amount - a.amount).slice(0, 10);
}

export async function getPaymentsByMethod(companyId: string, userId?: string | null): Promise<Record<string, number>> {
  let q = supabase.from('payments').select('amount, payment_method').eq('company_id', companyId).eq('payment_status', 'Received');
  if (userId) q = q.eq('collected_by', userId);
  const { data, error } = await q;
  if (error) return {};
  const byMethod: Record<string, number> = {};
  for (const p of (data || []) as { amount: number; payment_method: string }[]) {
    byMethod[p.payment_method] = (byMethod[p.payment_method] || 0) + p.amount;
  }
  return byMethod;
}

// --- Audit Logs ---
export async function getAuditLogs(companyId: string, limit = 50): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data as AuditLog[];
}

export async function logAction(data: {
  company_id: string;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  new_value: Record<string, unknown> | null;
}): Promise<void> {
  await supabase.from('audit_logs').insert(data);
}

// --- Issue Category History ---
export async function getIssueCategoryHistory(companyId: string): Promise<IssueCategoryHistory[]> {
  const { data, error } = await supabase
    .from('issue_category_history')
    .select('*')
    .eq('company_id', companyId)
    .order('usage_count', { ascending: false })
    .limit(50);
  if (error) return [];
  return data as IssueCategoryHistory[];
}

export async function trackIssueCategory(companyId: string, categoryText: string): Promise<void> {
  const { data: existing } = await supabase
    .from('issue_category_history')
    .select('*')
    .eq('company_id', companyId)
    .ilike('category_text', categoryText)
    .maybeSingle();

  if (existing) {
    await supabase
      .from('issue_category_history')
      .update({ usage_count: (existing as IssueCategoryHistory).usage_count + 1, updated_at: new Date().toISOString() })
      .eq('id', (existing as IssueCategoryHistory).id);
  } else {
    await supabase
      .from('issue_category_history')
      .insert({ company_id: companyId, category_text: categoryText });
  }
}

export { generateComplaintNumber, generateReceiptNumber };
