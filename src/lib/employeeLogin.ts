import type { ActionState } from "./action-state";
import { employeeLoginAction } from "@/server/employee/actions";

/**
 * Employee (attendance app) sign-in offered on the main login page as the
 * "Employee" role. Website only: the admin repo has its own copy of this file
 * set to null, because the employee app lives on the website.
 */
export const employeeLogin: ((prev: ActionState, formData: FormData) => Promise<ActionState>) | null = employeeLoginAction;
