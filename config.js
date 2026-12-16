// Settings are optional: a file named userscript-dev-shell.json in the root of the script's repo.
// Anything unclear stops here, so a typo can never silently weaken the strict list.
const fs = require('fs');
const path = require('path');

// Must match CLAUDE_HOSTS in shell_template.js. Always strict; there is deliberately no setting to turn this off.
const CLAUDE_HOSTS = ['claude.ai', 'claude.com', 'anthropic.com', 'claudeusercontent.com'];
const FILE = 'userscript-dev-shell.json';
const LANGUAGES = ['en', 'zh-TW'];
const DEFAULTS = { controlPage: 'https://example.com/userscript-dev-shell', mode: 'normal', strictSites: [], language: 'en', mainBranch: 'main', devBranch: 'dev' };

const coveredBy = (host, sites) => sites.some((site) => host === site || host.endsWith(`.${site}`));

function checkConfig(input = {}) {
  const unknown = Object.keys(input).filter((k) => !(k in DEFAULTS));
  if (unknown.length) throw new Error(`${FILE}: unknown setting ${unknown.join(', ')}`);
  const c = { ...DEFAULTS, ...input };
  if (!['normal', 'strict'].includes(c.mode)) throw new Error(`${FILE}: "mode" must be "normal" or "strict"`);
  if (!LANGUAGES.includes(c.language)) throw new Error(`${FILE}: "language" must be one of ${LANGUAGES.join(', ')}`);
  if (!Array.isArray(c.strictSites)) throw new Error(`${FILE}: "strictSites" must be a list`);
  for (const site of c.strictSites) {
    if (typeof site !== 'string' || !/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(site)) throw new Error(`${FILE}: "${site}" in strictSites must be a plain lower-case host name such as "bank.example" (no https://, path or *). Subdomains are included automatically`);
  }
  for (const k of ['mainBranch', 'devBranch']) if (typeof c[k] !== 'string' || !/^[\w][\w./-]*$/.test(c[k])) throw new Error(`${FILE}: "${k}" is not a branch name`);
  if (c.mainBranch === c.devBranch) throw new Error(`${FILE}: "mainBranch" and "devBranch" must differ`);
  let page;
  try { page = new URL(c.controlPage); } catch { throw new Error(`${FILE}: "controlPage" must be a full https:// address`); }
  if (page.protocol !== 'https:' || page.origin + page.pathname !== c.controlPage) throw new Error(`${FILE}: "controlPage" must be a plain https:// address without ? or #`);
  if (coveredBy(page.hostname, [...CLAUDE_HOSTS, ...c.strictSites])) throw new Error(`${FILE}: "controlPage" must not be on a strict site`);
  return c;
}

function loadConfig(repoRoot) {
  const file = path.join(repoRoot, FILE);
  if (!fs.existsSync(file)) return checkConfig();
  let input;
  try { input = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${FILE} is not valid JSON: ${e.message}`); }
  return checkConfig(input);
}

// Can this script only be started by the user? True in strict mode, or when a @match / @include names a strict site
function startsFromMenu(code, config) {
  if (config.mode === 'strict') return true;
  const head = code.split('// ==/UserScript==')[0];
  const hosts = [...head.matchAll(/^\/\/ @(?:match|include)[ \t]+[^/\s]*:\/\/(?:\*\.)?([^/\s:]+)/gm)].map((m) => m[1].toLowerCase());
  return hosts.some((h) => coveredBy(h, [...CLAUDE_HOSTS, ...config.strictSites]));
}

module.exports = { CLAUDE_HOSTS, checkConfig, loadConfig, startsFromMenu };
