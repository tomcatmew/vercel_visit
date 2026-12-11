// /vv/go?url=<address>  ->  redirects to the proxied version of that address.
import { isAuthed } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  if (!isAuthed(req)) return new Response(null, { status: 303, headers: { location: '/' } });

  let input = (new URL(req.url).searchParams.get('url') ?? '').trim();
  if (input && !/^https?:\/\//i.test(input)) input = 'https://' + input;

  let target: URL;
  try {
    target = new URL(input);
  } catch {
    return new Response(null, { status: 303, headers: { location: '/?error=1' } });
  }
  const location = `/p/${target.protocol.slice(0, -1)}/${target.host}${target.pathname}${target.search}${target.hash}`;
  return new Response(null, { status: 303, headers: { location } });
}
