// Rewrites URLs inside HTML and CSS so the browser keeps loading everything
// through the proxy.
//
// Proxied URL layout:   /p/<scheme>/<host>/<path>?<query>
// Because the target path is kept as-is after the host, relative links on a
// page ("forum.php?x=1", "../img/a.png") resolve correctly on their own. Only
// absolute, protocol-relative and root-relative URLs need rewriting.
//
// All functions here work on "latin1" strings (one char per byte), so pages in
// any charset (UTF-8, GBK, Big5, Shift-JIS...) pass through byte-for-byte.

export interface Target {
  scheme: string; // "http" | "https"
  host: string; // may include a port
}

const SKIP = /^(#|data:|javascript:|mailto:|blob:|about:|tel:|magnet:|ed2k:|thunder:)/i;

export function proxify(raw: string, t: Target): string {
  const lead = raw.match(/^\s*/)![0];
  const v = raw.slice(lead.length);
  if (!v || SKIP.test(v)) return raw;
  let m: RegExpMatchArray | null;
  if ((m = v.match(/^(https?):\/\/(.*)$/i))) return `${lead}/p/${m[1].toLowerCase()}/${m[2]}`;
  if (v.startsWith('//')) return `${lead}/p/${t.scheme}/${v.slice(2)}`;
  if (v.startsWith('/')) return `${lead}/p/${t.scheme}/${t.host}${v}`;
  return raw; // relative URL: resolves by itself
}

function proxifySrcset(value: string, t: Target): string {
  return value
    .split(',')
    .map((item) => {
      const m = item.match(/^(\s*)(\S+)(.*)$/);
      return m ? m[1] + proxify(m[2], t) + m[3] : item;
    })
    .join(',');
}

export function rewriteCss(css: string, t: Target): string {
  return css
    .replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (_all, q, u) => `url(${q}${proxify(u, t)}${q})`)
    .replace(/(@import\s+)(["'])([^"']+)\2/gi, (_all, pre, q, u) => `${pre}${q}${proxify(u, t)}${q}`);
}

const URL_ATTRS =
  'href|src|action|formaction|poster|background|data-src|data-original|data-url|file|zoomfile';

export function rewriteHtml(html: string, t: Target): string {
  let out = html;

  // Subresource integrity would fail for anything we rewrite.
  out = out.replace(/\sintegrity\s*=\s*(["'])[^"']*\1/gi, '');

  // Quoted URL attributes.
  out = out.replace(
    new RegExp(`([\\s"'](?:${URL_ATTRS})\\s*=\\s*)(["'])([^"'<>]*)\\2`, 'gi'),
    (_all, pre, q, u) => `${pre}${q}${proxify(u, t)}${q}`,
  );
  // Unquoted URL attributes.
  out = out.replace(
    new RegExp(`(\\s(?:${URL_ATTRS})\\s*=\\s*)([^\\s"'<>=\`]+)`, 'gi'),
    (_all, pre, u) => `${pre}${proxify(u, t)}`,
  );
  // srcset
  out = out.replace(
    /(\s(?:srcset|data-srcset)\s*=\s*)(["'])([^"']*)\2/gi,
    (_all, pre, q, v) => `${pre}${q}${proxifySrcset(v, t)}${q}`,
  );
  // <meta http-equiv="refresh" content="0;url=...">
  out = out.replace(
    /(content\s*=\s*["']\s*\d+\s*;\s*url\s*=\s*)([^"'>]+)/gi,
    (_all, pre, u) => `${pre}${proxify(u, t)}`,
  );
  // Inline CSS (style attributes and <style> blocks).
  out = rewriteCss(out, t);

  // Inject the client helper as early as possible.
  const shim = clientShim(t);
  if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, (h) => h + shim);
  else if (/<html[^>]*>/i.test(out)) out = out.replace(/<html[^>]*>/i, (h) => h + shim);

  return out;
}

// Small script that runs inside every proxied page. It routes URLs built by the
// page's own JavaScript (fetch, XHR, dynamically created links and forms)
// through the proxy too.
function clientShim(t: Target): string {
  const js = `(function(){
var S=${JSON.stringify(t.scheme)},B='/p/'+S+'/'+${JSON.stringify(t.host)};
function px(u){
  if(u&&typeof u==='object'&&typeof u.href==='string')u=u.href;
  if(typeof u!=='string')return u;
  var m=u.match(/^\\s*(https?):\\/\\/([^\\/?#]+)(.*)$/i);
  if(m){
    if(m[2]===location.host){var p=m[3]||'/';return p.indexOf('/p/')===0?u:B+(p.charAt(0)==='/'?p:'/'+p);}
    return '/p/'+m[1].toLowerCase()+'/'+m[2]+(m[3]||'/');
  }
  if(u.indexOf('//')===0)return '/p/'+S+'/'+u.slice(2);
  if(u.charAt(0)==='/'&&u.indexOf('/p/')!==0)return B+u;
  return u;
}
try{var f=window.fetch;if(f)window.fetch=function(a,b){if(typeof a==='string'||a instanceof URL)a=px(a);return f.call(this,a,b);};}catch(e){}
try{var o=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(){arguments[1]=px(arguments[1]);return o.apply(this,arguments);};}catch(e){}
try{var w=window.open;window.open=function(){if(arguments.length)arguments[0]=px(arguments[0]);return w.apply(this,arguments);};}catch(e){}
function fix(el,attr){var v=el.getAttribute&&el.getAttribute(attr);if(v){var n=px(v);if(n!==v)el.setAttribute(attr,n);}}
document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href],area[href]'):null;if(a)fix(a,'href');},true);
document.addEventListener('submit',function(e){if(e.target&&e.target.tagName==='FORM')fix(e.target,'action');},true);
})();`;
  return `<script>${js}</script>`;
}
