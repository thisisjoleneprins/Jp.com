/**
 * Newsletter (Phase 5A): public, non-secret constants shared by the footer form, the confirmation page and the server.
 * Collection keys are stable; labels come from the published settings. Consent wording is versioned: the version a
 * reader saw is stored with their request, so changing the wording means adding a new version here.
 */
import type { CollectionKey } from './schema';

export const COLLECTION_KEYS = ['beyond-two-worlds', 'beyond-the-work'] as const satisfies readonly CollectionKey[];

export const CONSENT_VERSION = '2026-12-11';
export const CONSENT_TEXTS: Record<string, string> = {
  '2026-12-11':
    'By confirming, you agree that Jolene Prins may email you when she publishes a new story in the collections you chose. Every email lets you change your choices or unsubscribe.',
};

/** Shown under the footer form (plain language version of the consent above). */
export const FORM_NOTE = 'We’ll send a link to confirm. You only get the collections you choose, and every email lets you change them or unsubscribe.';

export const isCollectionKey = (v: unknown): v is CollectionKey => typeof v === 'string' && (COLLECTION_KEYS as readonly string[]).includes(v);

/** A privacy-notice link is only rendered when it is a site path or an https URL. */
export const safePrivacyHref = (v: string | undefined) => (v && /^(\/(?!\/)|https:\/\/)[^\s"'<>]*$/.test(v) ? v : undefined);

/** Outcome codes for the sign-up and confirmation screens. Messages never contain an address or token. */
export const STATUS_MESSAGES = {
  'check-email': { title: 'Check your inbox', text: 'If that address can receive our emails, a link to confirm your subscription is on its way. It works for 48 hours. Nothing is sent to you until you confirm.' },
  invalid: { title: 'Please check the form', text: 'Enter a valid email address and choose at least one collection.' },
  limited: { title: 'Please try again later', text: 'There have been too many sign-ups from this connection. Please wait a little and try again.' },
  'send-failed': { title: 'We couldn’t send the email', text: 'Something went wrong on our side while sending your confirmation link. Please try again in a few minutes.' },
  off: { title: 'Sign-up isn’t open yet', text: 'The newsletter isn’t taking new subscriptions at the moment.' },
  confirmed: { title: 'You’re subscribed', text: 'Thank you for confirming. You’ll receive an email when a new story is published in the collections you chose. Every email has a link to change your choices or unsubscribe.' },
  used: { title: 'This link has already been used', text: 'This confirmation link has been used. If you’d like to change what you receive, use the link at the bottom of any newsletter email, or sign up again in the footer.' },
  expired: { title: 'This link has expired', text: 'Confirmation links work for 48 hours. Sign up again in the footer and we’ll send you a new one.' },
  'link-invalid': { title: 'This link isn’t valid', text: 'The link may be incomplete or out of date. Sign up again in the footer and we’ll send you a new one.' },
  retry: { title: 'Almost there', text: 'We’ve saved your confirmation, but couldn’t finish setting up your subscription. Please open the link in your email again in a few minutes to finish. You won’t receive anything until this is complete.' },
  busy: { title: 'Almost there', text: 'We’re still finishing a request for this address. Please open the link in your email again in a minute.' },
  stale: { title: 'Please sign up again', text: 'Your email preferences changed after this request was made, so we didn’t apply it. If you’d like to receive these stories, sign up again in the footer.' },
  unavailable: { title: 'Please try again later', text: 'The newsletter can’t confirm subscriptions at the moment. Your link still works until it expires.' },
} as const;
export type StatusCode = keyof typeof STATUS_MESSAGES;
export const isStatusCode = (v: unknown): v is StatusCode => typeof v === 'string' && Object.hasOwn(STATUS_MESSAGES, v);
