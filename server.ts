import express from 'express';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Strict allowlist of trusted book-cover CDNs to prevent SSRF on image proxy
const ALLOWED_EXACT_HOSTS = new Set([
  'books.google.com',
  'books.googleusercontent.com',
  'lh3.googleusercontent.com',
  'covers.openlibrary.org',
  'archive.org',
]);

const ALLOWED_SUFFIX_HOSTS = [
  '.mzstatic.com',
  '.openlibrary.org',
  '.googleusercontent.com',
  '.archive.org',
];

function isAllowedCoverUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443') return null;

    const host = parsed.hostname.toLowerCase();
    // Explicitly reject IP literals and local/private hostnames
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host.includes(':')
    ) {
      return null;
    }

    if (ALLOWED_EXACT_HOSTS.has(host)) return parsed;
    if (ALLOWED_SUFFIX_HOSTS.some((suffix) => host.endsWith(suffix))) return parsed;
    return null;
  } catch {
    return null;
  }
}

interface CoverCandidateDto {
  id: string;
  title: string;
  author: string;
  source: string;
  imageUrl: string;
  proxyUrl: string;
  score: number;
  publisher?: string;
}

function normalizeTitleForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[《》「」『』【】\[\]()（）:：\-—_\s·.。,，!！?？]/g, '');
}

function scoreTitleMatch(queryTitle: string, candidateTitle: string, baseBoost: number): number {
  const q = normalizeTitleForMatch(queryTitle);
  const c = normalizeTitleForMatch(candidateTitle);
  if (!q || !c) return baseBoost;
  if (c === q) return baseBoost + 100;
  if (c.startsWith(q) || q.startsWith(c)) return baseBoost + 75;
  if (c.includes(q) || q.includes(c)) return baseBoost + 50;
  // Character overlap ratio
  let matched = 0;
  for (const ch of q) {
    if (c.includes(ch)) matched++;
  }
  return baseBoost + Math.round((matched / q.length) * 35);
}

async function searchGoogleBooks(title: string, author: string): Promise<CoverCandidateDto[]> {
  try {
    const qParts = [`intitle:${title}`];
    if (author && author !== '佚名') qParts.push(`inauthor:${author}`);
    const query = encodeURIComponent(qParts.join(' '));
    const url = `https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=8&printType=books`;
    let res = await fetch(url, {
      signal: AbortSignal.timeout(6500),
      headers: { Accept: 'application/json' },
    });

    // If strict intitle/inauthor yields nothing, retry broader title query
    let data = res.ok ? ((await res.json()) as { items?: Array<{ id?: string; volumeInfo?: Record<string, unknown> }> }) : { items: [] };
    if (!data.items || data.items.length === 0) {
      const fallbackUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(title)}&maxResults=8`;
      res = await fetch(fallbackUrl, {
        signal: AbortSignal.timeout(6500),
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        data = (await res.json()) as { items?: Array<{ id?: string; volumeInfo?: Record<string, unknown> }> };
      }
    }

    const candidates: CoverCandidateDto[] = [];
    for (const item of data.items || []) {
      const info = item.volumeInfo as {
        title?: string;
        authors?: string[];
        publisher?: string;
        imageLinks?: {
          extraLarge?: string;
          large?: string;
          medium?: string;
          thumbnail?: string;
          smallThumbnail?: string;
        };
      } | undefined;
      if (!info?.imageLinks) continue;

      let rawImg =
        info.imageLinks.extraLarge ||
        info.imageLinks.large ||
        info.imageLinks.medium ||
        info.imageLinks.thumbnail ||
        info.imageLinks.smallThumbnail;
      if (!rawImg) continue;

      // Upgrade to clean HTTPS high-res flat cover (remove curled page edge)
      rawImg = rawImg
        .replace(/^http:\/\//i, 'https://')
        .replace(/&edge=curl/gi, '')
        .replace(/zoom=1/gi, 'zoom=2');

      if (!isAllowedCoverUrl(rawImg)) continue;

      const candTitle = info.title || title;
      candidates.push({
        id: `gb-${item.id || Math.random().toString(36).slice(2, 8)}`,
        title: candTitle,
        author: info.authors?.join(' / ') || author || '佚名',
        source: 'Google Books 图书库',
        imageUrl: rawImg,
        proxyUrl: `/api/covers/proxy?url=${encodeURIComponent(rawImg)}`,
        score: scoreTitleMatch(title, candTitle, 25),
        publisher: info.publisher,
      });
    }
    return candidates;
  } catch {
    return [];
  }
}

async function searchItunesBooks(title: string, author: string): Promise<CoverCandidateDto[]> {
  try {
    const queryStr = author && author !== '佚名' ? `${title} ${author}` : title;
    const urls = [
      `https://itunes.apple.com/search?term=${encodeURIComponent(queryStr)}&media=ebook&limit=6&country=cn`,
      `https://itunes.apple.com/search?term=${encodeURIComponent(title)}&media=ebook&limit=6&country=us`,
    ];

    const responses = await Promise.allSettled(
      urls.map((u) =>
        fetch(u, {
          signal: AbortSignal.timeout(6500),
          headers: { Accept: 'application/json' },
        }).then((r) => (r.ok ? r.json() : { results: [] }))
      )
    );

    const seen = new Set<string>();
    const candidates: CoverCandidateDto[] = [];

    for (const r of responses) {
      if (r.status !== 'fulfilled') continue;
      const body = r.value as {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          artworkUrl100?: string;
        }>;
      };
      for (const item of body.results || []) {
        if (!item.artworkUrl100) continue;
        // Apple Books artwork supports clean high-res scaling
        const highRes = item.artworkUrl100
          .replace(/^http:\/\//i, 'https://')
          .replace(/100x100bb/i, '600x900bb');

        if (seen.has(highRes) || !isAllowedCoverUrl(highRes)) continue;
        seen.add(highRes);

        const candTitle = item.trackName || title;
        candidates.push({
          id: `apple-${item.trackId || Math.random().toString(36).slice(2, 8)}`,
          title: candTitle,
          author: item.artistName || author || '佚名',
          source: 'Apple Books 电子书库',
          imageUrl: highRes,
          proxyUrl: `/api/covers/proxy?url=${encodeURIComponent(highRes)}`,
          score: scoreTitleMatch(title, candTitle, 30),
        });
      }
    }
    return candidates;
  } catch {
    return [];
  }
}

async function searchOpenLibrary(title: string, author: string): Promise<CoverCandidateDto[]> {
  try {
    const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&limit=6&fields=key,title,author_name,cover_i`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6500),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      docs?: Array<{
        key?: string;
        title?: string;
        author_name?: string[];
        cover_i?: number;
      }>;
    };

    const candidates: CoverCandidateDto[] = [];
    for (const doc of data.docs || []) {
      if (!doc.cover_i) continue;
      const coverUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
      if (!isAllowedCoverUrl(coverUrl)) continue;
      const candTitle = doc.title || title;
      candidates.push({
        id: `ol-${doc.cover_i}`,
        title: candTitle,
        author: doc.author_name?.[0] || author || '佚名',
        source: 'Open Library 馆藏',
        imageUrl: coverUrl,
        proxyUrl: `/api/covers/proxy?url=${encodeURIComponent(coverUrl)}`,
        score: scoreTitleMatch(title, candTitle, 20),
      });
    }
    return candidates;
  } catch {
    return [];
  }
}

// ============================================================================
// Safe Outbound Guard & Z-Library EAPI Proxy Helpers (for Self-Hosted Usage)
// ============================================================================

const MAX_ZLIB_BOOK_BYTES = 50 * 1024 * 1024; // 50 MB ebook safety cap
const MAX_ZLIB_COVER_BYTES = 6 * 1024 * 1024; // 6 MB cover safety cap
const ZLIB_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// Ordered candidate Z-Library entrypoints used when user does not manually specify a mirror URL.
// Put direct EAPI-accessible mirrors first to avoid anti-bot redirect walls on cloud IPs.
const BUILTIN_ZLIB_ENTRYPOINTS = [
  'https://z-lib.gd',
  'https://z-lib.fm',
  'https://z-library.sk',
  'https://1lib.sk',
  'https://singlelogin.re',
];

function describeNetworkError(err: unknown): string {
  if (!err || typeof err !== 'object') return '网络请求异常';
  const e = err as {
    name?: string;
    message?: string;
    code?: string;
    cause?: { code?: string; message?: string; name?: string };
  };
  const code = (e.cause?.code || e.code || '').toUpperCase();
  const name = e.name || e.cause?.name || '';
  const msg = e.cause?.message || e.message || '';

  if (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    code === 'ETIMEDOUT' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    code === 'UND_ERR_HEADERS_TIMEOUT' ||
    code === 'UND_ERR_BODY_TIMEOUT'
  ) {
    return `连接超时（${code || 'ETIMEDOUT'}）`;
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return `域名 DNS 解析失败（${code}）`;
  }
  if (code === 'ECONNREFUSED') {
    return '目标服务器拒绝连接（ECONNREFUSED）';
  }
  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET' || code === 'EPIPE') {
    return `网络连接被重置（${code}）`;
  }
  if (
    code.startsWith('CERT_') ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'ERR_TLS_CERT_ALTNAME_INVALID'
  ) {
    return `HTTPS 证书校验失败（${code}）`;
  }
  if (code) {
    return `网络异常（${code}）`;
  }
  return msg ? `网络异常（${msg.slice(0, 80)}）` : '网络请求异常';
}

function formatHostForMsg(origin: string): string {
  try {
    return new URL(origin).hostname;
  } catch {
    return origin;
  }
}

async function resolveZLibCandidateOrigins(
  customMirror: unknown
): Promise<{ origins: string[]; isCustom: boolean } | { error: string }> {
  const rawCustom = typeof customMirror === 'string' ? customMirror.trim() : '';
  if (rawCustom) {
    const normalized = await normalizeMirrorOrigin(rawCustom);
    if (!normalized) {
      return { error: '请输入有效的 HTTPS 公网网址（域名无法解析或不支持内网/IP 地址）' };
    }
    return { origins: [normalized], isCustom: true };
  }

  const envRaw = (process.env.ZLIB_DEFAULT_MIRRORS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const combined = [...envRaw, ...BUILTIN_ZLIB_ENTRYPOINTS];
  const seen = new Set<string>();
  const validList: string[] = [];
  for (const item of combined) {
    const normalized = await normalizeMirrorOrigin(item);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      validList.push(normalized);
    }
  }
  return { origins: validList, isCustom: false };
}

/**
 * Lightweight EAPI JSON reachability probe for a candidate mirror origin.
 * Ensures we never switch from a working mirror to a DiamWall/Cloudflare-blocked domain.
 */
async function isOriginEapiHealthy(
  origin: string,
  userId: string,
  userKey: string
): Promise<boolean> {
  const probe = await fetchWithSafeRedirects(`${origin}/eapi/user/profile`, {
    method: 'GET',
    headers: {
      ...buildZLibAuthHeaders(userId, userKey),
      Referer: `${origin}/`,
    },
    timeoutMs: 4500,
    trustedAuthOrigin: origin,
  });
  if ('error' in probe || !probe.response.ok) return false;
  try {
    const text = await probe.response.text();
    if (detectBotBlock(probe.response.status, probe.response.headers, text)) return false;
    const json = JSON.parse(text) as Record<string, unknown>;
    return json.success !== 0;
  } catch {
    return false;
  }
}

/**
 * Extracts an account's assigned Personal Domain from login/profile JSON or /eapi/info/domains,
 * but ONLY adopts it after verifying live EAPI JSON reachability so a working origin is never replaced
 * with a DiamWall/Cloudflare-blocked domain.
 */
async function discoverPersonalDomainOrigin(
  data: Record<string, unknown>,
  finalUrl: string,
  workingOrigin: string,
  userId: string,
  userKey: string
): Promise<string> {
  const userObj = (data.user && typeof data.user === 'object'
    ? data.user
    : {}) as Record<string, unknown>;

  const rawCandidates: unknown[] = [
    userObj.personal_domain,
    userObj.personalDomain,
    userObj.domain,
    data.personal_domain,
    data.personalDomain,
    data.domain,
  ];

  if (Array.isArray(data.domains)) {
    for (const d of data.domains) {
      if (typeof d === 'string') rawCandidates.push(d);
      else if (d && typeof d === 'object' && 'domain' in d) {
        rawCandidates.push((d as Record<string, unknown>).domain);
      }
    }
  }

  try {
    const redirectedOrigin = new URL(finalUrl).origin;
    if (redirectedOrigin !== workingOrigin) {
      rawCandidates.push(redirectedOrigin);
    }
  } catch {
    // ignore invalid finalUrl
  }

  // Test at most 2 distinct candidate origins; only switch if the candidate genuinely passes EAPI JSON probe
  const checked = new Set<string>([workingOrigin]);
  let testedCount = 0;
  for (const raw of rawCandidates) {
    if (testedCount >= 2) break;
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const normalized = await normalizeMirrorOrigin(raw);
    if (!normalized || checked.has(normalized)) continue;
    checked.add(normalized);
    testedCount++;
    if (await isOriginEapiHealthy(normalized, userId, userKey)) {
      return normalized;
    }
  }

  return workingOrigin;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const v = net.isIP(ip);
  if (v === 4) return isPrivateOrReservedIpv4(ip);
  if (v !== 6) return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIP(mapped) === 4) return isPrivateOrReservedIpv4(mapped);
    return true;
  }
  if (ip === '::' || ip === '::1') return true;
  // Unique local fc00::/7 (fc.. or fd..), link-local fe80::/10 (fe8..feb), multicast ff..
  if (
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe8') ||
    ip.startsWith('fe9') ||
    ip.startsWith('fea') ||
    ip.startsWith('feb') ||
    ip.startsWith('ff')
  ) {
    return true;
  }
  return false;
}

/**
 * Validates that a URL is strict HTTPS (port 443), non-IP public hostname,
 * and every DNS-resolved address is strictly a public routable IP.
 */
async function validateSafePublicHttpsUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443') return null;

    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost') ||
      net.isIP(host) !== 0 ||
      host.includes(':')
    ) {
      return null;
    }

    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

async function normalizeMirrorOrigin(rawMirror: unknown): Promise<string | null> {
  if (typeof rawMirror !== 'string') return null;
  const trimmed = rawMirror.trim();
  if (!trimmed || trimmed.length > 512) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed.replace(/^http:\/\//i, 'https://')
    : `https://${trimmed}`;
  const validated = await validateSafePublicHttpsUrl(candidate);
  if (!validated) return null;
  return validated.origin;
}

function sanitizeCredentialToken(value: unknown, maxLen = 128): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const str = String(value).trim();
  if (!str || str.length > maxLen) return '';
  // Strip any CR/LF or semicolon characters to prevent header/cookie injection
  if (/[\r\n;,]/.test(str)) return '';
  return str;
}

function buildZLibAuthHeaders(userId?: string, userKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': ZLIB_BROWSER_UA,
    Accept: 'application/json, text/plain, */*',
  };
  if (userId && userKey) {
    headers['remix-userid'] = userId;
    headers['remix-userkey'] = userKey;
    headers['Cookie'] = `remix_userid=${userId}; remix_userkey=${userKey}`;
  }
  return headers;
}

function detectBotBlock(status: number, headers: Headers, bodyText: string): string | null {
  const lower = bodyText.slice(0, 2000).toLowerCase();
  const setCookieHeader = (headers.get('set-cookie') || '').toLowerCase();

  if (
    lower.includes('diamwall') ||
    lower.includes('cdn.diamwall.com') ||
    lower.includes('/.well-known/diamwall/') ||
    setCookieHeader.includes('__diamwall=')
  ) {
    return 'DiamWall 防护拦截';
  }
  if (
    headers.get('cf-mitigated') ||
    lower.includes('just a moment...') ||
    lower.includes('cf-browser-verification') ||
    lower.includes('challenge-platform') ||
    lower.includes('cloudflare')
  ) {
    return 'Cloudflare 人机验证拦截';
  }
  if (status === 403 || status === 429 || status === 503) {
    const ct = (headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      return '站点防护网关拦截（返回 HTML 页面）';
    }
  }
  return null;
}

function maskEmailAddress(email?: string): string | undefined {
  if (!email || !email.includes('@')) return undefined;
  const [local, domain] = email.split('@');
  if (!local || !domain) return undefined;
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

function getRawSetCookieHeaders(resp: Response): string[] {
  const rawCookies: string[] = [];
  const getSetCookie = (resp.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof getSetCookie === 'function') {
    rawCookies.push(...getSetCookie.call(resp.headers));
  } else {
    const combined = resp.headers.get('set-cookie');
    if (combined) rawCookies.push(combined);
  }
  return rawCookies;
}

function extractCookiesFromResponse(resp: Response): { userId?: string; userKey?: string } {
  const rawCookies = getRawSetCookieHeaders(resp);
  let userId: string | undefined;
  let userKey: string | undefined;
  for (const cookieStr of rawCookies) {
    const idM = cookieStr.match(/remix_userid=([^;\s,]+)/i);
    if (idM?.[1]) userId = idM[1];
    const keyM = cookieStr.match(/remix_userkey=([^;\s,]+)/i);
    if (keyM?.[1]) userKey = keyM[1];
  }
  return { userId, userKey };
}

function parseCookieHeaderMap(cookieHeader?: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k && v) map.set(k, v);
  }
  return map;
}

function mergeSameOriginSetCookies(cookieMap: Map<string, string>, resp: Response): void {
  const rawCookies = getRawSetCookieHeaders(resp);
  for (const line of rawCookies) {
    const firstSegment = line.split(';')[0] || '';
    const eq = firstSegment.indexOf('=');
    if (eq <= 0) continue;
    const k = firstSegment.slice(0, eq).trim();
    const v = firstSegment.slice(eq + 1).trim();
    if (k && !/[\r\n;,]/.test(k) && !/[\r\n;,]/.test(v)) {
      cookieMap.set(k, v);
    }
  }
}

/**
 * Fetches an HTTPS URL with manual redirects (max 4 hops).
 * Re-validates every redirect target through DNS public IP guard,
 * preserves same-origin cookies across 307/302 challenge redirects,
 * and strictly strips sensitive auth headers/cookies whenever crossing origins.
 */
async function fetchWithSafeRedirects(
  initialUrl: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    trustedAuthOrigin?: string;
  }
): Promise<
  | { response: Response; finalUrl: string }
  | { error: string; status: number; code?: 'MIRROR_UNREACHABLE' | 'CLOUDFLARE_CHALLENGE' | 'UPSTREAM_ERROR' }
> {
  const firstValidated = await validateSafePublicHttpsUrl(initialUrl);
  if (!firstValidated) {
    return {
      error: '目标地址不符合 HTTPS 公网安全校验规则或 DNS 解析失败',
      status: 400,
      code: 'MIRROR_UNREACHABLE',
    };
  }

  let currentUrl = firstValidated.toString();
  let currentOrigin = firstValidated.origin;
  let method = options.method || 'GET';
  let body = options.body;
  const initialCookieHeader = options.headers?.['Cookie'] || options.headers?.['cookie'];
  let sameOriginCookies = parseCookieHeaderMap(initialCookieHeader);
  let lastRedirectStatus = 0;
  let sawDiamWallCookie = false;

  for (let hop = 0; hop < 4; hop++) {
    const hopHeaders: Record<string, string> = { ...(options.headers || {}) };
    delete hopHeaders['Cookie'];
    delete hopHeaders['cookie'];

    if (options.trustedAuthOrigin && currentOrigin !== options.trustedAuthOrigin) {
      delete hopHeaders['remix-userid'];
      delete hopHeaders['remix-userkey'];
    } else if (sameOriginCookies.size > 0) {
      hopHeaders['Cookie'] = Array.from(sameOriginCookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }

    let resp: Response;
    try {
      resp = await fetch(currentUrl, {
        method,
        headers: hopHeaders,
        body: method === 'POST' ? body : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
      });
    } catch (err) {
      return {
        error: `${formatHostForMsg(currentOrigin)} ${describeNetworkError(err)}`,
        status: 502,
        code: 'MIRROR_UNREACHABLE',
      };
    }

    if (resp.status >= 300 && resp.status < 400) {
      lastRedirectStatus = resp.status;
      const rawCookies = getRawSetCookieHeaders(resp);
      if (rawCookies.some((c) => c.toLowerCase().includes('__diamwall='))) {
        sawDiamWallCookie = true;
      }

      const location = resp.headers.get('location');
      if (!location) {
        return { response: resp, finalUrl: currentUrl };
      }
      let resolved: string;
      try {
        resolved = new URL(location, currentUrl).toString();
      } catch {
        return {
          error: `HTTP ${resp.status} · 上游返回了无效的重定向地址`,
          status: 502,
          code: 'UPSTREAM_ERROR',
        };
      }

      const checked = await validateSafePublicHttpsUrl(resolved);
      if (!checked) {
        return {
          error: `HTTP ${resp.status} · 重定向目标未通过公网安全校验`,
          status: 403,
          code: 'UPSTREAM_ERROR',
        };
      }

      if (checked.origin === currentOrigin) {
        mergeSameOriginSetCookies(sameOriginCookies, resp);
      } else {
        // Never leak cookies across origins
        sameOriginCookies = new Map<string, string>();
      }

      currentUrl = checked.toString();
      currentOrigin = checked.origin;
      if (resp.status === 301 || resp.status === 302 || resp.status === 303) {
        method = 'GET';
        body = undefined;
      }
      continue;
    }

    return { response: resp, finalUrl: currentUrl };
  }

  if (sawDiamWallCookie) {
    return {
      error: `HTTP ${lastRedirectStatus || 307} · ${formatHostForMsg(currentOrigin)} 触发 DiamWall 重定向拦截`,
      status: 403,
      code: 'CLOUDFLARE_CHALLENGE',
    };
  }
  return {
    error: `HTTP ${lastRedirectStatus || 302} · ${formatHostForMsg(currentOrigin)} 重定向次数过多`,
    status: 502,
    code: 'UPSTREAM_ERROR',
  };
}

async function readLimitedBytes(
  resp: Response,
  maxBytes: number
): Promise<{ buffer: Buffer } | { tooLarge: true }> {
  const declaredLen = Number(resp.headers.get('content-length') || '0');
  if (declaredLen > maxBytes) {
    return { tooLarge: true };
  }
  if (!resp.body) {
    const ab = await resp.arrayBuffer();
    if (ab.byteLength > maxBytes) return { tooLarge: true };
    return { buffer: Buffer.from(ab) };
  }

  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { tooLarge: true };
      }
      chunks.push(value);
    }
  }
  return { buffer: Buffer.concat(chunks, total) };
}

function parseProfileQuota(data: Record<string, unknown>): {
  emailMasked?: string;
  userName?: string;
  downloadsToday?: number;
  dailyLimit?: number;
} {
  const userObj = (data.user && typeof data.user === 'object' ? data.user : data) as Record<
    string,
    unknown
  >;
  const email = typeof userObj.email === 'string' ? userObj.email : undefined;
  const name = typeof userObj.name === 'string' ? userObj.name : undefined;
  const downloadsToday =
    typeof userObj.downloads_today === 'number'
      ? userObj.downloads_today
      : typeof userObj.downloadsToday === 'number'
      ? userObj.downloadsToday
      : undefined;
  const dailyLimit =
    typeof userObj.downloads_limit === 'number'
      ? userObj.downloads_limit
      : typeof userObj.downloadsLimit === 'number'
      ? userObj.downloadsLimit
      : undefined;

  return {
    emailMasked: maskEmailAddress(email),
    userName: name,
    downloadsToday,
    dailyLimit,
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Search online book covers across Google Books, Apple Books, and Open Library
  app.get('/api/covers/search', async (req, res) => {
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const rawAuthor = typeof req.query.author === 'string' ? req.query.author.trim() : '';

    if (!rawTitle || rawTitle.length > 120) {
      res.status(400).json({ error: '请输入有效的小说名称（1–120字）' });
      return;
    }

    const safeAuthor = rawAuthor.slice(0, 80);

    try {
      const [gbList, appleList, olList] = await Promise.all([
        searchGoogleBooks(rawTitle, safeAuthor),
        searchItunesBooks(rawTitle, safeAuthor),
        searchOpenLibrary(rawTitle, safeAuthor),
      ]);

      // Merge, deduplicate by imageUrl, and sort by relevance score descending
      const seenUrls = new Set<string>();
      const merged: CoverCandidateDto[] = [];
      for (const item of [...appleList, ...gbList, ...olList]) {
        if (seenUrls.has(item.imageUrl)) continue;
        seenUrls.add(item.imageUrl);
        merged.push(item);
      }

      merged.sort((a, b) => b.score - a.score);

      res.json({
        query: rawTitle,
        total: merged.length,
        candidates: merged.slice(0, 8),
      });
    } catch {
      res.status(502).json({ error: '联网搜索封面暂不可用，可使用本地排版封面' });
    }
  });

  // Secure image proxy so browser Canvas can read image bytes and transcode to Kindle JPEG
  app.get('/api/covers/proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const validatedUrl = isAllowedCoverUrl(rawUrl);
    if (!validatedUrl) {
      res.status(400).json({ error: '不允许的封面图片来源地址' });
      return;
    }

    try {
      // Follow at most 3 redirects, re-validating every redirect target against the allowlist
      let currentUrl = validatedUrl.toString();
      let upstreamRes: Response | null = null;

      for (let hop = 0; hop < 4; hop++) {
        const resp = await fetch(currentUrl, {
          redirect: 'manual',
          signal: AbortSignal.timeout(9000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; KsoftEbookConverter/1.0)',
            Accept: 'image/jpeg,image/png,image/webp,*/*;q=0.8',
          },
        });

        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          if (!location) break;
          const resolved = new URL(location, currentUrl).toString();
          const checked = isAllowedCoverUrl(resolved);
          if (!checked) {
            res.status(403).json({ error: '封面重定向地址不在安全白名单中' });
            return;
          }
          currentUrl = checked.toString();
          continue;
        }

        upstreamRes = resp;
        break;
      }

      if (!upstreamRes || !upstreamRes.ok) {
        res.status(404).json({ error: '无法拉取目标封面图片' });
        return;
      }

      const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedMime.some((m) => contentType.startsWith(m))) {
        res.status(415).json({ error: '返回资源不是有效的位图封面格式' });
        return;
      }

      const contentLen = Number(upstreamRes.headers.get('content-length') || '0');
      if (contentLen > 6 * 1024 * 1024) {
        res.status(413).json({ error: '封面图片体积超过 6MB 限制' });
        return;
      }

      const arrayBuf = await upstreamRes.arrayBuffer();
      if (arrayBuf.byteLength > 6 * 1024 * 1024 || arrayBuf.byteLength < 100) {
        res.status(413).json({ error: '封面图片体积异常' });
        return;
      }

      res.setHeader('Content-Type', contentType.split(';')[0]);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).json({ error: '拉取在线封面超时或失败' });
    }
  });

  // ==========================================================================
  // Z-Library Self-Hosted Proxy Endpoints (EAPI + Safe Outbound Guard)
  // ==========================================================================

  // 1. Login via email + password (auto-probes built-in entrypoints if mirrorOrigin is omitted)
  app.post('/api/zlib/login', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password || email.length > 160 || password.length > 200) {
      res.status(400).json({ code: 'AUTH_INVALID', error: '请输入完整的邮箱与密码' });
      return;
    }

    const candidatesRes = await resolveZLibCandidateOrigins(req.body?.mirrorOrigin);
    if ('error' in candidatesRes) {
      res.status(400).json({ code: 'INVALID_MIRROR', error: candidatesRes.error });
      return;
    }
    if (candidatesRes.origins.length === 0) {
      res.status(502).json({
        code: 'MIRROR_UNREACHABLE',
        error: '内置入口 DNS 解析失败，请手动指定可用的 Z-Library 网址',
      });
      return;
    }

    const formBody = new URLSearchParams({ email, password }).toString();
    const timeoutPerTry = candidatesRes.isCustom ? 15000 : 8000;
    let firstFailure: { status: number; code: string; error: string } | null = null;
    let sawBotBlock: { status: number; error: string } | null = null;

    for (const candidateOrigin of candidatesRes.origins) {
      const hostLabel = formatHostForMsg(candidateOrigin);
      try {
        const result = await fetchWithSafeRedirects(`${candidateOrigin}/eapi/user/login`, {
          method: 'POST',
          headers: {
            ...buildZLibAuthHeaders(),
            'Content-Type': 'application/x-www-form-urlencoded',
            Origin: candidateOrigin,
            Referer: `${candidateOrigin}/`,
          },
          body: formBody,
          timeoutMs: timeoutPerTry,
          trustedAuthOrigin: candidateOrigin,
        });

        if ('error' in result) {
          if (result.code === 'CLOUDFLARE_CHALLENGE' && !sawBotBlock) {
            sawBotBlock = { status: result.status, error: result.error };
          }
          if (!firstFailure) {
            firstFailure = {
              status: result.status,
              code: result.code || 'MIRROR_UNREACHABLE',
              error: result.error,
            };
          }
          continue;
        }

        const text = await result.response.text();
        const blockReason = detectBotBlock(result.response.status, result.response.headers, text);
        if (blockReason) {
          const errMsg = `HTTP ${result.response.status} · ${hostLabel} 触发 ${blockReason}`;
          if (!sawBotBlock) sawBotBlock = { status: 403, error: errMsg };
          if (!firstFailure) {
            firstFailure = { status: 403, code: 'CLOUDFLARE_CHALLENGE', error: errMsg };
          }
          continue;
        }

        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(text) as Record<string, unknown>;
        } catch {
          const ct = (result.response.headers.get('content-type') || '未知类型').split(';')[0];
          const errMsg = `HTTP ${result.response.status} · ${hostLabel} 登录接口返回非 JSON 数据（${ct}）`;
          if (!firstFailure) {
            firstFailure = { status: 502, code: 'UPSTREAM_ERROR', error: errMsg };
          }
          continue;
        }

        const cookieTokens = extractCookiesFromResponse(result.response);
        const userObj = (data.user && typeof data.user === 'object'
          ? data.user
          : {}) as Record<string, unknown>;

        const userId = sanitizeCredentialToken(userObj.id ?? cookieTokens.userId);
        const userKey = sanitizeCredentialToken(
          userObj.remix_userkey ?? userObj.userkey ?? cookieTokens.userKey
        );

        // Stop immediately on invalid account credentials rather than retrying across other mirrors
        if (result.response.status === 401 || data.success === 0 || !userId || !userKey) {
          const msg =
            typeof data.error === 'string' && data.error.trim()
              ? data.error.trim()
              : '邮箱或密码错误，请检查后重试';
          res.status(401).json({ code: 'AUTH_INVALID', error: msg });
          return;
        }

        const resolvedOrigin = candidatesRes.isCustom
          ? candidateOrigin
          : await discoverPersonalDomainOrigin(
              data,
              result.finalUrl,
              candidateOrigin,
              userId,
              userKey
            );
        const quota = parseProfileQuota(data);

        res.json({
          mirrorOrigin: resolvedOrigin,
          userId,
          userKey,
          emailMasked: quota.emailMasked || maskEmailAddress(email),
          userName: quota.userName,
          downloadsToday: quota.downloadsToday,
          dailyLimit: quota.dailyLimit,
          verifiedAt: Date.now(),
        });
        return;
      } catch (err) {
        if (!firstFailure) {
          firstFailure = {
            status: 502,
            code: 'MIRROR_UNREACHABLE',
            error: `${hostLabel} ${describeNetworkError(err)}`,
          };
        }
        continue;
      }
    }

    if (candidatesRes.isCustom && firstFailure) {
      res.status(firstFailure.status).json({
        code: firstFailure.code,
        error: firstFailure.error,
      });
      return;
    }

    if (sawBotBlock) {
      res.status(403).json({
        code: 'CLOUDFLARE_CHALLENGE',
        error: `${sawBotBlock.error}，请尝试手动指定个人网址或切换 Cookie 凭据登录`,
      });
      return;
    }

    res.status(firstFailure?.status || 502).json({
      code: firstFailure?.code || 'MIRROR_UNREACHABLE',
      error: firstFailure?.error || '所有内置入口均不可达，请手动指定可用的 Z-Library 网址',
    });
  });

  // 2. Verify Cookie credentials / fetch account profile & daily quota.
  // Supports strictMirror (for explicit mirror switching) and allowFallback (for auto-healing stale domains).
  app.post('/api/zlib/verify', async (req, res) => {
    const userId = sanitizeCredentialToken(req.body?.userId);
    const userKey = sanitizeCredentialToken(req.body?.userKey);
    if (!userId || !userKey) {
      res.status(400).json({
        code: 'AUTH_INVALID',
        error: '请输入有效的 remix_userid 与 remix_userkey',
      });
      return;
    }

    const strictMirror = req.body?.strictMirror === true;
    const allowFallback = req.body?.allowFallback === true && !strictMirror;

    const candidatesRes = await resolveZLibCandidateOrigins(req.body?.mirrorOrigin);
    if ('error' in candidatesRes) {
      res.status(400).json({ code: 'INVALID_MIRROR', error: candidatesRes.error });
      return;
    }

    let originsToTry = [...candidatesRes.origins];
    if (allowFallback && candidatesRes.isCustom) {
      const builtinRes = await resolveZLibCandidateOrigins(undefined);
      if (!('error' in builtinRes)) {
        for (const o of builtinRes.origins) {
          if (!originsToTry.includes(o)) originsToTry.push(o);
        }
      }
    }

    if (originsToTry.length === 0) {
      res.status(502).json({
        code: 'MIRROR_UNREACHABLE',
        error: '内置入口 DNS 解析失败，请手动指定可用的 Z-Library 网址',
      });
      return;
    }

    const primaryOrigin = originsToTry[0];
    const timeoutPerTry = strictMirror ? 12000 : 8000;
    let primaryFailure: { status: number; code: string; error: string } | null = null;

    for (let idx = 0; idx < originsToTry.length; idx++) {
      const candidateOrigin = originsToTry[idx];
      const hostLabel = formatHostForMsg(candidateOrigin);
      try {
        const result = await fetchWithSafeRedirects(`${candidateOrigin}/eapi/user/profile`, {
          method: 'GET',
          headers: {
            ...buildZLibAuthHeaders(userId, userKey),
            Referer: `${candidateOrigin}/`,
          },
          timeoutMs: timeoutPerTry,
          trustedAuthOrigin: candidateOrigin,
        });

        if ('error' in result) {
          if (idx === 0) {
            primaryFailure = {
              status: result.status,
              code: result.code || 'MIRROR_UNREACHABLE',
              error: result.error,
            };
          }
          continue;
        }

        const text = await result.response.text();
        const blockReason = detectBotBlock(result.response.status, result.response.headers, text);
        if (blockReason) {
          if (idx === 0) {
            primaryFailure = {
              status: 403,
              code: 'CLOUDFLARE_CHALLENGE',
              error: `HTTP ${result.response.status} · ${hostLabel} 触发 ${blockReason}`,
            };
          }
          continue;
        }

        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(text) as Record<string, unknown>;
        } catch {
          const ct = (result.response.headers.get('content-type') || '未知类型').split(';')[0];
          if (idx === 0) {
            primaryFailure = {
              status: result.response.ok ? 502 : result.response.status,
              code: 'UPSTREAM_ERROR',
              error: `HTTP ${result.response.status} · ${hostLabel} 返回非 JSON 响应（${ct}）`,
            };
          }
          continue;
        }

        if (result.response.status === 401 || data.success === 0 || !data.user) {
          const upstreamErr =
            typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';
          res.status(401).json({
            code: 'AUTH_INVALID',
            error: upstreamErr
              ? `HTTP ${result.response.status} · ${upstreamErr}（会话凭据已失效或不正确）`
              : `HTTP ${result.response.status} · 会话凭据已失效或不正确，请重新登录`,
          });
          return;
        }

        const resolvedOrigin = strictMirror
          ? candidateOrigin
          : candidatesRes.isCustom
          ? candidateOrigin
          : await discoverPersonalDomainOrigin(
              data,
              result.finalUrl,
              candidateOrigin,
              userId,
              userKey
            );
        const quota = parseProfileQuota(data);

        res.json({
          mirrorOrigin: resolvedOrigin,
          switchedFrom: resolvedOrigin !== primaryOrigin ? primaryOrigin : undefined,
          switchReason:
            resolvedOrigin !== primaryOrigin && primaryFailure ? primaryFailure.error : undefined,
          userId,
          userKey,
          ...quota,
          verifiedAt: Date.now(),
        });
        return;
      } catch (err) {
        if (idx === 0) {
          primaryFailure = {
            status: 502,
            code: 'MIRROR_UNREACHABLE',
            error: `${hostLabel} ${describeNetworkError(err)}`,
          };
        }
        continue;
      }
    }

    res.status(primaryFailure?.status || 502).json({
      code: primaryFailure?.code || 'MIRROR_UNREACHABLE',
      error: primaryFailure?.error || '无法连接当前书库网址，请检查网络或更换可用网址',
    });
  });

  // 3. Search books via Z-Library EAPI (POST /eapi/book/search with auto-failover & exact error reporting)
  app.post('/api/zlib/search', async (req, res) => {
    const mirrorOrigin = await normalizeMirrorOrigin(req.body?.mirrorOrigin);
    if (!mirrorOrigin) {
      res.status(400).json({
        code: 'INVALID_MIRROR',
        error: '当前书库网址无效或 DNS 解析失败，请更换有效 HTTPS 网址',
      });
      return;
    }

    const userId = sanitizeCredentialToken(req.body?.userId);
    const userKey = sanitizeCredentialToken(req.body?.userKey);
    if (!userId || !userKey) {
      res.status(401).json({ code: 'AUTH_INVALID', error: '请先登录 Z-Library 账号' });
      return;
    }

    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query || query.length > 150) {
      res.status(400).json({ code: 'UPSTREAM_ERROR', error: '请输入有效搜索关键词（1–150字）' });
      return;
    }

    const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
    const extensions = Array.isArray(req.body?.extensions)
      ? req.body.extensions
          .filter((v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{1,8}$/i.test(v))
          .slice(0, 6)
      : [];
    const languages = Array.isArray(req.body?.languages)
      ? req.body.languages
          .filter((v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z\s-]{2,24}$/.test(v))
          .slice(0, 4)
      : [];

    const params = new URLSearchParams();
    params.set('message', query);
    params.set('page', String(page));
    params.set('limit', '20');
    for (const ext of extensions) {
      params.append('extensions[]', ext.toLowerCase());
    }
    for (const lang of languages) {
      params.append('languages[]', lang.toLowerCase());
    }
    const formPayload = params.toString();

    // Try the session's active mirror first; if blocked by DiamWall/Cloudflare/network error,
    // fail over to healthy built-in EAPI mirrors so previously saved blocked domains self-heal.
    const candidateOrigins: string[] = [mirrorOrigin];
    const builtinRes = await resolveZLibCandidateOrigins(undefined);
    if (!('error' in builtinRes)) {
      for (const o of builtinRes.origins) {
        if (!candidateOrigins.includes(o)) candidateOrigins.push(o);
      }
    }

    let primaryFailure: { status: number; code: string; error: string } | null = null;

    for (let idx = 0; idx < candidateOrigins.length; idx++) {
      const activeOrigin = candidateOrigins[idx];
      const hostLabel = formatHostForMsg(activeOrigin);
      const timeoutMs = idx === 0 ? 12000 : 8000;

      try {
        const result = await fetchWithSafeRedirects(`${activeOrigin}/eapi/book/search`, {
          method: 'POST',
          headers: {
            ...buildZLibAuthHeaders(userId, userKey),
            'Content-Type': 'application/x-www-form-urlencoded',
            Origin: activeOrigin,
            Referer: `${activeOrigin}/`,
          },
          body: formPayload,
          timeoutMs,
          trustedAuthOrigin: activeOrigin,
        });

        if ('error' in result) {
          if (idx === 0) {
            primaryFailure = {
              status: result.status,
              code: result.code || 'MIRROR_UNREACHABLE',
              error: result.error,
            };
          }
          continue;
        }

        const text = await result.response.text();
        const blockReason = detectBotBlock(result.response.status, result.response.headers, text);
        if (blockReason) {
          if (idx === 0) {
            primaryFailure = {
              status: 403,
              code: 'CLOUDFLARE_CHALLENGE',
              error: `HTTP ${result.response.status} · ${hostLabel} 触发 ${blockReason}`,
            };
          }
          continue;
        }

        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(text) as Record<string, unknown>;
        } catch {
          const ct = (result.response.headers.get('content-type') || '未知类型').split(';')[0];
          const snippet = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
          if (idx === 0) {
            primaryFailure = {
              status: result.response.ok ? 502 : result.response.status,
              code: 'UPSTREAM_ERROR',
              error: `HTTP ${result.response.status} · ${hostLabel} 搜索接口返回非 JSON 响应（${ct}${snippet ? `：${snippet}` : ''}）`,
            };
          }
          continue;
        }

        // Stop immediately on auth or explicit EAPI errors rather than masking them behind retries
        if (result.response.status === 401 || data.success === 0) {
          const upstreamErr =
            typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';
          const isAuthIssue =
            result.response.status === 401 ||
            /access denied|unauthoriz|login|auth|token|cookie/i.test(upstreamErr);
          res.status(isAuthIssue ? 401 : 400).json({
            code: isAuthIssue ? 'AUTH_INVALID' : 'UPSTREAM_ERROR',
            error: upstreamErr
              ? `HTTP ${result.response.status} · 接口返回：${upstreamErr}${isAuthIssue ? '（请重新登录或更新凭据）' : ''}`
              : `HTTP ${result.response.status} · 会话凭据已过期，请重新登录`,
          });
          return;
        }

        if (!result.response.ok) {
          if (idx === 0) {
            primaryFailure = {
              status: result.response.status,
              code: 'UPSTREAM_ERROR',
              error: `HTTP ${result.response.status} · ${hostLabel} 搜索接口异常`,
            };
          }
          continue;
        }

        const rawBooks = Array.isArray(data.books)
          ? (data.books as Array<Record<string, unknown>>)
          : [];
        const books = rawBooks
          .map((item) => {
            const id = String(item.id ?? '').trim();
            const hash = String(item.hash ?? '').trim();
            if (!id || !hash) return null;

            const rawCover = typeof item.cover === 'string' ? item.cover.trim() : '';
            const safeCoverHttps =
              rawCover &&
              rawCover.startsWith('https://') &&
              !rawCover.includes('/img/cover-not-exists')
                ? rawCover
                : '';
            const coverProxyUrl = safeCoverHttps
              ? `/api/zlib/cover?mirrorOrigin=${encodeURIComponent(activeOrigin)}&url=${encodeURIComponent(safeCoverHttps)}`
              : undefined;

            return {
              id,
              hash,
              title: String(item.title || '未命名图书').trim(),
              author: String(item.author || '佚名').trim(),
              publisher: typeof item.publisher === 'string' ? item.publisher.trim() : undefined,
              year: item.year ? String(item.year) : undefined,
              language: typeof item.language === 'string' ? item.language.trim() : undefined,
              extension: String(item.extension || 'epub').toLowerCase(),
              filesizeString:
                typeof item.filesizeString === 'string' ? item.filesizeString : undefined,
              filesize: typeof item.filesize === 'number' ? item.filesize : undefined,
              pages: item.pages ? String(item.pages) : undefined,
              coverUrl: safeCoverHttps || undefined,
              coverProxyUrl,
            };
          })
          .filter((b): b is NonNullable<typeof b> => b !== null);

        const pagination =
          data.pagination && typeof data.pagination === 'object'
            ? (data.pagination as Record<string, unknown>)
            : undefined;

        res.json({
          books,
          page,
          totalPages:
            typeof pagination?.total_pages === 'number' ? pagination.total_pages : undefined,
          totalCount:
            typeof pagination?.total_items === 'number' ? pagination.total_items : undefined,
          resolvedMirrorOrigin: activeOrigin !== mirrorOrigin ? activeOrigin : undefined,
          switchReason:
            activeOrigin !== mirrorOrigin && primaryFailure ? primaryFailure.error : undefined,
        });
        return;
      } catch (err) {
        if (idx === 0) {
          primaryFailure = {
            status: 502,
            code: 'MIRROR_UNREACHABLE',
            error: `${hostLabel} ${describeNetworkError(err)}`,
          };
        }
        continue;
      }
    }

    res.status(primaryFailure?.status || 502).json({
      code: primaryFailure?.code || 'MIRROR_UNREACHABLE',
      error: primaryFailure?.error || '搜索失败，无法连接到任何可用书库入口',
    });
  });

  // 4. Download ebook binary stream for direct Ksoft workbench import
  app.post('/api/zlib/download', async (req, res) => {
    const mirrorOrigin = await normalizeMirrorOrigin(req.body?.mirrorOrigin);
    if (!mirrorOrigin) {
      res.status(400).json({ code: 'INVALID_MIRROR', error: '当前书库网址无效或 DNS 解析失败' });
      return;
    }

    const userId = sanitizeCredentialToken(req.body?.userId);
    const userKey = sanitizeCredentialToken(req.body?.userKey);
    if (!userId || !userKey) {
      res.status(401).json({ code: 'AUTH_INVALID', error: '请先登录 Z-Library 账号' });
      return;
    }

    const bookId = typeof req.body?.bookId === 'string' ? req.body.bookId.trim() : '';
    const bookHash = typeof req.body?.bookHash === 'string' ? req.body.bookHash.trim() : '';
    if (!/^\d{1,16}$/.test(bookId) || !/^[a-zA-Z0-9_-]{3,40}$/.test(bookHash)) {
      res.status(400).json({ code: 'UPSTREAM_ERROR', error: '无效的图书标识参数' });
      return;
    }

    const fallbackTitle =
      typeof req.body?.fallbackTitle === 'string'
        ? req.body.fallbackTitle.replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 80)
        : `book_${bookId}`;
    const fallbackExt =
      typeof req.body?.fallbackExt === 'string' && /^[a-z0-9]{1,8}$/i.test(req.body.fallbackExt)
        ? req.body.fallbackExt.toLowerCase()
        : 'epub';

    // Step A: Request temporary download link from /eapi/book/{id}/{hash}/file (with built-in mirror failover)
    const candidateOrigins: string[] = [mirrorOrigin];
    const builtinRes = await resolveZLibCandidateOrigins(undefined);
    if (!('error' in builtinRes)) {
      for (const o of builtinRes.origins) {
        if (!candidateOrigins.includes(o)) candidateOrigins.push(o);
      }
    }

    let primaryFailure: { status: number; code: string; error: string } | null = null;
    let activeOrigin = mirrorOrigin;
    let metaData: Record<string, unknown> | null = null;

    for (let idx = 0; idx < candidateOrigins.length; idx++) {
      const originTry = candidateOrigins[idx];
      const hostLabel = formatHostForMsg(originTry);
      try {
        const metaRes = await fetchWithSafeRedirects(
          `${originTry}/eapi/book/${bookId}/${bookHash}/file`,
          {
            method: 'GET',
            headers: {
              ...buildZLibAuthHeaders(userId, userKey),
              Referer: `${originTry}/`,
            },
            timeoutMs: idx === 0 ? 15000 : 9000,
            trustedAuthOrigin: originTry,
          }
        );

        if ('error' in metaRes) {
          if (idx === 0) {
            primaryFailure = {
              status: metaRes.status,
              code: metaRes.code || 'MIRROR_UNREACHABLE',
              error: metaRes.error,
            };
          }
          continue;
        }

        const metaText = await metaRes.response.text();
        const blockReason = detectBotBlock(
          metaRes.response.status,
          metaRes.response.headers,
          metaText
        );
        if (blockReason) {
          if (idx === 0) {
            primaryFailure = {
              status: 403,
              code: 'CLOUDFLARE_CHALLENGE',
              error: `HTTP ${metaRes.response.status} · ${hostLabel} 获取下载直链触发 ${blockReason}`,
            };
          }
          continue;
        }

        try {
          metaData = JSON.parse(metaText) as Record<string, unknown>;
          activeOrigin = originTry;
          break;
        } catch {
          const ct = (metaRes.response.headers.get('content-type') || '未知类型').split(';')[0];
          if (idx === 0) {
            primaryFailure = {
              status: metaRes.response.ok ? 502 : metaRes.response.status,
              code: 'UPSTREAM_ERROR',
              error: `HTTP ${metaRes.response.status} · ${hostLabel} 获取下载直链返回非 JSON（${ct}）`,
            };
          }
          continue;
        }
      } catch (err) {
        if (idx === 0) {
          primaryFailure = {
            status: 502,
            code: 'MIRROR_UNREACHABLE',
            error: `${hostLabel} ${describeNetworkError(err)}`,
          };
        }
        continue;
      }
    }

    if (!metaData) {
      res.status(primaryFailure?.status || 502).json({
        code: primaryFailure?.code || 'MIRROR_UNREACHABLE',
        error: primaryFailure?.error || '获取下载直链失败，无法连接可用入口',
      });
      return;
    }

    try {
      const fileObj = (metaData.file && typeof metaData.file === 'object'
        ? metaData.file
        : {}) as Record<string, unknown>;
      const allowDownload = fileObj.allowDownload;
      const downloadLink = typeof fileObj.downloadLink === 'string' ? fileObj.downloadLink : '';

      if (allowDownload === false || !downloadLink) {
        const errMsg =
          (typeof fileObj.disallowDownloadMessage === 'string' && fileObj.disallowDownloadMessage) ||
          (typeof metaData.error === 'string' && metaData.error) ||
          '当日下载额度可能已用尽或该书暂不可下载';
        const isQuota = /limit|quota|daily|exceed/i.test(errMsg);
        res.status(isQuota ? 429 : 403).json({
          code: isQuota ? 'QUOTA_EXCEEDED' : 'UPSTREAM_ERROR',
          error: errMsg,
        });
        return;
      }

      // Step B: Stream ebook file from temporary download link (re-validating every hop, stripping auth cross-origin)
      const resolvedLink = new URL(downloadLink, activeOrigin).toString();
      const fileRes = await fetchWithSafeRedirects(resolvedLink, {
        method: 'GET',
        headers: {
          ...buildZLibAuthHeaders(userId, userKey),
          Accept: '*/*',
          Referer: `${activeOrigin}/`,
        },
        timeoutMs: 45000,
        trustedAuthOrigin: activeOrigin,
      });

      if ('error' in fileRes) {
        res.status(fileRes.status).json({
          code: fileRes.code || 'MIRROR_UNREACHABLE',
          error: `文件拉取失败：${fileRes.error}`,
        });
        return;
      }

      if (!fileRes.response.ok) {
        res.status(fileRes.response.status).json({
          code: 'UPSTREAM_ERROR',
          error: `远程文件下载失败（HTTP ${fileRes.response.status}）`,
        });
        return;
      }

      const limited = await readLimitedBytes(fileRes.response, MAX_ZLIB_BOOK_BYTES);
      if ('tooLarge' in limited) {
        res.status(413).json({
          code: 'FILE_TOO_LARGE',
          error: '该电子书体积超过 50MB 在线导入上限，建议改选体积更小的 EPUB 或 TXT 版本',
        });
        return;
      }

      const ext =
        typeof fileObj.extension === 'string' && /^[a-z0-9]{1,8}$/i.test(fileObj.extension)
          ? fileObj.extension.toLowerCase()
          : fallbackExt;
      const rawDesc =
        typeof fileObj.description === 'string' && fileObj.description.trim()
          ? fileObj.description.trim()
          : fallbackTitle;
      const safeBase = rawDesc.replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 90);
      const finalFileName = safeBase.toLowerCase().endsWith(`.${ext}`)
        ? safeBase
        : `${safeBase}.${ext}`;

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Book-Filename', encodeURIComponent(finalFileName));
      res.setHeader('X-Book-Format', ext);
      if (activeOrigin !== mirrorOrigin) {
        res.setHeader('X-Resolved-Mirror-Origin', activeOrigin);
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(limited.buffer);
    } catch (err) {
      res.status(502).json({
        code: 'MIRROR_UNREACHABLE',
        error: `下载电子书中断（${describeNetworkError(err)}）`,
      });
    }
  });

  // 5. Controlled proxy for Z-Library cover thumbnails (allows Canvas normalization without CORS issues)
  app.get('/api/zlib/cover', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const mirrorOrigin = await normalizeMirrorOrigin(req.query.mirrorOrigin);
    if (!rawUrl || !mirrorOrigin) {
      res.status(400).json({ error: '无效的封面代理参数' });
      return;
    }

    try {
      const fetchRes = await fetchWithSafeRedirects(rawUrl, {
        method: 'GET',
        headers: {
          'User-Agent': ZLIB_BROWSER_UA,
          Accept: 'image/jpeg,image/png,image/webp,*/*;q=0.8',
          Referer: `${mirrorOrigin}/`,
        },
        timeoutMs: 9000,
      });

      if ('error' in fetchRes || !fetchRes.response.ok) {
        res.status(404).json({ error: '无法拉取书目封面' });
        return;
      }

      const contentType = (fetchRes.response.headers.get('content-type') || '').toLowerCase();
      const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedMime.some((m) => contentType.startsWith(m))) {
        res.status(415).json({ error: '目标资源不是有效的位图封面' });
        return;
      }

      const limited = await readLimitedBytes(fetchRes.response, MAX_ZLIB_COVER_BYTES);
      if ('tooLarge' in limited || limited.buffer.byteLength < 100) {
        res.status(413).json({ error: '封面图片体积异常' });
        return;
      }

      res.setHeader('Content-Type', contentType.split(';')[0]);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(limited.buffer);
    } catch {
      res.status(502).json({ error: '书目封面加载失败' });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();
