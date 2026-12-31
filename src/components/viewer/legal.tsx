import Link from "next/link";
import { APP_NAME, LEGAL_UPDATED, SUPPORT_EMAIL } from "@/lib/brand";

/** Layout for the privacy policy, terms and support pages. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 border-b border-line/60 bg-night/95 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-ink">{title}</h1>
        <Link href="/" className="shrink-0 text-sm font-semibold text-accent-ink">
          {APP_NAME}
        </Link>
      </header>
      <article className="space-y-4 px-4 py-5 text-[15px] leading-relaxed text-ink-2 [&_h2]:pt-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink">
        {children}
        <LegalLinks />
      </article>
    </>
  );
}

export function ContactLine() {
  return SUPPORT_EMAIL ? (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-accent-ink underline">
      {SUPPORT_EMAIL}
    </a>
  ) : (
    <span>the contact address on our Support page</span>
  );
}

export function Updated() {
  return <p className="text-xs text-ink-3">Last updated {LEGAL_UPDATED}</p>;
}

export function LegalLinks() {
  return (
    <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line/70 pt-4 text-xs text-ink-3">
      <Link href="/support" className="underline">
        Support
      </Link>
      <Link href="/terms" className="underline">
        Terms of use
      </Link>
      <Link href="/privacy" className="underline">
        Privacy policy
      </Link>
    </nav>
  );
}
