// Debugging stopped in another tab: open tabs only change their label and are not reloaded
// Run: node tests/ended.test.js     Counter-check: add --mutants
const { spawnSync } = require('child_process');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { buildShell, yieldSnippet } = require('../build_shell.js');
const { checkConfig } = require('../config.js');

const NAME = 'Test';
const make = (v) => {
  const head = `// ==UserScript==\n// @name ${NAME}\n// @version ${v}\n// @match https://claude.ai/*\n// @grant GM_getValue\n// ==/UserScript==\n`;
  return `${head}(function () {\n    'use strict';\n${yieldSnippet(head)}\n    window.__ran = '${v}';\n})();`;
};
let SHELL = buildShell(make('1'), 'me/repo', 'a.user.js', checkConfig({ shellRepo: 'me/shells' }));
const MUTANTS = [
  ['does not listen', 'GM_addValueChangeListener(ACTIVE_KEY, (key', "GM_addValueChangeListener('x', (key", 'label says ended'],
  ['reloads by itself', 'state.ended = !now; report();', 'state.ended = !now; report(); if (!now) location.reload();', 'was not reloaded'],
  ['label never changes back', 'state.ended = !now;', 'if (!now) state.ended = true;', 'started again'],
];
if (process.argv.includes('--mutants')) {
  let missed = 0;
  MUTANTS.forEach(([name, , , want], i) => {
    const out = spawnSync('node', [__filename], { env: { ...process.env, MUTANT: String(i) }, encoding: 'utf8', timeout: 120000 }).stdout;
    const ok = out.split('\n').some((l) => l.startsWith('FAIL ') && l.includes(want));
    if (!ok) missed++;
    console.log(ok ? 'caught' : 'MISSED', name, ok ? '' : out);
  });
  console.log('MISSED', missed);
  process.exit(missed ? 1 : 0);
}
if (process.env.MUTANT) {
  const [name, from, to] = MUTANTS[process.env.MUTANT];
  if (SHELL.split(from).length !== 2) { console.log('original text not found exactly once:', name); process.exit(2); }
  SHELL = SHELL.replace(from, () => to);
}

let bad = 0;
const ck = (name, ok, info) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info)); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const store = {}; const pages = []; let loads = 0;
  const tab = async (url) => {
    const p = await ctx.newPage();
    pages.push(p);
    p.on('pageerror', (e) => ck('no page errors', false, String(e)));
    await p.exposeFunction('__remote', () => make('2'));
    await p.exposeFunction('__save', async (k, v) => {
      const old = store[k]; store[k] = v;
      for (const q of pages) await q.evaluate(([k, o, v]) => (window.__ls || []).filter((l) => l[0] === k).forEach((l) => l[1](k, o, v)), [k, old, v]).catch(() => {});
    });
    await p.route('**/*', (r) => {
      if (r.request().resourceType() !== 'document') { r.fulfill({ status: 404, body: '' }); return; }
      if (r.request().url().includes('claude.ai')) loads++;
      r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<html><head><script>(function (S) {
        const GM_getValue = (k, d) => (k in S ? S[k] : d);
        const GM_setValue = (k, v) => { S[k] = v; window.__save(k, v); };
        const GM_addValueChangeListener = (k, f) => { (window.__ls = window.__ls || []).push([k, f]); };
        const GM_registerMenuCommand = (t, f) => { window.__menu = f; };
        const GM_xmlhttpRequest = (o) => setTimeout(async () => o.onload({ status: 200, responseText: await window.__remote() }), 30);
        ${SHELL}\n})(${JSON.stringify(store)});</script></head><body></body></html>` });
    });
    await p.goto(url); await p.waitForTimeout(600);
    return p;
  };
  const badge = (p) => p.evaluate(() => document.getElementById('__debug_shell_badge__')?.textContent ?? null);

  const p = await tab('https://claude.ai/chat/1');
  await p.evaluate(() => window.__menu()); await p.waitForTimeout(1200);
  ck('started: the label says so', /^Debugging v2 · /.test(await badge(p)), await badge(p));
  const c = await tab('https://example.com/userscript-dev-shell');
  const send = (cmd) => c.evaluate(([name, cmd]) => document.dispatchEvent(new CustomEvent('debug-shell-control', { detail: JSON.stringify({ name, cmd }) })), [NAME, cmd]);
  loads = 0; await send('off'); await p.waitForTimeout(800);
  ck('stopped elsewhere: the label says ended', (await badge(p)) === 'Debugging ended', await badge(p));
  ck('the open tab was not reloaded', loads === 0, loads);
  const q = await tab('https://claude.ai/chat/2');
  await q.evaluate(() => window.__menu()); await q.waitForTimeout(1200);
  ck('started again: the label changes back', /^Debugging v2 · /.test(await badge(p)), await badge(p));
  await send('off'); await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(800);
  ck('the label is gone after the user reloads', (await badge(p)) === null, await badge(p));
  console.log('FAILS', bad);
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
