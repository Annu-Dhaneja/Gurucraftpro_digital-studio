import {
  Camera,
  Globe,
  Linkedin,
  MessageCircle,
  PlayCircle,
  Share2,
} from 'lucide-react';
import type { SocialLink } from '../shared/types.ts';

function SocialPlatformIcon({ platform }: { platform: string }) {
  const p = platform.toLowerCase();
  if (p.includes('instagram')) return <Camera className="h-4 w-4" />;
  if (p.includes('youtube')) return <PlayCircle className="h-4 w-4" />;
  if (p.includes('linkedin')) return <Linkedin className="h-4 w-4" />;
  if (p.includes('whatsapp')) return <MessageCircle className="h-4 w-4" />;
  if (p.includes('pinterest') || p.includes('facebook') || p === 'x' || p.includes('twitter')) {
    return <Share2 className="h-4 w-4" />;
  }
  return <Globe className="h-4 w-4" />;
}

export function SocialLinksRow({
  links,
  compact = false,
}: {
  links: SocialLink[];
  compact?: boolean;
}) {
  if (!links || links.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {links.map((link) => (
        <a
          key={link.id}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${link.label}${link.handle ? ` (${link.handle})` : ''}`}
          title={`${link.label}${link.handle ? ` · ${link.handle}` : ''}`}
          className={`inline-flex items-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] text-[#14181A] dark:text-[#F5F0E6] transition-colors hover:border-[#D4AF37] hover:text-[#8E6822] dark:hover:text-[#D4AF37] ${
            compact ? 'p-2' : 'px-3 py-1.5 text-xs font-medium'
          }`}
        >
          <SocialPlatformIcon platform={link.platform} />
          {!compact && <span>{link.label}</span>}
        </a>
      ))}
    </div>
  );
}
