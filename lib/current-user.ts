import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, readSession } from "@/lib/session";

/** Gate'in kendi sayfalarında oturumdaki kişi. */
export async function currentUser() {
  const session = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  return session?.user ?? null;
}
