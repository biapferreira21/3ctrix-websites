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
          The events directory uses first-party, cookie-free measurement of
          event-website clicks, calendar actions and searches that return no
          results. It does not create persistent visitor identifiers. Obvious
          email addresses, phone numbers and URLs are redacted from search text.
          The directory respects the browser’s Do Not Track preference. These
          anonymous action records are hosted by Cloudflare and expire after 30
          days.
        </p>
      </Section>
      <Section title="8. Event ratings">
        <p>
          Event ratings are separate from newsletter subscriptions and do not
          require an email address. When you save a rating, an essential
          first-party cookie identifies your browser for up to 12 months so you
          can update or remove your own review. It is not used for advertising
          or analytics.
        </p>
        <p>
          Supabase stores your scores, the edition year, timestamps and a
          protected browser reference. Only aggregate scores and review counts
          are public. Raw IP addresses are not stored; a protected request-limit
          key expires within 24 hours. Reviews are self-reported, not verified
          attendance. Ratings older than three years, and editions outside the
          recent four-year window, are removed by the daily retention task.
          Clearing the cookie prevents browser-based access to your previous
          review; contact 3C Trix for help.
        </p>
      </Section>
    </LegalLayout>
  );
}
