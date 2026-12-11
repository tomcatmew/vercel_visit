import { AUTH_COOKIE, isAuthed } from './auth';
import { rewriteCss, rewriteHtml, type Target } from './rewrite';

const PROXIED_PATH = /^\/p\/(https?)\/([^/]+)(\/.*)?$/i;

// Request headers passed on to the target site.
const FORWARD_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'user-agent',
  'content-type',
  'range',
  'if-none-match',
  'if-modified-since',
  'cache-control',
  'pragma',
  'x-requested-with',
];

// Response headers that must not be passed back to the browser.
const DROP_RESPONSE_HEADERS = new Set([
  'content-encoding', // fetch() already decompressed the body
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'set-cookie', // rewritten separately
  'location', // rewritten separately
  'content-security-policy',
  'content-security-policy-report-only',
  'x-frame-options',
  'strict-transport-security',
  'referrer-policy',
  'alt-svc',
  'report-to',
  'nel',
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
]);

function page(status: number, title: string, detail: string): Response {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title>` +
      `<body style="font-family:system-ui;max-width:640px;margin:60px auto;padding:0 16px">` +
      `<h2>${esc(title)}</h2><p style="word-break:break-all">${esc(detail)}</p><p><a href="/">&larr; Home</a></p>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

function redirect(location: string, status = 307): Response {
  return new Response(null, { status, headers: { location } });
}

// Refuse to fetch internal/private addresses.
function isBlockedHost(host: string): boolean {
  const h = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h.includes(':')) return true; // IPv6 literal
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return !h.includes('.');
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

// "/p/https/site.com/a?b" (on our own origin) -> "https://site.com/a?b"
function unproxify(urlOnOurOrigin: string, ourHost: string): string | null {
  try {
    const u = new URL(urlOnOurOrigin);
    if (u.host !== ourHost) return null;
    const m = u.pathname.match(PROXIED_PATH);
    return m ? `${m[1].toLowerCase()}://${m[2]}${m[3] ?? '/'}${u.search}` : null;
  } catch {
    return null;
  }
}

function rewriteSetCookie(cookie: string, t: Target): string {
  const parts = cookie.split(';').map((s) => s.trim()).filter(Boolean);
  const out = [parts[0]];
  let path = '/';
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    const key = (eq < 0 ? p : p.slice(0, eq)).toLowerCase();
    if (key === 'domain') continue;
    if (key === 'path') {
      path = p.slice(eq + 1) || '/';
      continue;
    }
    out.push(p);
  }
  // Scope the cookie to this target site only.
  out.push(`Path=/p/${t.scheme}/${t.host}${path.startsWith('/') ? path : '/'}`);
  return out.join('; ');
}

export async function handleProxy(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const ourHost = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;

  if (!isAuthed(req)) {
    return req.method === 'GET' ? redirect('/', 303) : page(401, 'Password required', 'Open the home page and sign in first.');
  }

  const m = url.pathname.match(PROXIED_PATH);

  // Not a proxied URL: probably a root-relative link built by the page's own
  // JavaScript. Work out the site from the Referer and bounce it into the proxy.
  if (!m) {
    const ref = req.headers.get('referer');
    if (ref) {
      try {
        const r = new URL(ref);
        const rm = r.host === ourHost ? r.pathname.match(PROXIED_PATH) : null;
        if (rm) return redirect(`/p/${rm[1].toLowerCase()}/${rm[2]}${url.pathname}${url.search}`);
      } catch {}
    }
    return page(404, 'Not found', url.pathname);
  }

  const t: Target = { scheme: m[1].toLowerCase(), host: m[2] };
  if (!m[3]) return redirect(`/p/${t.scheme}/${t.host}/${url.search}`, 308);
  if (isBlockedHost(t.host)) return page(403, 'Blocked address', t.host);

  const targetUrl = `${t.scheme}://${t.host}${m[3]}${url.search}`;

  // ---- build the upstream request ----
  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const v = req.headers.get(name);
    if (v) headers.set(name, v);
  }
  const cookies = (req.headers.get('cookie') ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c && !c.startsWith(AUTH_COOKIE + '='))
    .join('; ');
  if (cookies) headers.set('cookie', cookies);
  const referer = req.headers.get('referer');
  const realReferer = referer ? unproxify(referer, ourHost) : null;
  if (realReferer) headers.set('referer', realReferer);
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  if (hasBody) headers.set('origin', `${t.scheme}://${t.host}`);

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      redirect: 'manual',
    });
  } catch (err) {
    const e = err as Error & { cause?: { code?: string; message?: string } };
    return page(502, 'Could not reach the site', `${targetUrl} — ${e.cause?.code ?? e.cause?.message ?? e.message}`);
  }

  // ---- build the response ----
  const resHeaders = new Headers();
  upstream.headers.forEach((value, name) => {
    if (!DROP_RESPONSE_HEADERS.has(name)) resHeaders.set(name, value);
  });
  resHeaders.set('referrer-policy', 'same-origin');
  resHeaders.set('x-robots-tag', 'noindex, nofollow');

  const location = upstream.headers.get('location');
  if (location) {
    try {
      const abs = new URL(location, targetUrl);
      resHeaders.set(
        'location',
        /^https?:$/.test(abs.protocol)
          ? `/p/${abs.protocol.slice(0, -1)}/${abs.host}${abs.pathname}${abs.search}${abs.hash}`
          : location,
      );
    } catch {
      resHeaders.set('location', location);
    }
  }
  for (const c of upstream.headers.getSetCookie()) {
    resHeaders.append('set-cookie', rewriteSetCookie(c, t));
  }

  const init = { status: upstream.status, statusText: upstream.statusText, headers: resHeaders };
  if (req.method === 'HEAD' || [204, 205, 304].includes(upstream.status)) return new Response(null, init);

  const type = (upstream.headers.get('content-type') ?? '').toLowerCase();
  const isHtml = type.includes('text/html') || type.includes('application/xhtml');
  const isCss = type.includes('text/css');
  if (isHtml || isCss) {
    // latin1 keeps every byte intact, whatever the page's real charset is.
    const text = Buffer.from(await upstream.arrayBuffer()).toString('latin1');
    const rewritten = isHtml ? rewriteHtml(text, t) : rewriteCss(text, t);
    return new Response(Buffer.from(rewritten, 'latin1'), init);
  }

  // Everything else (images, scripts, downloads...) is streamed through untouched.
  return new Response(upstream.body, init);
}
