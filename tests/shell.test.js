// Tests for the debug shell and the step-aside code, in Chromium with fake GM_ functions. Both load orders are tested.
// Run: node tests/shell.test.js     Counter-check (each deliberate fault must be caught): node tests/shell.test.js --mutants [part of a name]
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { buildShell, yieldSnippet, canYield, hashOf, TEXTS } = require('../build_shell.js');
const { checkConfig, CLAUDE_HOSTS } = require('../config.js');

const CTRL = 'https://example.com/userscript-dev-shell';
const NAME = "Test '腳本"; // quotes and non-ASCII on purpose
const config = (extra) => checkConfig({ strictSites: ['bank.test'], ...extra });
const make = (v, extra = '') => {
  const head = `// ==UserScript==\n// @name ${NAME}\n// @name:fr T\n// @version ${v}\n// @match https://a.test/*\n// @grant GM_getValue\n// ==/UserScript==\n`;
  return `${head}(function () {\n    'use strict';\n${yieldSnippet(head)}\n    window.__ran = (window.__ran || []).concat('${v}'); window.__early = !window.__pageScript; ${extra}\n})();`;
};
const build = (extra) => buildShell(make('1'), 'me/repo', 'scripts/中文/a.user.js', config(extra));
let SHELL = build();
let STRICT = build({ mode: 'strict' });

// [name, original, replacement, the check that must fail]
const MUTANTS = [
  ['uses the network while idle', 'sessionStorage.removeItem(RELOAD_KEY); // so the same', "fetchLatest(''); sessionStorage.removeItem(RELOAD_KEY); // so the same", 'idle: only'],
  ['does not answer the released script', 'if (e.detail === SCRIPT_NAME) e.preventDefault(); }); // answer', '}); // answer', 'after a reload only'],
  ['does not notice the released script', "if (!document.dispatchEvent(new CustomEvent('debug-shell-here'", "if (false && !document.dispatchEvent(new CustomEvent('debug-shell-here'", 'takes over on a new site'],
  ['never times out', 'Date.now() - s.at < ACTIVE_MS', 'true', 'times out'],
  ['can reload forever', 'if (sessionStorage.getItem(RELOAD_KEY) === reason) { fail(failure); return; }', '', 'no endless reloading'],
  ['does not check what it fetched', "if (r.status !== 200 || !code.startsWith('// ==UserScript==') || !code.includes(SCRIPT_NAME))", 'if (false)', 'signed out'],
  ['label blocks clicks', 'pointer-events:none;', '', 'label lets clicks through'],
  ['no second way when eval is forbidden', 'if (blocked === null) __runDebugPayload', 'if (true) __runDebugPayload', 'runs without eval'],
  ['forgets the nonce', 'if (nonce) script.nonce = nonce;', '', 'runs without eval'],
  ['hides syntax errors', 'run.error = e.error || new Error(e.message);', '', 'syntax error without eval'],
  ['no start menu', "if (isTop) GM_registerMenuCommand(say('menuStart'), start);", '', 'user can start from the menu'],
  ['cannot restart the same version', 'sessionStorage.removeItem(RELOAD_KEY); // so the same', '// so the same', 'user can start from the menu'],
  ['listens to other scripts', 'if (msg.name !== SCRIPT_NAME) return;', '', 'ignores signals for another script'],
  ['target sites can start it', 'if (atControl) {\n        if (!isTop) return;', 'if (atControl || !active) {\n        if (!isTop) return;', 'a page cannot start it'],
  ['strict sites accept the control page', "(started.by === 'menu' || !strictHere)", 'true', 'not on claude.ai'],
  ['Claude sites are not strict', 'STRICT_EVERYWHERE || onClaudeSite ||', 'STRICT_EVERYWHERE ||', 'not on claude.ai'],
  ['own strict sites are ignored', '|| isOn(STRICT_SITES)', '', 'not on www.bank.test'],
  ['subdomains are not covered', 'host === site || host.endsWith(`.${site}`)', 'host === site', 'not on www.bank.test'],
  ['look-alike names count as strict', 'host.endsWith(`.${site}`)', 'host.endsWith(site)', 'notbank.test is an ordinary site'],
  ['trailing dot escapes the strict list', "location.hostname.replace(/\\.$/, '')", 'location.hostname', 'not on claude.ai.'],
  ['strict site clears the saved script', "if (!started && GM_getValue(CODE_KEY, ''))", "if (GM_getValue(CODE_KEY, ''))", 'visiting claude.ai'],
  ['late scripts get through', 'else if (!onClaudeSite && (document.body || !isTop)) throw', 'else if (false) throw', 'late script'],
  ['late scripts get through on strict sites', 'else if (!onClaudeSite && (document.body', 'else if (!strictHere && (document.body', 'late script is refused on a strict site'],
  ['control page overwrites the user', "readStarted()?.by !== 'menu') GM_setValue", 'true) GM_setValue', 'not overwritten'],
  ['strict mode accepts the control page', "msg.cmd === 'on' && !STRICT_EVERYWHERE &&", "msg.cmd === 'on' &&", 'strict mode: nothing is stored'],
  ['strict mode honours an old start', "&& (s.by === 'menu' || !STRICT_EVERYWHERE)", '', 'strict mode: an old control page start'],
];
const runMutant = (i) => new Promise((resolve) => {
  const child = spawn('node', [__filename], { env: { ...process.env, MUTANT: String(i) }, timeout: 180000 });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.on('close', () => resolve(out));
});
async function runMutants(only) {
  const todo = MUTANTS.map((m, i) => i).filter((i) => !only || MUTANTS[i][0].includes(only));
  let missed = 0;
  const worker = async () => {
    while (todo.length) {
      const i = todo.shift(); const [name, , , expected] = MUTANTS[i];
      const out = await runMutant(i);
      const ok = out.split('\n').some((l) => l.startsWith('FAIL ') && l.includes(expected));
      if (!ok) missed++;
      console.log(ok ? 'caught' : 'MISSED', name, ok ? '' : out.split('\n').filter((l) => !l.startsWith('PASS')).join('|').slice(0, 400));
    }
  };
  await Promise.all([worker(), worker()]); // more at once overloads small machines and makes every fault look missed
  console.log('MISSED', missed);
  process.exit(missed ? 1 : 0);
}
if (process.env.MUTANT) {
  const [name, from, to] = MUTANTS[process.env.MUTANT];
  if (SHELL.split(from).length !== 2) { console.log('original text not found exactly once:', name); process.exit(2); }
  SHELL = SHELL.replace(from, () => to);
  STRICT = STRICT.replace(from, () => to);
}

let bad = 0;
const ck = (name, ok, info) => {
  if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info));
  if (!ok && process.env.MUTANT && name.includes(MUTANTS[process.env.MUTANT][3])) process.exit(1); // caught, the rest does not matter
};

// Each script gets its own function and its own GM storage. The storage lives in Node, so it survives reloads and is shared by all sites, as in Tampermonkey
const wrap = (id, code, store) => `(function (S) {
  const GM_getValue = (k, d) => (k in S ? S[k] : d);
  const GM_setValue = (k, v) => { S[k] = v; window.__save('${id}', k, v); };
  const GM_addValueChangeListener = () => {};
  const GM_registerMenuCommand = (t, f) => { window.__menu = f; };
  const GM_xmlhttpRequest = (o) => { window.__fetches = (window.__fetches || 0) + 1; setTimeout(async () => { const c = await window.__remote(o.url); if (c === null) o.onerror(); else o.onload({ status: 200, responseText: c }); }, 30); };
${code}
})(${JSON.stringify(store)});`;

function checkGenerated() {
  ck('step-aside code is recognised', canYield(make('1')) && !canYield(make('1').replace('debug-shell-ask', 'x')));
  ck('loads from the dev branch', build().includes('SOURCE = "https://github.com/me/repo/raw/refs/heads/dev/scripts/%E4%B8%AD%E6%96%87/a.user.js"'));
  ck('shell updates itself from beside the script on dev', ['updateURL', 'downloadURL'].every((k) => new RegExp(`@${k} +https://github.com/me/repo/raw/refs/heads/dev/scripts/%E4%B8%AD%E6%96%87/a.debug.user.js\\n`).test(build())));
  ck('reworded comments still count as step-aside code', canYield(make('1').replace('// this copy is being run by the debug shell', '// 別的說明').replace('/* the site blocks localStorage */', '/* x */')));
  ck('every localised name gets the suffix', /@name +Test '腳本 \[Debug\]/.test(build()) && /@name:fr +T \[Debug\]/.test(build()));
  ck('Chinese texts', /@name +Test '腳本【除錯用】/.test(build({ language: 'zh-TW' })) && build({ language: 'zh-TW' }).includes('開始除錯（正式版讓位）'));
  ck('both languages have the same texts', Object.keys(TEXTS.en).join() === Object.keys(TEXTS['zh-TW']).join());
  ck('no placeholder is left over', !/__[A-Z]+(_[A-Z]+)*__/.test([SHELL, STRICT].join('')));
  ck('Claude hosts are the same in both files', build().includes(`CLAUDE_HOSTS = ['${CLAUDE_HOSTS.join("', '")}']`));
  ck('the demo script can step aside', canYield(fs.readFileSync(path.join(__dirname, '../demo/hello.user.js'), 'utf8')));
}

(async () => {
  if (process.argv.includes('--mutants')) { await runMutants(process.argv[process.argv.indexOf('--mutants') + 1]); return; }
  checkGenerated();
  const browser = await chromium.launch();
  for (const order of ['shell first', 'release first']) {
    const T = (n) => `[${order}] ${n}`;
    const store = { shell: {}, formal: {} };
    const o = { shell: SHELL, remote: make('2'), formal: make('1'), shellOn: true, noSave: false, csp: false, late: false, libs: 0, lib: { 'https://cdn.test/a.js': '(function(root){ root.LibA = 41; })(this);', 'https://cdn.test/b.js': 'var LibB = 1;' } };
    let loads = 0;
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => { if (!/broken|SyntaxError/.test(String(e) + e.name)) ck(T('no page errors'), false, String(e.stack).slice(0, 300)); });
    await p.route('**/*', (r) => {
      if (r.request().resourceType() !== 'document') { r.fulfill({ status: 404, body: '' }); return; }
      loads++;
      const s = [wrap('shell', o.shell, store.shell), wrap('formal', o.formal, store.formal)];
      if (!o.shellOn) s.shift(); else if (order === 'release first') s.reverse();
      const N = o.csp ? ' nonce="abc"' : '';
      r.fulfill({
        headers: { 'content-type': 'text/html; charset=utf-8', ...(o.csp && { 'content-security-policy': "script-src 'nonce-abc'" }) },
        body: `<html><head>${o.late ? `<script${N}>window.__pageScript=1</script></head><body>` : ''}${s.map((x) => `<script${N}>${x.replace(/<\/script/g, '<\\/script')}</script>`).join('')}</head><body style="margin:0"><button id="b" style="position:fixed;left:0;bottom:0;width:300px;height:60px" onclick="window.__hit=1">x</button><script${N}>window.__pageScript=1</script></body></html>`,
      });
    });
    await p.exposeFunction('__remote', (u) => (u.startsWith('https://cdn.test/') ? (o.libs++, o.lib[u]) : o.remote));
    await p.exposeFunction('__save', (id, k, v) => { if (!(o.noSave && k === '__debug_shell_code__')) store[id][k] = v; });

    const go = async (u = 'https://a.test/', ms = 700) => { loads = 0; await p.goto(u); await p.waitForTimeout(ms); };
    const send = (n, c) => p.evaluate(([n, c]) => document.dispatchEvent(new CustomEvent('debug-shell-control', { detail: JSON.stringify({ name: n, cmd: c }) })), [n, c]).catch(() => {});
    const control = async (cmd, name = NAME) => { await p.goto(CTRL); await send(name, cmd); await p.waitForTimeout(150); };
    const signal = async (cmd, name = NAME, ms = 900) => { await control(cmd, name); await go('https://a.test/', ms); };
    const menu = async (ms = 900) => { await p.evaluate(() => window.__menu?.()).catch(() => {}); await p.waitForTimeout(ms); };
    const st = () => p.evaluate(() => ({ ...JSON.parse(document.documentElement.dataset.debugShell || '{}'), ran: (window.__ran || []).join(), early: window.__early, fetches: window.__fetches || 0, badge: document.getElementById('__debug_shell_badge__')?.textContent ?? null, flag: Object.keys(localStorage).filter((k) => k.startsWith('__debug')).length }));
    let s;
    const on = async (u, v, name, ms = 1200) => { await go(u, ms); s = await st(); ck(T(name), s.ran === v, s); };
    try {
      await go(); s = await st();
      ck(T('idle: only the released script, no network, nothing on the page'), s.ran === '1' && s.fetches === 0 && s.badge === null && s.status === undefined && loads === 1, { s, loads });
      await signal('on', 'another script'); s = await st();
      ck(T('ignores signals for another script'), s.ran === '1' && !store.shell.__debug_shell_active_at__, s);
      await send(NAME, 'on'); await p.waitForTimeout(900); s = await st();
      ck(T('a page cannot start it'), s.ran === '1' && s.status === undefined && !store.shell.__debug_shell_active_at__, s);
      await control('status'); s = await st();
      ck(T('control page reports idle'), s.status === 'standby' && s.active === false && s.mode === 'normal' && s.badge === null, s);

      await signal('on'); s = await st();
      ck(T('once started, only the dev version runs'), s.ran === '2' && s.status === 'latest' && s.badge === `Debugging v2 · ${s.hash}` && s.hash === hashOf(o.remote), { s, loads });
      await control('status'); s = await st();
      ck(T('control page does not run the script and reports on'), s.ran === '1' && s.status === 'on' && s.by === 'control' && s.badge === null, s);

      // strict sites
      await go('https://claude.ai/', 1200); s = await st();
      ck(T('control page start: not on claude.ai'), s.ran === '1' && s.fetches === 0 && s.badge === null, s);
      ck(T('visiting claude.ai does not stop debugging elsewhere'), store.shell.__debug_shell_code__ === o.remote);
      await on('https://claude.ai./', '1', 'control page start: not on claude.ai. (trailing dot)');
      await on('https://www.bank.test/', '1', 'control page start: not on www.bank.test (own strict list)');
      await on('https://notbank.test/', '2', 'notbank.test is an ordinary site');

      await go(); s = await st();
      ck(T('runs before the page’s own code'), s.early === true, s);
      await p.mouse.click(30, p.viewportSize().height - 18);
      ck(T('label lets clicks through'), (await p.evaluate(() => window.__hit)) === 1);
      await go('https://a.test/', 1600); s = await st();
      ck(T('after a reload only the dev version runs'), s.ran === '2' && loads === 1, { s, loads });
      await go('https://b.test/', 1200); s = await st();
      ck(T('takes over on a new site'), s.ran === '2' && loads <= 2 && s.status === 'latest', { s, loads });

      o.remote = make('3'); await go(); s = await st();
      ck(T('a pushed version is running after one reload'), s.ran === '3' && loads === 2 && s.hash === hashOf(o.remote), { s, loads });
      o.remote = '<!doctype html>login'; await go(); s = await st();
      ck(T('signed out: keeps the old version and shows red'), s.ran === '3' && s.status === 'error' && /signed in/.test(s.badge), s);
      o.remote = make('4', 'throw new Error("broken");'); await go(); s = await st();
      ck(T('a crash shows red'), s.status === 'error' && /failed: broken/.test(s.badge), s);
      o.remote = make('5'); await go(); s = await st();
      ck(T('recovers once fixed'), s.ran === '5' && s.status === 'latest', s);

      // sites that forbid eval
      o.csp = true;
      o.remote = make('5c', 'window.__gm = [GM_getValue("none", 7), typeof GM_xmlhttpRequest, typeof unsafeWindow, typeof __debug_shell_run__, window.__debug_shell_run__].join();'); await go(); s = await st();
      ck(T('runs without eval, still before the page’s own code'), s.ran === '5c' && s.early === true && s.status === 'latest', s);
      const gm = await p.evaluate(() => window.__gm);
      ck(T('GM_ functions work without eval and do not leak to the page'), gm === '7,function,undefined,undefined,', gm);
      o.remote = make('5d', 'throw new Error("broken");'); await go(); s = await st();
      ck(T('crash without eval shows red'), s.status === 'error' && /failed: broken/.test(s.badge), s);
      o.remote = make('5e', '}{broken'); await go(); s = await st();
      ck(T('syntax error without eval shows red'), s.status === 'error' && /failed: .*(SyntaxError|Unexpected|token)/.test(s.badge), s);
      o.remote = make('5f'); o.late = true; await go(); s = await st();
      ck(T('late script without eval is refused'), s.ran === '' && /runs later/.test(s.badge), s);
      store.shell.__debug_shell_active_at__ = { at: Date.now(), by: 'menu' };
      await go('https://bank.test/', 1500); s = await st();
      ck(T('late script is refused on a strict site too'), s.ran === '' && /runs later/.test(s.badge), s);
      await go('https://claude.ai/', 1500); s = await st();
      ck(T('late script is allowed on Claude’s own site when the user started it'), s.ran === '5f', s);
      store.shell.__debug_shell_active_at__ = { at: Date.now(), by: 'control' };
      o.late = false; o.csp = false; o.remote = make('5'); await go();

      // libraries
      const sum = crypto.createHash('sha256').update(o.lib['https://cdn.test/b.js']).digest('base64');
      const withLibs = (v, h) => make(v, 'window.__lib = LibA + LibB;').replace('// @grant', () => `// @require https://cdn.test/a.js\n// @require https://cdn.test/b.js#sha256=${h}\n// @grant`);
      o.remote = withLibs('6', 'AAAA'); await go(); s = await st();
      ck(T('wrong library checksum: red, new version not used'), s.ran === '5' && /checksum/.test(s.badge), s);
      o.remote = withLibs('7', sum); await go(); s = await st();
      ck(T('libraries are fetched and usable'), s.ran === '7' && s.status === 'latest' && (await p.evaluate(() => window.__lib)) === 42, s);
      o.libs = 0; await go();
      ck(T('unchanged libraries are not fetched again'), o.libs === 0, o.libs);
      o.remote = make('5'); await go();

      // stopping
      await signal('off', NAME, 2000); s = await st();
      ck(T('stopped: only the released script, saved code is gone'), s.ran === '1' && s.badge === null && s.fetches === 0 && s.flag === 0 && store.shell.__debug_shell_code__ === '' && store.shell.__debug_shell_libs__ === '', { s, loads });
      await go('https://b.test/', 2000); s = await st();
      ck(T('a site with an old marker recovers too'), s.ran === '1' && s.flag === 0, { s, loads });

      // started by the user
      await go('https://claude.ai/', 1500); await menu(); s = await st();
      ck(T('menu start works on claude.ai'), s.ran === '5' && s.status === 'latest', s);
      await control('on'); s = await st();
      ck(T('a start made by the user is not overwritten'), s.by === 'menu', s);
      await control('off');
      await go(); await menu(); s = await st();
      ck(T('user can start from the menu'), s.ran === '5' && s.status === 'latest', s);
      await menu(); s = await st();
      ck(T('user can stop from the menu'), s.ran === '1', s);

      await signal('on'); store.shell.__debug_shell_active_at__ = { at: Date.now() - 12 * 3600e3 - 1, by: 'control' };
      await go('https://a.test/', 2000); s = await st();
      ck(T('times out back to the released script'), s.ran === '1' && s.badge === null && store.shell.__debug_shell_code__ === '', s);

      // strict mode: every site
      await control('off'); o.shell = STRICT; await control('on'); s = await st();
      ck(T('strict mode: control page says the menu is required'), s.status === 'menu-required' && s.active === false && s.mode === 'strict', s);
      ck(T('strict mode: nothing is stored'), !store.shell.__debug_shell_active_at__, store.shell.__debug_shell_active_at__);
      store.shell.__debug_shell_active_at__ = { at: Date.now(), by: 'control' }; await control('status'); s = await st();
      ck(T('strict mode: an old control page start does not count'), s.active === false, s);
      await on('https://a.test/', '1', 'strict mode: control page cannot start it on any site');
      await menu(); s = await st();
      ck(T('strict mode: the user can start it'), s.ran === '5' && s.status === 'latest', s);
      await signal('off', NAME, 1500); s = await st();
      ck(T('strict mode: the control page can stop it'), s.ran === '1' && s.badge === null, s);
      o.shell = SHELL;

      // things going wrong
      await signal('on'); o.shellOn = false; await go('https://a.test/', 2000); s = await st();
      ck(T('shell switched off or removed: the released script recovers'), s.ran === '1' && loads === 2, { s, loads });
      o.shellOn = true; await signal('off');
      o.formal = make('1').replace(yieldSnippet(make('1')), ''); await go(); await signal('on', NAME, 1500); s = await st();
      ck(T('release without step-aside code: both run (known limit)'), s.ran.includes('1') && s.ran.includes('5'), s);
      o.formal = make('1'); await signal('off'); o.noSave = true; await signal('on', NAME, 1500); s = await st();
      ck(T('nothing can be saved: no endless reloading'), loads <= 3 && /not be saved/.test(s.badge), { s, loads });
    } catch (e) { bad++; console.log('FAIL test aborted', order, e); }
    await ctx.close();
  }
  console.log('FAILS', bad);
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
