import { daysBetween, nowISTLocal } from "./dates";
import { round2 } from "./format";
import type { FinanceCase, FinanceCaseStatus } from "./types";

export const FINANCE_VEHICLE_TYPES = ["Passenger CNG", "Passenger EV", "Kargo EV", "Kargo CNG"] as const;
export const FI_STATUSES = ["FI Not Done", "FI Done"] as const;
export const CASE_STATUSES: FinanceCaseStatus[] = ["Open", "DP Pending", "Finance Credit Pending", "Closed", "Cancelled", "Rejected"];
export const CASE_AGE_BANDS = ["0-7 days", "8-15 days", "16-30 days", "30+ days"] as const;
export const PENDING_DELIVERY = "Allotted / Pending Delivery";

export const isEnded = (c: Pick<FinanceCase, "status">) => c.status === "Cancelled" || c.status === "Rejected";

type Money = Pick<FinanceCase, "dpShare" | "financeShare" | "dpCredit" | "financeCredit">;

export function caseDues(c: Money) {
  const dpDue = Math.max(0, round2(c.dpShare - c.dpCredit));
  const financeDue = Math.max(0, round2(c.financeShare - c.financeCredit));
  return { dpDue, financeDue, totalDue: round2(dpDue + financeDue) };
}

/** Status from the amounts and the FI; Cancelled and Rejected never change. */
export function caseStatus(c: Money & Pick<FinanceCase, "status" | "totalValue" | "fiStatus">): FinanceCaseStatus {
  if (isEnded(c)) return c.status;
  if (!c.totalValue || c.fiStatus !== "FI Done") return "Open";
  const { dpDue, financeDue } = caseDues(c);
  return dpDue > 0 ? "DP Pending" : financeDue > 0 ? "Finance Credit Pending" : "Closed";
}

const istDay = (iso: string) => nowISTLocal(new Date(iso)).slice(0, 10);

export const caseEntryDate = (c: Pick<FinanceCase, "createdAt">) => istDay(c.createdAt);

/** Calendar days (IST) since the case was created; stops on the day it was closed, cancelled or rejected. */
export const caseAge = (c: Pick<FinanceCase, "createdAt" | "endedOn">, today: string) => Math.max(0, daysBetween(istDay(c.createdAt), c.endedOn || today));

export const caseAgeBand = (days: number): string => CASE_AGE_BANDS[days <= 7 ? 0 : days <= 15 ? 1 : days <= 30 ? 2 : 3];

/** "01-01-2027 | 05:04 PM IST" */
export function stampIST(iso: string): string {
  const [date, time] = nowISTLocal(new Date(iso)).split("T");
  const [h, m] = time.split(":");
  return `${date.split("-").reverse().join("-")} | ${String(Number(h) % 12 || 12).padStart(2, "0")}:${m} ${Number(h) >= 12 ? "PM" : "AM"} IST`;
}
