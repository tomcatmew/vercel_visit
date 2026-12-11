// Home page: a single box to type the address you want to visit.
import { isAuthed } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const STYLE = `
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
  font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;background:#0f1115;color:#e7e9ee}
main{width:100%;max-width:640px;padding:24px}
h1{font-size:28px;margin:0 0 6px}
p{color:#9aa1ad;margin:0 0 22px;line-height:1.5}
form{display:flex;gap:8px}
input{flex:1;min-width:0;padding:13px 14px;font-size:16px;border-radius:10px;border:1px solid #2a2f3a;background:#171a21;color:inherit;outline:none}
input:focus{border-color:#5b8cff}
button{padding:13px 20px;font-size:16px;border:0;border-radius:10px;background:#5b8cff;color:#fff;cursor:pointer}
button:hover{background:#4a7af0}
.err{color:#ff7b7b;margin-top:14px}
.hint{font-size:13px;margin-top:18px}
code{background:#171a21;padding:2px 6px;border-radius:5px}
`;

export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const authed = isAuthed(req);

  const body = authed
    ? `<h1>Vercel Visit</h1>
<p>Type a web address. The page is fetched by this server and shown to you here.</p>
<form action="/vv/go" method="get">
  <input name="url" type="text" placeholder="https://bbs.acgrip.com/thread-1397-1-1.html" autofocus autocomplete="off" spellcheck="false" required>
  <button type="submit">Go</button>
</form>
${q.has('error') ? '<div class="err">That does not look like a valid address.</div>' : ''}
<p class="hint">Tip: you can also put an address straight into the URL bar as
<code>/p/https/example.com/page</code>.</p>`
    : `<h1>Vercel Visit</h1>
<p>Enter the password to continue.</p>
<form action="/vv/login" method="post">
  <input name="password" type="password" placeholder="Password" autofocus required>
  <button type="submit">Enter</button>
</form>
${q.has('wrong') ? '<div class="err">Wrong password.</div>' : ''}`;

  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Vercel Visit</title><style>${STYLE}</style></head>
<body><main>${body}</main></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );
}
