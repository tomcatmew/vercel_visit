// Catch-all for URLs outside /p/. A proxied page's JavaScript sometimes builds
// root-relative URLs ("/static/x.js"); handleProxy uses the Referer to send
// those back into the proxy for the right site.
import { handleProxy } from '@/lib/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export {
  handleProxy as GET,
  handleProxy as POST,
  handleProxy as PUT,
  handleProxy as PATCH,
  handleProxy as DELETE,
  handleProxy as HEAD,
  handleProxy as OPTIONS,
};
