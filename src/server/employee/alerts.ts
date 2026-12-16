import "server-only";
import { todayIST } from "@/lib/dates";
import type { Employee, VehicleAlert } from "@/lib/types";
import { dueState, type DueState } from "@/lib/vehicleAlerts";
import { currentRegNos } from "@/server/modules/vehicleAlerts";
import { getStore } from "@/server/store";

export interface EmployeeAlert {
  id: string;
  alertNo: string;
  issue: string;
  customerName: string;
  frameNo: string;
  registrationNo: string;
  targetDate: string;
  due: DueState | "";
  /** overdue alert of another employee that was escalated to this one: who it is assigned to */
  escalatedFrom: string;
}

/** Active customer vehicle alerts assigned to the employee, or escalated to them. Only their own dealer's. */
export async function employeeAlerts(e: Employee): Promise<EmployeeAlert[]> {
  const store = getStore();
  const [own, escalations] = await Promise.all([
    store.list("vehicleAlerts", { dealerId: e.dealerId, employeeId: e.id, status: "Active" }),
    store.list("vehicleAlertEvents", { dealerId: e.dealerId, recipientId: e.id, type: "Escalation" }),
  ]);
  const others = [...new Set(escalations.map((x) => x.alertId))].filter((id) => !own.some((a) => a.id === id));
  const escalated = others.length ? [...(await store.getMany("vehicleAlerts", others)).values()] : [];
  const today = todayIST();
  const list: VehicleAlert[] = [...own, ...escalated.filter((a) => dueState(a, today) === "Overdue")];
  const reg = await currentRegNos(list);
  return list
    .sort((a, b) => (a.targetDate || "9999").localeCompare(b.targetDate || "9999"))
    .map((a) => ({
      id: a.id,
      alertNo: a.alertNo,
      issue: a.issue,
      customerName: a.customerName,
      frameNo: a.frameNo,
      registrationNo: reg.get(a.id) ?? "",
      targetDate: a.targetDate,
      due: dueState(a, today),
      escalatedFrom: a.employeeId === e.id ? "" : a.employeeName,
    }));
}
