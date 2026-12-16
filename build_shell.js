// Builds the debug shell for a userscript; used by dev.js. Run directly only to see a file's version and fingerprint:
//   node build_shell.js <script.user.js> --hash   -> compare with version and hash in <html data-debug-shell>
const fs = require('fs');
const path = require('path');

const SHELL_VERSION = '4.0.0'; // a running number is appended, see nextShell. Starts at 4 because shells made before this repo existed used 1 to 3
const KEEP = new Set(['namespace', 'author', 'match', 'include', 'exclude', 'exclude-match', 'run-at', 'run-in', 'sandbox', 'noframes', 'grant', 'connect', 'resource', 'icon', 'license']);
const neededTags = (config) => [
  ['match', config.controlPage],
  ...['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue', 'GM_addValueChangeListener', 'GM_registerMenuCommand', 'unsafeWindow'].map((g) => ['grant', g]),
  ['connect', 'github.com'], ['connect', 'raw.githubusercontent.com'],
];

// Everything the user can see. The placeholders in braces are filled in by the shell
const TEXTS = {
  en: {
    suffix: ' [Debug]',
    description: 'Idle by default. Once started, it runs the latest version from the dev branch and the released script steps aside.',
    menuStart: 'Start debugging (released script steps aside)',
    menuStop: 'Stop debugging, back to the released script',
    running: 'Debugging v{version} · {hash}',
    failed: 'Debugging: {error}',
    ended: 'Debugging ended',
    blocked: 'the site does not allow running the script',
    tooLate: "this site's security policy is strict and the script runs later than the page's own code, so it cannot be debugged here",
    notSaved: 'the new version could not be saved',
    noHandover: 'the released script did not step aside',
    network: 'could not fetch the new version (network error)',
    timeout: 'could not fetch the new version (timed out)',
    badReply: 'could not fetch the new version (HTTP {status}, maybe not signed in to GitHub)',
    libFetch: 'could not fetch the library from {host}',
    libHash: 'a library does not match its checksum',
    crashed: 'the script failed: {message}',
  },
  'zh-TW': {
    suffix: '【除錯用】',
    description: '平常待命，不影響正式版。啟動後執行 dev 分支上的最新版，正式版自動讓位。',
    menuStart: '開始除錯（正式版讓位）',
    menuStop: '結束除錯，換回正式版',
    running: '除錯中 v{version}・{hash}',
    failed: '除錯中：{error}',
    ended: '已除錯完畢',
    blocked: '網站的安全政策不准執行',
    tooLate: '這個網站的安全政策太嚴格，這支腳本執行得比網頁程式晚，不能在這裡除錯',
    notSaved: '新版存不起來',
    noHandover: '正式版沒有讓位',
    network: '抓不到新版（網路錯誤）',
    timeout: '抓不到新版（逾時）',
    badReply: '抓不到新版（HTTP {status}，可能沒登入 GitHub）',
    libFetch: '抓不到函式庫 {host}',
    libHash: '函式庫內容跟指定的不符',
    crashed: '腳本執行失敗：{message}',
  },
};

// FNV-1a, 32 bit; shell_template.js has the same function
function hashOf(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

// github.com rather than raw.githubusercontent.com: only github.com carries the browser's sign-in, which private repos need
const rawUrl = (repo, branch, rel) => `https://github.com/${repo}/raw/refs/heads/${branch}/${encodeURI(rel)}`;

// The shell sits next to the script on the dev branch, so it never shows up on main
const shellPath = (rel) => rel.replace(/\.user\.js$/, '.debug.user.js');
const shellUrl = (repo, rel, config) => rawUrl(repo, config.devBranch, shellPath(rel));
const versionOf = (code) => (code.match(/^\/\/ @version\s+(\S+)/m) || [])[1] || '?';

// code: the script; repo: owner/name; rel: path of the script inside its repo; rev: running number of the shell
function buildShell(code, repo, rel, config, rev = 1) {
  const version = `${SHELL_VERSION}.${rev}`;
  const text = TEXTS[config.language];
  const tags = [...code.split('// ==/UserScript==')[0].matchAll(/^\/\/ @(\S+)[ \t]*(.*?)[ \t]*$/gm)].map((m) => [m[1], m[2]]);
  const name = (tags.find(([k]) => k === 'name') || [])[1];
  if (!name) throw new Error('the script has no @name');
  if (tags.some(([k, v]) => k === 'grant' && v === 'none')) throw new Error('scripts with "@grant none" run inside the page; the shell needs GM_ functions, so they would behave differently and are not supported');

  const kept = tags.filter(([k]) => KEEP.has(k));
  const add = (k, v) => { if (!kept.some(([a, b]) => a === k && b === v)) kept.push([k, v]); };
  for (const [k, v] of neededTags(config)) add(k, v);
  // Libraries are fetched after starting, not listed as @require, so an idle shell loads nothing. It needs access to their hosts
  for (const [k, v] of tags) if (k === 'require') add('connect', new URL(v).hostname);

  // The suffix goes last so the script and its shell stay next to each other in Tampermonkey's sorted list.
  // Localised names (@name:xx) need it too: Tampermonkey shows the one for its own language
  const names = tags.filter(([k]) => /^name(:|$)/.test(k)).map(([k, v]) => [k, v + text.suffix]);
  const self = shellUrl(repo, rel, config);
  const header = [...names, ['version', version], ['updateURL', self], ['downloadURL', self], ['description', text.description], ...kept]
    .map(([k, v]) => `// @${k.padEnd(13)}${v}`.trimEnd()).join('\n');

  const passed = [...new Set([...kept.filter(([k, v]) => k === 'grant' && /^GM[_.]\w+$/.test(v)).map(([, v]) => v.split('.')[0]), 'GM_info', 'unsafeWindow'])];
  const values = {
    __GRANTS__: `{ ${passed.map((n) => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(', ')} }`,
    __SHELL_VERSION__: version,
    __SOURCE__: JSON.stringify(rawUrl(repo, config.devBranch, rel)),
    __NAME__: JSON.stringify(name),
    __FILE__: JSON.stringify(encodeURI(path.posix.basename(rel))),
    __CONTROL_PAGE__: JSON.stringify(config.controlPage),
    __STRICT_EVERYWHERE__: String(config.mode === 'strict'),
    __STRICT_SITES__: JSON.stringify(config.strictSites),
    __TEXT__: JSON.stringify(text, null, 4).replace(/\n/g, '\n    '),
  };
  // One pass, so a value that happens to contain another placeholder is left alone
  const body = fs.readFileSync(path.join(__dirname, 'shell_template.js'), 'utf8')
    .replace(new RegExp(Object.keys(values).join('|'), 'g'), (k) => values[k]);
  return `// ==UserScript==\n${header}\n// ==/UserScript==\n\n${body}`;
}

// Next shell based on the current one: unchanged content is returned as is, otherwise the running number goes up so Tampermonkey sees an update
function nextShell(prev, code, repo, rel, config) {
  const rev = Number((versionOf(prev || '').match(/^\d+\.\d+\.\d+\.(\d+)$/) || [])[1] || 0);
  return buildShell(code, repo, rel, config, rev) === prev ? prev : buildShell(code, repo, rel, config, rev + 1);
}

// The released script must update from the same file on the main branch. Returns the tags that do not
function badUpdateUrls(code, repo, rel, config) {
  const head = code.split('// ==/UserScript==')[0];
  const decode = (u) => { try { return decodeURI(u); } catch { return u; } };
  const b = config.mainBranch;
  const good = [`https://github.com/${repo}/raw/refs/heads/${b}/`, `https://github.com/${repo}/raw/${b}/`, `https://raw.githubusercontent.com/${repo}/${b}/`, `https://raw.githubusercontent.com/${repo}/refs/heads/${b}/`].map((p) => p + rel);
  return ['updateURL', 'downloadURL'].filter((k) => !good.includes(decode((head.match(new RegExp(`^// @${k}[ \\t]+(\\S+)`, 'm')) || [])[1] || '')));
}

// The code a released script needs so it can step aside, with its @name filled in
function yieldSnippet(code) {
  const name = (code.match(/^\/\/ @name[ \t]+(.*?)[ \t]*$/m) || [])[1] || '';
  return fs.readFileSync(path.join(__dirname, 'yield_snippet.js'), 'utf8').replace('__NAME__', () => name.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
}
// Comments do not count, so translated or reworded comments are fine
const withoutComments = (s) => s.replace(/\r\n/g, '\n').replace(/^[ \t]*\/\/.*\n/gm, '').replace(/[ \t]+\/\/ .*$/gm, '').replace(/\/\*.*?\*\//g, '');
const canYield = (code) => withoutComments(code).includes(withoutComments(yieldSnippet(code)));

module.exports = { buildShell, nextShell, shellPath, shellUrl, rawUrl, badUpdateUrls, yieldSnippet, canYield, hashOf, versionOf, TEXTS };

if (require.main === module) {
  const [file, flag] = process.argv.slice(2);
  if (!file || flag !== '--hash') { console.error('Usage: node build_shell.js <script.user.js> --hash'); process.exit(1); }
  const code = fs.readFileSync(file, 'utf8');
  console.log(versionOf(code), hashOf(code));
}
