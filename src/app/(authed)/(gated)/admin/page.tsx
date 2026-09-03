import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/access";

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !(await isAdmin(supabase, user.id))) {
    notFound();
  }

  return (
    <div>
      <h1 className="font-serif text-2xl text-foreground">Admin</h1>
      <p className="mt-2 text-slate-500">
        Student management isn&apos;t built yet. The access code is evergreen
        now (Phase 5 &quot;gift mode&quot;) — set it once with{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">
          scripts/set-access-code.mjs
        </code>{" "}
        and it stays valid until you run that again. See{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">
          docs/OWNER-NOTES.md
        </code>
        .
      </p>
    </div>
  );
}
