import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import type { CustomerPublic } from '../../components/CustomerAuthFields.tsx';
import { PromptSubNav } from '../../components/prompts/PromptSubNav.tsx';
import { RoyalCornerFlourishes } from '../../components/RoyalOrnament.tsx';
import { apiFetch } from '../../lib/api.ts';
import type { AiPrompt } from '../../shared/promptTypes.ts';

interface PromptBuilderPageProps {
  currentPath: string;
  customer: CustomerPublic | null;
  onNavigate: (path: string) => void;
}

const BUILDER_PLATFORMS = [
  'Midjourney',
  'Google Gemini',
  'ChatGPT',
  'Claude',
  'Sora',
  'Veo',
  'Adobe Firefly',
  'Leonardo AI',
];

const PURPOSES = [
  'Editorial Portrait Photography',
  'Luxury Product Commercial',
  'Cinematic Video / Drone Shot',
  'Brand Positioning & Launch Funnel',
  'Viral Social Reel Script',
  'Full-Stack Code Architecture',
];

const LIGHTING_PRESETS = [
  'Dual teal & warm peach rim light',
  'Golden dusk architectural shadow',
  'Volumetric caustic studio tabletop',
  'Soft editorial window gobo',
  'Twilight bioluminescent ambient glow',
];

const CAMERA_PRESETS = [
  'Hasselblad 85mm f/1.4 prime',
  '100mm macro commercial lens',
  'Anamorphic aerial dolly 24fps',
  'Leica 50mm APO-Summicron',
  'Isometric 35-degree 3D render',
];

export function PromptBuilderPage({
  currentPath,
  customer,
  onNavigate,
}: PromptBuilderPageProps) {
  const [platform, setPlatform] = useState('Midjourney');
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [subject, setSubject] = useState(
    'A visionary creative founder framed inside a minimalist glass design atelier'
  );
  const [lighting, setLighting] = useState(LIGHTING_PRESETS[0]);
  const [camera, setCamera] = useState(CAMERA_PRESETS[0]);
  const [palette, setPalette] = useState('Deep midnight navy, royal purple, soft peach highlights');
  const [aspectRatio, setAspectRatio] = useState('3:4');
  const [extraConstraints, setExtraConstraints] = useState(
    'Natural skin fidelity, crisp specular catchlights, zero plastic airbrushing'
  );
  const [customDraft, setCustomDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [matchingPrompts, setMatchingPrompts] = useState<AiPrompt[]>([]);

  const generatedPrompt = useMemo(() => {
    const isTextModel = ['ChatGPT', 'Claude'].includes(platform);
    if (isTextModel) {
      return `Act as a Senior Specialist for ${purpose}.\n\nContext & Subject:\n${subject}\n\nTone, Style & Visual Direction:\n${palette}; ${extraConstraints}\n\nDeliverable Requirements:\n1. Lead with a concrete executive thesis and 3 actionable hooks.\n2. Format outputs cleanly with numbered milestones and zero generic filler.\n3. Target Model Optimization: ${platform}.`;
    }

    const mjSuffix =
      platform === 'Midjourney' ? ` --ar ${aspectRatio} --style raw --stylize 190 --v 6.1` : '';
    const videoLine =
      platform === 'Sora' || platform === 'Veo'
        ? ' Continuous smooth camera motion, zero frame jitter, 24fps cinematic temporal coherence.'
        : '';

    return `[${platform} Direction · ${purpose}] ${subject}. Shot with ${camera}, illuminated by ${lighting}. Color palette grounded in ${palette}. ${extraConstraints}.${videoLine}${mjSuffix}`;
  }, [platform, purpose, subject, lighting, camera, palette, aspectRatio, extraConstraints]);

  const activeText = customDraft || generatedPrompt;

  useEffect(() => {
    const slug = platform.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    apiFetch<{ prompts: AiPrompt[] }>(`/api/prompts?platform=${encodeURIComponent(slug)}`)
      .then((res) => setMatchingPrompts((res.prompts || []).slice(0, 3)))
      .catch(() => setMatchingPrompts([]));
  }, [platform]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
      />

      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
            Interactive Prompt Engineering Workbench
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            AI Prompt Builder
          </h1>
          <p className="max-w-2xl text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            Assemble structured, parameter-accurate prompts across Midjourney, Google Gemini, ChatGPT, Claude, Sora, and Veo—and discover matching vault prompts below.
          </p>
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 rounded-xl bg-white/95 dark:bg-[#121719] p-6 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">AI Platform</label>
                <select
                  value={platform}
                  onChange={(e) => {
                    setPlatform(e.target.value);
                    setCustomDraft('');
                  }}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  {BUILDER_PLATFORMS.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Goal / Purpose</label>
                <select
                  value={purpose}
                  onChange={(e) => {
                    setPurpose(e.target.value);
                    setCustomDraft('');
                  }}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  {PURPOSES.map((pr) => (
                    <option key={pr} value={pr}>
                      {pr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Core Subject / Task Brief</label>
              <textarea
                rows={3}
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setCustomDraft('');
                }}
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Lighting &amp; Mood</label>
                <select
                  value={lighting}
                  onChange={(e) => {
                    setLighting(e.target.value);
                    setCustomDraft('');
                  }}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  {LIGHTING_PRESETS.map((lt) => (
                    <option key={lt} value={lt}>
                      {lt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Camera / Frame</label>
                <select
                  value={camera}
                  onChange={(e) => {
                    setCamera(e.target.value);
                    setCustomDraft('');
                  }}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  {CAMERA_PRESETS.map((cm) => (
                    <option key={cm} value={cm}>
                      {cm}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Color Palette</label>
                <input
                  type="text"
                  value={palette}
                  onChange={(e) => {
                    setPalette(e.target.value);
                    setCustomDraft('');
                  }}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Aspect Ratio</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => {
                    setAspectRatio(e.target.value);
                    setCustomDraft('');
                  }}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="3:4">3:4 Editorial Portrait</option>
                  <option value="4:3">4:3 Commercial</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="9:16">9:16 Vertical Reel</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Quality &amp; Negative Guardrails</label>
              <input
                type="text"
                value={extraConstraints}
                onChange={(e) => {
                  setExtraConstraints(e.target.value);
                  setCustomDraft('');
                }}
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Live Output Box */}
          <div className="lg:col-span-6 space-y-5">
            <div className="royal-marble-surface relative overflow-hidden rounded-xl p-6 text-[#F5F0E6] space-y-4 shadow-[0_18px_45px_rgba(0,0,0,0.45)]">
              <RoyalCornerFlourishes subtle />
              <div className="relative z-10 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#DFC089]">
                    <Wand2 className="h-4 w-4" />
                    <span>Live Constructed Prompt ({platform})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomDraft('')}
                    className="inline-flex items-center gap-1 text-[11px] text-[#DFD9CE] hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Sync Auto-Build</span>
                  </button>
                </div>

                <textarea
                  rows={9}
                  value={activeText}
                  onChange={(e) => setCustomDraft(e.target.value)}
                  aria-label="Assembled AI prompt text"
                  className="w-full rounded-lg border border-[#D4AF37]/25 bg-[#0A0D0E] p-4 font-mono text-xs leading-relaxed text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-[#B5AFA4] tabular-nums">
                    {activeText.length} characters · Ready for {platform}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="royal-cta-primary gc-swipe-glow inline-flex items-center gap-2 rounded-md bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied ? 'Copied Built Prompt' : 'Copy Built Prompt'}</span>
                  </button>
                </div>
              </div>
            </div>

            {matchingPrompts.length > 0 && (
              <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8E6822] dark:text-[#D4AF37]">
                  Pre-Calibrated {platform} Store Prompts
                </p>
                <div className="space-y-2">
                  {matchingPrompts.map((mp) => (
                    <button
                      key={mp.id}
                      type="button"
                      onClick={() => onNavigate(`/prompts/${mp.slug}`)}
                      className="flex w-full items-center justify-between rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3.5 py-2.5 text-left text-xs hover:bg-[#EFE9DA] dark:hover:bg-[#171D20] transition-colors cursor-pointer"
                    >
                      <span className="font-medium truncate pr-3">
                        <Sparkles className="inline h-3.5 w-3.5 mr-1.5 text-[#D4AF37]" />
                        {mp.title}
                      </span>
                      <span className="shrink-0 tabular-nums font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                        {mp.is_free === 1 ? 'Free' : `₹${mp.price}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
