import type { Metadata } from "next";

export const metadata: Metadata = { title: "Explore" };

export default function Page() {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-2 px-8 text-center">
      <h1 className="font-display text-2xl text-ink">Explore</h1>
      <p className="text-ink-3">Search channels and topics. Coming soon.</p>
    </div>
  );
}
