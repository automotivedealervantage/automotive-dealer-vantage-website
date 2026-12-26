import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify, SignJWT } from "jose";
import { branchOff, featureOn } from "@/lib/permissions";
import type { Branch, Dealer, Employee, EmployeeLogin } from "@/lib/types";
import { getStore } from "@/server/store";

/**
 * Employee app session. Separate from the DMS: its own cookie (only sent to
 * /staff), its own token audience, and it carries no DMS role, so an
 * employee can never open a DMS page or action. Every request re-checks the
 * login (password version), the employee (Active) and the dealer / branch.
 */

export const EMPLOYEE_COOKIE = "adv_emp_session";
const AUDIENCE = "adv-employee";
const DAYS = 7;

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) throw new Error("SESSION_SECRET must be set to a random value of at least 32 characters.");
  return new TextEncoder().encode(`employee|${secret}`);
}

interface EmployeeClaims {
  /** Employee ID (login document id) */
  code: string;
  employeeId: string;
  /** login sessionVersion when the session was issued */
  v: number;
}

export async function createEmployeeSession(claims: EmployeeClaims): Promise<void> {
  const expires = new Date(Date.now() + DAYS * 86_400_000);
  const token = await new SignJWT({ emp: claims }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(expires).setIssuer(AUDIENCE).setAudience(AUDIENCE).sign(secretKey());
  (await cookies()).set(EMPLOYEE_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/staff", expires });
}

export async function deleteEmployeeSession(): Promise<void> {
  (await cookies()).set(EMPLOYEE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/staff", maxAge: 0 });
}

export interface EmployeeContext {
  employee: Employee;
  login: EmployeeLogin;
  branch: Branch;
  dealer: Dealer;
  /** switched off for the employee's branch */
  off: string[];
}

/** The logged-in, still active employee, or null. */
export const getEmployee = cache(async (): Promise<EmployeeContext | null> => {
  const token = (await cookies()).get(EMPLOYEE_COOKIE)?.value;
  if (!token) return null;
  let claims: EmployeeClaims;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"], issuer: AUDIENCE, audience: AUDIENCE });
    claims = payload.emp as EmployeeClaims;
    if (!claims?.code || !claims.employeeId) return null;
  } catch {
    return null;
  }
  const store = getStore();
  const login = await store.get("employeeLogins", claims.code);
  if (!login || !login.passwordHash || login.employeeId !== claims.employeeId || (login.sessionVersion ?? 0) !== claims.v) return null;
  const employee = await store.get("employees", login.employeeId);
  if (!employee || !employee.active || employee.employeeCode !== login.id) return null;
  const [dealer, branch] = await Promise.all([store.get("dealers", employee.dealerId), store.get("branches", employee.branchId)]);
  if (!dealer?.active || !branch?.active || branch.dealerId !== dealer.id) return null;
  const off = branchOff(dealer, branch);
  if (!featureOn(off, "employeeApp")) return null;
  return { employee, login, branch, dealer, off };
});

/** Employee pages: logged in, else to the employee login. A temporary password must be changed first. */
export async function requireEmployee(opts: { allowTemporary?: boolean } = {}): Promise<EmployeeContext> {
  const ctx = await getEmployee();
  if (!ctx) redirect("/login?role=EMPLOYEE");
  if (ctx.login.mustChangePassword && !opts.allowTemporary) redirect("/staff/change-password");
  return ctx;
}
