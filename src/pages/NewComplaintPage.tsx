import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { supabase } from '@/lib/supabase';
import { searchCustomers, upsertCustomer, createComplaint, generateComplaintNumber, getIssueCategoryHistory, trackIssueCategory } from '@/lib/services';
import type { Customer, Employee, IssueCategoryHistory } from '@/types/database';
import { ArrowLeft, Search, Phone, User, MapPin, ChevronRight, CheckCircle2, Tag, X } from 'lucide-react';

export function NewComplaintPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [searchResults, setSearchResults] = useState<Customer[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [buildingName, setBuildingName] = useState('');
  const [flatNumber, setFlatNumber] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [alternateNumber, setAlternateNumber] = useState('');
  const [mapLocation, setMapLocation] = useState('');

  const [issueCategory, setIssueCategory] = useState('');
  const [issueCategorySuggestions, setIssueCategorySuggestions] = useState<IssueCategoryHistory[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [issueDescription, setIssueDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [assignedToName, setAssignedToName] = useState('');
  const [preferredDate, setPreferredDate] = useState(new Date().toISOString().split('T')[0]);
  const [preferredTime, setPreferredTime] = useState('');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High' | 'Emergency'>('Medium');
  const [notes, setNotes] = useState('');

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [saving, setSaving] = useState(false);

  const companyId = user?.companyId || profile?.company_id;
  const userId = user?.profileId || profile?.id;
  const userFullName = user?.fullName || profile?.full_name;

  useEffect(() => {
    if (companyId) {
      supabase.from('employees').select('*').eq('company_id', companyId).eq('status', 'Active').then(({ data }) => {
        setEmployees((data || []) as Employee[]);
      });
      getIssueCategoryHistory(companyId).then(setIssueCategorySuggestions);
    }
  }, [companyId]);

  const handlePhoneSearch = async () => {
    if (!companyId || phone.length < 4) return;
    setSearching(true);
    try {
      const results = await searchCustomers(companyId, phone);
      setSearchResults(results);
    } catch {
      // silent
    } finally {
      setSearching(false);
    }
  };

  const selectCustomer = (c: Customer) => {
    setSelectedCustomer(c);
    setCustomerName(c.customer_name || '');
    setBuildingName(c.building_name || '');
    setFlatNumber(c.flat_number || '');
    setAddress(c.address || '');
    setArea(c.area || '');
    setLandmark(c.landmark || '');
    setWhatsappNumber(c.whatsapp_number || c.phone);
    setAlternateNumber(c.alternate_number || '');
    setMapLocation(c.map_location || '');
    setStep(2);
  };

  const filteredSuggestions = issueCategorySuggestions.filter((s) =>
    s.category_text.toLowerCase().includes(issueCategory.toLowerCase()) &&
    s.category_text.toLowerCase() !== issueCategory.toLowerCase()
  );

  const handleSubmit = async () => {
    if (!companyId || !userId) return;
    if (!issueCategory) { toast.error('Please enter an issue category'); return; }
    if (!preferredDate) { toast.error('Preferred date is required'); return; }

    setSaving(true);
    try {
      const customer = await upsertCustomer({
        company_id: companyId,
        phone,
        customer_name: customerName || null,
        building_name: buildingName || null,
        flat_number: flatNumber || null,
        address: address || null,
        area: area || null,
        landmark: landmark || null,
        whatsapp_number: whatsappNumber || phone,
        alternate_number: alternateNumber || null,
        map_location: mapLocation || null,
        notes: null,
      });

      await trackIssueCategory(companyId, issueCategory);

      const assignedEmp = employees.find((e) => e.id === assignedTo);
      const complaint = await createComplaint({
        company_id: companyId,
        complaint_number: generateComplaintNumber(),
        customer_id: customer.id,
        phone,
        issue_category: issueCategory,
        issue_description: issueDescription || null,
        assigned_to: assignedTo || null,
        assigned_to_name: assignedEmp?.full_name || null,
        preferred_date: preferredDate,
        preferred_time: preferredTime || null,
        priority,
        status: assignedTo ? 'Assigned' : 'New',
        notes: notes || null,
        created_by: userId,
        created_by_name: userFullName || null,
      });

      toast.success('Complaint ' + complaint.complaint_number + ' created');
      
      if (assignedEmp && assignedEmp.mobile_number) {
        const message = `Hi ${assignedEmp.full_name},\n\nYou have been assigned a new task:\nTask ID: ${complaint.complaint_number}\nCategory: ${complaint.issue_category}\nDate: ${preferredDate}\n\nPlease check the app.`;
        const url = `https://wa.me/${assignedEmp.mobile_number.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
        window.open(url, '_blank');
      }

      navigate('/complaints/' + complaint.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create complaint');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 space-y-4">
      <button onClick={() => navigate('/complaints')} className="flex items-center gap-1 text-sm text-gray-500">
        <ArrowLeft className="w-4 h-4" /> Back to Complaints
      </button>

      <h1 className="text-xl font-bold text-gray-900">New Complaint</h1>

      <div className="flex items-center gap-2">
        {[1, 2, 3].map((s) => (
          <div key={s} className={'flex-1 h-1.5 rounded-full transition-colors ' + (step >= s ? 'bg-blue-600' : 'bg-gray-200')} />
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <Card>
            <CardBody className="p-4 space-y-3">
              <label className="text-sm font-medium text-gray-700">Customer Phone Number</label>
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Phone className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
                  <input
                    type="tel"
                    placeholder="Enter phone number"
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value); setSearchResults([]); setSelectedCustomer(null); }}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <Button onClick={handlePhoneSearch} disabled={phone.length < 4 || searching}>
                  <Search className="w-4 h-4" /> Search
                </Button>
              </div>
            </CardBody>
          </Card>

          {searchResults.length > 0 && (
            <Card>
              <div className="px-4 pt-3 pb-2"><p className="text-xs text-gray-500">Existing customers found</p></div>
              <div className="divide-y divide-gray-50">
                {searchResults.map((c) => (
                  <button key={c.id} onClick={() => selectCustomer(c)} className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 text-left">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 text-sm font-bold">
                      {(c.customer_name || c.phone).charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{c.customer_name || 'Unknown'}</p>
                      <p className="text-xs text-gray-500">{c.phone}{c.area ? ' — ' + c.area : ''}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </button>
                ))}
              </div>
            </Card>
          )}

          {searchResults.length === 0 && phone.length >= 4 && !searching && (
            <Card className="bg-blue-50 border-blue-100">
              <CardBody className="p-4 text-center">
                <p className="text-sm text-blue-700">No existing customer found. Fill in details to create a new customer.</p>
              </CardBody>
            </Card>
          )}

          {phone.length >= 4 && (
            <Button className="w-full" onClick={() => setStep(2)}>
              {selectedCustomer ? 'Continue' : 'New Customer'}
              <ChevronRight className="w-4 h-4" />
            </Button>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <Card>
            <CardBody className="p-4 space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <User className="w-4 h-4 text-gray-400" />
                <span className="text-sm font-semibold text-gray-900">Customer Details</span>
              </div>
              <Input label="Phone" value={phone} disabled />
              <Input label="Customer Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer name" />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Building Name" value={buildingName} onChange={(e) => setBuildingName(e.target.value)} placeholder="Building" />
                <Input label="Flat Number" value={flatNumber} onChange={(e) => setFlatNumber(e.target.value)} placeholder="Flat" />
              </div>
              <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Full address" />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Area" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area" />
                <Input label="Landmark" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Landmark" />
              </div>
              <Input label="WhatsApp Number" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="Same as phone if empty" />
              <Input label="Alternate Number" value={alternateNumber} onChange={(e) => setAlternateNumber(e.target.value)} placeholder="Alternate contact" />
              <Input label="Google Maps Location" value={mapLocation} onChange={(e) => setMapLocation(e.target.value)} placeholder="Paste maps link" />
            </CardBody>
          </Card>

          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setStep(1)}>Back</Button>
            <Button className="flex-1" onClick={() => setStep(3)}>Next <ChevronRight className="w-4 h-4" /></Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <Card>
            <CardBody className="p-4 space-y-3">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-4 h-4 text-gray-400" />
                <span className="text-sm font-semibold text-gray-900">Complaint Details</span>
              </div>

              {/* Issue Category Autocomplete */}
              <div className="relative">
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Issue Category <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Tag className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    value={issueCategory}
                    onChange={(e) => { setIssueCategory(e.target.value); setShowSuggestions(true); }}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                    placeholder="Type issue (e.g. AC Repair, Fan Installation)"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {issueCategory && (
                    <button onClick={() => setIssueCategory('')} className="absolute right-3 top-3 text-gray-400 hover:text-gray-600">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {showSuggestions && filteredSuggestions.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                    {filteredSuggestions.slice(0, 8).map((s) => (
                      <button
                        key={s.id}
                        onClick={() => { setIssueCategory(s.category_text); setShowSuggestions(false); }}
                        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-blue-50 text-left transition-colors"
                      >
                        <span className="text-sm text-gray-700">{s.category_text}</span>
                        <span className="text-xs text-gray-400">used {s.usage_count}x</span>
                      </button>
                    ))}
                  </div>
                )}
                {showSuggestions && issueCategory.length > 0 && filteredSuggestions.length === 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-blue-50 border border-blue-100 rounded-xl px-4 py-2.5">
                    <p className="text-xs text-blue-600">Press enter to add "{issueCategory}" as a new category</p>
                  </div>
                )}
              </div>

              <Textarea label="Issue Description" value={issueDescription} onChange={(e) => setIssueDescription(e.target.value)} placeholder="Describe the issue" rows={3} />
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Assign To</label>
                <select
                  value={assignedTo}
                  onChange={(e) => { setAssignedTo(e.target.value); setAssignedToName(employees.find((emp) => emp.id === e.target.value)?.full_name || ''); }}
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Unassigned</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="Preferred Date" type="date" required value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} />
                <Input label="Preferred Time" type="time" value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1.5 block">Priority</label>
                <div className="grid grid-cols-4 gap-2">
                  {(['Low', 'Medium', 'High', 'Emergency'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPriority(p)}
                      className={'h-10 rounded-xl text-xs font-medium border transition-all ' + (
                        priority === p ?
                          p === 'Low' ? 'bg-gray-600 text-white border-gray-600' :
                          p === 'Medium' ? 'bg-yellow-500 text-white border-yellow-500' :
                          p === 'High' ? 'bg-orange-500 text-white border-orange-500' :
                          'bg-red-500 text-white border-red-500'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Additional notes" rows={2} />
            </CardBody>
          </Card>

          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setStep(2)}>Back</Button>
            <Button className="flex-1" onClick={handleSubmit} disabled={saving}>
              {saving ? 'Creating...' : 'Create Complaint'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
