export type Company = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  gst_number: string | null;
  logo_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type Profile = {
  id: string;
  company_id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type Customer = {
  id: string;
  company_id: string;
  phone: string;
  customer_name: string | null;
  building_name: string | null;
  flat_number: string | null;
  address: string | null;
  area: string | null;
  landmark: string | null;
  whatsapp_number: string | null;
  notes: string | null;
  preferred_technician_id: string | null;
  created_at: string;
  updated_at: string;
  alternate_number: string | null;
  map_location: string | null;
};

export type ComplaintStatus =
  | 'New' | 'Assigned' | 'Accepted' | 'Work Started' | 'Completed' | 'Closed' | 'Cancelled';

export type Priority = 'Low' | 'Medium' | 'High' | 'Emergency';

export type Complaint = {
  id: string;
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
  priority: Priority;
  status: ComplaintStatus;
  notes: string | null;
  work_done: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  accepted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  closed_at: string | null;
  cancelled_at: string | null;
  before_photos: string[] | null;
  after_photos: string[] | null;
  labour_amount: number | null;
  material_amount: number | null;
};

export type Employee = {
  id: string;
  company_id: string;
  employee_id: string | null;
  full_name: string;
  mobile_number: string | null;
  email: string | null;
  address: string | null;
  emergency_contact: string | null;
  role: string | null;
  status: string | null;
  joining_date: string | null;
  profile_photo_url: string | null;
  skills: string[] | null;
  notes: string | null;
  user_id: string | null;
  salary: number | null;
  created_at: string;
  updated_at: string;
};

export type Payment = {
  id: string;
  company_id: string;
  complaint_id: string | null;
  customer_id: string | null;
  receipt_number: string | null;
  amount: number;
  payment_method: string;
  payment_status: string;
  cheque_number: string | null;
  cheque_date: string | null;
  bank_name: string | null;
  transaction_id: string | null;
  is_advance: boolean;
  parent_payment_id: string | null;
  notes: string | null;
  collected_by: string | null;
  collected_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type ExpenseCategory = {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  created_at: string;
};

export type Expense = {
  id: string;
  company_id: string;
  category_id: string | null;
  category_name: string | null;
  amount: number;
  expense_date: string;
  employee_id: string | null;
  employee_name: string | null;
  notes: string | null;
  bill_url: string | null;
  approval_status: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  expense_type: string | null;
};

export type AuditLog = {
  id: string;
  company_id: string;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

export type ComplaintTimeline = {
  id: string;
  company_id: string;
  complaint_id: string;
  action: string;
  description: string | null;
  old_value: string | null;
  new_value: string | null;
  performed_by: string | null;
  performed_by_name: string | null;
  created_at: string;
};

export type Role = {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
};

export type Permission = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  module: string;
  created_at: string;
};

export type Notification = {
  id: string;
  company_id: string;
  user_id: string | null;
  type: string;
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  is_archived: boolean;
  created_at: string;
};

export type UserCredential = {
  id: string;
  company_id: string;
  employee_id: string | null;
  email: string;
  password_hash: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type IssueCategoryHistory = {
  id: string;
  company_id: string;
  category_text: string;
  usage_count: number;
  created_at: string;
  updated_at: string;
};
