// Copy count for the docs (growth100 12-02): when a code block's copy button is pressed, one GET tells box which page
// and which ?ref= the visitor came with, so the funnel can compare the guides that answer links point to. The page ref
// is kept for this tab only (sessionStorage), since Mintlify drops the query string when the visitor moves on. Nothing
// else is sent: no text of the block, no cookie. box answers 204 and logs one line (box/server/app.js copyEvent).
(() => {
  if (window.__xenociDocsCopied) return;
  window.__xenociDocsCopied = true;
  const API = 'https://api.xenoci.com/api/v1/copied';
  const KEY = 'xenoci-ref';
  const seen = () => {
    const ref = new URLSearchParams(location.search).get('ref');
    if (ref && /^[A-Za-z0-9_-]{1,64}$/.test(ref)) try { sessionStorage.setItem(KEY, ref); } catch { /* storage off */ }
  };
  seen();
  addEventListener('popstate', seen);
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('[data-testid="copy-code-button"]')) return;
    seen();
    let ref = '';
    try { ref = sessionStorage.getItem(KEY) || ''; } catch { /* storage off */ }
    const q = new URLSearchParams({ what: 'docs', page: location.pathname.toLowerCase().slice(0, 81) });
    if (ref) q.set('ref', ref);
    fetch(`${API}?${q}`, { mode: 'no-cors', keepalive: true, credentials: 'omit' }).catch(() => {});
  }, true);
})();
