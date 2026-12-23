import "server-only";
import type { FieldDef } from "@/lib/forms";
import { PSF_SATISFACTION, PSF_STATUSES } from "@/lib/psf";
import { CALL_STATUSES, CUSTOMER_RESPONSES, FOLLOW_UP_MODES } from "@/lib/rules";
import type { JobCard } from "@/lib/types";

/** Fields of the task actions in the employee app. */

/** Closing a job card: only the invoice details the DMS does not have yet. */
export const closeJobFields = (j: Pick<JobCard, "invoiceNo" | "invoiceDate" | "invoiceValue">): FieldDef[] => [
  ...(j.invoiceNo ? [] : [{ name: "invoiceNo", label: "Invoice no.", required: true, uppercase: true, maxLength: 40 }]),
  ...(j.invoiceDate ? [] : [{ name: "invoiceDate", label: "Invoice date", type: "date" as const, required: true, notFuture: true }]),
  ...(j.invoiceValue != null ? [] : [{ name: "invoiceValue", label: "Invoice value (₹)", type: "money" as const, required: true, hint: "0 if nothing was charged." }]),
];

const CONNECTED = { field: "callStatus", in: ["Connected"] };

export const callFields = (services: { value: string; label: string }[]): FieldDef[] => [
  { name: "serviceId", label: "For service", type: "select", required: true, options: services },
  { name: "mode", label: "How", type: "select", required: true, options: FOLLOW_UP_MODES },
  { name: "callStatus", label: "Call status", type: "select", required: true, options: CALL_STATUSES },
  { name: "customerResponse", label: "Customer response", type: "select", options: CUSTOMER_RESPONSES, showIf: CONNECTED, requiredIf: CONNECTED },
  { name: "appointmentDate", label: "Appointment date", type: "date", showIf: CONNECTED },
  { name: "nextFollowUpDate", label: "Next follow-up date", type: "date" },
  { name: "callRemarks", label: "Remarks", type: "textarea", maxLength: 1000 },
];

export const PSF_FIELDS: FieldDef[] = [
  { name: "rating", label: "Rating by the customer (0 to 10)", type: "select", options: Array.from({ length: 11 }, (_, i) => String(10 - i)) },
  { name: "satisfaction", label: "Customer satisfied?", type: "select", options: PSF_SATISFACTION },
  { name: "complaint", label: "What the customer said", type: "textarea", maxLength: 2000 },
  { name: "status", label: "Status", type: "select", required: true, options: PSF_STATUSES, hint: "Closed = the call is done." },
];
