import type { ComplaintStatus, Priority } from '@/types/database';

export const COMPLAINT_STATUSES: ComplaintStatus[] = [
  'New', 'Assigned', 'Accepted', 'Work Started', 'Completed', 'Closed', 'Cancelled',
];

export const STATUS_COLORS: Record<ComplaintStatus, string> = {
  'New': 'bg-blue-100 text-blue-700 border-blue-200',
  'Assigned': 'bg-purple-100 text-purple-700 border-purple-200',
  'Accepted': 'bg-cyan-100 text-cyan-700 border-cyan-200',
  'Work Started': 'bg-amber-100 text-amber-700 border-amber-200',
  'Completed': 'bg-green-100 text-green-700 border-green-200',
  'Closed': 'bg-gray-100 text-gray-700 border-gray-200',
  'Cancelled': 'bg-red-100 text-red-700 border-red-200',
};

export const PRIORITY_COLORS: Record<Priority, string> = {
  'Low': 'bg-gray-100 text-gray-600 border-gray-200',
  'Medium': 'bg-yellow-100 text-yellow-700 border-yellow-200',
  'High': 'bg-orange-100 text-orange-700 border-orange-200',
  'Emergency': 'bg-red-100 text-red-700 border-red-200',
};

export const ISSUE_CATEGORIES = [
  'AC Repair', 'AC Installation', 'AC Service', 'Refrigerator Repair',
  'Washing Machine Repair', 'Microwave Repair', 'TV Repair',
  'Water Purifier Service', 'General Service', 'AMC Visit',
  'Installation', 'Dismantling', 'Other',
];

export const EXPENSE_CATEGORIES = [
  'Material Purchase', 'Fuel', 'Salary', 'Transport',
  'Equipment', 'Office Supplies', 'Miscellaneous',
];

export const EXPENSE_TYPES = [
  'Material Purchase', 'Fuel', 'Salary', 'Transport',
  'Equipment', 'Office Supplies', 'Miscellaneous',
];

export const EMPLOYEE_ROLES = [
  'Super Admin', 'Admin', 'Manager', 'Technician', 'Accountant',
];

export const EMPLOYEE_STATUSES = ['Active', 'On Leave', 'Suspended', 'Resigned'];

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque'];
export const PAYMENT_STATUSES = ['Received', 'Pending', 'Bounced'];

export const STATUS_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  'New': ['Assigned', 'Accepted', 'Work Started', 'Completed', 'Cancelled'],
  'Assigned': ['Accepted', 'Work Started', 'Completed', 'Cancelled'],
  'Accepted': ['Work Started', 'Completed', 'Cancelled'],
  'Work Started': ['Completed', 'Cancelled'],
  'Completed': ['Closed', 'Work Started', 'Assigned'],
  'Closed': ['Completed', 'Work Started', 'Assigned'],
  'Cancelled': ['New', 'Assigned'],
};

export function canTransitionTo(from: ComplaintStatus, to: ComplaintStatus): boolean {
  return STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}
