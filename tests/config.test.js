// Run: node tests/config.test.js
const { checkConfig, startsFromMenu } = require('../config.js');
let bad = 0;
const ck = (name, ok) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name); };
const ok = { shellRepo: 'me/shells' };
const refuses = (extra, word) => { try { checkConfig({ ...ok, ...extra }); return false; } catch (e) { return e.message.includes(word); } };

ck('a minimal config is enough', checkConfig(ok).mode === 'normal');
ck('the shipped config must be filled in first', refuses(require('../config.json'), 'shellRepo'));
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
const menu = (m, extra) => startsFromMenu(script(m), checkConfig({ ...ok, ...extra }));
ck('ordinary site: Claude can start', !menu('https://a.test/*'));
ck('claude.ai: user starts', menu('https://claude.ai/*') && menu('https://*.claude.ai/*'));
ck('own strict site: user starts', menu('*://www.bank.test/*', { strictSites: ['bank.test'] }) && !menu('*://notbank.test/*', { strictSites: ['bank.test'] }));
ck('strict mode: user starts everywhere', menu('https://a.test/*', { mode: 'strict' }));
console.log('FAILS', bad);
process.exit(bad ? 1 : 0);
