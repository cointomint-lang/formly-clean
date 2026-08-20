export const metadata = { title: "Terms of Service — CareCompass" };

export default function TermsPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-16 prose prose-teal">
      <h1>Terms of Service</h1>
      <p className="text-sm text-gray-500">Last updated: {new Date().getFullYear()}</p>

      <h2>The service</h2>
      <p>
        CareCompass is a free referral service that connects individuals and families searching
        for senior care with assisted living, memory care, home care, and independent living
        providers in our network. We are not a care provider, and we do not guarantee the
        availability, quality, or pricing of any provider we refer you to.
      </p>

      <h2>How matching works</h2>
      <p>
        Each inquiry you submit is matched to a single provider based on the care type, location,
        capacity, and budget information you share. We do not sell a single inquiry to multiple
        competing providers.
      </p>

      <h2>No professional advice</h2>
      <p>
        Nothing provided through this service is medical, legal, or financial advice. Please
        consult qualified professionals for guidance specific to your situation.
      </p>

      <h2>For care providers</h2>
      <p>
        Providers purchasing leads or subscribing to our platform agree to contact consumers only
        regarding the care inquiry provided, and to comply with applicable telemarketing and
        consumer-protection laws.
      </p>

      <h2>Contact us</h2>
      <p>Questions about these terms? Reach us at legal@carecompass.example.</p>
    </main>
  );
}
