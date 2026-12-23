// Volz API client: HMAC-SHA256 signing, per-endpoint rate limiting, and typed route helpers.
// Business logic (pricing, orders, statuses) intentionally lives in server.js.

'use strict';

const crypto = require('crypto');

// Documented Volz limits (requests per minute).
// The exact limit for `flight/calendar` is undocumented; 6/min is a conservative default.
const LIMITS = {
  'flight/availability': 15,
  'flight/price': 6,
  'flight/book': 3,
  'flight/upload-document': 3,
  'flight/calendar': 6,
};

// RFC 3986 encoding (matches Volz signature canonicalization rules).
function encodeParam(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (ch) =>
    '%' + ch.charCodeAt(0).toString(16).toUpperCase()
  );
}

// Build a canonically sorted query string: sorted by key, then by value.
function sortedQuery(params = {}) {
  return Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null)
    .flatMap(([key, value]) =>
      (Array.isArray(value) ? value : [value]).map((item) => [String(key), String(item)])
    )
    .sort((a, b) => {
      if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
      if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
      return 0;
    })
    .map(([key, value]) => `${encodeParam(key)}=${encodeParam(value)}`)
    .join('&');
}

// String to sign: METHOD \n PATHNAME (including /v1/...) \n SORTED_QUERY \n TIMESTAMP
function sign(secret, method, pathname, query, timestamp) {
  const payload = `${method}\n${pathname}\n${query}\n${timestamp}`;
  const digest = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `sha256=${digest}`;
}

// Extract a safe, short human-readable detail from an upstream Volz error response.
function extractUpstreamError(text, json) {
  const candidate =
    json?.message ||
    json?.error?.message ||
    (typeof json?.error === 'string' ? json.error : '') ||
    (Array.isArray(json?.errors)
      ? json.errors
          .map((item) => (typeof item === 'string' ? item : item?.message || item?.detail || ''))
          .filter(Boolean)
          .join(' | ')
      : '') ||
    json?.detail ||
    '';

  const cleaned = String(candidate || '').replace(/\s+/g, ' ').trim();
  if (cleaned) return cleaned.slice(0, 240);
  return '';
}

function createClient({ base, partnerId, secret, fail, timeoutMs = 60000, acceptLanguage = 'fr' }) {
  const normalizedBase = String(base).replace(/\/*$/, '/');
  const hits = Object.create(null);

  function throttle(endpoint, consume = true) {
    const limit = LIMITS[endpoint];
    if (!limit) throw fail(500, 'Unknown upstream endpoint: ' + endpoint);

    const now = Date.now();
    const windowHits = (hits[endpoint] || []).filter((ts) => now - ts < 60_000);
    hits[endpoint] = windowHits;

    if (windowHits.length >= limit) {
      throw fail(429, 'طلبات كثيرة، أعد المحاولة بعد دقيقة');
    }
    if (consume) {
      windowHits.push(now);
    }
  }

  async function call(method, endpoint, { body, query, ref, language } = {}) {
    throttle(endpoint);

    const url = new URL(endpoint, normalizedBase);
    const qs = sortedQuery(query);
    if (qs) url.search = qs; // Exactly the signed query string, in identical order

    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers = {
      'x-partner-id': partnerId,
      'x-timestamp': timestamp,
      'x-signature': sign(secret, method, url.pathname, qs, timestamp),
      'Accept-Language': language || acceptLanguage,
    };

    if (ref) headers['Volz-Request-Ref'] = ref;

    const isFormData = body instanceof FormData;
    if (body && !isFormData) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, {
      method,
      headers,
      body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Non-JSON response handled below.
    }

    if (!response.ok) {
      console.error('Volz API error', endpoint, response.status, text.slice(0, 500));
      const detail = extractUpstreamError(text, json);
      if (response.status === 400 && /timestamp.*expired/i.test(detail || text)) {
        console.error('Clock skew detected: sync the server clock with NTP (Volz allows ±300s).');
      }
      const err = fail(502, `رفض المزود الطلب (${response.status})`);
      err.upstream = response.status;
      if (detail) err.upstreamDetail = detail;
      throw err;
    }

    if (!json || typeof json !== 'object') {
      throw fail(502, 'رد غير مفهوم من المزود');
    }

    return {
      json,
      ref: response.headers.get('volz-request-ref') || ref,
    };
  }

  function pruneWindow(endpoint) {
    const now = Date.now();
    const windowHits = (hits[endpoint] || []).filter((ts) => now - ts < 60_000);
    hits[endpoint] = windowHits;
    return windowHits;
  }

  return {
    availability: (body, opts) => call('POST', 'flight/availability', { body, language: opts?.language }),
    price: (body, ref, opts) => call('POST', 'flight/price', { body, ref, language: opts?.language }),
    uploadDocument: (form, ref) => call('POST', 'flight/upload-document', { body: form, ref }),
    book: (body, ref) => call('POST', 'flight/book', { body, ref }),
    calendar: (body, opts) => call('POST', 'flight/calendar', { body, language: opts?.language }),
    canBook: () => throttle('flight/book', false),
    canUpload: () => throttle('flight/upload-document', false),
    uploadSlotsLeft: () => Math.max(0, LIMITS['flight/upload-document'] - pruneWindow('flight/upload-document').length),
    uploadRetryAfterSec: () => {
      const windowHits = pruneWindow('flight/upload-document');
      if (windowHits.length < LIMITS['flight/upload-document']) return 0;
      const oldest = Math.min(...windowHits);
      return Math.max(1, Math.ceil((oldest + 60_000 - Date.now()) / 1000));
    },
    canUploadCount: (count) => {
      const used = pruneWindow('flight/upload-document').length;
      if (used + count > LIMITS['flight/upload-document']) {
        throw fail(429, 'طلبات كثيرة، أعد المحاولة بعد دقيقة');
      }
    },
  };
}

module.exports = {
  createClient,
  sortedQuery,
  sign,
  LIMITS,
};
