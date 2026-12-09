# Agents

docs.xenobox.dev is in English and Korean (owner 2026-12-08, replaces the 2026-12-01 English-only rule). English is the default language and keeps its addresses without a prefix (`/quickstart`); Korean pages live under `ko/` with the same file names (`ko/quickstart.mdx` is `/ko/quickstart`). `/en/...` redirects to the English page. Visitors are routed by browser language (Mintlify dashboard, Site, Language routing, Auto-route by language: Pages without a language).

When you change an English page, change its `ko/` page in the same pull request. Korean style: short, plain polite form (~해요), commands, code, flags, paths and product names unchanged, no middle dot (·), internal links prefixed with `/ko`. The full rules are in the lane notes; the docs assistant index (`scripts/docs_ask_index.py`) reads the English pages only.
