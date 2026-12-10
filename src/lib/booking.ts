/**
 * Coaching bookings (Phase 4). Two supported providers; the deployment's event URL decides which one is used:
 *  - Calendly  https://calendly.com/<account>/<event>
 *    (Google / Outlook / Exchange calendars; Calendly accepts no NEW iCloud connections since 20 Aug 2024)
 *  - Cal.com   https://cal.com/<account>/<event>  or  https://cal.com/team/<team>/<event>
 *    (also connects Apple iCloud Calendar with an Apple ID + app-specific password — the Apple Calendar route)
 * Configured per deployment, never in editable content: BOOKING_ENABLED ("true") + BOOKING_EVENT_URL. Read at request
 * time; on Vercel a change needs a redeploy (which also starts a fresh page cache). Missing/invalid → booking off.
 */
import { getSecret } from 'astro:env/server';

export type ProviderId = 'calendly' | 'calcom';
export interface Provider {
  id: ProviderId; name: string; script: string; privacy: string;
  /** Origin of the provider's booking frame (for its messages). */
  frameOrigin: string;
}
export const PROVIDERS: Record<ProviderId, Provider> = {
  calendly: { id: 'calendly', name: 'Calendly', script: 'https://assets.calendly.com/assets/external/widget.js', privacy: 'https://calendly.com/privacy', frameOrigin: 'https://calendly.com' },
  calcom: { id: 'calcom', name: 'Cal.com', script: 'https://app.cal.com/embed/embed.js', privacy: 'https://cal.com/privacy', frameOrigin: 'https://cal.com' },
};
export const DEFAULT_INTAKE_HREF = '/contact#coaching';

const SEG = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const RESERVED: Record<ProviderId, Set<string>> = {
  calendly: new Set(['app', 'd', 'login', 'signup', 'event_types', 'api', 's', 'integrations', 'pages', 'blog', 'help', 'resources', 'pricing']),
  calcom: new Set(['d', 'apps', 'api', 'auth', 'booking', 'bookings', 'embed', 'settings', 'availability', 'event-types', 'video', 'signup', 'login', 'docs', 'help', 'blog', 'pricing', 'workflows', 'routing-forms', 'insights', 'org']),
};

export interface Event { provider: Provider; url: string; /** Cal.com "calLink" (path without the leading slash). */ calLink?: string }

/** One event type of a supported provider: https, exact host, the provider's event path, no query or fragment. */
export function parseEventUrl(raw: string | undefined): Event | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password || u.search || u.hash) return null;
  const parts = u.pathname.replace(/\/$/, '').split('/').slice(1);
  if (!parts.every((p) => SEG.test(p))) return null;
  if (u.hostname === 'calendly.com') {
    if (parts.length !== 2 || RESERVED.calendly.has(parts[0].toLowerCase())) return null;
    return { provider: PROVIDERS.calendly, url: `https://calendly.com/${parts.join('/')}` };
  }
  if (u.hostname === 'cal.com') {
    const team = parts.length === 3 && parts[0] === 'team';
    if (!(parts.length === 2 || team) || (!team && RESERVED.calcom.has(parts[0].toLowerCase()))) return null;
    const calLink = parts.join('/');
    return { provider: PROVIDERS.calcom, url: `https://cal.com/${calLink}`, calLink };
  }
  return null;
}
/** @deprecated kept for older callers: Calendly-only check. */
export const validEventUrl = (raw: string | undefined) => { const e = parseEventUrl(raw); return e?.provider.id === 'calendly' ? e.url : null; };

export type BookingConfig = ({ enabled: true } & Event) | { enabled: false; reason: 'off' | 'missing' | 'invalid' };

let warned = false;
export function bookingConfig(): BookingConfig {
  const flag = (getSecret('BOOKING_ENABLED') ?? '').trim().toLowerCase();
  if (flag !== 'true') return { enabled: false, reason: 'off' };
  const raw = getSecret('BOOKING_EVENT_URL');
  if (!raw?.trim()) return { enabled: false, reason: 'missing' };
  const event = parseEventUrl(raw);
  if (!event) {
    if (!warned) { console.warn('booking: BOOKING_EVENT_URL is not a single Calendly or Cal.com event URL — booking stays off'); warned = true; }
    return { enabled: false, reason: 'invalid' };
  }
  return { enabled: true, ...event };
}

/** Intake CTAs still pointing at the default enquiry go to the booking section; edited destinations are kept. */
export const intakeHref = (href: string, cfg: BookingConfig) => (cfg.enabled && href === DEFAULT_INTAKE_HREF ? '#book' : href);
