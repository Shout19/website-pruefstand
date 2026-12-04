// Known third-party services and how a request to them is rated when it
// happens before consent or after the visitor clicked "reject".

export type Category =
  | 'tracking'
  | 'fonts'
  | 'maps'
  | 'media'
  | 'cdn'
  | 'security'
  | 'consent'
  | 'platform'
  | 'service'
  | 'unknown';

export type Severity = 'critical' | 'review' | 'info';

export interface Provider {
  id: string;
  name: string;
  category: Category;
  /** Registrable domains or hostnames. A host matches itself and all subdomains. '*' matches any host. */
  hosts: string[];
  /** Optional path prefixes. If set, the path must start with one of them. */
  paths?: string[];
  /** Optional pattern for the path, e.g. a tracker script that can live on any host. */
  pathPattern?: RegExp;
  /** Overrides the default severity of the category. */
  severity?: Severity;
}

export const CATEGORY_SEVERITY: Record<Category, Severity> = {
  tracking: 'critical',
  fonts: 'critical',
  maps: 'critical',
  media: 'critical',
  cdn: 'review',
  security: 'review',
  service: 'review',
  unknown: 'review',
  consent: 'info',
  platform: 'info',
};

export const PROVIDERS: Provider[] = [
  // Path-specific entries first, they are more precise than host-only ones.
  { id: 'matomo', name: 'Matomo', category: 'tracking', hosts: ['*'], pathPattern: /\/(piwik|matomo)\.(js|php)$/ },
  { id: 'google-maps', name: 'Google Maps', category: 'maps', hosts: ['google.com', 'google.de'], paths: ['/maps'] },
  { id: 'recaptcha', name: 'Google reCAPTCHA', category: 'security', hosts: ['google.com', 'gstatic.com', 'recaptcha.net'], paths: ['/recaptcha'] },
  { id: 'google-analytics', name: 'Google Analytics', category: 'tracking', hosts: ['google.com'], paths: ['/g/collect'] },
  { id: 'google-ads', name: 'Google Ads', category: 'tracking', hosts: ['google.com', 'google.de'], paths: ['/ccm/collect', '/pagead', '/ads/'] },
  { id: 'meta-pixel', name: 'Meta Pixel', category: 'tracking', hosts: ['facebook.com'], paths: ['/tr'] },

  // Fonts
  { id: 'google-fonts', name: 'Google Fonts', category: 'fonts', hosts: ['fonts.googleapis.com', 'fonts.gstatic.com'] },
  { id: 'adobe-fonts', name: 'Adobe Fonts (Typekit)', category: 'fonts', hosts: ['use.typekit.net', 'p.typekit.net'] },
  { id: 'monotype-fonts', name: 'Monotype Fonts', category: 'fonts', hosts: ['fast.fonts.net'] },
  { id: 'bunny-fonts', name: 'Bunny Fonts', category: 'fonts', hosts: ['fonts.bunny.net'], severity: 'review' },
  { id: 'font-awesome', name: 'Font Awesome CDN', category: 'cdn', hosts: ['kit.fontawesome.com', 'ka-f.fontawesome.com', 'use.fontawesome.com'] },

  // Maps
  { id: 'google-maps', name: 'Google Maps', category: 'maps', hosts: ['maps.googleapis.com', 'maps.gstatic.com', 'maps.google.com', 'maps.google.de', 'places.googleapis.com'] },
  { id: 'mapbox', name: 'Mapbox', category: 'maps', hosts: ['mapbox.com'] },
  { id: 'openstreetmap', name: 'OpenStreetMap Tiles', category: 'maps', hosts: ['tile.openstreetmap.org', 'openstreetmap.org'], severity: 'review' },

  // Media
  { id: 'youtube', name: 'YouTube', category: 'media', hosts: ['youtube.com', 'youtube-nocookie.com', 'ytimg.com', 'googlevideo.com', 'youtu.be'] },
  { id: 'vimeo', name: 'Vimeo', category: 'media', hosts: ['vimeo.com', 'vimeocdn.com'] },
  { id: 'spotify', name: 'Spotify Embed', category: 'media', hosts: ['open.spotify.com', 'scdn.co'] },
  { id: 'instagram', name: 'Instagram Embed', category: 'media', hosts: ['instagram.com', 'cdninstagram.com'] },

  // Tracking and advertising
  { id: 'google-tag-manager', name: 'Google Tag Manager', category: 'tracking', hosts: ['googletagmanager.com'] },
  { id: 'google-analytics', name: 'Google Analytics', category: 'tracking', hosts: ['google-analytics.com', 'analytics.google.com'] },
  { id: 'google-ads', name: 'Google Ads', category: 'tracking', hosts: ['googleadservices.com', 'googlesyndication.com', 'doubleclick.net', 'adservice.google.com'] },
  { id: 'meta', name: 'Meta (Facebook)', category: 'tracking', hosts: ['connect.facebook.net', 'facebook.net'] },
  { id: 'tiktok', name: 'TikTok Pixel', category: 'tracking', hosts: ['analytics.tiktok.com', 'tiktokw.us'] },
  { id: 'linkedin', name: 'LinkedIn Insight', category: 'tracking', hosts: ['snap.licdn.com', 'px.ads.linkedin.com'] },
  { id: 'pinterest', name: 'Pinterest Tag', category: 'tracking', hosts: ['ct.pinterest.com', 's.pinimg.com'] },
  { id: 'x-ads', name: 'X (Twitter) Ads', category: 'tracking', hosts: ['static.ads-twitter.com', 'analytics.twitter.com', 'ads-api.x.com'] },
  { id: 'microsoft-ads', name: 'Microsoft Advertising', category: 'tracking', hosts: ['bat.bing.com'] },
  { id: 'clarity', name: 'Microsoft Clarity', category: 'tracking', hosts: ['clarity.ms'] },
  { id: 'hotjar', name: 'Hotjar', category: 'tracking', hosts: ['hotjar.com', 'hotjar.io'] },
  { id: 'klaviyo', name: 'Klaviyo', category: 'tracking', hosts: ['klaviyo.com'] },
  { id: 'hubspot', name: 'HubSpot', category: 'tracking', hosts: ['hs-scripts.com', 'hs-analytics.net', 'hsforms.net', 'hubspot.com'] },
  { id: 'shopify-analytics', name: 'Shopify Analytics', category: 'tracking', hosts: ['monorail-edge.shopifysvc.com'] },
  { id: 'matomo', name: 'Matomo', category: 'tracking', hosts: ['matomo.cloud', 'innocraft.cloud'] },
  { id: 'cloudflare-insights', name: 'Cloudflare Web Analytics', category: 'tracking', hosts: ['cloudflareinsights.com'], severity: 'review' },
  { id: 'plausible', name: 'Plausible Analytics', category: 'tracking', hosts: ['plausible.io'], severity: 'review' },

  // Other third-party services
  { id: 'sentry', name: 'Sentry (Fehlerüberwachung)', category: 'service', hosts: ['sentry-cdn.com', 'sentry.io'] },
  { id: 'firebase', name: 'Google Firebase', category: 'service', hosts: ['firebaseio.com', 'firebaseapp.com', 'identitytoolkit.googleapis.com', 'firestore.googleapis.com', 'securetoken.googleapis.com'] },

  // Public CDNs
  { id: 'jsdelivr', name: 'jsDelivr', category: 'cdn', hosts: ['cdn.jsdelivr.net'] },
  { id: 'unpkg', name: 'unpkg', category: 'cdn', hosts: ['unpkg.com'] },
  { id: 'cdnjs', name: 'cdnjs', category: 'cdn', hosts: ['cdnjs.cloudflare.com'] },
  { id: 'google-hosted-libraries', name: 'Google Hosted Libraries', category: 'cdn', hosts: ['ajax.googleapis.com'] },
  { id: 'jquery-cdn', name: 'jQuery CDN', category: 'cdn', hosts: ['code.jquery.com'] },
  { id: 'bootstrap-cdn', name: 'BootstrapCDN', category: 'cdn', hosts: ['stackpath.bootstrapcdn.com', 'maxcdn.bootstrapcdn.com'] },
  { id: 'gravatar', name: 'Gravatar', category: 'cdn', hosts: ['gravatar.com'] },

  // Security
  { id: 'hcaptcha', name: 'hCaptcha', category: 'security', hosts: ['hcaptcha.com'] },
  { id: 'turnstile', name: 'Cloudflare Turnstile', category: 'security', hosts: ['challenges.cloudflare.com'] },

  // Consent management platforms
  { id: 'cookiebot', name: 'Cookiebot', category: 'consent', hosts: ['cookiebot.com', 'cookiebot.eu'] },
  { id: 'usercentrics', name: 'Usercentrics', category: 'consent', hosts: ['usercentrics.eu', 'usercentrics.com'] },
  { id: 'onetrust', name: 'OneTrust', category: 'consent', hosts: ['cookielaw.org', 'onetrust.com', 'cookiepro.com'] },
  { id: 'consentmanager', name: 'consentmanager', category: 'consent', hosts: ['consentmanager.net', 'consensu.org'] },
  { id: 'cookieyes', name: 'CookieYes', category: 'consent', hosts: ['cdn-cookieyes.com', 'cookieyes.com'] },
  { id: 'iubenda', name: 'iubenda', category: 'consent', hosts: ['iubenda.com'] },
  { id: 'didomi', name: 'Didomi', category: 'consent', hosts: ['privacy-center.org', 'didomi.io'] },

  // Hosting platforms and site builders
  { id: 'shopify', name: 'Shopify', category: 'platform', hosts: ['cdn.shopify.com', 'shopifycdn.net', 'shopifycloud.com'] },
  { id: 'wix', name: 'Wix', category: 'platform', hosts: ['parastorage.com', 'wixstatic.com', 'wix.com', 'wixapps.net'] },
  { id: 'jimdo-stats', name: 'Jimdo Statistik', category: 'platform', hosts: ['jimdo.systems'], severity: 'review' },
  { id: 'jimdo', name: 'Jimdo', category: 'platform', hosts: ['jimdo.com', 'jimdocdn.com', 'jimstatic.com', 'jimcdn.com'] },
  { id: 'squarespace', name: 'Squarespace', category: 'platform', hosts: ['squarespace.com', 'squarespace-cdn.com'] },
  { id: 'webflow', name: 'Webflow', category: 'platform', hosts: ['webflow.com', 'website-files.com'] },
  { id: 'wordpress-com', name: 'WordPress.com', category: 'platform', hosts: ['wp.com'] },
];

function hostMatches(hostname: string, pattern: string): boolean {
  return hostname === pattern || hostname.endsWith('.' + pattern);
}

export function findProvider(url: URL): Provider | undefined {
  const host = url.hostname.toLowerCase();
  for (const provider of PROVIDERS) {
    if (!provider.hosts.some((h) => h === '*' || hostMatches(host, h))) continue;
    if (provider.paths && !provider.paths.some((p) => url.pathname.startsWith(p))) continue;
    if (provider.pathPattern && !provider.pathPattern.test(url.pathname)) continue;
    return provider;
  }
  return undefined;
}

export function severityOf(provider: Provider | undefined): Severity {
  if (!provider) return CATEGORY_SEVERITY.unknown;
  return provider.severity ?? CATEGORY_SEVERITY[provider.category];
}
