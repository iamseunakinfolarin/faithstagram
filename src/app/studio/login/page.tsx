import { AppMark } from "@/components/viewer/icons";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in · Faithstagram Studio" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (await getStaff()) redirect("/studio");
  const { next } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <AppMark size={48} className="mb-4" />
        <h1 className="text-2xl font-semibold text-stone-900">Faithstagram Studio</h1>
        <p className="mb-6 mt-1 text-sm text-stone-500">Staff sign-in. Accounts are created by an admin.</p>
        <LoginForm next={next} />
        <p className="mt-4 text-center text-sm">
          <a href="/account?mode=forgot&next=%2Fstudio" className="text-stone-600 underline hover:text-stone-900">
            Forgot your password?
          </a>
        </p>
      </div>
    </main>
  );
}
