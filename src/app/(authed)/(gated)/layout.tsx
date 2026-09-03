import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasAccess, isAdmin } from "@/lib/access";

// Wraps everything that requires the access code to already be unlocked
// (dashboard, admin, portfolio, and future tool pages). Phase 5 "gift
// mode": unlocking is a one-time thing now, not a monthly renewal — see
// hasAccess in src/lib/access.ts. Admins (profiles.is_admin = true) skip
// the access-code requirement entirely — they never need to enter a code.
export default async function GatedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  if (await isAdmin(supabase, user.id)) {
    return <>{children}</>;
  }

  if (!(await hasAccess(supabase, user.id))) {
    redirect("/access-code");
  }

  return <>{children}</>;
}
