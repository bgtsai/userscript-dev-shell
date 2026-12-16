// Run: node tests/config.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { checkConfig, loadConfig, startsFromMenu } = require('../config.js');
let bad = 0;
const ck = (name, ok) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name); };
const refuses = (extra, word) => { try { checkConfig(extra); return false; } catch (e) { return e.message.includes(word); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-'));
ck('no settings file: defaults', loadConfig(dir).mode === 'normal');
fs.writeFileSync(path.join(dir, 'userscript-dev-shell.json'), '{"mode":"strict"}'); ck('settings file is read', loadConfig(dir).mode === 'strict');
fs.writeFileSync(path.join(dir, 'userscript-dev-shell.json'), '{"mode":'); let broken = false; try { loadConfig(dir); } catch (e) { broken = /not valid JSON/.test(e.message); } ck('broken settings file stops', broken);
fs.rmSync(dir, { recursive: true });
ck('unknown settings', refuses({ strictSite: [] }, 'unknown'));
ck('wrong mode', refuses({ mode: 'off' }, 'mode'));
ck('wrong language', refuses({ language: 'xx' }, 'language'));
for (const s of ['https://bank.test', '*.bank.test', 'bank.test/login', 'Bank.test', '', '.bank.test', 5]) ck(`strictSites refuses ${JSON.stringify(s)}`, refuses({ strictSites: [s] }, 'strictSites'));
ck('strictSites must be a list', refuses({ strictSites: 'bank.test' }, 'strictSites'));
for (const s of ['http://example.com/x', 'example.com', 'https://example.com/x?a=1', 'https://example.com/x#a']) ck(`controlPage refuses ${s}`, refuses({ controlPage: s }, 'controlPage'));
ck('control page cannot be on a Claude site', refuses({ controlPage: 'https://claude.ai/x' }, 'strict site'));
ck('control page cannot be on an own strict site', refuses({ controlPage: 'https://www.bank.test/x', strictSites: ['bank.test'] }, 'strict site'));
ck('main and dev must differ', refuses({ devBranch: 'main' }, 'differ'));

const script = (m) => `// ==UserScript==\n// @name T\n// @match ${m}\n// ==/UserScript==\n`;
const menu = (m, extra) => startsFromMenu(script(m), checkConfig(extra));
ck('ordinary site: Claude can start', !menu('https://a.test/*'));
ck('claude.ai: user starts', menu('https://claude.ai/*') && menu('https://*.claude.ai/*'));
ck('own strict site: user starts', menu('*://www.bank.test/*', { strictSites: ['bank.test'] }) && !menu('*://notbank.test/*', { strictSites: ['bank.test'] }));
ck('strict mode: user starts everywhere', menu('https://a.test/*', { mode: 'strict' }));
console.log('FAILS', bad);
process.exit(bad ? 1 : 0);
