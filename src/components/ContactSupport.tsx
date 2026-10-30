import { useState } from 'react';

export default function ContactSupport() {
  const [status, setStatus] = useState('');
  const [sending, setSending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setStatus('');

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await fetch('https://formspree.io/f/xpppjlao', {
        method: 'POST',
        body: formData,
        headers: {
          Accept: 'application/json',
        },
      });

      if (response.ok) {
        setStatus('success');
        form.reset();
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white px-4 py-12">
      <div className="max-w-xl mx-auto">
        <h1 className="text-3xl font-bold mb-3">Contact Support</h1>

        <p className="text-slate-400 mb-8">
          Need help with RevenuePilot AI? Send us a message.
          Our support team will get back to you.
        </p>

        {status === 'success' && (
          <div className="mb-6 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-green-300">
            Your message has been sent successfully. Thank you for contacting us!
          </div>
        )}

        {status === 'error' && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">
            Your message could not be sent. Please try again or email
            revenuepilotai.support@gmail.com.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="name" className="block mb-2 text-sm">
              Your name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              maxLength={100}
              autoComplete="name"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
              placeholder="Enter your name"
            />
          </div>

          <div>
            <label htmlFor="email" className="block mb-2 text-sm">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="subject" className="block mb-2 text-sm">
              Subject
            </label>
            <input
              id="subject"
              name="subject"
              type="text"
              required
              maxLength={150}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
              placeholder="How can we help?"
            />
          </div>

          <div>
            <label htmlFor="message" className="block mb-2 text-sm">
              Your message
            </label>
            <textarea
              id="message"
              name="message"
              required
              maxLength={5000}
              rows={5}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
              placeholder="Describe your question or problem..."
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </form>

        <p className="mt-6 text-sm text-slate-400">
          Prefer email? Contact us at{' '}
          <a
            href="mailto:revenuepilotai.support@gmail.com"
            className="text-blue-400 hover:text-blue-300 underline"
          >
            revenuepilotai.support@gmail.com
          </a>
        </p>
      </div>
    </div>
  );
}
