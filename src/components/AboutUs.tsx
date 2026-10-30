import React from 'react';

interface AboutUsProps {
  onNavigate?: (path: string) => void;
}

export default function AboutUs({ onNavigate }: AboutUsProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 px-6 py-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <a
            href="/"
            onClick={(e) => {
              if (onNavigate) {
                e.preventDefault();
                onNavigate('/');
              }
            }}
            className="text-xl font-bold tracking-tight"
          >
            RevenuePilot <span className="text-blue-400">AI</span>
          </a>

          <button
            type="button"
            onClick={() => onNavigate?.('/contact-support')}
            className="text-sm text-slate-300 transition hover:text-white"
          >
            Contact Support
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-16 sm:py-24">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-blue-400">
          About Us
        </p>

        <h1 className="mb-6 text-4xl font-bold tracking-tight sm:text-5xl">
          About RevenuePilot AI
        </h1>

        <p className="mb-6 text-lg leading-8 text-slate-300">
          RevenuePilot AI is a software platform designed to help businesses
          simplify their workflows and improve productivity using AI-powered
          tools.
        </p>

        <p className="mb-10 leading-7 text-slate-400">
          Our goal is to make AI technology accessible through an easy-to-use
          dashboard that helps users manage their business tasks more
          efficiently. We aim to provide a straightforward user experience
          and clear information about our platform and subscription options.
        </p>

        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="mb-3 text-xl font-semibold">Our Mission</h2>
          <p className="leading-7 text-slate-300">
            Our mission is to help users explore practical AI-powered tools
            and make everyday business workflows simpler and more efficient.
          </p>
        </section>

        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="mb-3 text-xl font-semibold">Our Commitment</h2>
          <p className="leading-7 text-slate-300">
            We aim to offer a user-friendly platform, transparent subscription
            information, and a clear way for customers to contact our support
            team.
          </p>
        </section>

        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={() => onNavigate?.('/contact-support')}
            className="rounded-lg bg-blue-600 px-5 py-3 font-medium transition hover:bg-blue-500"
          >
            Contact Support
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('/pricing')}
            className="rounded-lg border border-slate-700 px-5 py-3 font-medium transition hover:bg-slate-900"
          >
            View Pricing
          </button>
        </div>
      </main>
<footer className="border-t border-slate-800 px-6 py-8 text-center text-sm text-slate-500">
  <p>
    © {new Date().getFullYear()} RevenuePilot AI. All rights reserved.
  </p>

  <nav className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-3">
    <button
      type="button"
      onClick={() => onNavigate?.('/terms')}
      className="transition hover:text-white"
    >
      Terms of Service
    </button>

    <button
      type="button"
      onClick={() => onNavigate?.('/privacy')}
      className="transition hover:text-white"
    >
      Privacy Policy
    </button>

    <button
      type="button"
      onClick={() => onNavigate?.('/refund')}
      className="transition hover:text-white"
    >
      Refund Policy
    </button>

    <button
      type="button"
      onClick={() => onNavigate?.('/contact-support')}
      className="transition hover:text-white"
    >
      Contact Us
    </button>
  </nav>
</footer>
    </div>
  );
}
