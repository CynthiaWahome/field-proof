import { Link } from "react-router-dom";

// ---------------------------------------------------------------------------
// TODO before Play submission — these are the only values that need changing.
// ---------------------------------------------------------------------------
// Kept in step with DeleteAccount.tsx -- change both together.
const OPERATOR = "FieldProof";
const CONTACT_EMAIL = "privacy@wamzii.com";
const DATA_REGION = "[SUPABASE REGION]";
const LAST_UPDATED = "24 September 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-10">
    <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
    <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
      {children}
    </div>
  </section>
);

const Privacy = () => {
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

      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: {LAST_UPDATED}</p>

        <Section title="1. Who we are">
          <p>
            FieldProof is a field-work verification service operated by {OPERATOR}, Kenya.
            You can reach us about anything on this page at{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">
              {CONTACT_EMAIL}
            </a>.
          </p>
          <p>
            Organisations use FieldProof to verify work carried out by their field workers.
            Where an organisation enrols its workers, that organisation is the data controller
            and FieldProof acts as a data processor on their behalf.
          </p>
        </Section>

        <Section title="2. What we collect">
          <p className="font-medium text-foreground">Account information</p>
          <p>Name, email address, phone number, your role, and the organisation and projects you are assigned to.</p>

          <p className="font-medium text-foreground">Verification evidence</p>
          <p>
            Precise location (GPS) recorded at the moment a photo is taken; photographs of work
            sites and completed work; signatures captured on your device; measurements and work
            details you enter; timestamps, both the time your device reports and the time our
            server receives the submission; and a cryptographic fingerprint (SHA-256) of each
            photograph, used to detect later alteration.
          </p>

          <p className="font-medium text-foreground">Technical information</p>
          <p>
            Device and browser type, app version, and whether your operating system flagged a
            location reading as simulated.
          </p>

          <p className="font-medium text-foreground">What we do not collect</p>
          <p>
            We do not record your location when the app is closed. <strong className="text-foreground">There is no
            background tracking.</strong> Location is read only at the moment you capture a photograph,
            and at no other time. We do not collect contacts, messages, call logs, browsing
            history, or advertising identifiers.
          </p>
        </Section>

        <Section title="3. Why we collect it">
          <p>
            FieldProof exists to produce trustworthy evidence that work was carried out at the
            right place, at the right time, by the right person. Location proves the site,
            photographs show the work, timestamps establish when, the photo fingerprint detects
            tampering, and your account attributes the work to you.
          </p>
          <p>
            We do not use this data for advertising, for profiling unrelated to work
            verification, or for sale to anyone.
          </p>
        </Section>

        <Section title="4. Who sees it">
          <p>
            <strong className="text-foreground">Your organisation.</strong> Supervisors, managers and
            administrators at the organisation that enrolled you can see your submissions,
            including location and photographs. This is the purpose of the service — please
            assume every submission is visible to them.
          </p>
          <p>
            <strong className="text-foreground">Our service providers.</strong> Supabase, for database,
            file storage and authentication, hosted in {DATA_REGION}. Vercel, for application
            hosting.
          </p>
          <p>
            <strong className="text-foreground">Nobody else.</strong> We do not sell personal data and we
            do not share it with advertisers. We may disclose data where Kenyan law requires it.
          </p>
        </Section>

        <Section title="5. How long we keep it">
          <p>
            Verification evidence is retained for the period agreed in the contract between
            FieldProof and the organisation that enrolled you, because the purpose of the record
            is to remain verifiable after the work is complete and paid for. Account data is
            retained while your account is active. After the agreed period, evidence is
            permanently deleted.
          </p>
        </Section>

        <Section title="6. Your rights">
          <p>
            Under Kenya&rsquo;s Data Protection Act 2019 you may request a copy of the personal
            data we hold about you, request correction of inaccurate data, request deletion,
            object to or restrict processing, and lodge a complaint with the Office of the Data
            Protection Commissioner.
          </p>
          <p>
            <strong className="text-foreground">One honest limitation.</strong> Submitted verification
            evidence is deliberately immutable. It cannot be edited after submission, because a
            record that can be quietly altered is worthless as proof. If you believe a submission
            is inaccurate, a correction is recorded as a new entry alongside the original rather
            than replacing it. Deletion requests for evidence may be limited where your
            organisation has a legitimate need to retain it; in that case, please direct your
            request to them. If you work independently and your submissions are not linked to
            any organisation, no such limit applies and your evidence is deleted with your
            account.
          </p>
          <p>
            To request deletion of your account, follow the steps on the{" "}
            <Link to="/delete-account" className="font-medium text-foreground underline underline-offset-2">account deletion page</Link>, or email{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">
              {CONTACT_EMAIL}
            </a>{" "}
            from your registered address. We will respond within 30 days.
          </p>
        </Section>

        <Section title="7. How we protect it">
          <p>
            All traffic is encrypted in transit. Access is controlled by row-level security, so
            workers see only their own submissions. Photographs are stored privately and served
            through short-lived signed links. Submitted evidence is append-only, and every change
            is recorded in an audit trail. Photo fingerprints are verified on our server, not on
            your device.
          </p>
        </Section>

        <Section title="8. Permissions we request">
          <p>
            <strong className="text-foreground">Camera</strong> — to photograph completed work. Used only
            when you take a photo.
          </p>
          <p>
            <strong className="text-foreground">Precise location</strong> — to record where a photograph
            was taken. Used only at the moment of capture.
          </p>
          <p>
            You may refuse either permission. The app will continue to work for viewing your
            projects and past submissions, but you will not be able to create new submissions,
            because a submission without a verified location and photograph cannot serve its
            purpose.
          </p>
          <p>
            We ask for <em>precise</em> location specifically. Approximate location is accurate
            only to several kilometres, which cannot distinguish one work site from another.
          </p>
        </Section>

        <Section title="9. Children">
          <p>FieldProof is a workplace tool and is not intended for anyone under 18.</p>
        </Section>

        <Section title="10. Changes to this policy">
          <p>
            We will post any changes on this page and update the date at the top. Material
            changes will also be notified in the app.
          </p>
        </Section>

        <footer className="mt-16 border-t border-border pt-6 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">
            &larr; Back to FieldProof
          </Link>
        </footer>
      </main>
    </div>
  );
};

export default Privacy;
