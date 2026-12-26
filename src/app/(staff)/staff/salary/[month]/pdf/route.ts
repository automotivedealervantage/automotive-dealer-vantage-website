import { isMonth } from "@/lib/attendance";
import { featureOn } from "@/lib/permissions";
import { getEmployee } from "@/server/employee/session";
import { salarySlipId } from "@/server/modules/attendance";
import { pdfResponse, salarySlipPdf } from "@/server/payroll/slipPdf";
import { getStore } from "@/server/store";

/** The logged-in employee's own final slip as PDF (built on the server; never cached). */
export async function GET(_req: Request, { params }: { params: Promise<{ month: string }> }) {
  const ctx = await getEmployee();
  const noStore = { "Cache-Control": "private, no-store" };
  if (!ctx || ctx.login.mustChangePassword) return new Response("Please log in to the attendance app.", { status: 401, headers: noStore });
  const { month } = await params;
  if (!isMonth(month) || !featureOn(ctx.dealer.modulesOff, "payroll")) return new Response("Not found", { status: 404, headers: noStore });
  const slip = await getStore().get("salarySlips", salarySlipId(ctx.branch.id, ctx.employee.id, month));
  if (!slip || slip.status !== "Final" || slip.employeeId !== ctx.employee.id) return new Response("Not found", { status: 404, headers: noStore });
  return pdfResponse(await salarySlipPdf(slip), `Salary-slip-${slip.employeeCode}-${month}.pdf`);
}
