export interface HeaderEntry {
  key: string;
  value: string;
}

export interface HeaderRule {
  source: string;
  headers: HeaderEntry[];
}

export const SECURITY_HEADERS: HeaderEntry[];
export const SECURITY_HEADERS_SOURCE: string;
export const ROBOTS_NOINDEX_SOURCE: string;
export const ROBOTS_NOINDEX_VALUE: string;
export function buildNextHeaders(options: { robotsIndexingEnabled: boolean }): HeaderRule[];

declare const securityHeadersConfig: {
  SECURITY_HEADERS: HeaderEntry[];
  SECURITY_HEADERS_SOURCE: string;
  ROBOTS_NOINDEX_SOURCE: string;
  ROBOTS_NOINDEX_VALUE: string;
  buildNextHeaders: typeof buildNextHeaders;
};

export default securityHeadersConfig;
