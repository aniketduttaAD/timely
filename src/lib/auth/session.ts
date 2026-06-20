import { auth as nextAuth } from "./config";
import { redirect } from "next/navigation";

export async function getSessionUser() {
  const session = await nextAuth();
  return session?.user;
}

/**
 * Server guard that redirects to /login if user is not authenticated.
 * Returns the authenticated user object.
 */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user || !user.id) {
    redirect("/login");
  }
  return user;
}
