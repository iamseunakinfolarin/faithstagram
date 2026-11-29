import type { Metadata } from "next";

export const metadata: Metadata = { title: "Suggest a clip" };

export default function Page() {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-2 px-8 text-center">
      <h1 className="font-display text-2xl text-ink">Suggest a clip</h1>
      <p className="text-ink-3">Suggest a video for a curated channel. Coming soon.</p>
    </div>
  );
}
