export const metadata = { title: "Privacy Policy — CareCompass" };

export default function PrivacyPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-16 prose prose-teal">
      <h1>Privacy Policy</h1>
      <p className="text-sm text-gray-500">Last updated: {new Date().getFullYear()}</p>

      <h2>Information we collect</h2>
      <p>
        When you use our care advisor, we collect the information you share about the care
        situation (type of care, location, timeline, budget, and any special needs) and your
        contact information (name, phone number, and/or email address).
      </p>

      <h2>How we use and share your information</h2>
      <p>
        We use this information to match you with a single, best-fit senior care provider in our
        network. We share your information with that matched provider, and with partners who help
        us operate this service, so they can contact you about their care services. We do not sell
        your information to multiple competing providers for the same care search — each inquiry
        is routed to one provider only.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask us to delete your information or stop sharing it with providers at any time by
        contacting us. Providers who have already received your information as part of a match are
        subject to their own privacy practices for any data they hold directly.
      </p>

      <h2>Security</h2>
      <p>
        We encrypt data in transit and at rest, restrict provider access to only the leads they are
        matched with, and limit staff access on a need-to-know basis.
      </p>

      <h2>Contact us</h2>
      <p>Questions about this policy? Reach us at privacy@carecompass.example.</p>
    </main>
  );
}
