import type { Metadata } from "next";
import { LegalLayout } from "@/components/LegalLayout";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy | 3C Trix Studio",
  description:
    "How 3C Trix Studio handles information submitted through this website.",
  alternates: { canonical: "/politica-de-privacidade" },
};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <LegalLayout title="Privacy Policy" updatedAt="December 2026">
      <p>
        This policy explains how {siteConfig.companyName} handles personal
        information submitted through this website, particularly through its
        contact forms.
      </p>
      <Section title="1. Information we collect">
        <p>
          Depending on the form, information may include your name,
          organisation, email address, website, project details and any other
          information you choose to include in your message.
        </p>
      </Section>
      <Section title="2. How information is used">
        <p>
          Information is used to review and respond to enquiries, prepare
          project discussions or proposals, and maintain relevant business
          correspondence.
        </p>
      </Section>
      <Section title="3. Service providers">
        <p>
          Technical providers may process limited information when required for
          website hosting or email delivery. Personal information is not sold.
        </p>
      </Section>
      <Section title="4. Retention and security">
        <p>
          Information should be retained only for as long as reasonably required
          for the relevant enquiry, relationship, legal obligation or legitimate
          business record. Appropriate technical and organisational safeguards
          should be maintained.
        </p>
      </Section>
      <Section title="5. Your rights">
        <p>
          Depending on applicable law, you may have rights to access, correct,
          restrict or request deletion of personal information. Use the
          professional contact email configured on this website to make a
          request.
        </p>
      </Section>
      <Section title="6. Event subscriptions">
        <p>
          Date alerts and the events newsletter require your email address and
          explicit confirmation. A date alert sends one notification when
          confirmed dates are added to the directory. Newsletter subscriptions
          are separate. Every confirmation email includes an unsubscribe link
          that removes the live subscription.
        </p>
        <p>
          Unconfirmed requests expire after 14 days. Active subscriptions expire
          after two years. A sent date notification is retained for 30 days to
          prevent duplicate delivery. Supabase stores the subscription records
          in Frankfurt, Germany. Cloudflare hosts the website and applies
          short-lived request limits; Resend delivers email. Subscription
          records are private and are not accessible to visitors or event
          organisers.
        </p>
      </Section>
      <Section title="7. Cookies and analytics">
        <p>
          The optional Atlas installation stores the app manifest, icons and
          worker code in your browser. The worker shows a generic offline screen;
          event information and account features require a network connection.
          Event listings, accounts and saved plans are not cached by the worker.
        </p>
        <p>
          We use first-party, cookie-free analytics to understand page visits,
          searches, directory views, filters, event-website and calendar clicks,
          saves, ratings, sharing and subscription requests. Analytics does not
          receive your account name, email, password or private plan links.
          Private account and management pages are excluded. Obvious email
          addresses, phone numbers and URLs are redacted from search text.
        </p>
        <p>
          Cloudflare processes the request IP address and browser information
          to create a keyed daily visitor estimate. The key input changes each
          UTC day; raw IP addresses and browser strings are not saved in the
          analytics database. Counts are approximate and do not identify a
          person across days. We store the page path without query parameters,
          referrer domain, device category and country. For studio links, we
          also record known campaign, source and medium labels; arbitrary
          campaign text and full query strings are discarded. Do Not Track and Global
          Privacy Control disable measurement. Records are private to the
          studio owner, stored in Supabase in Frankfurt and deleted after 90
          days by a daily retention task. Earlier anonymous click records in
          Cloudflare expire after their original 30-day period. We do not use
          analytics cookies, browser storage, advertising trackers or session
          recordings.
        </p>
      </Section>
      <Section title="8. Accounts, ratings and event plans">
        <p>
          Rating events and saving a plan require an account with a confirmed
          email address. First name, surname, email and password are required;
          phone and country are optional. Supabase Auth manages password hashes,
          confirmation, recovery and sessions. Passwords are never stored in
          profile or rating records, included in emails, or made public.
        </p>
        <p>
          Supabase stores private profiles, account-linked ratings and saved
          event plans. Only aggregate rating scores and counts are public.
          Attendance is self-reported. You can update or remove your own ratings
          across devices. Ratings last updated more than three years ago are
          removed by the daily retention task. Profiles and plans are retained
          while your account is active; use the contact details above to request
          account deletion.
        </p>
        <p>
          Essential first-party HttpOnly cookies keep you signed in: an access
          cookie lasts up to one hour and a refresh cookie up to 30 days. They
          are not used for advertising or analytics. Protected request-limit
          keys expire within 24 hours; our application does not store raw IP
          addresses in these keys. Supabase Auth processes account security and
          session information.
        </p>
        <p>
          Plans are private until you choose to share a snapshot. Anyone with
          the unlisted link can see that snapshot’s selected public event
          information. Your name, email, phone and profile are not included.
          Later additions stay private until you update the snapshot. You can
          revoke the link. Creating an account does not subscribe you to the
          newsletter.
        </p>
      </Section>
    </LegalLayout>
  );
}
