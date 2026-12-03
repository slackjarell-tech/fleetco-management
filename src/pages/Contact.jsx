import React, { useState } from 'react';
import NavBar from '@/components/home/NavBar';
import FooterSection from '@/components/home/FooterSection';
import PageMeta from '@/components/home/PageMeta';
import { Mail, Phone, MapPin, Send, Loader2, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/api/apiClient';
import { BRAND } from '@/lib/brand';

export default function Contact() {
  const [form, setForm] = useState({ name: '', email: '', property: '', message: '' });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.functions.invoke('submitInquiry', {
        name: form.name,
        email: form.email,
        company: form.property || 'GJ Rentals inquiry',
        fleet_size: 'n/a',
        service_interest: 'Property / leasing inquiry',
        message: form.message,
      });
      setSent(true);
    } catch {
      setError('Something went wrong. Please try again or email us directly.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--gj-mist)] font-body text-[var(--gj-ink)]">
      <PageMeta
        title="Contact"
        description="Contact GJ Rentals about leasing, property care, or resident portal access."
        path="/contact"
      />
      <NavBar />

      <section className="pt-28 pb-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <p className="font-display text-sm font-semibold tracking-[0.18em] uppercase text-[var(--gj-sage)] mb-3">Contact</p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight mb-4">Let’s talk about your home</h1>
          <p className="text-[var(--gj-ink)]/65 text-lg">
            Leasing questions, ownership partnerships, or portal help — we typically reply within one business day.
          </p>
        </div>
      </section>

      <section className="pb-20 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          <div>
            {sent ? (
              <div className="bg-white/90 border border-[var(--gj-ink)]/10 rounded-sm p-8 text-center">
                <CheckCircle className="w-12 h-12 text-[var(--gj-sage)] mx-auto mb-4" />
                <h3 className="font-display font-bold text-lg mb-2">Message sent</h3>
                <p className="text-[var(--gj-ink)]/60">We’ll get back to you soon.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 bg-white/90 border border-[var(--gj-ink)]/10 rounded-sm p-6 sm:p-8">
                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-sm p-3 text-red-700 text-sm">{error}</div>
                )}
                <div>
                  <label className="block text-sm font-display font-semibold mb-1">Name *</label>
                  <Input required placeholder="Your full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-display font-semibold mb-1">Email *</label>
                  <Input required type="email" placeholder="you@email.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-display font-semibold mb-1">Property or address</label>
                  <Input placeholder="Optional" value={form.property} onChange={(e) => setForm({ ...form, property: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-display font-semibold mb-1">Message *</label>
                  <Textarea required placeholder="Tell us what you need" rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
                </div>
                <Button type="submit" disabled={loading} className="w-full bg-[var(--gj-ink)] hover:bg-[var(--gj-forest)] text-[#f7f8fa] font-display font-semibold rounded-sm">
                  {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Sending...</> : <><Send className="w-4 h-4 mr-2" /> Send message</>}
                </Button>
              </form>
            )}
          </div>

          <div className="space-y-6 lg:pt-4">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[var(--gj-brass-deep)] mt-0.5" />
              <div>
                <p className="font-display font-semibold">Service area</p>
                <p className="text-[var(--gj-ink)]/60 text-sm">{BRAND.location}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-5 h-5 text-[var(--gj-brass-deep)] mt-0.5" />
              <div>
                <p className="font-display font-semibold">Phone</p>
                <a href={`tel:${BRAND.phoneTel}`} className="text-[var(--gj-ink)]/60 text-sm hover:text-[var(--gj-sage)]">{BRAND.phone}</a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-[var(--gj-brass-deep)] mt-0.5" />
              <div>
                <p className="font-display font-semibold">Email</p>
                <a href={`mailto:${BRAND.email}`} className="text-[var(--gj-ink)]/60 text-sm hover:text-[var(--gj-sage)]">{BRAND.email}</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <FooterSection />
    </div>
  );
}
