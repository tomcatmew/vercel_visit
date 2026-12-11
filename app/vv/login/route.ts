import { AUTH_COOKIE, authToken, checkPassword, passwordRequired } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const form = await req.formData();
  const password = String(form.get('password') ?? '');
  if (!passwordRequired() || !checkPassword(password)) {
    return new Response(null, { status: 303, headers: { location: '/?wrong=1' } });
  }
  const secure = new URL(req.url).protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  return new Response(null, {
    status: 303,
    headers: {
      location: '/',
      'set-cookie': `${AUTH_COOKIE}=${authToken()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure ? '; Secure' : ''}`,
    },
  });
}
