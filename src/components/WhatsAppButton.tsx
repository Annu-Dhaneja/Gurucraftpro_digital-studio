import { useEffect, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { WhatsappSettings } from '../shared/types.ts';

interface WhatsAppButtonProps {
  settings: WhatsappSettings;
  contextType?: 'general' | 'service' | 'product' | 'invitation';
  contextTitle?: string;
  currentPath: string;
  studioName?: string;
  fallbackPhone?: string;
  open?: boolean;
  onToggleOpen?: () => void;
  onClose?: () => void;
}

const QUICK_TOPICS = [
  {
    id: 'cover',
    label: 'Book Cover',
    text: 'Hello Gurucraftpro, I would like to commission a custom book cover design.',
  },
  {
    id: 'invitation',
    label: 'Invitation',
    text: 'Hello Gurucraftpro, I would like to discuss a custom wedding or event invitation suite.',
  },
  {
    id: 'product',
    label: 'Custom Product',
    text: 'Hello Gurucraftpro, I need pricing and details for custom-made stationery products.',
  },
];

export function buildWhatsAppUrl(params: {
  phoneNumber: string;
  message: string;
}): string | null {
  const digits = params.phoneNumber.replace(/[^\d]/g, '');
  if (!digits || digits.length < 7) return null;
  const text = encodeURIComponent(params.message);
  return `https://wa.me/${digits}?text=${text}`;
}

export function resolveWhatsAppMessage(
  settings: WhatsappSettings,
  contextType: 'general' | 'service' | 'product' | 'invitation' = 'general',
  contextTitle?: string,
  currentPath = '/',
  studioName = 'Gurucraftpro'
): string {
  const pageUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${currentPath}` : currentPath;
  let template = settings.defaultMessage;
  if (contextType === 'service' && contextTitle) {
    template = settings.serviceMessageTemplate || settings.defaultMessage;
  } else if (contextType === 'product' && contextTitle) {
    template = settings.productMessageTemplate || settings.defaultMessage;
  } else if (contextType === 'invitation' && contextTitle) {
    template = settings.invitationMessageTemplate || settings.defaultMessage;
  }

  return template
    .replace(/\{\{title\}\}/g, contextTitle || studioName)
    .replace(/\{\{url\}\}/g, pageUrl);
}

export function WhatsAppButton({
  settings,
  contextType = 'general',
  contextTitle,
  currentPath,
  studioName = 'Gurucraftpro',
  fallbackPhone = '',
  open: controlledOpen,
  onToggleOpen,
  onClose,
}: WhatsAppButtonProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [minimized, setMinimized] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && sessionStorage.getItem('gc_wa_minimized') === '1';
    } catch {
      return false;
    }
  });

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    } else if (next !== controlledOpen) {
      if (!next && onClose) onClose();
      else if (onToggleOpen) onToggleOpen();
    }
  };

  const defaultResolved = resolveWhatsAppMessage(
    settings,
    contextType,
    contextTitle,
    currentPath,
    studioName
  );
  const [customMessage, setCustomMessage] = useState(defaultResolved);

  useEffect(() => {
    setCustomMessage(defaultResolved);
  }, [defaultResolved]);

  if (!settings?.enabled) return null;

  const activePhone = settings.phoneNumber || fallbackPhone || '';
  const href = buildWhatsAppUrl({
    phoneNumber: activePhone,
    message: customMessage || defaultResolved,
  });

  if (!href) return null;

  const handleTrack = () => {
    if (!settings.trackInquiries) return;
    apiFetch('/api/whatsapp/track', {
      method: 'POST',
      json: {
        contextType,
        contextLabel: contextTitle || 'WhatsApp Toggle Concierge',
        pagePath: currentPath,
        messagePreview: customMessage || defaultResolved,
      },
    }).catch(() => {
      // non-blocking inquiry logging
    });
  };

  const toggleMinimized = (next: boolean) => {
    setMinimized(next);
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('gc_wa_minimized', next ? '1' : '0');
      }
    } catch {
      // ignore storage access errors in restricted preview sandboxes
    }
    if (next) setOpen(false);
  };

  const isLeft = settings.position === 'bottom-left';
  const posClass = isLeft ? 'left-5 items-start' : 'right-5 items-end';

  return (
    <div className={`fixed bottom-5 ${posClass} z-40 flex flex-col gap-2.5 print:hidden`}>
      {isOpen && (
        <div
          role="dialog"
          aria-label={`${studioName} WhatsApp Concierge`}
          className="gc-swipe-up w-80 sm:w-[340px] overflow-hidden rounded-xl border border-[#D4AF37]/45 bg-white dark:bg-[#121719] shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 bg-[#121719] px-4 py-3 text-[#F5F0E6] border-b border-[#D4AF37]/28">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#171D20] text-[#D4AF37] border border-[#D4AF37]/35">
                <MessageCircle className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-sm font-semibold leading-tight">
                  {studioName} WhatsApp
                </p>
                <p className="text-[10px] text-[#DFC089] tracking-wide">
                  {settings.availabilityText || 'Mon–Sat · Studio Concierge'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp concierge"
              className="rounded-md p-1 text-[#DFD9CE] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-4 space-y-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#6E685D] dark:text-[#B5AFA4] mb-1.5">
                Quick Inquiry Topics
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TOPICS.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setCustomMessage(topic.text)}
                    className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-1 text-[11px] font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#8E6822] dark:hover:border-[#D4AF37] cursor-pointer"
                  >
                    {topic.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="gc-whatsapp-message"
                className="block text-[11px] font-medium text-[#4B463D] dark:text-[#B5AFA4] mb-1"
              >
                Your Message
              </label>
              <textarea
                id="gc-whatsapp-message"
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0]/60 dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#8E6822] dark:focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => toggleMinimized(true)}
                className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] hover:underline cursor-pointer"
              >
                Minimize launcher
              </button>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleTrack}
                className="royal-cta-primary gc-swipe-glow inline-flex items-center gap-1.5 rounded-md bg-[#121719] hover:bg-[#1E2528] dark:bg-[#D4AF37] dark:text-[#0A0D0E] dark:hover:bg-[#E2C05B] px-4 py-2 text-xs font-medium text-[#F5F0E6] transition-colors"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Open WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {!minimized ? (
        <button
          type="button"
          onClick={() => (onToggleOpen ? onToggleOpen() : setOpen(!isOpen))}
          aria-expanded={isOpen}
          aria-label={`Toggle ${studioName} WhatsApp concierge`}
          title={settings.availabilityText || 'Toggle WhatsApp Studio'}
          className="royal-cta-primary gc-whatsapp-glow gc-swipe-glow group inline-flex items-center gap-2.5 rounded-full border border-[#D4AF37]/60 bg-[#121719] px-4 py-3 text-xs font-medium text-[#F5F0E6] shadow-sm transition-colors hover:bg-[#1E2528] dark:bg-[#D4AF37] dark:text-[#0A0D0E] dark:hover:bg-[#E2C05B] cursor-pointer"
        >
          <span className="inline-flex h-2 w-2 shrink-0 rounded-full bg-[#DFC089] dark:bg-[#0A0D0E]" />
          <MessageCircle className="h-4 w-4 shrink-0 text-[#D4AF37] dark:text-[#0A0D0E]" />
          <span className="whitespace-nowrap">
            {isOpen ? 'Close WhatsApp' : 'WhatsApp Studio'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => toggleMinimized(false)}
          aria-label="Show WhatsApp launcher"
          title="Restore WhatsApp launcher"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D4AF37]/60 bg-[#121719] text-[#D4AF37] shadow-sm transition-colors hover:bg-[#1E2528] dark:bg-[#D4AF37] dark:text-[#0A0D0E] cursor-pointer"
        >
          <MessageCircle className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
