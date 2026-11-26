export type StatusTone = 'approved' | 'pending' | 'critical' | 'info' | 'neutral';

export type UserRole = 'Plant Head' | 'QA Manager' | 'QC Analyst' | 'Production Operator' | 'System Admin';

export type Kpi = {
  id: string;
  label: string;
  value: string;
  unit?: string;
  detail: string;
  trend: string;
  tone: StatusTone;
  auditNote?: string;
};

export type ChartDataPoint = {
  label: string;
  value: number;
  secondaryValue?: number;
  benchmark?: number;
};

export type RecentBatch = {
  batchNo: string;
  product: string;
  stage: string;
  status: 'In process' | 'Released' | 'QC hold' | 'QA review' | 'Rejected';
  date: string;
  owner: string;
  role: string;
  updatedAt: string;
};

export type PendingApproval = {
  id: string;
  item: string;
  type: string;
  role: string;
  requestedBy: string;
  requestedAt: string;
  due: string;
  tone: StatusTone;
};

export type MaintenanceItem = {
  id: string;
  equipment: string;
  activity: string;
  owner: string;
  due: string;
  status: 'Scheduled' | 'Due soon' | 'Overdue';
};

export type AlertItem = {
  id: string;
  category: string;
  title: string;
  description: string;
  owner: string;
  timestamp: string;
  tone: StatusTone;
};

export type PlantOption = {
  id: string;
  name: string;
  code: string;
  licenseNumber: string;
};

export const plants: PlantOption[] = [
  { id: 'plant-1', name: 'Baddi Plant - Unit 1', code: 'BDI-01', licenseNumber: 'MFG/GMP/2024/091' },
  { id: 'plant-2', name: 'Goa Sterile Block', code: 'GOA-03', licenseNumber: 'MFG/GMP/2023/118' },
  { id: 'plant-3', name: 'Hyderabad OSD', code: 'HYD-02', licenseNumber: 'MFG/GMP/2024/205' }
];

export const currentUser = {
  name: 'Vaibhav Sharma',
  role: 'Plant Head' as UserRole,
  site: plants[0].name,
  employeeId: 'EMP-9021',
  shift: 'Shift A (06:00 - 14:30)',
  gmpComplianceStatus: 'Demo workspace · validation required'
};

export type SopSection = {
  id?: number;
  label: string;
  steps: string[];
};

export type SopRecord = {
  id: number;
  name: string;
  objective: string;
  scope: string;
  accountability_role_id: number;
  accountabilityRoleName?: string;
  created_at?: string;
  sections?: SopSection[];
};

export const roleOptions = [
  { id: 1, name: 'Production Operator' },
  { id: 2, name: 'QA Manager' },
  { id: 3, name: 'QC Analyst' },
  { id: 4, name: 'Plant Head' },
  { id: 5, name: 'Maintenance Engineer' }
];

/**
 * Collapsible Navigation Menu Items (PRD Release 1)
 * Left navigation drawer items.
 */
export const menuItems = [
  { id: 'dashboard', label: 'Dashboard', path: '#dashboard', active: true },
  { id: 'batches', label: 'Batches', path: '#batches', badge: 'Live API' },
  { id: 'rm-requests', label: 'RM Requests', path: '#rm-requests', badge: 'Live API' },
  { id: 'formulations', label: 'Formulations', path: '#formulations', badge: 'Live API' },
  { id: 'sops', label: 'SOP Library', path: '#sops', badge: 'Live API' },
  { id: 'inventory', label: 'Inventory', path: '#inventory', badge: 'Live API' },
  { id: 'quality', label: 'Quality & CAPA', path: '#quality', badge: 'Live API' },
  { id: 'maintenance', label: 'Equipment & Maintenance', path: '#maintenance', badge: 'Live API' },
  { id: 'users', label: 'Users & Roles', path: '#users' },
  { id: 'audit', label: 'Audit Trail & Reports', path: '#audit' },
  { id: 'settings', label: 'Settings', path: '#settings' }
];

export const initialSops: SopRecord[] = [
  {
    id: 112,
    name: 'Cleanroom Entry & Gowning Procedure',
    objective: 'Ensure aseptic discipline and particulate control for sterile Grade B/C suites.',
    scope: 'Sterile Block Unit 1 - All Personnel & Contractors',
    accountability_role_id: 2,
    accountabilityRoleName: 'QA Manager',
    created_at: '2026-10-10T08:30:00Z',
    sections: [
      {
        label: 'Airlock 1 (Primary Gowning)',
        steps: [
          'Remove street footwear and step across crossover bench',
          'Sanitize hands with 70% sterile filtered IPA for 30 seconds',
          'Don sterile disposable cap ensuring all hair is covered'
        ]
      },
      {
        label: 'Airlock 2 (Secondary Gowning)',
        steps: [
          'Don sterile unpowdered nitrile gloves',
          'Inspect sterile one-piece jumpsuit before donning to prevent floor contact',
          'Put on sterile goggles and verify differential room pressure'
        ]
      }
    ]
  },
  {
    id: 113,
    name: 'Compression Machine Line Clearance & Tooling SOP',
    objective: 'Prevent product cross-contamination and ensure tablet weight uniformity.',
    scope: 'Oral Solid Dosage (OSD) Compression Suite CM-04',
    accountability_role_id: 1,
    accountabilityRoleName: 'Production Lead',
    created_at: '2026-10-12T11:15:00Z',
    sections: [
      {
        label: 'Pre-operational Clearance',
        steps: [
          'Verify prior batch materials, labels, and dust collectors are fully evacuated',
          'Obtain signed GMP Line Clearance tag from QA Officer'
        ]
      },
      {
        label: 'Punch & Die Setup',
        steps: [
          'Inspect upper and lower punches for pitting, burrs, or physical damage',
          'Calibrate depth of fill and pre-compression rollers to validated settings'
        ]
      }
    ]
  }
];


export const kpis: Kpi[] = [
  {
    id: 'kpi-1',
    label: 'Batches in progress',
    value: '18',
    detail: '6 critical path lines active',
    trend: '+3 vs yesterday',
    tone: 'info',
    auditNote: 'Electronic BMR logging live'
  },
  {
    id: 'kpi-2',
    label: 'Batches released today',
    value: '7',
    detail: 'QA signed and archived',
    trend: '100% eBR complete',
    tone: 'approved',
    auditNote: 'All 7 lots released by QA Head'
  },
  {
    id: 'kpi-3',
    label: 'Pending QC approvals',
    value: '12',
    detail: '4 awaiting HPLC assay review',
    trend: 'Oldest sample 3h 20m',
    tone: 'pending',
    auditNote: 'SLA threshold: 4h'
  },
  {
    id: 'kpi-4',
    label: 'Open deviations / CAPA',
    value: '5',
    detail: '2 major, 3 minor logged',
    trend: '-1 resolved today',
    tone: 'critical',
    auditNote: 'Deviation LAB-OOS-045 in progress'
  },
  {
    id: 'kpi-5',
    label: 'Equipment uptime %',
    value: '96.8%',
    detail: 'Target benchmark >= 95%',
    trend: '+1.4% this week',
    tone: 'approved',
    auditNote: 'OEE verified across 4 suites'
  },
  {
    id: 'kpi-6',
    label: 'Low-stock materials',
    value: '9',
    detail: '3 below safety reorder level',
    trend: 'Procurement notified',
    tone: 'pending',
    auditNote: 'Active PO pending approval'
  }
];

export const productionOutputWeekly: ChartDataPoint[] = [
  { label: 'Mon', value: 72 },
  { label: 'Tue', value: 84 },
  { label: 'Wed', value: 69 },
  { label: 'Thu', value: 91 },
  { label: 'Fri', value: 76 },
  { label: 'Sat', value: 58 },
  { label: 'Sun', value: 44 }
];

export const productionOutputMonthly: ChartDataPoint[] = [
  { label: 'May', value: 310 },
  { label: 'Jun', value: 345 },
  { label: 'Jul', value: 320 },
  { label: 'Aug', value: 360 },
  { label: 'Sep', value: 395 },
  { label: 'Oct', value: 412 }
];

export const batchYield: ChartDataPoint[] = [
  { label: 'Line A (Tablets)', value: 96, benchmark: 95 },
  { label: 'Line B (Capsules)', value: 93, benchmark: 95 },
  { label: 'Line C (Liquids)', value: 98, benchmark: 95 },
  { label: 'Line D (Packaging)', value: 91, benchmark: 95 }
];

export const qualityTrend: ChartDataPoint[] = [
  { label: 'W1', value: 94, secondaryValue: 6 },
  { label: 'W2', value: 96, secondaryValue: 4 },
  { label: 'W3', value: 92, secondaryValue: 8 },
  { label: 'W4', value: 97, secondaryValue: 3 }
];

export const equipmentUtilization: ChartDataPoint[] = [
  { label: 'Granulation Suite', value: 82, benchmark: 80 },
  { label: 'Compression Suite', value: 88, benchmark: 80 },
  { label: 'Coating Pan CP-01', value: 74, benchmark: 80 },
  { label: 'Packaging Line 1', value: 79, benchmark: 80 }
];

export const recentBatches: RecentBatch[] = [
  {
    batchNo: 'BCH-2409-018',
    product: 'Maxbone Tablets 500mg',
    stage: 'Compression',
    status: 'In process',
    date: '14 Oct 2026',
    owner: 'Ramesh Kumar',
    role: 'Senior Operator',
    updatedAt: '10:15 AM'
  },
  {
    batchNo: 'BCH-2409-017',
    product: 'Cal-D3 Oral Suspension',
    stage: 'QC Assay Analysis',
    status: 'QC hold',
    date: '14 Oct 2026',
    owner: 'Ankit Raj',
    role: 'QC Analyst',
    updatedAt: '09:40 AM'
  },
  {
    batchNo: 'BCH-2409-016',
    product: 'Zincovit Forte Capsules',
    stage: 'QA Disposition',
    status: 'QA review',
    date: '13 Oct 2026',
    owner: 'Neha Sharma',
    role: 'QA Manager',
    updatedAt: '05:25 PM'
  },
  {
    batchNo: 'BCH-2409-015',
    product: 'ORS Electrolyte Sachet',
    stage: 'Finished Goods',
    status: 'Released',
    date: '13 Oct 2026',
    owner: 'Vaibhav Sharma',
    role: 'Plant Head',
    updatedAt: '03:05 PM'
  },
  {
    batchNo: 'BCH-2409-014',
    product: 'Paracetamol 650mg Blister',
    stage: 'Packaging Inspection',
    status: 'In process',
    date: '13 Oct 2026',
    owner: 'Suresh Verma',
    role: 'Packaging Lead',
    updatedAt: '01:15 PM'
  }
];

export const pendingApprovals: PendingApproval[] = [
  {
    id: 'app-01',
    item: 'BMR Closure Sign-off for BCH-2409-016',
    type: 'Batch Record (eBR)',
    role: 'QA Manager',
    requestedBy: 'Mohan Kumar (Production Lead)',
    requestedAt: '14 Oct 2026, 09:10 AM',
    due: 'Today, 14:00',
    tone: 'pending'
  },
  {
    id: 'app-02',
    item: 'OOS Investigation Report: LAB-OOS-045',
    type: 'Deviation / CAPA',
    role: 'QC Head',
    requestedBy: 'Ankit Raj (QC Analyst)',
    requestedAt: '14 Oct 2026, 08:35 AM',
    due: 'Today, 12:00',
    tone: 'critical'
  },
  {
    id: 'app-03',
    item: 'Line Clearance for Blister Packaging Line 2',
    type: 'GMP Line Clearance',
    role: 'QA Officer',
    requestedBy: 'Suresh Verma (Packaging Lead)',
    requestedAt: '13 Oct 2026, 04:20 PM',
    due: 'Tomorrow, 08:00',
    tone: 'info'
  },
  {
    id: 'app-04',
    item: 'Raw Material Release (Lot MP-204-RM)',
    type: 'Inward RM Testing',
    role: 'QC Analyst',
    requestedBy: 'Jayant Pandey (Warehouse Lead)',
    requestedAt: '14 Oct 2026, 07:45 AM',
    due: 'Today, 16:00',
    tone: 'pending'
  }
];

export const maintenanceSchedule: MaintenanceItem[] = [
  {
    id: 'maint-01',
    equipment: 'Compression Machine CM-04',
    activity: 'Preventive Maintenance & Punch Tooling Check',
    owner: 'Deepak Patel (Maintenance Lead)',
    due: '15 Oct 2026',
    status: 'Due soon'
  },
  {
    id: 'maint-02',
    equipment: 'HPLC System HPLC-02 (Waters)',
    activity: '6-Month Detector Calibration & OQ',
    owner: 'Instrumentation Lab (Ankit Raj)',
    due: '14 Oct 2026',
    status: 'Overdue'
  },
  {
    id: 'maint-03',
    equipment: 'Fluid Bed Dryer FBD-01',
    activity: 'HEPA Filter Integrity Test (DOP)',
    owner: 'Engineering HVAC Team',
    due: '18 Oct 2026',
    status: 'Scheduled'
  },
  {
    id: 'maint-04',
    equipment: 'Auto-Coater AC-02',
    activity: 'Spray Nozzle Flow Calibration',
    owner: 'Engineering Services',
    due: '20 Oct 2026',
    status: 'Scheduled'
  }
];

export const alerts: AlertItem[] = [
  {
    id: 'alert-01',
    category: 'Material Expiry',
    title: 'Methyl Paraben Sodium expiring in 21 days',
    description: 'Lot MP-204 (150 kg in Store 2) quarantined for QA review before production staging.',
    owner: 'Warehouse: Jayant Pandey',
    timestamp: '14 Oct 2026, 10:22 AM',
    tone: 'pending'
  },
  {
    id: 'alert-02',
    category: 'Calibration Due',
    title: 'HPLC-02 calibration certificate expires today',
    description: 'Calibration window closes at 18:00. Active sample runs redirected to backup unit HPLC-03.',
    owner: 'QC Instrumentation: Ankit Raj',
    timestamp: '14 Oct 2026, 09:55 AM',
    tone: 'critical'
  },
  {
    id: 'alert-03',
    category: 'Out-of-Spec (OOS)',
    title: 'Out-of-spec dissolution test on BCH-2409-017',
    description: 'Assay result (91.2%) dropped below Pharmacopoeial specification (95.0 - 105.0%). Phase 1 lab investigation initiated.',
    owner: 'QC Head: Rohit Raj',
    timestamp: '14 Oct 2026, 08:42 AM',
    tone: 'critical'
  }
];
