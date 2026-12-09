import { useState } from 'react';
import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowLeft, CheckCircle2, LifeBuoy, Mail, MessageSquare } from 'lucide-react';
import { auth, db } from '../lib/firebase';

const CATEGORIES = ['Account & Workspace', 'Technical Issue', 'AI Follow-Up & Briefings', 'Billing & Subscriptions', 'General Question'] as const;

export default function ContactSupport() {
  const user = auth.currentUser;
  const [sending, setSending] = useState(false);
  const [ticketId, setTicketId] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true); setError('');
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get('name') || '').trim();
    const email = String(values.get('email') || '').trim().toLowerCase();
    const category = String(values.get('category') || 'General Question');
    const subject = String(values.get('subject') || '').trim();
    const message = String(values.get('message') || '').trim();
    try {
      const ticketRef = doc(collection(db, 'supportRequests'));
      await setDoc(ticketRef, { id: ticketRef.id, name, email, category, subject, message, businessName: '', submitterUid: user?.uid || '', isAuthenticated: Boolean(user), status: 'open', sourcePath: typeof window !== 'undefined' ? (window.location.pathname.slice(0, 120) || '/') : '/contact-support', createdAt: serverTimestamp() });
      setTicketId(ticketRef.id); form.reset();
    } catch (submitError) {
      console.error('RevenuePilot support ticket submission failed:', submitError);
      setError('Your support request could not be submitted. Please try again or email revenuepilotai.support@gmail.com.');
    } finally { setSending(false); }
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 sm:py-16"><div className="mx-auto max-w-2xl">
    <a href="/" className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> Back to RevenuePilot</a>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="bg-[#0B192C] px-6 py-8 text-white sm:px-9"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><LifeBuoy className="h-6 w-6" /></div><h1 className="text-2xl font-bold">RevenuePilot Support Center</h1><p className="mt-2 text-sm leading-6 text-slate-300">Tell us what you need help with. Your request is securely logged as a support ticket.</p></header>
      <div className="p-6 sm:p-9">
        {ticketId ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5"><CheckCircle2 className="mb-3 h-7 w-7 text-emerald-700" /><h2 className="font-semibold text-emerald-950">Support request received</h2><p className="mt-1 text-sm text-emerald-900">Your ticket reference is <strong>{ticketId}</strong>. Keep this reference if you contact us again.</p><button type="button" onClick={() => setTicketId('')} className="mt-4 text-sm font-semibold text-emerald-800 underline">Submit another request</button></div> :
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2"><label className="block text-sm font-medium text-slate-700">Your name<input name="name" required maxLength={120} defaultValue={user?.displayName || ''} autoComplete="name" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" placeholder="Your name" /></label><label className="block text-sm font-medium text-slate-700">Email address<input name="email" type="email" required maxLength={160} defaultValue={user?.email || ''} autoComplete="email" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" placeholder="you@example.com" /></label></div>
          <label className="block text-sm font-medium text-slate-700">What do you need help with?<select name="category" required defaultValue="General Question" className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">{CATEGORIES.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
          <label className="block text-sm font-medium text-slate-700">Subject<input name="subject" required minLength={3} maxLength={160} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" placeholder="Briefly describe the issue" /></label>
          <label className="block text-sm font-medium text-slate-700">Message<textarea name="message" required minLength={10} maxLength={4000} rows={6} className="mt-2 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5" placeholder="Include the steps you took and what happened..." /></label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button disabled={sending} type="submit" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"><MessageSquare className="h-4 w-4" /> {sending ? 'Submitting ticket...' : 'Submit Support Ticket'}</button>
        </form>}
        <div className="mt-7 flex items-center gap-2 border-t border-slate-100 pt-5 text-sm text-slate-500"><Mail className="h-4 w-4 shrink-0" /><span>Need email instead? <a className="font-medium text-emerald-700 underline" href="mailto:revenuepilotai.support@gmail.com">revenuepilotai.support@gmail.com</a></span></div>
      </div></section></div></main>;
}