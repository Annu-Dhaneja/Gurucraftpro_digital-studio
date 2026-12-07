import { useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Settings,
  Store,
  Upload,
} from 'lucide-react';
import { StudioLocationMap, buildGoogleMapsUrl } from '../components/StudioLocationMap.tsx';
import { buildWhatsAppUrl } from '../components/WhatsAppButton.tsx';
import { apiFetch } from '../lib/api.ts';
import type { ContactInquiry, ContactSettings, WhatsappSettings } from '../shared/types.ts';

interface ContactUsPageProps {
  contactSettings: ContactSettings;
  whatsappSettings: WhatsappSettings;
  studioLocation?: string;
  isAdmin?: boolean;
  onNavigate: (path: string) => void;
}

export function ContactUsPage({
  contactSettings,
  whatsappSettings,
  studioLocation,
  isAdmin = false,
  onNavigate,
}: ContactUsPageProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Book Cover Design Inquiry');
  const [orderNumber, setOrderNumber] = useState('');
  const [message, setMessage] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<ContactInquiry | null>(null);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [liveUserCoords, setLiveUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  const formattedLocation = [contactSettings.address, contactSettings.cityCountry]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(', ');

  const hasCoords =
    typeof contactSettings.lat === 'number' &&
    Number.isFinite(contactSettings.lat) &&
    typeof contactSettings.lng === 'number' &&
    Number.isFinite(contactSettings.lng);

  const configuredCoords = hasCoords
    ? { lat: Number(contactSettings.lat), lng: Number(contactSettings.lng) }
    : null;

  const directionsUrl =
    configuredCoords || formattedLocation || liveUserCoords
      ? buildGoogleMapsUrl({
          configuredCoords,
          formattedAddress: formattedLocation || studioLocation || '',
          userCoords: liveUserCoords,
        })
      : null;

  const handleCopyLocation = async () => {
    const textToCopy =
      formattedLocation ||
      (configuredCoords ? `${configuredCoords.lat}, ${configuredCoords.lng}` : '') ||
      studioLocation ||
      contactSettings.businessName ||
      '';
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const waHref = whatsappSettings.enabled
    ? buildWhatsAppUrl({
        phoneNumber: contactSettings.whatsapp || whatsappSettings.phoneNumber || '',
        message: whatsappSettings.defaultMessage,
      })
    : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('fullName', fullName);
      fd.append('email', email);
      fd.append('phone', phone);
      fd.append('subject', subject);
      fd.append('orderNumber', orderNumber);
      fd.append('message', message);
      if (attachment) {
        fd.append('file', attachment);
      }

      const res = await apiFetch<{ inquiry: ContactInquiry }>('/api/contact-inquiries', {
        method: 'POST',
        body: fd,
      });
      setSubmitted(res.inquiry);
      setFullName('');
      setEmail('');
      setPhone('');
      setOrderNumber('');
      setMessage('');
      setAttachment(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your inquiry.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3.5 py-2.5 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
            Contact BookCraft Studio · GurucraftPro
          </p>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Let&apos;s Start a Creative Conversation.
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
            Reach our editorial design desk for custom book covers, personalized stationery production runs, invitation styling, or active order support.
          </p>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 gap-8 xl:gap-10 lg:grid-cols-12">
          {/* Direct Contact Channels & Store Location */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-7 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                {contactSettings.businessName || 'BookCraft Studio by GurucraftPro'}
              </h2>
              <div className="space-y-3 text-sm text-[#14181A] dark:text-[#DFD9CE]">
                {(contactSettings.address || contactSettings.cityCountry) && (
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                    <div>
                      {contactSettings.address && <p>{contactSettings.address}</p>}
                      {contactSettings.cityCountry && (
                        <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                          {contactSettings.cityCountry}
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {contactSettings.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                    <a href={`mailto:${contactSettings.email}`} className="hover:underline">
                      {contactSettings.email}
                    </a>
                  </div>
                )}
                {contactSettings.phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                    <a href={`tel:${contactSettings.phone}`} className="tabular-nums hover:underline">
                      {contactSettings.phone}
                    </a>
                  </div>
                )}
                {contactSettings.businessHours && (
                  <div className="flex items-center gap-3">
                    <Clock className="h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                    <span className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                      {contactSettings.businessHours}
                    </span>
                  </div>
                )}
              </div>

              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Chat Directly on WhatsApp</span>
                </a>
              )}
            </div>

            {/* Store Location Card */}
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] ring-1 ring-[#D8CEB8]/70 dark:ring-[#D4AF37]/20 p-6 sm:p-7 space-y-5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2">
                    <span className="h-px w-5 bg-[#C89D54]/75 dark:bg-[#D4AF37]/65" aria-hidden="true" />
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
                      Store Location
                    </p>
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    Visit Our Store &amp; Studio
                  </h3>
                </div>
                {configuredCoords && (
                  <span className="inline-flex items-center gap-1.5 rounded bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    <span>Live Pinned</span>
                  </span>
                )}
              </div>

              <div className="space-y-4 text-sm text-[#14181A] dark:text-[#DFD9CE]">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                  <div className="space-y-1">
                    <p className="font-medium text-[#14181A] dark:text-[#F5F0E6]">
                      {contactSettings.businessName || 'BookCraft Studio by GurucraftPro'}
                    </p>
                    {contactSettings.address ? (
                      <p className="text-sm leading-relaxed text-[#4B463D] dark:text-[#DFD9CE]">
                        {contactSettings.address}
                      </p>
                    ) : (
                      <p className="text-sm leading-relaxed text-[#4B463D] dark:text-[#DFD9CE]">
                        {studioLocation || 'Editorial & Print Production Desk'}
                      </p>
                    )}
                    {contactSettings.cityCountry && (
                      <p className="text-xs font-medium text-[#6E685D] dark:text-[#B5AFA4]">
                        {contactSettings.cityCountry}
                      </p>
                    )}
                    {configuredCoords ? (
                      <p className="font-mono text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                        GPS: {configuredCoords.lat.toFixed(5)}, {configuredCoords.lng.toFixed(5)}
                      </p>
                    ) : (
                      !contactSettings.address &&
                      !contactSettings.cityCountry && (
                        <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                          Set your live company address &amp; coordinates anytime in Admin → Contact, Location &amp; Inquiries.
                        </p>
                      )
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Store className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#6E685D] dark:text-[#A39C90]">
                      In-Store Services
                    </p>
                    <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                      Print proof inspections, paper &amp; foil swatch selection, and local pickup for custom orders.
                    </p>
                  </div>
                </div>

                {contactSettings.businessHours && (
                  <div className="flex items-start gap-3">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#6E685D] dark:text-[#A39C90]">
                        Store Hours
                      </p>
                      <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                        {contactSettings.businessHours}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Embedded Interactive Live Location Map / Live GPS Tracker */}
              <StudioLocationMap
                contactSettings={contactSettings}
                compact
                onUserLocationDetected={setLiveUserCoords}
              />

              {(formattedLocation || configuredCoords || directionsUrl || isAdmin) && (
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  {(formattedLocation || configuredCoords) && (
                    <button
                      type="button"
                      onClick={handleCopyLocation}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3.5 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#8E6822] dark:hover:border-[#D4AF37] cursor-pointer"
                    >
                      {copiedAddress ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Address Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                          <span>Copy Address</span>
                        </>
                      )}
                    </button>
                  )}
                  {directionsUrl && (
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#171D20] px-3.5 py-2 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:border-[#8E6822] dark:hover:border-[#D4AF37]"
                    >
                      <span>
                        {liveUserCoords && (configuredCoords || formattedLocation)
                          ? 'Live Route in Google Maps'
                          : contactSettings.directionsLabel || 'Open Directions'}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/admin')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/40 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3.5 py-2 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>Set Company Address</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

        {/* Genuine Studio Inquiry Form */}
        <div className="lg:col-span-7">
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-8 shadow-[0_8px_28px_rgba(20,24,26,0.06)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.4)]">
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Send a Studio Inquiry
            </h2>
            <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
              Every message is logged in our studio desk with a tracked reference ID.
            </p>

            {submitted ? (
              <div className="mt-6 rounded-lg border border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/30 p-6 space-y-3">
                <div className="flex items-center gap-2.5 text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-5 w-5" />
                  <h3 className="font-display text-xl font-semibold">
                    Inquiry Saved &amp; Logged
                  </h3>
                </div>
                <p className="text-xs text-emerald-900 dark:text-emerald-100">
                  Reference ID:{' '}
                  <span className="font-mono font-semibold">{submitted.inquiry_number}</span>
                </p>
                <p className="text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
                  Our studio team has received your inquiry regarding “{submitted.subject}” and will follow up via {submitted.email}.
                </p>
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSubmitted(null)}
                    className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                  >
                    Send Another Message
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/design-finder')}
                    className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-4 py-2 text-xs font-medium cursor-pointer"
                  >
                    Explore Design Finder
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {error && (
                  <div className="rounded-md border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-800 dark:text-red-200">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Author or client name"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@domain.com"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                      Phone / WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 ..."
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                      Existing Order ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="BCS-2026-..."
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Inquiry Topic *
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className={inputCls}
                  >
                    <option value="Book Cover Design Inquiry">Book Cover Design Inquiry</option>
                    <option value="Custom-Made Products & Bulk Printing">
                      Custom-Made Products &amp; Bulk Printing
                    </option>
                    <option value="Invitation Studio Bespoke Suite">
                      Invitation Studio Bespoke Suite
                    </option>
                    <option value="Order Support & Revision Desk">
                      Order Support &amp; Revision Desk
                    </option>
                    <option value="Enterprise / Publisher Partnership">
                      Enterprise / Publisher Partnership
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Project Details or Message *
                  </label>
                  <textarea
                    required
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share your book genre, target delivery date, product quantity, or question..."
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Optional Reference File (PNG, JPG, PDF, DOCX)
                  </label>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-between rounded-md border border-dashed border-[#D4AF37]/50 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-4 py-3 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                    <span className="inline-flex items-center gap-2 truncate">
                      <Upload className="h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                      <span className="truncate">
                        {attachment ? attachment.name : 'Choose reference image or brief document'}
                      </span>
                    </span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf,.docx,.txt"
                      className="hidden"
                      onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Submitting Inquiry...' : 'Submit Studio Inquiry'}
                </button>
              </form>
            )}
          </div>
        </div>
        </div>
      </section>
    </div>
  );
}
