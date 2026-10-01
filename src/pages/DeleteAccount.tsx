import { Link } from "react-router-dom";

// ---------------------------------------------------------------------------
// This page exists to satisfy Google Play's "Delete account URL" requirement,
// which is mandatory for any app with user accounts. Play states the page must:
//
//   1. refer to the app or developer name shown on the store listing
//   2. prominently feature the steps to request deletion
//   3. specify what is deleted, what is kept, and any retention period
//
// All three are addressed below, in that order, above the fold. The privacy
// policy also covers deletion, but in a paragraph partway down -- which does not
// meet "prominently feature".
//
// TODO before Play submission -- same values as Privacy.tsx, keep them in step.
// ---------------------------------------------------------------------------
// Play requires the page to identify the app or developer shown on the store
// listing. "FieldProof" is that name, so it is used directly rather than
// carrying a separate legal entity. If the product is ever operated by a
// registered company, change it here and in Privacy.tsx together.
const OPERATOR = "FieldProof";
const CONTACT_EMAIL = "privacy@wamzii.com";
const RESPONSE_DAYS = 30;
const EVIDENCE_RETENTION_YEARS = 7;
const LAST_UPDATED = "1 October 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-10">
    <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
    <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
      {children}
    </div>
  </section>
);

const DeleteAccount = () => {
  const subject = encodeURIComponent("FieldProof — account deletion request");
  const body = encodeURIComponent(
    [
      "I am requesting deletion of my FieldProof account and associated data.",
      "",
      "Account email: ",
      "Full name on the account: ",
      "",
      "I understand that submitted work evidence may be retained by the",
      "organisation that commissioned it, as described on the deletion page.",
    ].join("\n")
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link to="/" className="text-lg font-bold tracking-tight text-foreground">
            FieldProof
          </Link>
          <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-24 pt-10">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Delete your FieldProof account
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          How to request deletion of your FieldProof account and the data
          associated with it. FieldProof is operated by {OPERATOR}.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Last updated {LAST_UPDATED}</p>

        {/* Requirement 2: the steps, prominently, before anything else. */}
        <Section title="How to request deletion">
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              Email{" "}
              <a
                className="font-medium text-foreground underline underline-offset-2"
                href={`mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`}
              >
                {CONTACT_EMAIL}
              </a>{" "}
              from the email address on your FieldProof account.
            </li>
            <li>
              Put <span className="font-medium text-foreground">
                &ldquo;account deletion request&rdquo;
              </span>{" "}
              in the subject line, and include your full name as it appears on
              your account.
            </li>
            <li>
              We confirm the request came from the account holder before acting
              on it. If we cannot verify it from the sending address, we will
              reply asking for confirmation rather than delete the account.
            </li>
            <li>
              Your account is deleted within{" "}
              <span className="font-medium text-foreground">{RESPONSE_DAYS} days</span>{" "}
              of a verified request, and we email you when it is done. Requests
              are handled by a person rather than automatically, which is why
              this is a request rather than a button.
            </li>
          </ol>

          <div className="mt-4">
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`}
              className="inline-flex min-h-[48px] items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              Email a deletion request
            </a>
          </div>

          <p className="text-xs">
            You do not need the app installed to request deletion, and there is
            no charge.
          </p>
        </Section>

        {/* Requirement 3a: what is deleted. */}
        <Section title="What is deleted">
          <ul className="list-disc space-y-2 pl-5">
            <li>Your account and sign-in credentials</li>
            <li>Your profile: name, email address, phone number, profile photo</li>
            <li>Your role and project allocations</li>
            <li>
              Any submission still held on your device that has not reached our
              servers, once you uninstall the app
            </li>
            <li>Diagnostic logs associated with your account</li>
          </ul>
          <p>
            Deleted records are removed from our live systems immediately. They
            persist in encrypted backups for up to {RESPONSE_DAYS} days{" "}
            <span className="font-medium text-foreground">
              counted from the day the deletion is carried out
            </span>
            , not from the day you ask, and cannot be recovered after that.
          </p>
        </Section>

        {/* Requirement 3b: what is kept, and why -- stated plainly rather than
            buried, because for this product it is the surprising part. */}
        <Section title="What is kept, and why">
          <p>
            FieldProof exists to produce verifiable evidence that work was done.
            Submitted work records therefore belong to the organisation that
            commissioned the work, not only to the individual who captured them.
          </p>
          <p>
            <span className="font-medium text-foreground">
              Work submissions you have already synced are not deleted with your
              account.
            </span>{" "}
            Photographs, GPS coordinates, timestamps, measurements and shop
            details remain with the organisation that commissioned them, because
            removing them would retroactively invalidate reports that organisation
            has already relied on, and may have paid against.
          </p>
          <p>
            Those records are <span className="font-medium text-foreground">
              dissociated from your personal profile
            </span>{" "}
            where that is possible, so your name and contact details no longer
            appear alongside them.
          </p>
          <p>
            Where work records are required for an organisation&rsquo;s audit,
            contractual or tax obligations, they may be retained for up to{" "}
            {EVIDENCE_RETENTION_YEARS} years.
          </p>
          <p>
            <span className="font-medium text-foreground">
              If you work independently and your submissions are not linked to
              any organisation, none of this applies.
            </span>{" "}
            There is no third party with a claim on that evidence, so everything
            is deleted with your account, including the submissions themselves.
            Say so in your email and we will confirm which case you are in
            before acting.
          </p>
          <p>
            If you believe a specific record should be removed, say so in your
            email and we will assess it against the obligations above.
          </p>
        </Section>

        <Section title="If you only want to stop using FieldProof">
          <p>
            Uninstalling the app removes everything held on your device,
            including any unsynced submissions. It does not delete your account
            on our servers &mdash; use the steps above for that.
          </p>
        </Section>

        <Section title="Questions">
          <p>
            Email{" "}
            <a
              className="font-medium text-foreground underline underline-offset-2"
              href={`mailto:${CONTACT_EMAIL}`}
            >
              {CONTACT_EMAIL}
            </a>
            . Our full{" "}
            <Link
              to="/privacy"
              className="font-medium text-foreground underline underline-offset-2"
            >
              privacy policy
            </Link>{" "}
            describes everything we collect and why.
          </p>
        </Section>
      </main>
    </div>
  );
};

export default DeleteAccount;
