// Reads and checks config.json. Anything unclear stops here, so a typo can never silently weaken the strict list.
const fs = require('fs');
const path = require('path');

// Must match CLAUDE_HOSTS in shell_template.js. Always strict; there is deliberately no setting to turn this off.
const CLAUDE_HOSTS = ['claude.ai', 'claude.com', 'anthropic.com', 'claudeusercontent.com'];
const LANGUAGES = ['en', 'zh-TW'];
const DEFAULTS = { controlPage: 'https://example.com/userscript-dev-shell', mode: 'normal', strictSites: [], language: 'en', mainBranch: 'main', devBranch: 'dev' };
const KNOWN = ['shellRepo', ...Object.keys(DEFAULTS)];

const coveredBy = (host, sites) => sites.some((site) => host === site || host.endsWith(`.${site}`));

function checkConfig(input) {
  const unknown = Object.keys(input).filter((k) => !KNOWN.includes(k));
  if (unknown.length) throw new Error(`config.json: unknown setting ${unknown.join(', ')}`);
  const c = { ...DEFAULTS, ...input };
  if (!/^[\w.-]+\/[\w.-]+$/.test(c.shellRepo || '') || /^YOUR_NAME\//.test(c.shellRepo)) throw new Error('config.json: set "shellRepo" to your own private repo, for example "alice/my-shells"');
  if (!['normal', 'strict'].includes(c.mode)) throw new Error('config.json: "mode" must be "normal" or "strict"');
  if (!LANGUAGES.includes(c.language)) throw new Error(`config.json: "language" must be one of ${LANGUAGES.join(', ')}`);
  if (!Array.isArray(c.strictSites)) throw new Error('config.json: "strictSites" must be a list');
  for (const site of c.strictSites) {
    if (typeof site !== 'string' || !/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(site)) throw new Error(`config.json: "${site}" in strictSites must be a plain lower-case host name such as "bank.example" (no https://, path or *). Subdomains are included automatically`);
  }
  for (const k of ['mainBranch', 'devBranch']) if (typeof c[k] !== 'string' || !/^[\w][\w./-]*$/.test(c[k])) throw new Error(`config.json: "${k}" is not a branch name`);
  if (c.mainBranch === c.devBranch) throw new Error('config.json: "mainBranch" and "devBranch" must differ');
  let page;
  try { page = new URL(c.controlPage); } catch { throw new Error('config.json: "controlPage" must be a full https:// address'); }
  if (page.protocol !== 'https:' || page.origin + page.pathname !== c.controlPage) throw new Error('config.json: "controlPage" must be a plain https:// address without ? or #');
  if (coveredBy(page.hostname, [...CLAUDE_HOSTS, ...c.strictSites])) throw new Error('config.json: "controlPage" must not be on a strict site');
  return c;
}

const loadConfig = (dir) => checkConfig(JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')));

// Can this script only be started by the user? True in strict mode, or when a @match / @include names a strict site
function startsFromMenu(code, config) {
  if (config.mode === 'strict') return true;
  const head = code.split('// ==/UserScript==')[0];
  const hosts = [...head.matchAll(/^\/\/ @(?:match|include)[ \t]+[^/\s]*:\/\/(?:\*\.)?([^/\s:]+)/gm)].map((m) => m[1].toLowerCase());
  return hosts.some((h) => coveredBy(h, [...CLAUDE_HOSTS, ...config.strictSites]));
}

module.exports = { CLAUDE_HOSTS, checkConfig, loadConfig, startsFromMenu };
