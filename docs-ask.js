window.XENOCI_DOCS_ASK_API = 'https://api.xenoci.com/api/v1/docs/ask';
// The docs assistant (docs-ask 11-29): the "Ask XenoCI" button of a docs page opens a panel on the right where a
// question about box is answered from the docs, with the pages it came from under the answer.
//
// Works on its own: it needs only the places docs_shell.py puts on every docs page (#docs-ask-open, #docs-ask-bar,
// #docs-overlay-root), brings its own styles, and reads the site's colour variables so light and dark follow the page.
// Nothing shows until GET /api/v1/docs/ask/status answers 200: with the server switch off that is a 404 and the buttons
// stay hidden. No cookie, no storage, no outside script.
//
// Mintlify (Xeno-CI/docs, every .js at the repo root runs on every page): the page has none of the places above, so the
// script makes its own floating button, lays the panel over the page and uses Mintlify's colours (.dask-mint). The API
// is on another origin there, set by window.XENOCI_DOCS_ASK_API before this file runs. The docs repo copy is this file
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

  // On docs.xenoci.com a docs page is /<slug>, not /docs/<slug> (box/server/pages.js docsHostHtml). Absolute links
  // (the Mintlify index: https://docs.xenoci.com/ios/build#signing) stay as they are.
  const docsHost = location.hostname.startsWith('docs.');
  const pageUrl = (u) => (/^https?:/.test(u) || !(docsHost || mint) ? u : u.replace(/^\/docs(?=\/|$)/, '') || '/');

  const CSS = `
.xask-entry{flex:none;display:none;align-items:center;gap:6px;height:36px;padding:0 14px 0 12px;margin-left:10px;border-radius:12px;border:0;
  background:rgb(var(--background-light,245 245 245));color:rgb(113 113 111);font:inherit;font-size:14px;cursor:pointer;
  box-shadow:0 0 0 1px rgb(156 163 175 / .3);transition:box-shadow .15s ease,color .15s ease}
.xask-entry:hover{box-shadow:0 0 0 1px rgb(75 85 99 / .3);color:rgb(55 65 81)}
.xask-entry:focus-visible{outline:2px solid rgb(var(--primary,57 60 0));outline-offset:2px}
@media (min-width:1024px){.xask-entry{display:flex}}
.xask-ico{width:16px;height:16px;flex:none}
.xask-key{font:inherit;font-size:12px;font-weight:600;color:rgb(113 113 111)}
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
.dask-mint{--panel:#0f1117;--panel-2:#1b1e26;--bg:#0b0d11;--tx:#f3f4f6;--tx2:#a1a7b3;--tx3:#6b7280;
  --line:#ffffff14;--line-2:#ffffff26;--blue:#60a5fa;--btn:#2563eb;--btn-2:#1d4ed8;--btn-ink:#fff;--amber:#f2b84b;
  --sans:system-ui,-apple-system,'Segoe UI',sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,monospace}
html:not(.dark) .dask-mint{--panel:#fff;--panel-2:#f3f4f6;--bg:#f9fafb;--tx:#111827;--tx2:#4b5563;--tx3:#6b7280;
  --line:#0000000f;--line-2:#0000001f;--blue:#2563eb}
.dask.dask-mint{z-index:2147483000;box-shadow:-12px 0 40px #0000004d}
.dask-fab{position:fixed;right:24px;bottom:24px;z-index:2147482999;display:flex;align-items:center;gap:8px;height:40px;
  padding:0 16px 0 14px;border:0;border-radius:999px;background:var(--btn);color:var(--btn-ink);font:500 14px/1 var(--sans);
  cursor:pointer;box-shadow:0 4px 16px #2563eb59,0 1px 3px #0000004d;transition:transform .15s ease,background .15s ease}
.dask-fab:hover{background:var(--btn-2);transform:translateY(-1px)}
.dask-fab:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.dask-fab svg{width:16px;height:16px}
.dask-fab kbd{font:inherit;font-size:12px;opacity:.7}
body.dask-open .dask-fab{display:none}
@media (max-width:1100px){body.dask-docked,body.dask-docked.dask-wide{padding-right:0}}
@media (max-width:760px){.dask-fab{right:16px;bottom:16px}.dask-fab kbd{display:none}}
/* Mintlify's own "Ask a question" bar sits under the content column; below xl that column reaches the right edge. */
@media (max-width:1279px){body:has([data-assistant-bar]:not(.invisible)) .dask-fab{bottom:104px}}
@media (max-width:760px){.dask,.dask.wide{width:100%;border-left:0}.dask-wide-btn{display:none}}
@media (prefers-reduced-motion:reduce){.dask{transition:none}}
html.xask-docked{padding-right:var(--xask-w,368px)}
html.xask-docked [data-layout-item="side-panel"]{display:none}
html.xask-docked [data-layout-item="search-entry"]{min-width:0;overflow:hidden}
html.xask-docked [data-layout-item="search-entry"] *{min-width:0}
html.xask-docked [data-search-item="trigger-hint"]{display:none}
html.xask-docked [data-search-item="trigger-label"]{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html.xask-docked .dask,html.xask-docked .dask.wide{width:var(--xask-w,368px);transition:none}
`;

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
  let input;
  let sendBtn;
  let history = [];
  let busy = null;
  let maxQuestion = 500;
  let opener = null;

  function addStyle() {
    if (document.getElementById('dask-style')) return;
    const style = el('style', { id: 'dask-style' });
    style.textContent = CSS;
    document.head.append(style);
  }

  function build() {
    addStyle();
    panel = el('aside', { class: mint ? 'dask dask-mint' : 'dask', 'aria-label': 'Ask XenoCI', 'aria-hidden': 'true' });
    panel.innerHTML = `<div class="dask-top"><h2>${SPARK}Ask XenoCI</h2>
<button type="button" class="dask-ico" data-act="new" aria-label="New chat" title="New chat">${ICONS.new}</button>
<button type="button" class="dask-ico dask-wide-btn" data-act="wide" aria-label="Expand" aria-pressed="false" title="Expand">${ICONS.wide}</button>
<button type="button" class="dask-ico" data-act="close" aria-label="Close" title="Close (Esc)">${ICONS.close}</button></div>
<p class="dask-note">Answers come from the XenoCI Box docs and can be wrong. Check the linked page.</p>
<div class="dask-log" aria-live="polite"></div>
<form class="dask-form"><textarea rows="1" placeholder="Ask a question" aria-label="Ask a question"></textarea>
<button type="submit" class="dask-send" aria-label="Send">${ICONS.send}</button></form>`;
    (document.getElementById('docs-overlay-root') || document.body).append(panel);
    log = panel.querySelector('.dask-log');
    input = panel.querySelector('textarea');
    sendBtn = panel.querySelector('.dask-send');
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
    });
    panel.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') hide();
      else if (act === 'new') reset();
      else if (act === 'wide') {
        const on = panel.classList.toggle('wide');
        document.body.classList.toggle('dask-wide', on);
        document.documentElement.style.setProperty('--xask-w', on ? '720px' : '368px');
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
    // Mintlify's header and sidebars are fixed, so padding the body would not move them: there the panel lies over the page.
    if (!mint && innerWidth > 1100) document.body.classList.add('dask-docked');
    if (mint && innerWidth >= 1024) document.documentElement.classList.add('xask-docked');
    open?.setAttribute('aria-expanded', 'true');
    if (question) ask(question);
    else input.focus();
  }

  function hide() {
    if (!panel) return;
    panel.classList.remove('on');
    panel.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('dask-open', 'dask-docked');
    document.documentElement.classList.remove('xask-docked');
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
    const ul = el('ul', { class: 'dask-src', 'aria-label': 'Sources' });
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
    for (const [good, label, face] of [[true, 'Helpful', '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>'], [false, 'Not helpful', '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>']]) {
      const b = el('button', { type: 'button', 'aria-label': label, 'aria-pressed': 'false', title: label });
      b.innerHTML = face;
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
    log.append(el('div', { class: 'dask-q' }, esc(question)));
    const answer = el('div', { class: 'dask-a' }, '<p class="dask-wait">Reading the docs...</p>');
    log.append(answer);
    answer.scrollIntoView({ block: 'end' });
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
            log.scrollTop = log.scrollHeight;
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
      sendBtn.disabled = false;
      log.scrollTop = log.scrollHeight;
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

  fetch(`${API}/status`, { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then(async (s) => {
      if (!s?.on || s.open === false) return;
      maxQuestion = s.max_question || maxQuestion;
      addStyle();
      if (mint) {
        // The same entry Mintlify draws in its header when its own assistant is on: next to the search button,
        // same classes, sparkle icon and shortcut label. Only the answers come from our API.
        const key = /Mac|iP/.test(navigator.platform) ? '⌘J' : 'Ctrl+J';
        const make = () => {
          const b = el('button', { type: 'button', id: 'xenoci-ask-entry', 'aria-label': 'Ask XenoCI', 'aria-keyshortcuts': 'Control+J Meta+J',
            class: 'xask-entry' },
            `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="xask-ico"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/></svg><span class="xask-label">Ask XenoCI</span><kbd class="xask-key">${key}</kbd>`);
          return b;
        };
        const place = () => {
          if (document.getElementById('xenoci-ask-entry')) return document.getElementById('xenoci-ask-entry');
          const search = document.querySelector('[data-layout-item="search-entry"]');
          if (!search || !search.parentElement) return null;
          const b = make();
          search.parentElement.insertBefore(b, search.nextSibling);
          return b;
        };
        open = place();
        if (!open) {
          // The header renders after this script on some pages: try for a few seconds, then fall back to a floating button.
          for (let i = 0; i < 20 && !open; i++) { await new Promise((r) => setTimeout(r, 150)); open = place(); }
        }
        if (!open) {
          open = el('button', { type: 'button', class: 'dask-fab dask-mint', 'aria-keyshortcuts': 'Control+I Meta+I' }, `${SPARK}<span>Ask XenoCI</span><kbd>${key}</kbd>`);
          document.body.append(open);
        }
        // Mintlify re-renders its header on navigation: put the entry back when it disappears.
        new MutationObserver(() => { if (!document.getElementById('xenoci-ask-entry') && document.querySelector('[data-layout-item="search-entry"]')) { const b = place(); if (b && b !== open) { open = b; b.addEventListener('click', () => (panel?.classList.contains('on') ? hide() : show())); } } }).observe(document.body, { childList: true, subtree: true });
      }
      if (open) {
        open.hidden = false;
        open.setAttribute('aria-expanded', 'false');
        open.addEventListener('click', () => (panel?.classList.contains('on') ? hide() : show()));
      }
      barField();
      // Capture on window so Mintlify's own Ctrl+I (its assistant) does not take the key first.
      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'j') {
          e.preventDefault();
          if (panel?.classList.contains('on')) hide();
          else show();
        }
      }, true);
    })
    .catch(() => {});
})();
