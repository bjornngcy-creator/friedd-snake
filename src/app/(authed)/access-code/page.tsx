import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasAccess, isAdmin } from "@/lib/access";
import { AccessCodeForm } from "@/components/access-code-form";

export default async function AccessCodePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // AuthedLayout already guarantees a user here, but keep this page safe
  // to reason about on its own.
  if (!user) {
    redirect("/login");
  }

  // Admins bypass the access-code gate entirely — never show them this page.
  if (await isAdmin(supabase, user.id)) {
    redirect("/dashboard");
  }

  if (await hasAccess(supabase, user.id)) {
    redirect("/dashboard");
  }

  return (
    <div className="mx-auto max-w-sm rounded-xl border border-subtle bg-surface p-8 shadow-sm">
      {/* Phase 5 "gift mode" (2026-09-03): one-time unlock, not a monthly
          renewal — copy updated to drop the rotation framing. */}
      <h1 className="font-serif text-2xl text-foreground">Enter your access code</h1>
      <p className="mt-1 text-sm text-secondary">
        Check your community channel for the access code.
      </p>
      <AccessCodeForm />
    </div>
  );
}
