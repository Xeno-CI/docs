#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const KEEP = [
  /^#!/,
  /^#\s*syntax=/,
  /^\/\/\s*@ts-/,
  /^\/[/*]\s*(eslint|biome-ignore|prettier-ignore|istanbul|c8|v8)/,
  /^\/\*\s*webpack[A-Z]/,
  /^\/\*\s*@vite-ignore/,
  /^\/\/go:/,
  /^(\/\/|#|\/\*)\s*SPDX-/,
  /^#\s*yaml-language-server/,
  /^#\s*shellcheck\s/,
  /^#\s*(type|noqa|pragma|pylint|fmt|ruff)\b/,
  /^#\s*-\*-/,
  /^\/\/\/\s*<reference/,
  /^\/\*[*!]?\s*@(jsx|jsxImportSource|jsxRuntime|license|preserve)\b/,
  /^#\s*(cloud-config|include)\b/,
  /^\/[/*]\s*(Copyright|License)/i,
  /^\/[/*][^\n]*\b(ISC|MIT|Apache|BSD|MPL) License\b/,
  /^#\s*(frozen_string_literal|encoding|coding):/,
  /^#\s*rubocop:/,
  /^#\s*requires\b/i,
  /^\/\/\s*(ignore|ignore_for_file):/,
  /legacy-compat/,
];

const C_LIKE = /\.(m?[jt]sx?|cjs|cts|mts|rs|go|swift|kt|kts|java|c|h|cc|cpp|hpp|m|mm|scss|less|dart|gradle|groovy)$/;
const CSS = /\.css$/;
const HASH = /(\.(sh|bash|zsh|py|rb|ya?ml|toml|tf|tfvars|hcl|conf|env|service|timer|ini|cfg|pl|ps1)|(^|\/)(Dockerfile[^/]*|Makefile|\.gitignore|\.dockerignore|Gemfile|Podfile|Brewfile))$/;

function scanCLike(src, { css = false, rustLike = false } = {}) {
  const out = [];
  let i = 0, line = 1;
  const n = src.length;
  const startOfExprCtx = (j) => {
    let k = j - 1;
    while (k >= 0 && /\s/.test(src[k])) k--;
    if (k < 0) return true;
    const ch = src[k];
    if ('(,=:[!&|?{};+-*%<>~^'.includes(ch)) return true;
    const word = src.slice(Math.max(0, k - 10), k + 1).match(/[A-Za-z_$]+$/);
    return !!word && /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(word[0]);
  };
  const tpl = [];
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { line++; i++; continue; }
    if (tpl.length && c === '}' && tpl[tpl.length - 1] === 0) { tpl.pop(); i++; i = scanTemplate(i); continue; }
    if (c === '{' && tpl.length) { tpl[tpl.length - 1]++; i++; continue; }
    if (c === '}' && tpl.length) { tpl[tpl.length - 1]--; i++; continue; }
    if (!css && c === '/' && d === '/') {
      const e = src.indexOf('\n', i); const end = e < 0 ? n : e;
      out.push({ line, text: src.slice(i, end) }); i = end; continue;
    }
    if (c === '/' && d === '*') {
      const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2;
      out.push({ line, text: src.slice(i, end) });
      for (let k = i; k < end; k++) if (src[k] === '\n') line++;
      i = end; continue;
    }
    const rawStart = rustLike && ((c === 'r' && !/[A-Za-z0-9_]/.test(src[i - 1] || '')) || (c === 'b' && d === 'r' && !/[A-Za-z0-9_]/.test(src[i - 1] || ''))) ? (c === 'b' ? i + 1 : i) : -1;
    if (rawStart >= 0 && (src[rawStart + 1] === '#' || src[rawStart + 1] === '"')) {
      let k = rawStart + 1, h = 0; while (src[k] === '#') { h++; k++; }
      if (src[k] === '"') {
        const close = '"' + '#'.repeat(h);
        const e = src.indexOf(close, k + 1); const end = e < 0 ? n : e + close.length;
        for (let m = i; m < end; m++) if (src[m] === '\n') line++;
        i = end; continue;
      }
    }
    if (rustLike && c === "'") {
      if (src[i + 1] === '\\' ? src.indexOf("'", i + 2) - i <= 10 : src[i + 2] === "'") {
        const e = src.indexOf("'", i + (src[i + 1] === '\\' ? 3 : 2)); i = e + 1; continue;
      }
      i++; continue;
    }
    if (c === '"' || (c === "'" && !rustLike)) {
      let k = i + 1;
      while (k < n && src[k] !== c && (rustLike || src[k] !== '\n')) {
        if (src[k] === '\n' || (src[k] === '\\' && src[k + 1] === '\n')) line++;
        k += src[k] === '\\' ? 2 : 1;
      }
      i = k + 1; continue;
    }
    if (!css && !rustLike && c === '`') { i = scanTemplate(i + 1); continue; }
    if (!css && !rustLike && c === '/' && d !== '>' && startOfExprCtx(i)) {
      let k = i + 1, cls = false;
      while (k < n && src[k] !== '\n') {
        if (src[k] === '\\') { k += 2; continue; }
        if (src[k] === '[') cls = true; else if (src[k] === ']') cls = false;
        else if (src[k] === '/' && !cls) break;
        k++;
      }
      if (src[k] === '/') { i = k + 1; continue; }
    }
    i++;
  }
  return out;
  function scanTemplate(k) {
    while (k < n) {
      if (src[k] === '\\') { k += 2; continue; }
      if (src[k] === '\n') line++;
      if (src[k] === '`') return k + 1;
      if (src[k] === '$' && src[k + 1] === '{') { tpl.push(0); return k + 2; }
      k++;
    }
    return k;
  }
}

function scanHash(src, file) {
  const out = [];
  const lines = src.split('\n');
  const yaml = /\.ya?ml$/.test(file);
  let heredoc = null;
  let triple = null;
  lines.forEach((raw, idx) => {
    if (heredoc) { if (raw.trim() === heredoc) heredoc = null; return; }
    if (triple) { if (raw.includes(triple)) triple = null; return; }
    let q = null;
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (q) { if (c === '\\' && q !== "'") { i++; continue; } if (c === q) q = null; continue; }
      if (/\.py$/.test(file) && (raw.startsWith('"""', i) || raw.startsWith("'''", i))) {
        const t = raw.slice(i, i + 3); const e = raw.indexOf(t, i + 3);
        if (e < 0) { triple = t; return; } i = e + 2; continue;
      }
      if (c === '"' || c === "'" || (c === '`' && !yaml)) { if (c === "'" && /\w/.test(raw[i - 1] || '') && /\w/.test(raw[i + 1] || '')) continue; q = c; continue; }
      if (c === '$' && raw[i + 1] === '#') { i++; continue; }
      if (c === '#' && (i === 0 || /\s/.test(raw[i - 1]))) {
        if (/^\s*[|>]-?\s*$/.test(raw.slice(0, i)) && yaml) break;
        out.push({ line: idx + 1, text: raw.slice(i) });
        break;
      }
    }
    const h = raw.match(/<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/);
    if (h && !/\.(ya?ml|py|toml|tf|hcl)$/.test(file)) heredoc = h[1];
  });
  return out;
}

export function findComments(file, src) {
  if (/\.d\.ts$|\.min\.(js|css)$/.test(file)) return [];
  if (C_LIKE.test(file)) return scanCLike(src, { rustLike: /\.rs$/.test(file) });
  if (CSS.test(file)) return scanCLike(src, { css: true });
  if (HASH.test(file)) return scanHash(src, file);
  return [];
}

const keep = (t) => KEEP.some((re) => re.test(t.trim()));

function addedLines(base, file) {
  const diff = execFileSync('git', ['diff', '-U0', '--no-color', base, '--', file], { maxBuffer: 1 << 26 }).toString();
  const set = new Set();
  for (const m of diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = +m[1], count = m[2] === undefined ? 1 : +m[2];
    for (let k = 0; k < count; k++) set.add(start + k);
  }
  return set;
}

const SKIP = /(^|\/)(node_modules|vendor|vendored|upstream|third_party|dist|build|\.next|target|fixtures?|testdata|__snapshots__)\/|\.gen\.[a-z]+$|(^|\/)(package-lock\.json|Cargo\.lock|bun\.lockb?|yarn\.lock|pnpm-lock\.yaml|\.terraform\.lock\.hcl)$/;

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.argv[2] || process.env.NO_COMMENT_BASE || 'origin/dev';
  const files = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', base], { maxBuffer: 1 << 26 }).toString().split('\n').filter((f) => f && !SKIP.test(f) && existsSync(f));
  const bad = [];
  for (const f of files) {
    let src; try { src = readFileSync(f, 'utf8'); } catch { continue; }
    if (src.includes('\u0000')) continue;
    const found = findComments(f, src).filter((c) => !keep(c.text));
    if (!found.length) continue;
    const added = addedLines(base, f);
    for (const c of found) if (added.has(c.line)) bad.push(`${f}:${c.line}: ${c.text.split('\n')[0].slice(0, 100)}`);
  }
  if (bad.length) {
    console.error(`no-comments: ${bad.length} new comment(s) since ${base}. Code comments are not allowed (현수 2026-12-04).`);
    for (const b of bad) console.error('  ' + b);
    process.exit(1);
  }
  console.log(`no-comments: ok (${files.length} changed files since ${base})`);
}
