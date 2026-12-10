import { redirect } from "next/navigation";
import { getEmployee } from "@/server/employee/session";

/**
 * Employees sign in on the main login page (role EMPLOYEE MANAGEMENT, with the
 * Dealer ID and branch). This address is kept for installed apps and old links.
 */
export default async function StaffLoginPage() {
  if (await getEmployee()) redirect("/staff");
  redirect("/login?role=EMPLOYEE");
}
