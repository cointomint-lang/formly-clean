import Link from "next/link";
import { ArrowRight, CheckCircle, Heart, ShieldCheck, Users } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <nav className="fixed top-0 w-full bg-white/80 backdrop-blur-md z-50 border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <span className="text-2xl font-bold bg-gradient-to-r from-teal-600 to-blue-600 bg-clip-text text-transparent">
              CareCompass
            </span>
            <div className="hidden md:flex items-center space-x-8">
              <Link href="/facility/login" className="px-4 py-2 text-gray-600 hover:text-gray-900">
                Provider Sign In
              </Link>
              <Link
                href="/intake"
                className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700"
              >
                Find Care Now
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <section className="pt-32 pb-20 px-4">
        <div className="max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-teal-50 text-teal-700 px-3 py-1 rounded-full text-sm mb-6">
            <Heart className="w-4 h-4" />
            <span>Free for families, always</span>
          </div>
          <h1 className="text-5xl md:text-7xl font-bold text-gray-900 mb-6">
            Find the right
            <span className="bg-gradient-to-r from-teal-600 to-blue-600 bg-clip-text text-transparent">
              {" "}senior care{" "}
            </span>
            for your family
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-10">
            Chat with our care advisor for a few minutes and we&apos;ll match you with assisted
            living, memory care, or home care providers who fit your needs, location, and budget.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/intake"
              className="px-8 py-4 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 transition flex items-center justify-center gap-2"
            >
              Start Your Free Match
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
          <div className="mt-12 flex flex-wrap justify-center gap-8 text-sm text-gray-500">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-teal-500" />
              Takes about 5 minutes
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-teal-500" />
              No obligation
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-teal-500" />
              Matched to one provider, not a dozen calls
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 px-4 bg-gray-50">
        <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-10 text-center">
          <div>
            <Users className="w-8 h-8 mx-auto text-teal-600 mb-3" />
            <h3 className="font-semibold text-lg mb-2">Tell us your situation</h3>
            <p className="text-gray-600 text-sm">
              A quick conversation about the type of care, location, budget, and any special needs
              like memory care.
            </p>
          </div>
          <div>
            <ShieldCheck className="w-8 h-8 mx-auto text-teal-600 mb-3" />
            <h3 className="font-semibold text-lg mb-2">We match you to one provider</h3>
            <p className="text-gray-600 text-sm">
              Your information goes to a single best-fit provider — never sold to multiple
              facilities at once.
            </p>
          </div>
          <div>
            <Heart className="w-8 h-8 mx-auto text-teal-600 mb-3" />
            <h3 className="font-semibold text-lg mb-2">They reach out to you</h3>
            <p className="text-gray-600 text-sm">
              A local care advisor from that provider follows up to help you take the next step.
            </p>
          </div>
        </div>
      </section>

      <footer className="py-10 px-4 border-t">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4 text-sm text-gray-500">
          <span>&copy; {new Date().getFullYear()} CareCompass</span>
          <div className="flex gap-6">
            <Link href="/privacy" className="hover:text-gray-900">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-gray-900">
              Terms of Service
            </Link>
            <Link href="/facility/login" className="hover:text-gray-900">
              For Care Providers
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
