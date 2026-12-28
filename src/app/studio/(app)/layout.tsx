import { AppMark } from "@/components/viewer/icons";
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { StudioNav } from "@/components/studio/studio-nav";
import { signOut } from "../login/actions";

export const metadata: Metadata = { title: "Faithstagram Studio" };

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  // Server-side guard for every /studio route except the login page.
  const staff = await requireStaff();

  return (
    <div className="min-h-screen bg-stone-50 md:flex">
      <aside className="border-b border-stone-200 bg-white p-4 md:min-h-screen md:w-60 md:border-b-0 md:border-r">
        <Link href="/studio" className="mb-4 flex items-center gap-2 text-lg font-semibold text-stone-900">
          <AppMark size={28} />
          Faithstagram <span className="font-normal text-stone-500">Studio</span>
        </Link>
        <StudioNav platform={staff.isPlatform} />
        <div className="mt-6 border-t border-stone-200 pt-4 text-xs text-stone-500">
          <p className="truncate" title={staff.email ?? undefined}>{staff.email}</p>
          <p className="capitalize">{staff.memberships.map((m) => m.role).join(", ")}</p>
          <form action={signOut} className="mt-2">
            <button type="submit" className="text-stone-700 underline hover:text-stone-900">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
