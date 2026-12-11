import { createHash, timingSafeEqual } from 'node:crypto';

// Optional password gate. Set the PROXY_PASSWORD environment variable in Vercel
// to stop strangers from using your proxy. If it is not set, the proxy is open.

export const AUTH_COOKIE = 'vv_auth';

export function passwordRequired(): boolean {
  return !!process.env.PROXY_PASSWORD;
}

export function authToken(): string {
  return createHash('sha256')
    .update('vercel-visit:' + (process.env.PROXY_PASSWORD ?? ''))
    .digest('hex');
}

export function checkPassword(input: string): boolean {
  const a = createHash('sha256').update(input).digest();
  const b = createHash('sha256').update(process.env.PROXY_PASSWORD ?? '').digest();
  return timingSafeEqual(a, b);
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export function isAuthed(req: Request): boolean {
  if (!passwordRequired()) return true;
  return readCookie(req.headers.get('cookie'), AUTH_COOKIE) === authToken();
}
