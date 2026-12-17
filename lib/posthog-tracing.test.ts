import {
  initTracing,
  shouldIgnoreIncomingRequest,
  shouldIgnoreOutgoingRequest,
} from './posthog-tracing';

describe('posthog-tracing request filters', () => {
  describe('shouldIgnoreIncomingRequest', () => {
    it('ignores static Next.js assets, metadata files, and healthchecks', () => {
      expect(shouldIgnoreIncomingRequest({ url: '/_next/static/chunks/main.js' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/_next/image?url=%2Flogo.png&w=256&q=75' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: 'https://mietevo.de/_next/static/chunks/app.js' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/favicon.ico' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/robots.txt' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/sitemap.xml' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/api/health' })).toBe(true);
      expect(shouldIgnoreIncomingRequest({ url: '/api/health?verbose=1' })).toBe(true);
    });

    it('traces application routes and API endpoints', () => {
      expect(shouldIgnoreIncomingRequest({ url: '/dashboard' })).toBe(false);
      expect(shouldIgnoreIncomingRequest({ url: '/api/tenants-data?limit=50' })).toBe(false);
      expect(shouldIgnoreIncomingRequest({ url: '/api/healthcheck' })).toBe(false);
      expect(shouldIgnoreIncomingRequest({ url: undefined })).toBe(false);
    });
  });

  describe('shouldIgnoreOutgoingRequest', () => {
    it('ignores outgoing requests to PostHog ingest hosts', () => {
      expect(shouldIgnoreOutgoingRequest({ hostname: 'eu.i.posthog.com' })).toBe(true);
      expect(shouldIgnoreOutgoingRequest({ host: 'us.i.posthog.com:443' })).toBe(true);
      expect(shouldIgnoreOutgoingRequest({ hostname: 'app.posthog.com' })).toBe(true);
      expect(shouldIgnoreOutgoingRequest({ hostname: 'posthog.com' })).toBe(true);
    });

    it('traces outgoing requests to Supabase, IPv6 hosts, and other external services', () => {
      expect(shouldIgnoreOutgoingRequest({ hostname: 'ocubnwzybybcbrhsnqqs.supabase.co' })).toBe(false);
      expect(shouldIgnoreOutgoingRequest({ host: 'api.stripe.com:443' })).toBe(false);
      expect(shouldIgnoreOutgoingRequest({ host: '[::1]:3000' })).toBe(false);
      expect(shouldIgnoreOutgoingRequest({})).toBe(false);
    });
  });

  describe('initTracing', () => {
    it('does not enable NEXT_OTEL_VERBOSE', () => {
      const prevVerbose = process.env.NEXT_OTEL_VERBOSE;
      const prevKey = process.env.POSTHOG_API_KEY;
      const prevPublicKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
      delete process.env.NEXT_OTEL_VERBOSE;
      delete process.env.POSTHOG_API_KEY;
      delete process.env.NEXT_PUBLIC_POSTHOG_KEY;

      try {
        initTracing();
        expect(process.env.NEXT_OTEL_VERBOSE).toBeUndefined();
      } finally {
        if (prevVerbose !== undefined) process.env.NEXT_OTEL_VERBOSE = prevVerbose;
        if (prevKey !== undefined) process.env.POSTHOG_API_KEY = prevKey;
        if (prevPublicKey !== undefined) process.env.NEXT_PUBLIC_POSTHOG_KEY = prevPublicKey;
      }
    });
  });
});
