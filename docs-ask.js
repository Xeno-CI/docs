window.XENOCI_DOCS_ASK_API = 'https://api.xenoci.com/api/v1/docs/ask';
// The docs assistant (docs-ask 11-29): the "Ask Assistant" button of a docs page opens a panel on the right where a
// question about box is answered from the docs, with the pages it came from under the answer.
//
// Works on its own: it needs only the places docs_shell.py puts on every docs page (#docs-ask-open, #docs-ask-bar,
// #docs-overlay-root), brings its own styles, and reads the site's colour variables so light and dark follow the page.
// Nothing shows until GET /api/v1/docs/ask/status answers 200: with the server switch off that is a 404 and the buttons
// stay hidden. No cookie, no storage, no outside script.
//
// Mintlify (Xeno-CI/docs, every .js at the repo root runs on every page): the page has none of the places above, and
// docs.xenoci.com's Mintlify plan draws no assistant of its own, so the script draws the one Mintlify shows on a plan that
// has it (idealab-6f159854.mintlify.site): the "Ask Assistant Ctrl+I" button right of the search bar, the "Ask a
// question" bar under the page and the Assistant panel docked on the right, from the same markup and the Tailwind
// classes the page already ships (mintChrome). Questions still go to our API only. The API is on another origin there,
// set by window.XENOCI_DOCS_ASK_API before this file runs. The docs repo copy is this file
// with that one line in front; regenerate it from the box checkout with:
//   { echo "window.XENOCI_DOCS_ASK_API = 'https://api.xenoci.com/api/v1/docs/ask';"; cat box/web/docs-ask.js; } > ../docs/docs-ask.js
(() => {
  // Mintlify's client-side navigation can run a page's scripts again; one assistant per window.
  if (window.__xenociDocsAsk) return;
  window.__xenociDocsAsk = true;
  const API = window.XENOCI_DOCS_ASK_API || '/api/v1/docs/ask';
  let open = document.getElementById('docs-ask-open');
  const bar = document.getElementById('docs-ask-bar');
  const mint = !open && !bar;
  // Mintlify's own "Ask a question" bar is drawn but inert on this plan: never leave it on the page, even with ours off.
  if (mint) document.head.append(Object.assign(document.createElement('style'), { textContent: '[data-assistant-bar]{display:none!important}' }));

  // On docs.xenoci.com a docs page is /<slug>, not /docs/<slug> (box/server/pages.js docsHostHtml). Absolute links
  // (the Mintlify index: https://docs.xenoci.com/ios/build#signing) stay as they are.
  const docsHost = location.hostname.startsWith('docs.');
  const pageUrl = (u) => (/^https?:/.test(u) || !(docsHost || mint) ? u : u.replace(/^\/docs(?=\/|$)/, '') || '/');

  const CSS = `
.dask{position:fixed;top:0;right:0;bottom:0;z-index:60;width:400px;max-width:100%;display:flex;flex-direction:column;
  background:var(--panel,#0f1115);color:var(--tx,#eef1f6);border-left:1px solid var(--line-2,#ffffff22);
  font-family:var(--sans,system-ui,sans-serif);font-size:14px;line-height:1.55;transform:translateX(100%);
  transition:transform .2s ease,width .2s ease;visibility:hidden}
.dask.on{transform:none;visibility:visible}
.dask.wide{width:720px}
body.dask-docked{padding-right:400px}
body.dask-docked.dask-wide{padding-right:720px}
.dask-top{display:flex;align-items:center;gap:6px;padding:14px 12px 10px 16px}
.dask-top h2{flex:1;margin:0;font-size:15px;font-weight:600;display:flex;align-items:center;gap:8px}
.dask-top svg{width:16px;height:16px;flex:none}
.dask-ico{display:inline-grid;place-items:center;width:30px;height:30px;border:0;border-radius:8px;background:none;
  color:var(--tx2,#a3abba);cursor:pointer}
.dask-ico:hover,.dask-ico:focus-visible{background:var(--panel-2,#171a20);color:var(--tx,#eef1f6)}
.dask-note{margin:0 16px 8px;color:var(--tx3,#6c7484);font-size:12px;text-align:center}
.dask-log{flex:1;overflow-y:auto;padding:8px 16px 16px;overscroll-behavior:contain}
.dask-q{margin:14px 0 8px auto;max-width:85%;width:fit-content;padding:8px 12px;border-radius:12px;
  background:var(--panel-2,#171a20);white-space:pre-wrap;overflow-wrap:anywhere}
.dask-a{margin:0 0 6px;overflow-wrap:anywhere}
.dask-a p{margin:0 0 10px}
.dask-a ul,.dask-a ol{margin:0 0 10px;padding-left:20px}
.dask-a code{font-family:var(--mono,ui-monospace,monospace);font-size:.92em;padding:1px 4px;border-radius:4px;
  background:var(--panel-2,#171a20)}
.dask-a a{color:var(--blue,#4c9dff)}
.dask-a sup a{text-decoration:none;font-size:11px}
.dask-pre{position:relative;margin:0 0 10px}
.dask-pre pre{margin:0;padding:10px 12px;padding-right:64px;border:1px solid var(--line,#ffffff12);border-radius:8px;
  background:var(--bg,#090a0c);overflow-x:auto;font-size:12.5px;line-height:1.5}
.dask-pre pre code{padding:0;background:none}
.dask-copy{position:absolute;top:6px;right:6px;padding:2px 8px;border:1px solid var(--line-2,#ffffff22);border-radius:6px;
  background:var(--panel,#0f1115);color:var(--tx2,#a3abba);font:inherit;font-size:11px;cursor:pointer}
.dask-src{margin:6px 0 4px;padding:0;list-style:none;font-size:12.5px}
.dask-src li{margin:3px 0}
.dask-src a{color:var(--tx2,#a3abba);text-decoration:none;border-bottom:1px solid var(--line-2,#ffffff22)}
.dask-src a:hover{color:var(--tx,#eef1f6)}
.dask-src b{font-weight:500;color:var(--tx3,#6c7484);margin-right:6px}
.dask-rate{display:flex;gap:4px;margin:2px 0 10px}
.dask-rate button{border:1px solid var(--line,#ffffff12);border-radius:6px;background:none;color:var(--tx2,#a3abba);
  padding:1px 8px;cursor:pointer;font-size:13px}
.dask-rate button[aria-pressed=true]{background:var(--panel-2,#171a20);color:var(--tx,#eef1f6)}
.dask-err{margin:0 0 10px;padding:8px 12px;border:1px solid var(--amber,#f2b84b);border-radius:8px;color:var(--tx,#eef1f6)}
.dask-wait{color:var(--tx3,#6c7484)}
.dask-form{margin:0 12px 12px;padding:8px 8px 8px 12px;border:1px solid var(--line-2,#ffffff22);border-radius:12px;
  display:flex;align-items:flex-end;gap:8px;background:var(--bg,#090a0c)}
.dask-form:focus-within{border-color:var(--blue,#4c9dff)}
.dask-form textarea{flex:1;min-height:44px;max-height:160px;resize:none;border:0;outline:0;background:none;
  color:var(--tx,#eef1f6);font:inherit;padding:4px 0}
.dask-send{width:30px;height:30px;border:0;border-radius:50%;background:var(--btn,#eef1f6);color:var(--btn-ink,#090a0c);
  display:grid;place-items:center;cursor:pointer;flex:none}
.dask-send:disabled{opacity:.4;cursor:default}
.dask-bar{position:fixed;left:50%;bottom:18px;z-index:50;transform:translateX(-50%);width:min(560px,calc(100vw - 32px));
  display:flex;align-items:center;gap:8px;padding:6px 6px 6px 14px;border:1px solid var(--line-2,#ffffff22);
  border-radius:14px;background:var(--panel,#0f1115);box-shadow:0 8px 30px #0005}
.dask-bar input{flex:1;min-width:0;border:0;outline:0;background:none;color:var(--tx,#eef1f6);font:inherit;font-size:14px;height:30px}
body.dask-open .dask-bar{display:none}
@media (max-width:1100px){body.dask-docked,body.dask-docked.dask-wide{padding-right:0}}
@media (max-width:760px){.dask,.dask.wide{width:100%;border-left:0}.dask-wide-btn{display:none}}
@media (prefers-reduced-motion:reduce){.dask{transition:none}}`;

  // Mintlify: what its Tailwind build lacks for the cloned assistant. Colours are the page's own (--primary, --gray-*,
  // --background-*), so the theme in docs.json and html.dark carry over. Like Mintlify's, the panel opens without
  // animation on a wide screen and slides up as a sheet on a narrow one. Mintlify's own bar (inert on this plan) is hidden
  // so only ours shows.
  const MINT_CSS = `
.dask-m{width:0;overflow:hidden;visibility:hidden;pointer-events:none;
  --panel:rgb(var(--background-light));--panel-2:rgb(var(--gray-100));--bg:rgb(var(--gray-50));--tx:rgb(var(--gray-800));
  --tx2:rgb(var(--gray-600));--tx3:rgb(var(--gray-400));--line:rgb(var(--gray-200));--line-2:rgb(var(--gray-300));
  --blue:rgb(var(--primary));--sans:inherit}
html.dark .dask-m{--panel:rgb(var(--background-dark));--panel-2:rgb(255 255 255/.05);--bg:rgb(var(--background-dark));
  --tx:rgb(var(--gray-200));--tx2:rgb(var(--gray-400));--tx3:rgb(var(--gray-500));--line:rgb(255 255 255/.1);
  --line-2:rgb(255 255 255/.15);--blue:rgb(var(--primary-light))}
.dask-m.on{width:368px;min-width:368px;max-width:576px;overflow:visible;visibility:visible;pointer-events:auto}
.dask-m.on.wide{width:576px}
body.dask-open .dask-bar-m{visibility:hidden}
.dask-m textarea{height:50px!important;max-height:none}
.dask-bar-m textarea{height:60px!important}
.dask-send-m{border:0;cursor:pointer;background:rgb(var(--primary))}
html.dark .dask-send-m{background:rgb(var(--primary-dark))}
.dask-send-m:disabled{cursor:default;background:rgb(var(--primary)/.3)}
html.dark .dask-send-m:disabled{background:rgb(var(--primary-dark)/.3)}
.dask-m .ico-collapse,.dask-m.wide .ico-expand{display:none}
.dask-m.wide .ico-collapse{display:block}
.dask-m:not(:has(.dask-qm)) [data-act=new],.dask-m:has(.dask-qm) .dask-empty{display:none}
.dask-m .dask-a{color:var(--tx);line-height:1.5rem}
.dask-m .dask-a>p{margin:0 0 .75rem}
.dask-m .dask-a :where(ul,ol){margin:0 0 .75rem}
.dask-m .dask-a :where(a){color:inherit;font-weight:600;text-decoration:none;border-bottom:1px solid rgb(var(--primary))}
html.dark .dask-m .dask-a :where(a){border-color:rgb(var(--gray-400))}
.dask-m .dask-a sup a{border:0;font-weight:500;color:rgb(var(--primary))}
html.dark .dask-m .dask-a sup a{color:rgb(var(--gray-300))}
.dask-m .dask-src{margin:.25rem 0 .5rem;padding:0;list-style:none;font-size:.8125rem;line-height:1.25rem}
.dask-m .dask-src li{margin:0;padding:.125rem 0}
.dask-m .dask-src li::marker{content:none}
.dask-m .dask-src a{font-weight:500;color:var(--tx2);border-bottom:1px solid var(--line-2)}
.dask-m .dask-src a:hover{color:var(--tx);border-color:rgb(var(--primary))}
.dask-m .dask-src b{font-weight:500;color:var(--tx3);margin-right:.5rem}
.dask-m .dask-rate button{display:inline-grid;place-items:center;padding:.375rem;border:0;border-radius:.5rem;color:var(--tx3)}
.dask-m .dask-rate button:hover{background:var(--panel-2);color:var(--tx)}
.dask-m .dask-rate button[aria-pressed=true]{background:none;color:rgb(var(--primary))}
html.dark .dask-m .dask-rate button[aria-pressed=true]{color:rgb(var(--gray-100))}
.dask-m .dask-pre pre{background:var(--panel-2);border-color:var(--line)}
.dask-m .dask-copy{background:var(--panel);border-color:var(--line-2)}
.dask-grab,.dask-scrim{display:none}
@media (max-width:1023px){
  .dask-m{position:fixed;left:0;right:0;bottom:0;top:15dvh;height:auto;margin:0;width:auto;min-width:0;max-width:none;z-index:40;
    border-radius:16px 16px 0 0;transform:translateY(100%);transition:transform .45s cubic-bezier(.32,.72,0,1),visibility 0s .45s}
  .dask-m.on,.dask-m.on.wide{width:auto;min-width:0;max-width:none;overflow:hidden;transform:none;
    transition:transform .45s cubic-bezier(.32,.72,0,1)}
  .dask-m .dask-wide-btn,.dask-m [data-act=new]{display:none!important}
  .dask-m .lg\\:pt-3{padding-top:0}
  .dask-m form{border-radius:1rem}
  .dask-m textarea{height:58px!important;font-size:16px}
  .dask-m .dask-send-m{width:1.75rem;height:1.75rem}
  .dask-grab{display:block;width:48px;height:4px;margin:12px auto 0;flex:none;border-radius:999px;background:rgb(var(--gray-300))}
  html.dark .dask-grab{background:rgb(var(--gray-600))}
  .dask-scrim{display:block;position:fixed;inset:0;z-index:39;background:rgb(0 0 0/.4);opacity:0;visibility:hidden;
    transition:opacity .45s,visibility 0s .45s}
  body.dask-open .dask-scrim{opacity:1;visibility:visible;transition:opacity .45s}
}
@media (prefers-reduced-motion:reduce){.dask-m,.dask-scrim{transition:none!important}}`;

  // Mintlify's icons (its mi-mint-1-* symbols; the page ships only the ones its own UI uses, so they are inlined).
  const MP = {
    sparkle: '<path d="M5.65799 2.99L4.39499 2.569L3.97399 1.306C3.83699 0.898 3.16199 0.898 3.02499 1.306L2.60399 2.569L1.34099 2.99C1.13699 3.058 0.998993 3.249 0.998993 3.464C0.998993 3.679 1.13699 3.87 1.34099 3.938L2.60399 4.359L3.02499 5.622C3.09299 5.826 3.28499 5.964 3.49999 5.964C3.71499 5.964 3.90599 5.826 3.97499 5.622L4.39599 4.359L5.65899 3.938C5.86299 3.87 6.00099 3.679 6.00099 3.464C6.00099 3.249 5.86199 3.058 5.65799 2.99Z" fill="currentColor" stroke="none"/><path d="M9.5 2.75L11.412 7.587L16.25 9.5L11.412 11.413L9.5 16.25L7.587 11.413L2.75 9.5L7.587 7.587L9.5 2.75Z"/>',
    expand: '<path d="M10.75 2.75H15.25V7.25"/><path d="M15.25 2.75L10.75 7.25"/><path d="M2.75 10.75V15.25H7.25"/><path d="M2.75 15.25L7.25 10.75"/>',
    collapse: '<path d="M15.25 7.25H10.75V2.75"/><path d="M10.75 7.25L15.25 2.75"/><path d="M7.25 15.25V10.75H2.75"/><path d="M7.25 10.75L2.75 15.25"/>',
    trash: '<path d="M3 4.75H15"/><path d="M6.75 4.75V3.25C6.75 2.698 7.198 2.25 7.75 2.25H10.25C10.802 2.25 11.25 2.698 11.25 3.25V4.75"/><path d="M13.75 4.75L13.15 13.85C13.098 14.64 12.442 15.25 11.65 15.25H6.35C5.558 15.25 4.902 14.64 4.85 13.85L4.25 4.75"/>',
    close: '<path d="M14 4L4 14"/><path d="M4 4L14 14"/>',
    attach: '<path d="M7.75 5V11.75C7.75 12.578 8.422 13.25 9.25 13.25C10.078 13.25 10.75 12.578 10.75 11.75V4.75C10.75 3.093 9.407 1.75 7.75 1.75C6.093 1.75 4.75 3.093 4.75 4.75V11.75C4.75 14.235 6.765 16.25 9.25 16.25C11.735 16.25 13.75 14.235 13.75 11.75V5"/>',
    up: '<path d="M5.25 8.25L8.25 2.25C9.078 2.25 9.75 2.922 9.75 3.75V6.75H14.012C14.93 6.75 15.632 7.567 15.495 8.475L14.67 13.725C14.558 14.459 13.927 15 13.185 15H5.25"/><path d="M2.25 8.25H5.25V15H2.25z"/>',
    down: '<path d="M12.75 9.75L9.75 15.75C8.922 15.75 8.25 15.078 8.25 14.25V11.25H3.988C3.07 11.25 2.368 10.433 2.505 9.525L3.33 4.275C3.442 3.541 4.073 3 4.815 3H12.75"/><path d="M15.75 9.75H12.75V3H15.75z"/>',
    send: '<path d="M9 1.5754L9 16.4171"/><path d="M2.2563 8.319L9 1.5754L15.7435 8.3191"/>',
  };
  const mi = (name, cls, width = 1.5) => `<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="${cls}">${MP[name]}</svg>`;
  const MINT_ICO_BTN = 'group hover:bg-gray-100 dark:hover:bg-white/10 p-1.5 rounded-lg';
  const MINT_ICO = 'size-4 sm:size-3.5 text-gray-500 group-hover:text-gray-700 dark:group-hover:text-gray-300 shrink-0';
  const MINT_FIELD = 'flex flex-col w-full pointer-events-auto bg-background-light dark:bg-background-dark border border-gray-200 dark:border-white/10 focus-within:border-primary dark:focus-within:border-primary-light transition-colors';
  const MINT_INPUT = 'chat-assistant-input w-full bg-transparent border-0 peer/input text-gray-900 dark:text-gray-100 placeholder-gray-600 dark:placeholder-gray-300 outline-hidden! focus:outline-hidden! focus:ring-0 py-2.5 pl-3.5 pr-10 font-bodyWeight text-sm';
  const MINT_SEND = `dask-send-m chat-assistant-send-button flex justify-center items-center rounded-full p-1 size-6`;
  const MINT_SEND_ICO = mi('send', 'size-2.5 shrink-0 text-white dark:text-white', 2);
  const MINT_PANEL = `<div class="absolute left-0 top-0 bottom-0 w-px z-10 bg-gray-100 dark:bg-gray-800"></div>
<div id="chat-assistant-sheet" class="flex flex-col overflow-hidden shrink-0 relative h-full bg-background-light dark:bg-background-dark chat-assistant-sheet"><div class="dask-grab"></div>
<div class="w-full flex flex-col flex-1 min-h-0 lg:pt-3">
<div class="chat-assistant-sheet-header flex items-center justify-between pb-3 px-4">
<div class="flex items-center gap-2">${mi('sparkle', 'size-5 text-primary dark:text-primary-light shrink-0')}<span class="font-medium text-gray-900 dark:text-gray-100">Assistant</span></div>
<div class="flex items-center gap-1">
<button type="button" class="dask-wide-btn ${MINT_ICO_BTN}" data-act="wide" aria-label="Maximize assistant panel" aria-pressed="false">${mi('expand', `ico-expand ${MINT_ICO}`, 2)}${mi('collapse', `ico-collapse ${MINT_ICO}`, 2)}</button>
<button type="button" class="${MINT_ICO_BTN}" data-act="new" aria-label="Clear chat">${mi('trash', MINT_ICO, 2)}</button>
<button type="button" class="${MINT_ICO_BTN}" data-act="close" aria-label="Close assistant panel">${mi('close', 'size-[20px] sm:size-4 text-gray-500 group-hover:text-gray-700 dark:group-hover:text-gray-300 shrink-0', 2)}</button>
</div></div>
<div class="dask-scroll chat-assistant-sheet-content flex flex-col-reverse flex-1 overflow-y-auto relative px-5 min-h-0">
<div class="grow"></div>
<div class="dask-log-m flex flex-col gap-3 mb-2" aria-live="polite"></div>
<div class="dask-empty mt-4 flex flex-col items-center text-sm"><div class="mx-8 text-center text-gray-400 dark:text-gray-600 text-xs chat-assistant-disclaimer-text">Responses are generated using AI and may contain mistakes.</div></div>
</div>
<div class="px-4 pb-4 shrink-0"><form class="${MINT_FIELD} rounded-3xl"><div class="relative flex items-end"><textarea aria-label="Ask a question" autocomplete="off" placeholder="Ask a question" class="${MINT_INPUT} pb-0!" style="resize:none"></textarea></div>
<div class="flex items-center justify-between px-2 pb-2"><span class="p-1 text-gray-500 dark:text-gray-400" aria-hidden="true">${mi('attach', 'size-3.5 shrink-0')}</span><button type="submit" class="${MINT_SEND}" aria-label="Send message" disabled>${MINT_SEND_ICO}</button></div></form></div>
</div></div>`;

  const SPARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
  const ICONS = {
    new: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    wide: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  };

  const el = (tag, attrs = {}, html) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (html != null) e.innerHTML = html;
    return e;
  };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // The answer's Markdown, the little of it the model is asked to write: fenced code, `code`, **bold**, lists, links to
  // docs pages and [n] citations of the numbered sources. Everything else is text.
  function render(md, sources) {
    const out = [];
    const parts = md.split(/```[^\n]*\n?/);
    parts.forEach((part, i) => {
      if (i % 2) {
        out.push(`<div class="dask-pre"><pre><code>${esc(part.replace(/\n$/, ''))}</code></pre><button type="button" class="dask-copy">Copy</button></div>`);
        return;
      }
      for (const block of part.split(/\n{2,}/)) {
        const lines = block.split('\n').filter((l) => l.trim());
        if (!lines.length) continue;
        const bullet = /^\s*(?:[-*]|\d+[.)])\s+/;
        if (lines.every((l) => bullet.test(l))) {
          const tag = /^\s*\d/.test(lines[0]) ? 'ol' : 'ul';
          out.push(`<${tag}>${lines.map((l) => `<li>${inline(l.replace(bullet, ''), sources)}</li>`).join('')}</${tag}>`);
        } else {
          out.push(`<p>${lines.map((l) => inline(l, sources)).join('<br>')}</p>`);
        }
      }
    });
    return out.join('');
  }

  function inline(text, sources) {
    return esc(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\((\/[^)\s]*|https:\/\/docs\.xenoci\.com(?:\/[^)\s]*)?)\)/g, (m, label, href) => `<a href="${pageUrl(href)}">${label}</a>`)
      .replace(/\[(\d{1,2})\]/g, (m, n) => {
        const s = sources[Number(n) - 1];
        return s ? `<sup><a href="${esc(pageUrl(s.url))}" title="${esc(s.title)}">[${n}]</a></sup>` : m;
      });
  }

  let panel;
  let log;
  let scroller;
  let input;
  let sendBtn;
  let history = [];
  let busy = null;
  let maxQuestion = 500;
  let opener = null;

  function addStyle() {
    if (document.getElementById('dask-style')) return;
    const style = el('style', { id: 'dask-style' });
    style.textContent = mint ? CSS + MINT_CSS : CSS;
    document.head.append(style);
  }

  function build() {
    addStyle();
    if (mint) {
      // Mintlify's sheet container: a sticky flex item next to the page column, which narrows the page as it opens.
      panel = el('div', {
        class: 'dask-m sticky shrink-0 z-22 bg-background-light dark:bg-background-dark mt-(--banner-height,0px) top-(--banner-height,0px) h-[calc(100vh-var(--banner-height,0px))] lg:order-last print:hidden',
        role: 'complementary', 'aria-label': 'Assistant', 'aria-hidden': 'true',
      }, MINT_PANEL);
      placePanel();
      const scrim = el('div', { class: 'dask-scrim' });
      scrim.addEventListener('click', () => hide());
      document.body.append(scrim);
      log = panel.querySelector('.dask-log-m');
      scroller = panel.querySelector('.dask-scroll');
      sendBtn = panel.querySelector('.dask-send-m');
    } else {
      buildPanel();
      log = panel.querySelector('.dask-log');
      scroller = log;
      sendBtn = panel.querySelector('.dask-send');
    }
    input = panel.querySelector('textarea');
    wire();
  }

  function placePanel() {
    const page = document.getElementById('navbar')?.closest('.lg\\:flex-1');
    (page?.parentElement || document.body).append(panel);
  }

  function buildPanel() {
    panel = el('aside', { class: 'dask', 'aria-label': 'Assistant', 'aria-hidden': 'true' });
    panel.innerHTML = `<div class="dask-top"><h2>${SPARK}Assistant</h2>
<button type="button" class="dask-ico" data-act="new" aria-label="New chat" title="New chat">${ICONS.new}</button>
<button type="button" class="dask-ico dask-wide-btn" data-act="wide" aria-label="Expand" aria-pressed="false" title="Expand">${ICONS.wide}</button>
<button type="button" class="dask-ico" data-act="close" aria-label="Close" title="Close (Esc)">${ICONS.close}</button></div>
<p class="dask-note">Responses are generated using AI and may contain mistakes.</p>
<div class="dask-log" aria-live="polite"></div>
<form class="dask-form"><textarea rows="1" placeholder="Ask a question" aria-label="Ask a question"></textarea>
<button type="submit" class="dask-send" aria-label="Send">${ICONS.send}</button></form>`;
    (document.getElementById('docs-overlay-root') || document.body).append(panel);
  }

  function wire() {
    input.maxLength = maxQuestion;
    panel.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      ask(input.value);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        ask(input.value);
      }
    });
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
      // Mintlify's send button stays disabled until there is something to send.
      if (mint) sendBtn.disabled = !!busy || !input.value.trim();
    });
    panel.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') hide();
      else if (act === 'new') reset();
      else if (act === 'wide') {
        const on = panel.classList.toggle('wide');
        document.body.classList.toggle('dask-wide', on);
        e.target.closest('button').setAttribute('aria-pressed', String(on));
      }
      const copy = e.target.closest('.dask-copy');
      if (copy) {
        navigator.clipboard?.writeText(copy.previousElementSibling.textContent).then(() => {
          copy.textContent = 'Copied';
          setTimeout(() => { copy.textContent = 'Copy'; }, 1500);
        });
      }
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hide();
    });
  }

  function show(question) {
    if (!panel) build();
    opener = document.activeElement;
    panel.classList.add('on');
    panel.setAttribute('aria-hidden', 'false');
    document.body.classList.add('dask-open');
    // Mintlify's own rules for an open assistant (the page column gives up the table of contents to the panel).
    if (mint) document.documentElement.dataset.assistantState = 'open';
    // On Mintlify the panel is a flex item beside the page and narrows it by itself.
    if (!mint && innerWidth > 1100) document.body.classList.add('dask-docked');
    open?.setAttribute('aria-expanded', 'true');
    if (question) ask(question);
    // Mintlify's sheet on a phone opens without raising the keyboard.
    else if (!mint || matchMedia('(min-width:1024px)').matches) input.focus();
    if (mint) sendBtn.disabled = !!busy || !input.value.trim();
  }

  function hide() {
    if (!panel) return;
    panel.classList.remove('on');
    panel.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('dask-open', 'dask-docked');
    if (mint) document.documentElement.dataset.assistantState = 'closed';
    open?.setAttribute('aria-expanded', 'false');
    if (opener && document.contains(opener)) opener.focus();
  }

  function reset() {
    busy?.abort();
    busy = null;
    history = [];
    log.replaceChildren();
    input.value = '';
    input.focus();
  }

  function sourceList(sources) {
    if (!sources.length) return null;
    const ul = el('ul', { class: mint ? 'dask-src not-prose' : 'dask-src', 'aria-label': 'Sources' });
    sources.forEach((s, i) => {
      const li = el('li');
      const where = s.heading ? `${s.title} > ${s.heading}` : s.title;
      li.innerHTML = `<b>${i + 1}</b><a href="${esc(pageUrl(s.url))}">${esc(where)}</a>`;
      ul.append(li);
    });
    return ul;
  }

  function rating(id) {
    const box = el('div', { class: 'dask-rate', role: 'group', 'aria-label': 'Was this answer helpful?' });
    const faces = mint ? [mi('up', 'size-3.5'), mi('down', 'size-3.5')] : ['👍', '👎'];
    for (const [good, label, face] of [[true, 'Helpful', faces[0]], [false, 'Not helpful', faces[1]]]) {
      const b = el('button', { type: 'button', 'aria-label': label, 'aria-pressed': 'false', title: label }, face);
      b.addEventListener('click', () => {
        box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        fetch(`${API}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, good }) }).catch(() => {});
      });
      box.append(b);
    }
    return box;
  }

  async function ask(raw) {
    const question = raw.trim();
    if (!question || busy) return;
    input.value = '';
    input.style.height = '';
    log.append(mint
      ? el('div', { class: 'dask-qm flex justify-end items-end w-full flex-col gap-2' }, `<div class="flex px-3 py-2 items-start gap-4 w-fit max-w-[min(100%,36rem)] rounded-2xl bg-gray-100 dark:bg-white/5"><div class="hyphens-auto whitespace-pre-wrap [overflow-wrap:anywhere] text-base lg:text-sm text-gray-800 dark:text-gray-200">${esc(question)}</div></div>`)
      : el('div', { class: 'dask-q' }, esc(question)));
    const answer = mint
      ? el('div', { class: 'dask-a text-sm prose prose-sm prose-gray dark:prose-invert max-w-none' }, `<div class="flex gap-0.5 items-end h-3 py-2" aria-label="Reading the docs">${[0, 0.2, 0.4].map((d) => `<span class="size-1 bg-zinc-400 dark:bg-zinc-500 rounded-full" style="animation:dotBounce 1.4s ease-in-out ${d}s infinite"></span>`).join('')}</div>`)
      : el('div', { class: 'dask-a' }, '<p class="dask-wait">Reading the docs...</p>');
    log.append(answer);
    scroller.scrollTop = scroller.scrollHeight;
    const ctrl = new AbortController();
    busy = ctrl;
    sendBtn.disabled = true;
    let text = '';
    let sources = [];
    let done = null;
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, history }),
        signal: ctrl.signal,
      });
      if (!res.ok || !(res.headers.get('content-type') || '').startsWith('text/event-stream')) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error?.message || 'The assistant is not available right now');
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        buf += dec.decode(value, { stream: true });
        let cut;
        while ((cut = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          const name = /^event: (.+)$/m.exec(block)?.[1];
          const data = /^data: (.+)$/m.exec(block)?.[1];
          if (!name || !data) continue;
          const v = JSON.parse(data);
          if (name === 'sources') sources = v;
          else if (name === 'delta') {
            text += v.t;
            answer.innerHTML = render(text, sources);
            scroller.scrollTop = scroller.scrollHeight;
          } else if (name === 'replace') {
            // The server took back what it had shown: only this text stays, with no sources.
            text = v.t;
            sources = [];
            answer.innerHTML = render(text, sources);
          } else if (name === 'done') done = v;
        }
      }
      if (!done) throw new Error('The answer was cut off. Ask again');
      answer.innerHTML = render(text, sources);
      const list = sourceList(sources);
      if (list) answer.append(list);
      answer.append(rating(done.id));
      if (done.kind === 'answer') history = [...history, { q: question, a: text }].slice(-2);
    } catch (e) {
      if (e.name === 'AbortError') {
        answer.remove();
      } else {
        answer.innerHTML = '';
        answer.append(el('p', { class: 'dask-err', role: 'alert' }, esc(e.message)));
      }
    } finally {
      if (busy === ctrl) busy = null;
      sendBtn.disabled = mint && !input.value.trim();
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  function barField() {
    if (!bar) return;
    bar.classList.add('dask-bar');
    bar.innerHTML = `${SPARK.replace('<svg', '<svg width="16" height="16"')}<input type="text" placeholder="Ask a question..." aria-label="Ask the assistant a question" maxlength="${maxQuestion}"><button type="button" class="dask-send" aria-label="Ask">${ICONS.send}</button>`;
    const field = bar.querySelector('input');
    const go = () => {
      const q = field.value;
      field.value = '';
      show(q);
    };
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) go();
    });
    bar.querySelector('button').addEventListener('click', go);
    bar.hidden = false;
  }

  // Mintlify: the header button (wide screens), the sparkle in the mobile header and the "Ask a question" bar under the
  // page, as Mintlify draws them. Mintlify re-renders its header and page on client-side navigation and when the layout
  // changes, so they are put back whenever the page changes under them.
  function mintChrome() {
    const kbd = /Mac|iP/.test(navigator.platform) ? '⌘I' : 'Ctrl+I';
    open = el('button', {
      type: 'button', id: 'assistant-entry', 'data-layout-item': 'assistant-entry', 'aria-label': 'Ask Assistant', 'aria-keyshortcuts': 'Control+I Meta+I',
      class: 'group/ai flex-none hidden lg:flex items-center justify-center gap-1.5 pl-3 pr-3.5 h-9 rounded-xl bg-background-light dark:bg-background-dark dark:brightness-[1.1] dark:ring-1 dark:hover:brightness-[1.25] ring-1 ring-gray-400/30 hover:ring-gray-600/30 dark:ring-gray-600/30 dark:hover:ring-gray-500/30',
    }, `${mi('sparkle', 'size-4 shrink-0 text-gray-700 group-hover/ai:text-gray-800 dark:text-gray-400 dark:group-hover/ai:text-gray-200')}<span class="text-sm text-gray-500 dark:text-white/50 whitespace-nowrap">Ask Assistant</span><span class="flex-none text-xs font-semibold">${kbd}</span>`);
    const mobile = el('button', { type: 'button', id: 'assistant-entry-mobile', 'data-layout-item': 'assistant-entry', 'aria-label': 'Toggle assistant panel' },
      mi('sparkle', 'size-4.5 text-gray-500 dark:text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'));
    const strip = el('div', { class: 'dask-bar-m left-0 right-0 sticky bottom-0 w-full overflow-hidden z-20 pointer-events-none print:hidden' },
      `<div class="chat-assistant-floating-input w-full relative before:content-[&quot;&quot;] before:absolute before:left-0 before:right-0 before:top-[calc(50%-0.5rem)] sm:before:top-[calc(50%-0.75rem)] before:h-[200px] before:bg-background-light dark:before:bg-background-dark"><div class="relative pb-4 sm:pb-6"><form class="${MINT_FIELD} rounded-2xl"><div class="relative flex items-end"><textarea aria-label="Ask a question" autocomplete="off" placeholder="Ask a question" maxlength="${maxQuestion}" class="${MINT_INPUT}" style="resize:none"></textarea><button type="submit" class="${MINT_SEND} absolute right-2.5 bottom-2" aria-label="Send message" disabled>${MINT_SEND_ICO}</button></div></form></div></div>`);
    const field = strip.querySelector('textarea');
    const send = strip.querySelector('button');
    const go = () => {
      const q = field.value;
      field.value = '';
      send.disabled = true;
      if (q.trim()) show(q);
    };
    field.addEventListener('input', () => { send.disabled = !field.value.trim(); });
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        go();
      }
    });
    strip.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      go();
    });
    mobile.addEventListener('click', () => (panel?.classList.contains('on') ? hide() : show()));

    const mount = () => {
      const search = document.getElementById('search-bar-entry');
      if (search && open.previousElementSibling !== search) {
        search.after(open);
        // The search slot as Mintlify lays it out when it has the assistant: the two side by side, 10px apart.
        search.parentElement.classList.remove('justify-center');
        search.parentElement.classList.add('gap-2.5');
      }
      const searchMobile = document.getElementById('search-bar-entry-mobile');
      if (searchMobile && mobile.previousElementSibling !== searchMobile) searchMobile.after(mobile);
      const own = document.querySelector('[data-assistant-bar]');
      if (own ? strip.previousElementSibling !== own : !strip.isConnected) {
        if (own) own.after(strip);
        else document.getElementById('content-area')?.append(strip);
      }
      if (panel && !panel.isConnected) placePanel();
    };
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        mount();
      });
    }).observe(document.body, { childList: true, subtree: true });
    mount();
  }

  fetch(`${API}/status`, { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (!s?.on || s.open === false) return;
      maxQuestion = s.max_question || maxQuestion;
      addStyle();
      if (mint) mintChrome();
      if (open) {
        open.hidden = false;
        open.setAttribute('aria-expanded', 'false');
        open.addEventListener('click', () => (panel?.classList.contains('on') ? hide() : show()));
      }
      barField();
      // Capture on window so Mintlify's own Ctrl+I (its assistant) does not take the key first.
      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'i') {
          e.preventDefault();
          if (mint) e.stopImmediatePropagation();
          if (panel?.classList.contains('on')) hide();
          else show();
        }
      }, true);
    })
    .catch(() => {});
})();
