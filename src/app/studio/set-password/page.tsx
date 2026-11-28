import type { Metadata } from "next";
import { SetPasswordForm } from "./set-password-form";

export const metadata: Metadata = { title: "Set your password · Faithstagram Studio" };

export default function SetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-stone-900">Welcome to the Studio</h1>
        <p className="mb-6 mt-1 text-sm text-stone-500">Choose a password to finish setting up your account.</p>
        <SetPasswordForm />
      </div>
    </main>
  );
}
