/**
 * All marketing copy for the website. Source: the client's
 * "AUTOMOTIVE_DEALER_VANTAGE" overview deck and the DMS PRD.
 * Only describe features that exist in the DMS; integrations that are not
 * live (SMS OTP, OCR, TVS API) must not be listed here.
 */

import type { IconName } from "@/components/site/Icon";

export const navLinks = [
  { href: "#top", label: "Home" },
  { href: "#screens", label: "Screens" },
  { href: "#modules", label: "Modules" },
  { href: "#workflow", label: "Workflow" },
  { href: "#access", label: "Roles & access" },
  { href: "#contact", label: "Contact" },
] as const;

export const heroPoints = [
  "Multi-dealer & multi-branch",
  "Role-based secure access",
  "Excel export on every module",
] as const;

/** The six cards under the hero. */
export const heroAreas: { icon: IconName; title: string; parts: string[] }[] = [
  { icon: "clipboard", title: "Claims Management", parts: ["Warranty", "FSC", "Accident"] },
  { icon: "wrench", title: "Service & Job Card", parts: ["Workshop TAT", "Allocation"] },
  { icon: "rupee", title: "Billing & Finance", parts: ["Vehicle billing", "Credit bills"] },
  { icon: "car", title: "Vehicle Management", parts: ["Vehicle Master", "PDI", "RTO"] },
  { icon: "chart", title: "Reports & Analytics", parts: ["Dealer", "Branch", "MIS"] },
  { icon: "shield", title: "Secure & Role-Based", parts: ["Super Admin", "Dealer", "Branch"] },
];

export type Area = {
  id: string;
  title: string;
  summary: string;
  icon: IconName;
};

export const areas: Area[] = [
  {
    id: "dashboard",
    title: "Dashboard",
    summary: "Branch-aware KPIs, financial summaries, claim status and recent activity.",
    icon: "dashboard",
  },
  {
    id: "vehicles",
    title: "Vehicle & Sales",
    summary: "PDI / stock, vehicle master, retail sold / RTO, other dealer transfers and insurance.",
    icon: "car",
  },
  {
    id: "service",
    title: "Service & TAT",
    summary: "Service due schedules, appointments, follow-ups, CRE visibility and turnaround monitoring.",
    icon: "wrench",
  },
  {
    id: "claims",
    title: "Claims",
    summary: "Warranty, FSC, Other and Accident claim records, logistics, credit and pending values.",
    icon: "shield",
  },
  {
    id: "finance",
    title: "Finance",
    summary: "Credit bill register, Cash / UPI receipts, outstanding due and ageing.",
    icon: "rupee",
  },
  {
    id: "reports",
    title: "Reports & Support",
    summary: "Module-wise reports, Excel exports and support ticket tracking.",
    icon: "chart",
  },
];

export type Module = {
  icon: IconName;
  title: string;
  lead: string;
  functions: string[];
  value: string;
};

export const modulesByArea: Record<string, Module[]> = {
  dashboard: [
    {
      icon: "dashboard",
      title: "Dashboard",
      lead: "A single view of dealership performance, with branch and date filters.",
      functions: [
        "Job Cards, Warranty, FSC, Other and Accident claim counts",
        "TAT vehicles within limit vs breached",
        "Claim financial summary: claim, credit, rejection and pending value",
        "Amount summary for the selected branch and period",
      ],
      value: "Summarises operational workload and financial position at a glance.",
    },
    {
      icon: "chart",
      title: "Dashboard Analytics",
      lead: "See status distribution and monthly trends across key claim workflows.",
      functions: [
        "Claim status mix: credited, partially credited, pending, rejected and hold",
        "Accident claim stages from intimation and survey to closure",
        "Monthly Warranty, FSC and Other Claim value trends",
      ],
      value: "Helps managers spot where claims and turnaround work are concentrated.",
    },
    {
      icon: "clock",
      title: "Service Snapshot & Recent Activity",
      lead: "Daily service visibility and the latest updates across modules.",
      functions: [
        "Due service stages, appointments, missed appointments and calls",
        "Latest saved or updated records by module, with branch context",
        "Quickly see what changed and which area needs attention",
      ],
      value: "Brings service indicators and module updates into management view.",
    },
  ],
  vehicles: [
    {
      icon: "clipboard",
      title: "PDI & Stock",
      lead: "Capture incoming vehicles and keep clear visibility of unsold stock.",
      functions: [
        "Add vehicles manually or with Bulk PDI Upload",
        "Bulk RTO Upload for registration updates in batches",
        "Counts for total records, PDI / stock, retail sold and other dealer sales",
        "Search by chassis, invoice, stock location and status",
      ],
      value: "Improves stock visibility and reduces manual record searching.",
    },
    {
      icon: "car",
      title: "Vehicle Master",
      lead: "One central register across stock, retail sale / RTO and other dealer sales.",
      functions: [
        "Frame / Chassis No., Engine No. and Battery Serial No. together",
        "TVSM Invoice No. and Billing Date",
        "Model / part description, purchase type and purchase dealer",
        "Excel export for offline review",
      ],
      value: "Creates one searchable reference for vehicle-level information.",
    },
    {
      icon: "users",
      title: "Sold Vehicles",
      lead: "Retail-sold vehicles with customer, registration and insurance details.",
      functions: [
        "Dedicated register for retail-sold / registered vehicles",
        "Customer and registration details linked to the vehicle",
        "Insurance context on the same record",
        "Search by chassis or invoice and export to Excel",
      ],
      value: "Makes sold-vehicle follow-up and record retrieval easier.",
    },
    {
      icon: "swap",
      title: "Other Dealer Sales",
      lead: "Track vehicles transferred from the current dealer to another dealer.",
      functions: [
        "Dealer transfer register with chassis, engine, battery and invoice references",
        "Purchase type and purchase dealer information",
        "Deleting a transfer resets the vehicle back to STOCK",
      ],
      value: "Keeps inter-dealer vehicle movement traceable and reversible.",
    },
    {
      icon: "shield",
      title: "Vehicle Insurance",
      lead: "Track insurance validity and maintain renewal and policy details.",
      functions: [
        "Valid, expiring within 30 days and expired policy counts",
        "Identify vehicles with incomplete policy information",
        "Save a renewal to update the existing vehicle record",
      ],
      value: "Helps teams act on upcoming renewals and incomplete policy data.",
    },
  ],
  service: [
    {
      icon: "calendar",
      title: "Service Tracker",
      lead: "Service schedules, appointments, follow-ups and customer communication.",
      functions: [
        "Free services planned from the sale date: 1st at 35–40 days, 2nd at 100–105, 3rd at 165–170",
        "Paid services follow a 65-day cycle",
        "Due services, today's appointments, missed appointments, follow-ups and calls",
        "Filters by branch, service no., type, status, CRE and sale date",
        "Excel template, bulk import and WhatsApp reminder links",
      ],
      value: "Supports customer retention and consistent service follow-up.",
    },
    {
      icon: "clock",
      title: "TAT Management",
      lead: "Monitor turnaround time from vehicle-in to resolution and delivery.",
      functions: [
        "Vehicle in and TAT start date and time",
        "Elapsed TAT compared against the configured limit",
        "Pending, Parts On The Way, Breached, Resolved and Closed counts",
        "Filter by date, status, customer type, vehicle, job card or customer",
      ],
      value: "Highlights delayed vehicles and supports workshop escalation.",
    },
    {
      icon: "wrench",
      title: "Motor & Chassis Replacement",
      lead: "Replacement cases from complaint to vehicle delivery.",
      functions: [
        "Separate Motor and Chassis cases by customer and vehicle",
        "Record parts received, replaced and delivered",
        "Pending, replacement completed and vehicle delivered status",
        "Pending-days ageing to flag cases needing follow-up",
      ],
      value: "Gives a clear replacement-case lifecycle and ageing view.",
    },
  ],
  claims: [
    {
      icon: "shield",
      title: "Warranty Claims",
      lead: "Warranty claims with logistics milestones and credit status.",
      functions: [
        "Claim / Invoice No., Invoice Date and SAP RSO No.",
        "LR No., LR Date, Delivery Date and Delivery Status",
        "Claim value, credit amount, pending and partial credit",
        "On The Way, Delivered, Pending, Credited, Partially Credited, Rejected and Hold",
      ],
      value: "Connects claim progress with logistics and financial follow-up.",
    },
    {
      icon: "clipboard",
      title: "FSC Claims",
      lead: "Free Service Campaign claims with delivery and credit tracking.",
      functions: [
        "FSC Claim / Invoice No., Invoice Date and SAP RSO No.",
        "LR and delivery milestones",
        "Claim value, credit value and pending / partial credit",
        "Date and status filters, claim search and Excel export",
      ],
      value: "Gives FSC claims a dedicated progress and credit view.",
    },
    {
      icon: "layers",
      title: "Other Claims",
      lead: "Additional Sales and Service claims with submission and financial status.",
      functions: [
        "Department, claim type and description",
        "Claim date, document no., activity claim and claim-sent status",
        "Claim value, credit, pending value, extra credit and rejection",
      ],
      value: "Centralises additional claim activity and outstanding amounts.",
    },
    {
      icon: "car",
      title: "Accident Claims",
      lead: "From insurance intimation and survey through payment and closure.",
      functions: [
        "Customer, vehicle, frame and job-card details",
        "Insurer, policy, insurance claim no. and intimation date",
        "Surveyor, survey date, due days and claim status",
        "Estimate, final bill, GST, insurer / customer share, payments and pending",
      ],
      value: "End-to-end visibility of accident claims and insurer / customer balances.",
    },
    {
      icon: "mail",
      title: "Claim Email Follow-up",
      lead: "One consolidated email for selected pending or partially credited claims.",
      functions: [
        "Select Warranty, FSC and Other Claim records by status",
        "Preview the claim summary before sending",
        "Configured To / CC recipients with claim, credit, rejection and pending values",
        "Send history for every follow-up",
      ],
      value: "Turns claim follow-up into a structured, recorded routine.",
    },
  ],
  finance: [
    {
      icon: "rupee",
      title: "Credit Bills",
      lead: "Credit billing, receipts and outstanding balances in one register.",
      functions: [
        "Invoice-wise bills with customer, customer type and bill type",
        "Receipts with credit date, amount and Cash / UPI mode",
        "Total billed, cash received, UPI received, credit received and total due",
        "Filters by date, bill type, customer type, mode and status, with ageing",
      ],
      value: "Improves visibility over credit exposure, collections and ageing.",
    },
  ],
  reports: [
    {
      icon: "chart",
      title: "Reports & Analytics",
      lead: "Dedicated reports across claims, billing, TAT, service and replacements.",
      functions: [
        "Warranty and FSC claim reports",
        "Other Claim, Credit Bill and TAT reports",
        "Service Tracker and Motor & Chassis reports",
        "Filtered Excel export from every module",
      ],
      value: "A common reporting entry point for dealership reviews.",
    },
    {
      icon: "chat",
      title: "Support & Tickets",
      lead: "Raise and monitor dealership support issues from inside the DMS.",
      functions: [
        "Ticket number, dealer, branch, raised by, category and subject",
        "Priority and status: Open, In Progress, Resolved and Closed",
        "Created date and ageing in days",
        "Full activity timeline on every ticket",
      ],
      value: "Makes support ownership, status and ageing easy to monitor.",
    },
  ],
};

export const flows: {
  icon: IconName;
  title: string;
  note: string;
  steps: { icon: IconName; title: string; text: string }[];
}[] = [
  {
    icon: "car",
    title: "Vehicle and after-sales journey",
    note: "From vehicle intake to service and TAT closure",
    steps: [
      { icon: "clipboard", title: "PDI & Stock", text: "Vehicle intake and stock management" },
      { icon: "car", title: "Vehicle Master", text: "Central vehicle record (chassis, engine, invoice)" },
      { icon: "fileCheck", title: "Sold / RTO", text: "Retail sale and registration updates" },
      { icon: "shield", title: "Insurance", text: "Policy details and validity tracking" },
      { icon: "calendar", title: "Service Tracker", text: "Service history and due schedule" },
      { icon: "clock", title: "TAT", text: "Workshop turnaround time management" },
    ],
  },
  {
    icon: "shield",
    title: "Claim, credit and communication flow",
    note: "From claim creation to credit, follow-up and reporting",
    steps: [
      { icon: "fileAdd", title: "Create Claim", text: "Warranty / FSC / Other / Accident" },
      { icon: "truck", title: "Update Logistics", text: "SAP RSO, LR and delivery management" },
      { icon: "rupee", title: "Credit & Payment", text: "Credit, pending and extra value" },
      { icon: "mail", title: "Email Follow-up", text: "Selected pending / partial claims" },
      { icon: "chart", title: "Report & Review", text: "Module-wise reporting and export" },
    ],
  },
];

/** The dark strip that closes the workflow section. */
export const flowPoints: { icon: IconName; text: string }[] = [
  { icon: "check", text: "End-to-end vehicle and claim workflow" },
  { icon: "layers", text: "Connected modules" },
  { icon: "download", text: "Excel export and detailed reports" },
  { icon: "clock", text: "TAT visible for every branch" },
];

export const roles = [
  {
    title: "Super Admin",
    scope: "All dealers & branches",
    icon: "crown" as IconName,
    points: [
      "System-wide view across every dealer and branch",
      "Dealer, branch and configuration control",
      "Platform-wide claims, reports and support",
    ],
  },
  {
    title: "Dealer",
    scope: "All branches of own dealership",
    icon: "building" as IconName,
    points: [
      "Dealer-level access across its own branches",
      "Claims, bills, reports and support",
      "Dealer-level analytics and email follow-up control",
    ],
  },
  {
    title: "Branch",
    scope: "Own branch records only",
    icon: "pin" as IconName,
    points: [
      "Works only with its assigned branch data",
      "Create and update claims, bills and tickets",
      "Separate Sales, Service and Admin logins",
    ],
  },
] as const;

export const branchSetup = [
  { title: "Dealer mapping", text: "Select the parent dealer before creating a branch." },
  { title: "Branch identity", text: "Maintain Branch ID and Branch Name for clear identification." },
  { title: "Registered mobile", text: "A registered mobile number for password-reset support." },
  { title: "Separate credentials", text: "Sales, Service and Admin passwords for branch operations." },
  { title: "Edit & update", text: "Update an existing branch without creating a duplicate." },
] as const;

export const benefits = [
  { title: "Operational visibility", text: "Dashboard summaries, recent entries and branch-aware reporting.", icon: "eye" as IconName },
  { title: "Lifecycle traceability", text: "Vehicle, service, TAT, insurance and claim records in connected modules.", icon: "route" as IconName },
  { title: "Financial follow-up", text: "Credit bills, claim credits, pending values, rejections and ageing.", icon: "rupee" as IconName },
  { title: "Structured communication", text: "Service outreach and selected-claim email follow-up.", icon: "mail" as IconName },
  { title: "Controlled access", text: "Super Admin, Dealer and Branch data visibility.", icon: "lock" as IconName },
  { title: "Reporting access", text: "Dedicated module reports and Excel export workflows.", icon: "download" as IconName },
] as const;

export const staffApp = [
  "Punch in and out from the phone",
  "Own job cards, complaints and vehicle alerts",
  "Month attendance and salary slip",
] as const;

export const ownerPage = [
  "Register a complaint with photos",
  "Track the status with the complaint number",
  "Reply, confirm the work and give a rating",
] as const;
