import type { CookieFinding } from './cookies.ts';
import type { Category, Severity } from './providers.ts';
import type { Finding, Phase, ScanResult } from './scan.ts';

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: '🔴 kritisch',
  review: '🟡 prüfen',
  info: '⚪ Hinweis',
};

const CATEGORY_LABEL: Record<Category, string> = {
  tracking: 'Tracking und Werbung',
  fonts: 'Schriften',
  maps: 'Karten',
  media: 'Videos und Medien',
  cdn: 'Fremder Server (CDN)',
  security: 'Schutz vor Bots',
  consent: 'Einwilligungs-Tool',
  platform: 'Baukasten oder Shop-System',
  service: 'Dienst eines Drittanbieters',
  unknown: 'Unbekannt',
};

const ADVICE: Partial<Record<Category, string>> = {
  fonts: 'Schriften lokal auf dem eigenen Server einbinden. Dann geht keine IP-Adresse an den Anbieter (vgl. LG München I, 20.01.2022, 3 O 17493/20 zu Google Fonts).',
  maps: 'Karte erst nach einem Klick laden (Zwei-Klick-Lösung) oder ein Bild der Karte mit Link zum Routenplaner zeigen.',
  media: 'Videos erst nach einem Klick laden (Zwei-Klick-Lösung) oder selbst hosten. Auch youtube-nocookie.com überträgt beim Laden Daten an Google.',
  tracking: 'Erst nach der Einwilligung laden. Das Skript muss vom Einwilligungs-Tool freigegeben werden, etwa über eine Sperre im Tag Manager, die erst nach der Zustimmung auslöst.',
  cdn: 'Die Datei selbst hosten. Dann entfällt die Übertragung an einen fremden Server.',
  security: 'Prüfen, ob der Dienst in der Datenschutzerklärung steht und eine Rechtsgrundlage hat. Wenn möglich erst beim Absenden eines Formulars laden.',
  service: 'In der Datenschutzerklärung nennen und prüfen, ob ein Vertrag zur Auftragsverarbeitung besteht und ob der Dienst vor der Einwilligung laden muss.',
  unknown: 'Herausfinden, was dieser Dienst macht und ob er ohne Einwilligung laden darf.',
};

const CONSENT_MODE_ADVICE =
  'Die Seite nutzt den erweiterten Consent Mode. Google-Skripte laden schon ohne Einwilligung und senden Messdaten ohne Cookies. Ob das ohne Einwilligung erlaubt ist, ist umstritten, weil § 25 TDDDG auch das Auslesen von Informationen aus dem Gerät erfasst. Der einfache Modus (Basic) lädt Google-Skripte erst nach der Zustimmung.';

const FONTS_FROM_MAPS =
  'Google Fonts lädt hier nur auf Seiten mit Google Maps. Die Karte holt die Schrift Roboto selbst nach. Dann reicht es, die Karte erst nach einem Klick zu laden.';

/** True if Google Fonts only shows up on pages that also load Google Maps. */
export function fontsFromMaps(result: ScanResult): boolean {
  const fonts = result.findings.filter((f) => f.key === 'google-fonts');
  const mapPages = new Set(result.findings.filter((f) => f.key === 'google-maps').flatMap((f) => f.pages));
  return fonts.length > 0 && fonts.every((f) => f.pages.every((p) => mapPages.has(p)));
}

function esc(text: string): string {
  return text.replace(/\|/g, '\\|');
}

function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname + u.search || '/';
  } catch {
    return url;
  }
}

function count(findings: { severity: Severity }[], severity: Severity): number {
  return findings.filter((f) => f.severity === severity).length;
}

export function describeConsentMode(states: string[]): string {
  if (states.length === 0) return '';
  const granted = states.filter((s) => s !== 'G100');
  if (granted.length === 0) return ' · Consent Mode: abgelehnt (G100)';
  return ` · **Consent Mode meldet Zustimmung (${granted.join(', ')})**`;
}

function findingTable(findings: Finding[]): string[] {
  if (findings.length === 0) return ['Keine Anfragen an fremde Server.', ''];
  const lines = ['| Bewertung | Anbieter | Art | Server | Seiten | Anfragen | Beispiel |', '|---|---|---|---|---|---|---|'];
  for (const f of findings) {
    const pages = f.pages.map(pathOf).slice(0, 3).join(', ') + (f.pages.length > 3 ? ` (+${f.pages.length - 3})` : '');
    lines.push(
      `| ${SEVERITY_LABEL[f.severity]} | ${esc(f.provider)}${describeConsentMode(f.consentMode)} | ${CATEGORY_LABEL[f.category]} | ${esc(f.hosts.join(', '))} | ${esc(pages)} | ${f.requests} | \`${esc(f.example)}\` |`,
    );
  }
  lines.push('');
  return lines;
}

function cookieTable(cookies: CookieFinding[]): string[] {
  if (cookies.length === 0) return ['Keine Cookies gesetzt.', ''];
  const order: Record<Severity, number> = { critical: 0, review: 1, info: 2 };
  const sorted = [...cookies].sort((a, b) => order[a.severity] - order[b.severity] || a.name.localeCompare(b.name));
  const lines = ['| Bewertung | Cookie | Zuordnung | Domain |', '|---|---|---|---|'];
  for (const c of sorted) {
    lines.push(`| ${SEVERITY_LABEL[c.severity]} | \`${esc(c.name)}\` | ${esc(c.label)} | ${esc(c.domain)} |`);
  }
  lines.push('');
  return lines;
}

function phaseFindings(result: ScanResult, phase: Phase): Finding[] {
  return result.findings.filter((f) => f.phase === phase);
}

export function renderMarkdown(result: ScanResult): string {
  const before = phaseFindings(result, 'before-consent');
  const after = phaseFindings(result, 'after-reject');
  const host = new URL(result.finalUrl).hostname;
  const date = new Date(result.scannedAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });
  const out: string[] = [];

  out.push(`# DSGVO-Prüfung: ${host}`, '');
  out.push(`Geprüft am ${date} · Startseite \`${result.finalUrl}\` · ${result.pages.length} Seiten`, '');
  out.push('> Technische Prüfung, keine Rechtsberatung. Ein Bericht ohne Befund heißt nicht, dass die Seite rechtskonform ist. Er zeigt nur, was ein Browser beim Besuch an fremde Server geschickt hat.', '');

  out.push('## Ergebnis', '');
  out.push('| | 🔴 kritisch | 🟡 prüfen | ⚪ Hinweis |', '|---|---|---|---|');
  out.push(`| Vor der Einwilligung | ${count(before, 'critical')} | ${count(before, 'review')} | ${count(before, 'info')} |`);
  if (result.banner.clicked) {
    out.push(`| Nach „Ablehnen“ | ${count(after, 'critical')} | ${count(after, 'review')} | ${count(after, 'info')} |`);
  }
  out.push(`| Cookies vor der Einwilligung | ${count(result.cookies.beforeConsent, 'critical')} | ${count(result.cookies.beforeConsent, 'review')} | ${count(result.cookies.beforeConsent, 'info')} |`);
  if (result.banner.clicked) {
    out.push(`| Neue Cookies nach „Ablehnen“ | ${count(result.cookies.afterReject, 'critical')} | ${count(result.cookies.afterReject, 'review')} | ${count(result.cookies.afterReject, 'info')} |`);
  }
  out.push('');

  out.push('## 1. Vor der Einwilligung', '');
  out.push('Ein neuer Besucher öffnet die Seiten und berührt das Cookie-Banner nicht.', '');
  out.push(...findingTable(before));
  out.push('**Cookies**', '');
  out.push(...cookieTable(result.cookies.beforeConsent));

  out.push('## 2. Nach „Ablehnen“', '');
  const b = result.banner;
  if (!b.clicked && b.detectedCmp) {
    out.push(`Einwilligungs-Tool erkannt (${b.detectedCmp}), aber kein Knopf zum Ablehnen sichtbar. Manche Tools zeigen automatisierten Browsern kein Banner. Dann zeigt Phase 1 nur, was ohne Banner passiert, nicht was echte Besucher erleben. **Von Hand prüfen.**`, '');
  } else if (!b.clicked) {
    out.push('Kein Knopf zum Ablehnen gefunden. Entweder hat die Seite kein Banner, oder das Ablehnen liegt hinter „Einstellungen“ oder in einer Form, die das Werkzeug nicht erkennt. **Von Hand prüfen.**', '');
  } else {
    const how = b.method === 'cmp-selector' ? `erkannt als ${b.cmp}` : 'erkannt über die Beschriftung';
    const where = b.frameUrl ? ` in einem eingebetteten Rahmen (\`${b.frameUrl}\`)` : '';
    out.push(`Geklickt: „${esc(b.buttonText || '?')}“ (${how}${where}). Danach wurden dieselben Seiten noch einmal geladen.`, '');
    out.push(...findingTable(after));
    out.push('**Neue Cookies nach „Ablehnen“**', '');
    out.push(...cookieTable(result.cookies.afterReject));
  }

  const problemCategories = new Set(
    [...result.findings, ...result.cookies.beforeConsent, ...result.cookies.afterReject]
      .filter((f) => f.severity !== 'info')
      .map((f) => f.category),
  );
  const advice = [...problemCategories].filter((c) => ADVICE[c]);
  const consentMode = result.findings.some((f) => f.consentMode.length > 0);
  if (advice.length > 0 || consentMode) {
    out.push('## Was zu tun ist', '');
    for (const c of advice) out.push(`- **${CATEGORY_LABEL[c]}:** ${ADVICE[c]}${c === 'fonts' && fontsFromMaps(result) ? ` ${FONTS_FROM_MAPS}` : ''}`);
    if (consentMode) out.push(`- **Google Consent Mode:** ${CONSENT_MODE_ADVICE}`);
    out.push('');
  }

  out.push('## Geprüfte Seiten', '');
  for (const page of result.pages) out.push(`- \`${page}\``);
  out.push('');
  if (result.errors.length > 0) {
    out.push('## Fehler beim Laden', '');
    for (const e of result.errors) out.push(`- ${esc(e)}`);
    out.push('');
  }

  out.push('## Methode', '');
  out.push('Chromium ohne gespeicherte Daten, Sprache Deutsch, Zeitzone Berlin. Jede Seite wird geladen, bis zum Ende gescrollt und kurz abgewartet. Bewertet wird jede Anfrage an eine fremde Domain. Phase 2 startet mit einem neuen Besucher, klickt „Ablehnen“ und lädt dieselben Seiten erneut. Was ein Server mit den Daten macht, sieht das Werkzeug nicht.', '');
  out.push(`_${result.tool}_`, '');
  return out.join('\n');
}

export function hasCritical(result: ScanResult): boolean {
  return (
    result.findings.some((f) => f.severity === 'critical') ||
    result.cookies.beforeConsent.some((c) => c.severity === 'critical') ||
    result.cookies.afterReject.some((c) => c.severity === 'critical')
  );
}
