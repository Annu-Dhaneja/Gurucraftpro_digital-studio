import { useEffect } from 'react';
import type { FaqItem, SeoSettings, SiteContentSettings } from '../shared/types.ts';

interface SeoManagerProps {
  pageTitle?: string;
  pageDescription?: string;
  pageKeywords?: string;
  ogImage?: string;
  canonicalPath: string;
  noindex?: boolean;
  seoSettings: SeoSettings;
  siteContent: SiteContentSettings;
  structuredData?: Array<Record<string, unknown>>;
  faqs?: FaqItem[];
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function SeoManager({
  pageTitle,
  pageDescription,
  pageKeywords,
  ogImage,
  canonicalPath,
  noindex = false,
  seoSettings,
  siteContent,
  structuredData = [],
  faqs = [],
}: SeoManagerProps) {
  useEffect(() => {
    const title = pageTitle || seoSettings.siteTitle || 'Gurucraftpro — Creative Design & Custom Studio';
    const description =
      pageDescription ||
      seoSettings.metaDescription ||
      'Bespoke book cover design, custom products, and invitation studio by Gurucraftpro.';
    const keywords = pageKeywords || seoSettings.keywords || '';

    document.title = title;
    setMetaTag('name', 'description', description);
    if (keywords) setMetaTag('name', 'keywords', keywords);

    const allowIndex = seoSettings.robotsIndex !== false && !noindex;
    setMetaTag('name', 'robots', allowIndex ? 'index, follow' : 'noindex, nofollow');

    const baseOrigin =
      seoSettings.canonicalBaseUrl && seoSettings.canonicalBaseUrl.startsWith('http')
        ? seoSettings.canonicalBaseUrl.replace(/\/+$/, '')
        : window.location.origin;
    const canonicalUrl = `${baseOrigin}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;

    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    setMetaTag('property', 'og:title', pageTitle || seoSettings.ogTitle || title);
    setMetaTag(
      'property',
      'og:description',
      pageDescription || seoSettings.ogDescription || description
    );
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:type', 'website');
    const resolvedOgImage = ogImage || seoSettings.ogImage;
    if (resolvedOgImage) {
      const absImg = resolvedOgImage.startsWith('http')
        ? resolvedOgImage
        : `${baseOrigin}${resolvedOgImage}`;
      setMetaTag('property', 'og:image', absImg);
      setMetaTag('name', 'twitter:image', absImg);
    }
    setMetaTag('name', 'twitter:title', pageTitle || seoSettings.ogTitle || title);
    setMetaTag('name', 'twitter:description', pageDescription || description);

    const resolvedFavicon = siteContent.faviconUrl || '/assets/aistudio/Selected_photo_260393ef.jfif';
    let iconEl = document.querySelector('link[rel="icon"]');
    if (!iconEl) {
      iconEl = document.createElement('link');
      iconEl.setAttribute('rel', 'icon');
      document.head.appendChild(iconEl);
    }
    iconEl.setAttribute('href', resolvedFavicon);

    let appleIconEl = document.querySelector('link[rel="apple-touch-icon"]');
    if (!appleIconEl) {
      appleIconEl = document.createElement('link');
      appleIconEl.setAttribute('rel', 'apple-touch-icon');
      document.head.appendChild(appleIconEl);
    }
    appleIconEl.setAttribute('href', resolvedFavicon);

    if (seoSettings.googleSiteVerification) {
      setMetaTag('name', 'google-site-verification', seoSettings.googleSiteVerification);
    }

    // Inject structured JSON-LD graph
    const graph: Array<Record<string, unknown>> = [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: siteContent.studioName || 'Gurucraftpro',
        parentOrganization: {
          '@type': 'Organization',
          name: siteContent.parentBrand || 'BookCraft Studio',
        },
        url: baseOrigin,
        email: siteContent.contactEmail,
        telephone: siteContent.contactPhone,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: siteContent.studioName || 'Gurucraftpro',
        url: baseOrigin,
      },
      ...structuredData.map((item) => ({
        '@context': 'https://schema.org',
        ...item,
      })),
    ];

    if (faqs.length > 0 && canonicalPath === '/') {
      graph.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer,
          },
        })),
      });
    }

    let ldScript = document.getElementById('bookcraft-jsonld') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'bookcraft-jsonld';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify(graph);
  }, [
    pageTitle,
    pageDescription,
    pageKeywords,
    ogImage,
    canonicalPath,
    noindex,
    seoSettings,
    siteContent,
    structuredData,
    faqs,
  ]);

  // Conditionally load GA4 only when configured by Admin
  useEffect(() => {
    const gaId = (seoSettings.ga4Id || '').trim();
    if (!gaId || !/^G-[A-Z0-9]+$/i.test(gaId)) return;
    if (document.getElementById('bookcraft-ga4')) return;
    const script = document.createElement('script');
    script.id = 'bookcraft-ga4';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
    document.head.appendChild(script);
    const inline = document.createElement('script');
    inline.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`;
    document.head.appendChild(inline);
  }, [seoSettings.ga4Id]);

  return null;
}
