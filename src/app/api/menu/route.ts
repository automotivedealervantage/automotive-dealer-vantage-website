import { navFor, navKey } from "@/lib/permissions";
import { getSessionUser } from "@/server/auth/dal";

export const dynamic = "force-dynamic";

/** The menu this login has right now; AppShell reloads its menu when it differs. */
export async function GET() {
  const user = await getSessionUser();
  return new Response(user ? navKey(navFor(user)) : null, { status: user ? 200 : 401, headers: { "Cache-Control": "no-store" } });
}
