import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { ContactLine, LegalPage, Updated } from "@/components/viewer/legal";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <Updated />
      <p>
        {APP_NAME} is a place to receive and share edifying Christian content. This policy explains what we collect, why, who
        helps us run the service, and the choices you have. We do not sell your personal information and we do not show ads.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your email address and password (stored securely by our sign-in provider; we never see
          it in plain text).
        </li>
        <li>
          <strong>Profile:</strong> your name, handle and optional bio, which are public.
        </li>
        <li>
          <strong>Date of birth:</strong> to confirm you are 13 or older and to give under-18s extra privacy. It is never shown to
          anyone.
        </li>
        <li>
          <strong>What you share:</strong> your posts, photos and their descriptions, and who can see them.
        </li>
        <li>
          <strong>Activity:</strong> follows, reactions, likes, saves, shares, Stories you have viewed, reports you send and people
          you block. Reaction counts are visible only to the post&apos;s author.
        </li>
        <li>
          <strong>Ministry requests:</strong> if you claim or bring a ministry, the details you give and your account email, so
          our team can check the request.
        </li>
        <li>
          <strong>Guest sessions:</strong> if you browse without an account, a random guest ID stored on your device so likes,
          saves and follows work.
        </li>
        <li>
          <strong>Technical data:</strong> basic logs (such as IP address, device and browser type) kept by our hosting providers
          for security and to fix problems.
        </li>
      </ul>
      <p>Photos are resized and their location data is removed before they are stored.</p>

      <h2>How we use it</h2>
      <ul>
        <li>To run your account and show you posts, Stories and Reels.</li>
        <li>
          To keep {APP_NAME} safe and edifying: posts are checked by an AI system and by our team, and we review reports within 24
          hours.
        </li>
        <li>To review ministry claims and applications.</li>
        <li>To prevent abuse, such as spam and automated sign-ups.</li>
        <li>To answer you when you contact us.</li>
      </ul>

      <h2>Who helps us run {APP_NAME}</h2>
      <p>These providers process data on our behalf, only to provide their service:</p>
      <ul>
        <li>
          <strong>Supabase:</strong> database, sign-in and photo storage.
        </li>
        <li>
          <strong>Vercel:</strong> hosting the website and app.
        </li>
        <li>
          <strong>Mux:</strong> video streaming.
        </li>
        <li>
          <strong>Cloudflare Turnstile:</strong> checking that sign-ins come from people, not bots.
        </li>
        <li>
          <strong>Anthropic:</strong> the AI that checks posts (text and photos) before they reach others. Anthropic does not use
          this data to train its models and keeps it for a limited time.
        </li>
      </ul>
      <p>We may share information if the law requires it, or to protect someone&apos;s safety.</p>

      <h2>Your choices</h2>
      <ul>
        <li>Edit your profile, and edit or delete your posts, at any time.</li>
        <li>Choose whether a post is for everyone or only your followers.</li>
        <li>Block people so you no longer see each other&apos;s posts.</li>
        <li>
          Delete your account from your{" "}
          <Link href="/account" className="underline">
            account page
          </Link>
          . This permanently removes your profile, posts, photos and activity.
        </li>
        <li>
          Ask us for a copy of your data, or for a correction, at <ContactLine />.
        </li>
      </ul>

      <h2>Children</h2>
      <p>
        {APP_NAME} is for people aged 13 and over. We do not knowingly collect information from children under 13. If you believe
        a child under 13 has an account, contact us and we will delete it. Prayer requests from under-18s are shared with their
        followers only.
      </p>

      <h2>How long we keep data</h2>
      <p>
        We keep your information while your account exists. When you delete your account, we delete your data from our systems,
        apart from limited records we must keep for safety or legal reasons, and backups that expire on their own schedule.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If we change this policy, we will update the date above and, for important changes, tell you in the app. Questions? Contact
        us at <ContactLine />.
      </p>
    </LegalPage>
  );
}
