import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { ContactLine, LegalPage } from "@/components/viewer/legal";

export const metadata: Metadata = { title: "Support" };

export default function SupportPage() {
  return (
    <LegalPage title="Support">
      <p>We&apos;re glad to help. Here are answers to common questions, and how to reach us.</p>

      <h2>Contact us</h2>
      <p>
        Email <ContactLine />. We aim to reply within two working days, and we review reports of harmful content within 24 hours.
      </p>

      <h2>Report a post or block someone</h2>
      <p>
        Tap the <strong>⋯</strong> menu on any post, then <strong>Report post</strong> or <strong>Block</strong>. You can also block
        or unblock someone from their profile.
      </p>

      <h2>Why is my post only visible to me?</h2>
      <p>
        Every post is checked to keep {APP_NAME} edifying. If a post doesn&apos;t quite fit, it stays on your profile with a short
        note explaining why. Tap <strong>Edit and resubmit</strong> to change it and try again.
      </p>

      <h2>Create, edit or delete your account</h2>
      <p>
        Go to your{" "}
        <Link href="/account" className="underline">
          account page
        </Link>{" "}
        (the person icon at the top of Home). You can edit your profile there, reset your password from the sign-in screen, and use{" "}
        <strong>Delete my account</strong> to permanently remove your account and everything you shared.
      </p>

      <h2>Claim or add your ministry</h2>
      <p>
        If your ministry&apos;s page shows <strong>Unclaimed</strong>, open it and tap <strong>Claim it</strong>. To add a ministry
        that isn&apos;t on {APP_NAME} yet, go to{" "}
        <Link href="/ministries/new" className="underline">
          Bring your ministry
        </Link>
        .
      </p>
    </LegalPage>
  );
}
