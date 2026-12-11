import {
  shouldIgnoreIncomingRequest,
  shouldIgnoreOutgoingRequest,
} from './posthog-tracing';

describe('posthog-tracing request filters', () => {
  describe('shouldIgnoreIncomingRequest', () => {
    it('ignores static Next.js assets, metadata files, and healthchecks', () => {
      expect(shouldIgnoreIncomingRequest({ url: '/_next/static/chunks/main.js' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/_next/image?url=%2Flogo.png&w=256&q=75' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/favicon.ico' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/robots.txt' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/sitemap.xml' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/api/health' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/api/health?verbose=1' })).toBe(true);
    });

    it('traces application routes and API endpoints', () => {
      expect(shouldIgnoreIncomingRequest({ url: '/dashboard' })).toBe(false);
      expect(shouldIgnoreIncomingRequest({ url: '/api/tenants-data?limit=50' })).toBe(false);
      expect(shouldIgnoreIncomingRequest({ url: undefined })).toBe(false);
    });
  });

  describe('shouldIgnoreOutgoingRequest', () => {
    it('ignores outgoing requests to PostHog ingest hosts', () => {
      expect(shouldIgnoreOutgoingRequest({ hostname: 'eu.i.posthog.com' })).toBe(true);
      expect(shouldIgnoreOutgoingRequest({ host: 'us.i.posthog.com:443' })).toBe(true);
      expect(shouldIgnoreOutgoingRequest({ hostname: 'app.posthog.com' })).toBe(true);
    });

    it('traces outgoing requests to Supabase and other external services', () => {
      expect(shouldIgnoreOutgoingRequest({ hostname: 'ocubnwzybybcbrhsnqqs.supabase.co' })).toBe(false);
      expect(shouldIgnoreOutgoingRequest({ host: 'api.stripe.com:443' })).toBe(false);
      expect(shouldIgnoreOutgoingRequest({})).toBe(false);
    });
  });
});
