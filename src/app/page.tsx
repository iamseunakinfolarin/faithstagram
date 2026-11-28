import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-stone-50 px-4 text-center">
      <h1 className="text-4xl font-semibold text-stone-900">Faithstagram</h1>
      <p className="max-w-md text-stone-600">Short, Scripture-rooted posts for your day. The feed is on its way.</p>
      <Link href="/studio" className="text-sm text-stone-500 underline hover:text-stone-900">
        Staff Studio
      </Link>
    </main>
  );
}
