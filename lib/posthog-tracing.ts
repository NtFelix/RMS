/**
 * PostHog Tracing (OpenTelemetry)
 *
 * Uses the full NodeSDK from @opentelemetry/sdk-node to register a
 * TracerProvider and auto-instrumentations so Next.js emits spans for
 * incoming requests, fetch calls, and rendering.  Spans are exported
 * to PostHog's OTLP /i/v1/traces endpoint.
 *
 * @see https://posthog.com/docs/tracing/start-here
 * @see https://nextjs.org/docs/app/guides/open-telemetry
 */

import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { diag, DiagLogLevel } from '@opentelemetry/api';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { MeterProvider } from '@opentelemetry/sdk-metrics';

import { SERVICE_NAME, POSTHOG_API_KEY, POSTHOG_HOST, getTracesEndpoint, getSdkResourceAttributes, registerShutdownHandler } from './otlp-utils';
import { posthogLogger } from './posthog-logger';
import { extractPostHogContextFromHeaders } from './posthog-context-extractor';
import '@supabase/supabase-js/tracing';

const safeStringify = (val: unknown): string => {
  if (val instanceof Error) {
    return val.stack || val.message;
  }
  if (typeof val === 'object' && val !== null) {
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }
  return String(val);
};

const createPostHogDiagLogger = () => {
  const log = (severity: 'debug' | 'info' | 'warn' | 'error') => (message: unknown, ...args: unknown[]) => {
    const text = typeof message === 'string' ? message : safeStringify(message);
    const formattedMessage = args.length > 0
      ? `${text} ${args.map(safeStringify).join(' ')}`
      : text;

    const consoleMethod = severity === 'error' ? console.error : severity === 'warn' ? console.warn : console.log;
    consoleMethod(`[OTel ${severity.toUpperCase()}] ${formattedMessage}`);

    // Skip sending the metrics-exporter informational message to PostHog.
    // It fires during SDK init before any span exists, so trace/span IDs
    // are always zero, creating noisy entries with no correlation value.
    if (text.includes('OTEL_METRICS_EXPORTER')) return;

    posthogLogger[severity](`[OTel] ${text}`, {
      'otel.message': text,
      'otel.args': args.length > 0 ? safeStringify(args) : undefined,
      'otel.diagnostic': true
    });
  };

  return {
    verbose: log('debug'),
    debug: log('debug'),
    info: log('info'),
    warn: log('warn'),
    error: log('error'),
  };
};

let diagLoggerConfigured = false;
let sdk: NodeSDK | null = null;

const IGNORED_INCOMING_PREFIXES = ['/_next/static', '/_next/image'];
const IGNORED_INCOMING_PATHS = new Set([
  '/favicon.ico',
  '/robots.txt',
  '/sitemap.xml',
  '/api/health',
]);

const POSTHOG_TARGET = (() => {
  try {
    const parsed = new URL(POSTHOG_HOST);
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return {
      hostname: parsed.hostname.toLowerCase(),
      pathPrefix: pathname && pathname !== '/' ? pathname : '',
    };
  } catch {
    return { hostname: 'eu.i.posthog.com', pathPrefix: '' };
  }
})();

function extractPathname(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl, 'http://localhost').pathname;
  } catch {
    return rawUrl.split('?')[0] ?? '';
  }
}

function extractHostname(rawHost: string): string {
  const trimmed = rawHost.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('[')) {
    return trimmed.replace(/]:\d+$/, ']').toLowerCase();
  }
  return (trimmed.split(':')[0] ?? '').toLowerCase();
}

/**
 * Skip tracing for static Next.js assets, metadata files, and healthchecks.
 */
export function shouldIgnoreIncomingRequest(request: { url?: string }): boolean {
  const pathname = extractPathname(request.url);
  if (!pathname) return false;
  if (IGNORED_INCOMING_PATHS.has(pathname)) return true;
  return IGNORED_INCOMING_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Skip tracing outgoing telemetry calls to PostHog itself.
 */
export function shouldIgnoreOutgoingRequest(request: {
  hostname?: string | null;
  host?: string | null;
  path?: string | null;
}): boolean {
  const hostname = extractHostname(request.hostname || request.host || '');
  if (!hostname) return false;
  if (hostname === 'posthog.com' || hostname.endsWith('.posthog.com')) {
    return true;
  }
  if (hostname === POSTHOG_TARGET.hostname) {
    if (!POSTHOG_TARGET.pathPrefix) return true;
    const reqPath = extractPathname(request.path ?? undefined);
    return reqPath === POSTHOG_TARGET.pathPrefix || reqPath.startsWith(`${POSTHOG_TARGET.pathPrefix}/`);
  }
  return false;
}

export function initTracing(): void {
  if (sdk) return;

  if (!diagLoggerConfigured) {
    diag.setLogger(createPostHogDiagLogger(), DiagLogLevel.INFO);
    diagLoggerConfigured = true;
  }

  // Prevent the SDK from creating a default PeriodicExportingMetricReader
  // that would try to export to localhost:4318 and fail.
  process.env.OTEL_METRICS_EXPORTER = 'none';

  const endpoint = getTracesEndpoint();

  console.log('[PostHog Tracing] 🚀 Initializing...', {
    serviceName: SERVICE_NAME,
    endpoint,
    hasApiKey: !!POSTHOG_API_KEY,
    environment: process.env.NODE_ENV || 'development'
  });

  if (!POSTHOG_API_KEY) {
    console.warn('[PostHog Tracing] ⚠️ POSTHOG_API_KEY not set — tracing disabled');
    return;
  }

  const exporter = new OTLPTraceExporter({
    url: endpoint,
    headers: {
      Authorization: `Bearer ${POSTHOG_API_KEY}`,
    },
  });

  // Built-in HTTP metrics are not exported: give the instrumentation a meter provider without a reader,
  // so this no longer depends on whether initMetrics() has registered the global provider yet.
  const httpInstrumentation = new HttpInstrumentation({
    ignoreIncomingRequestHook: shouldIgnoreIncomingRequest,
    ignoreOutgoingRequestHook: shouldIgnoreOutgoingRequest,
    requestHook: (span, request) => {
      try {
        // Inbound requests only: outgoing ClientRequests carry no client tracing headers.
        const headers = (request as { headers?: Record<string, string | string[] | undefined> }).headers;
        const { distinctId, sessionId } = extractPostHogContextFromHeaders(headers);
        if (distinctId) span.setAttribute('posthogDistinctId', distinctId);
        if (sessionId) span.setAttribute('sessionId', sessionId);
      } catch {
        // Silently ignore hook errors to prevent breaking request handling
      }
    },
  });
  httpInstrumentation.setMeterProvider(new MeterProvider());

  sdk = new NodeSDK({
    resource: resourceFromAttributes(getSdkResourceAttributes()),
    spanProcessors: [
      new BatchSpanProcessor({
        exporter,
        scheduledDelayMillis: 1000,
        exportTimeoutMillis: 10000,
        maxQueueSize: 1024,
        maxExportBatchSize: 128,
      }),
    ],
    instrumentations: [
      httpInstrumentation,
    ],
  });

  sdk.start();

  console.log('[PostHog Tracing] ✅ Initialized — exporting traces to', endpoint);

  registerShutdownHandler(shutdownTracing);
}

export async function shutdownTracing(): Promise<void> {
  if (sdk) {
    await sdk.shutdown();
    sdk = null;
  }
}
