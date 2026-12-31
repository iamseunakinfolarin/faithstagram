import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { ContactLine, LegalPage, Updated } from "@/components/viewer/legal";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <Updated />
      <p>
        Welcome to {APP_NAME}. By using the app or website you agree to these terms. If you do not agree, please do not use{" "}
        {APP_NAME}.
      </p>

      <h2>Our purpose</h2>
      <p>
        {APP_NAME} exists to edify: to share teaching from ministries, and for people to share what builds others up, such as what
        they learned in church, sermon notes, acts of kindness, testimonies, Scripture, prayer requests, encouragement and personal
        evangelism. All Christian traditions are welcome.
      </p>

      <h2>Who can use {APP_NAME}</h2>
      <p>
        You must be at least 13 years old to create an account. You are responsible for your account and for keeping your password
        safe.
      </p>

      <h2>Zero tolerance for objectionable content and abuse</h2>
      <p>
        <strong>
          We have zero tolerance for objectionable content and abusive users.
        </strong>{" "}
        You must not post or send:
      </p>
      <ul>
        <li>sexual content or nudity;</li>
        <li>hate, slurs or attacks on people because of who they are;</li>
        <li>harassment, bullying, threats or encouragement of violence or self-harm;</li>
        <li>scams, spam, phishing or misleading promotions;</li>
        <li>anything that puts a child at risk, or anything illegal;</li>
        <li>other people&apos;s private information;</li>
        <li>content that pretends to be another person or ministry;</li>
        <li>content you do not have the right to share.</li>
      </ul>
      <p>
        Posts that are safe but do not fit our purpose (for example off-topic posts, selling, or attacks on a church or group) may
        stay visible only to you.
      </p>

      <h2>How we moderate</h2>
      <ul>
        <li>Posts are checked by an AI system and by our team, before and after they are shared.</li>
        <li>Anyone can report a post or block a person from the post&apos;s menu.</li>
        <li>
          We review reports within 24 hours. We remove content that breaks these terms and may suspend or remove the accounts of
          people who post it.
        </li>
        <li>We do not judge doctrine or denomination: we look at safety, tone and purpose.</li>
      </ul>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you post. By posting, you give {APP_NAME} a non-exclusive, worldwide, royalty-free licence to host,
        show, and share your content within {APP_NAME} (including in link previews when someone shares it). This licence ends when
        you delete the content or your account, except for copies others have already shared or that we must keep by law.
      </p>

      <h2>Ministry pages</h2>
      <p>
        Some ministry pages are set up by {APP_NAME} from public content and marked <strong>Unclaimed</strong>. A ministry can claim
        its page or ask us to remove it. We check every claim. The verified badge is given only after our review.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using {APP_NAME} and{" "}
        <Link href="/account" className="underline">
          delete your account
        </Link>{" "}
        at any time. We may suspend or end access for anyone who breaks these terms or puts others at risk.
      </p>

      <h2>Disclaimers</h2>
      <p>
        {APP_NAME} is provided as it is. Posts reflect the views of the people and ministries who share them, not of {APP_NAME}.
        Content on {APP_NAME} is not professional advice (medical, legal, financial or counselling). If you or someone else is in
        danger, contact local emergency services. To the extent the law allows, {APP_NAME} is not liable for indirect or
        consequential losses arising from your use of the service.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms. If the changes are important, we will tell you in the app. Questions or concerns? Contact us at{" "}
        <ContactLine />.
      </p>
    </LegalPage>
  );
}
