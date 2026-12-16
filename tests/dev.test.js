// Tests for dev.js against a fake GitHub on this computer; no real repo is touched. Run: node tests/dev.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { yieldSnippet } = require('../build_shell.js');

const DEV = path.join(__dirname, '..', 'dev.js');
const T = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'devtest-'));
const bare = path.join(T, 'remote.git');
const shellBare = path.join(T, 'shell.git');
const gitconfig = path.join(T, 'gitconfig');
fs.writeFileSync(gitconfig, `[url "file://${bare}"]\n\tinsteadOf = https://github.com/me/repo\n[url "file://${shellBare}"]\n\tinsteadOf = https://github.com/me/shells\n[user]\n\tname = t\n\temail = t@t\n[init]\n\tdefaultBranch = main\n`);
const env = { ...process.env, GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1' };
const sh = (cwd, c, ...a) => { const r = spawnSync(c, a, { cwd, env, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
const git = (cwd, ...a) => { const r = sh(cwd, 'git', ...a); if (r.code) throw new Error(a.join(' ') + r.out); return r.out; };
const showIn = (dir, ref) => { const r = spawnSync('git', ['-C', dir, 'show', ref], { env, encoding: 'utf8' }); return r.status ? null : r.stdout; };
let bad = 0;
const ck = (name, ok, info) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : info); };

const P = 'scripts/a/甲.user.js'; // non-ASCII on purpose
const S = 'shells/甲.debug.user.js';
const at = (b, p) => showIn(bare, `${b}:${p}`);
const shellAt = () => showIn(shellBare, `main:${S}`);
const shellVer = () => /@version +(\S+)/.exec(shellAt())[1];
const old = (v, x = '') => `// ==UserScript==\n// @name 甲\n// @version ${v}\n// @match https://a.test/*\n// @grant GM_getValue\n// ==/UserScript==\n${x}\n`; // cannot step aside yet
const noUrl = (v, x) => old(v, x) + yieldSnippet(old(v));
const URLS = ['updateURL', 'downloadURL'].map((k) => `// @${k} https://github.com/me/repo/raw/refs/heads/main/${encodeURI(P)}\n`).join('');
const js = (v, x) => noUrl(v, x).replace('// ==/UserScript==', `${URLS}// ==/UserScript==`);
const clone = (n) => { git(T, 'clone', '-q', 'https://github.com/me/repo', n); return path.join(T, n); };
const run = (w, ...a) => sh(w, 'node', DEV, ...a);

git(T, 'init', '-q', '--bare', bare); git(T, 'init', '-q', '--bare', shellBare);
git(T, 'init', '-q', 'seed'); const seed = path.join(T, 'seed');
fs.mkdirSync(path.join(seed, 'scripts/a'), { recursive: true }); fs.writeFileSync(path.join(seed, P), old('1.0')); fs.writeFileSync(path.join(seed, 'notes.txt'), 'v1');
git(seed, 'add', '-A'); git(seed, 'commit', '-qm', 's'); git(seed, 'push', '-q', 'https://github.com/me/repo', 'HEAD:main');
git(T, 'clone', '-q', 'https://github.com/me/shells', 'home'); const home = path.join(T, 'home');
const setConfig = (c) => fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify(c));
setConfig({ shellRepo: 'me/shells' }); git(home, 'add', '-A'); git(home, 'commit', '-q', '-m', 's'); git(home, 'push', '-q', 'origin', 'HEAD:main');
env.DEBUG_SHELL_HOME = home;
const A = clone('A'); const B = clone('B');
const fA = path.join(T, 'A-dev', P);
const edit = (code, msg = 'x') => { fs.writeFileSync(fA, code); return run(A, 'push', P, msg); };
let r;

// settings
setConfig({ shellRepo: 'YOUR_NAME/YOUR_PRIVATE_REPO' }); r = run(A, 'start', P); ck('stops until the config is filled in', r.code === 1 && /shellRepo/.test(r.out), r.out);
setConfig({ shellRepo: 'me/other' }); r = run(A, 'start', P); ck('stops when the folder belongs to another repo', r.code === 1 && /origin is me\/shells/.test(r.out), r.out);
ck('nothing was pushed by then', git(bare, 'branch').trim() === '* main' && shellAt() === null);
setConfig({ shellRepo: 'me/shells' });

// start
r = run(A, 'start', P); ck('start: dev equals main, shell is created', r.code === 0 && at('dev', P) === old('1.0') && shellAt() !== null, r.out);
ck('start: dev holds nothing but the script', git(bare, '-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'dev').trim().split('\n').sort().join() === ['.userscript-dev-branch', P].join(), git(bare, 'ls-tree', '-r', '--name-only', 'dev'));
ck('start: the shell is not put in the script repo', at('dev', S) === null && at('main', S) === null);
ck('start: prints the install link and what is missing', r.out.includes(`https://github.com/me/shells/raw/refs/heads/main/${encodeURI(S)}`) && /debug-shell-ask/.test(r.out) && /update address/.test(r.out), r.out);
ck('start: ordinary site, Claude starts it', /Start it yourself/.test(r.out) && !/STRICT/.test(r.out), r.out);

// push
r = edit(js('1.1'), '1.1'); ck('push: only dev changes', r.code === 0 && at('dev', P) === js('1.1') && at('main', P) === old('1.0'), r.out);
const v1 = shellVer();
r = edit(js('1.2')); ck('same header: the shell stays the same', shellVer() === v1 && !/has to install/.test(r.out), r.out);
r = edit(js('1.2').replace('https://a.test/*', 'https://claude.ai/*')); ck('header changed: new shell version, user must install', shellVer() !== v1 && /has to install/.test(r.out), r.out);
ck('strict site: told to ask the user', /STRICT/.test(r.out) && !/Start it yourself/.test(r.out), r.out);
edit(js('1.2'));
r = run(A, 'start', P); ck('start does not overwrite unreleased work', r.code === 1 && /never released/.test(r.out) && /1\.2/.test(at('dev', P)), r.out);
fs.mkdirSync(path.join(T, 'A-dev/c'), { recursive: true }); fs.writeFileSync(path.join(T, 'A-dev/c/甲.user.js'), js('1'));
r = run(A, 'push', 'c/甲.user.js', 'x'); ck('same file name elsewhere does not overwrite the shell', r.code === 1 && /same file name/.test(r.out), r.out);
fs.rmSync(path.join(T, 'A-dev/c'), { recursive: true });

// two conversations
const N = 'scripts/b/乙.user.js';
r = run(B, 'start', N); ck('a new script can be started', r.code === 0 && /New script/.test(r.out), r.out);
fs.writeFileSync(path.join(T, 'B-dev', N), js('0.1')); edit(js('1.3', 'y'));
r = run(B, 'push', N, 'new'); ck('different scripts do not disturb each other', r.code === 0 && at('dev', N) === js('0.1') && at('dev', P) === js('1.3', 'y'), r.out);
ck('a new script is not on main before it is finished', at('main', N) === null);
edit(js('1.35', 'z')); fs.writeFileSync(path.join(T, 'B-dev', P), js('9.9', 'conflict'));
r = run(B, 'push', P, 'x'); ck('the same script changed twice: stops', r.code === 1 && /another conversation/.test(r.out) && at('dev', P) === js('1.35', 'z'), r.out);

// finish
fs.writeFileSync(fA, js('1.4')); r = run(A, 'finish', P, 'release'); ck('finish refuses changes that were not pushed', r.code === 1 && at('main', P) === old('1.0'), r.out);
edit(js('1.4'));
fs.writeFileSync(path.join(seed, 'notes.txt'), 'v2'); git(seed, 'commit', '-qam', 'k'); git(seed, 'push', '-q', 'https://github.com/me/repo', 'HEAD:main');
fs.writeFileSync(path.join(A, 'notes.txt'), 'local change');
r = run(A, 'finish', P, 'release 1.4'); ck('finish: main and dev are identical', r.code === 0 && at('main', P) === js('1.4') && at('dev', P) === js('1.4'), r.out);
ck('finish: reminds to send off', /Send "off"/.test(r.out), r.out);
edit(old('1.5')); r = run(A, 'finish', P, 'x'); ck('finish refuses a script that cannot step aside', r.code === 1 && at('main', P) === js('1.4'), r.out);
for (const [n, c] of [['no update address', noUrl('1.5')], ['no downloadURL', js('1.5').replace(/\/\/ @downloadURL.*\n/, '')], ['address points to dev', js('1.5').replaceAll('/heads/main/', '/heads/dev/')], ['address points to another script', js('1.5').replaceAll('/a/', '/b/')]]) {
  edit(c); r = run(A, 'finish', P, 'x'); ck(`finish refuses: ${n}`, r.code === 1 && /would not get updates/.test(r.out) && at('main', P) === js('1.4'), r.out);
}
edit(js('1.4'));
ck('finish leaves other files alone', at('main', 'notes.txt') === 'v2' && at('main', S) === null && at('main', N) === null);
ck('local uncommitted changes survive', /local change/.test(fs.readFileSync(path.join(A, 'notes.txt'), 'utf8')));
ck('local history is not cut short', Number(git(A, 'rev-list', '--count', 'HEAD')) === 3, git(A, 'log', '--oneline'));
r = run(A, 'status', P); ck('status: same', /^same$/m.test(r.out), r.out);

// a dev branch made by somebody else
git(seed, 'push', '-qf', 'https://github.com/me/repo', 'HEAD:refs/heads/dev');
r = run(clone('C'), 'start', P); ck('an existing dev branch is never taken over', r.code === 1 && /did not make/.test(r.out), r.out);
console.log('FAILS', bad);
fs.rmSync(T, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
