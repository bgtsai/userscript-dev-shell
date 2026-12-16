// The script being changed lives on the dev branch, the released one on main; both hold the same single .user.js file. See README.md
//   node dev.js start  <script>             begin: copy the file from main to dev (or make room for a new script)
//   node dev.js push   <script> "message"   push the changed version and update its debug shell
//   node dev.js finish <script> "message"   tested: make the file on main identical to the one on dev
//   node dev.js status <script>             are the two the same?
// <script> is its path inside the main working folder; the copy to edit is in the <repo>-dev folder next to it
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { nextShell, shellPath, shellUrl, rawUrl, badUpdateUrls, canYield, yieldSnippet, hashOf, versionOf } = require('./build_shell.js');
const { loadConfig, startsFromMenu } = require('./config.js');

const BASE_REF = 'refs/userscript-dev/base'; // the dev commit the working folder started from
const MARK = '.userscript-dev-branch'; // proves this tool made the dev branch, so somebody else's dev branch is never touched
const MARK_TEXT = 'This branch only holds userscripts that are being changed. It is maintained by dev.js; the released versions are on the main branch.\n';

const die = (m) => { console.error(`STOPPED: ${m}`); process.exit(1); };
const force = process.argv.includes('--force');
const [cmd, target, message] = process.argv.slice(2).filter((a) => a !== '--force');
if (!['start', 'push', 'finish', 'status'].includes(cmd) || !target || !target.endsWith('.user.js') || target.endsWith('.debug.user.js')) die('usage: node dev.js start|push|finish|status <script.user.js> "message"');
if (['push', 'finish'].includes(cmd) && !message) die('a message is required');

const run = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const tryRun = (cwd, ...a) => { try { return run(cwd, ...a); } catch { return null; } };
const githubRepo = (cwd) => ((tryRun(cwd, 'config', '--get', 'remote.origin.url') || '').trim().match(/github\.com[/:](.+?)(?:\.git)?\/?$/) || [])[1];

const home = process.env.DEBUG_SHELL_HOME || __dirname; // the repo holding the shells, normally this one; the tests replace it
let config;
try { config = loadConfig(home); } catch (e) { die(e.message); }
const { mainBranch: MAIN, devBranch: DEV } = config;
// The shells are pushed to this folder's origin but installed from shellRepo, so both must be the same place
if ((githubRepo(home) || '').toLowerCase() !== config.shellRepo.toLowerCase()) die(`config.json says the shells belong in ${config.shellRepo}, but this folder's origin is ${githubRepo(home) || 'not on GitHub'}. Use your own private copy, see README.md`);

const file = path.resolve(target);
let near = path.dirname(file); while (!fs.existsSync(near)) near = path.dirname(near); // the folder of a new script may not exist yet
const root = (tryRun(near, 'rev-parse', '--show-toplevel') || '').trim() || die('the script is not inside a git repo');
const rel = path.relative(fs.realpathSync(root), path.join(fs.realpathSync(near), path.relative(near, file))).split(path.sep).join('/');
const repo = githubRepo(root) || die('the origin of the script repo is not on GitHub');
const shellFile = path.join(home, shellPath(rel));
const devRoot = `${root}-dev`;
const devFile = path.join(devRoot, rel);

const remoteHas = (branch) => run(root, 'ls-remote', '--heads', 'origin', `refs/heads/${branch}`).trim() !== '';
const fetchBranch = (b) => run(root, 'fetch', '-q', 'origin', `+refs/heads/${b}:refs/remotes/origin/${b}`); // no --depth: it would cut local history short
const show = (branch, p) => tryRun(root, 'show', `refs/remotes/origin/${branch}:${p}`); // always what is on GitHub, never local files
const label = (code) => (code === null ? 'no such file' : `v${versionOf(code)} ${hashOf(code)}`);
const setBase = () => run(root, 'update-ref', BASE_REF, `refs/remotes/origin/${DEV}`);

// Prepares the <repo>-dev folder from the dev branch on GitHub
function openDev() {
  if (!remoteHas(DEV)) {
    // Starts empty instead of branching off main: no outdated copies of other files and no Actions settings
    const tree = execFileSync('git', ['-C', root, 'mktree'], { input: '', encoding: 'utf8' }).trim();
    const first = run(root, 'commit-tree', tree, '-m', 'Create the dev branch: only userscripts being changed').trim();
    run(root, 'push', '-q', 'origin', `${first}:refs/heads/${DEV}`);
    fetchBranch(DEV);
    run(root, 'worktree', 'add', '-q', '--detach', devRoot, `refs/remotes/origin/${DEV}`);
    setBase();
    fs.writeFileSync(path.join(devRoot, MARK), MARK_TEXT);
    commitDev('Describe this branch');
    return;
  }
  fetchBranch(DEV);
  if (show(DEV, MARK) === null) die(`${repo} already has a ${DEV} branch that this tool did not make. Ask the user first; "devBranch" in config.json can use another name`);
  if (!fs.existsSync(devRoot)) {
    run(root, 'worktree', 'prune');
    run(root, 'worktree', 'add', '-q', '--detach', devRoot, `refs/remotes/origin/${DEV}`);
    setBase();
  }
}

function commitDev(msg) {
  run(devRoot, 'add', '-A');
  if (run(devRoot, 'status', '--porcelain').trim()) run(devRoot, 'commit', '-q', '-m', msg);
  // Another conversation may have pushed a different script: put our commits after it. If both changed the same script, stop
  const known = run(devRoot, 'rev-parse', BASE_REF).trim();
  fetchBranch(DEV);
  if (tryRun(devRoot, 'rebase', '-q', '--onto', `refs/remotes/origin/${DEV}`, known) === null) {
    tryRun(devRoot, 'rebase', '--abort');
    die('another conversation changed the same script on the dev branch. Look at the difference before deciding');
  }
  run(devRoot, 'push', '-q', 'origin', `HEAD:refs/heads/${DEV}`);
  fetchBranch(DEV);
  setBase();
}

// Catches up with GitHub before generating, so the running number never goes backwards
function writeShell() {
  run(home, 'pull', '-q', '--rebase', '--autostash', 'origin', 'main');
  const prev = fs.existsSync(shellFile) ? fs.readFileSync(shellFile, 'utf8') : null;
  if (prev && !prev.includes(JSON.stringify(rawUrl(repo, DEV, rel)))) die(`${path.basename(shellFile)} already belongs to another script with the same file name. Rename one of them`);
  const next = nextShell(prev, fs.readFileSync(devFile, 'utf8'), repo, rel, config);
  if (next === prev) return false;
  fs.mkdirSync(path.dirname(shellFile), { recursive: true });
  fs.writeFileSync(shellFile, next);
  run(home, 'add', '--', shellPath(rel));
  run(home, 'commit', '-q', '-m', `Debug shell: ${path.basename(rel)} v${versionOf(next)}`, '--', shellPath(rel));
  run(home, 'push', '-q', 'origin', 'HEAD:main');
  return true;
}

function report(shellChanged) {
  console.log('dev :', label(show(DEV, rel)));
  console.log('main:', label(show(MAIN, rel)));
  if (shellChanged) console.log('The shell changed, the user has to install it:', shellUrl(rel, config));
}

// Forgetting to switch wastes a whole test round, so these reminders are printed every time
function remindOn(code) {
  if (!canYield(show(MAIN, rel) || '')) console.log('>> There is no released script that can step aside yet. If the user has an older release installed, ask them to turn it off and the shell on, then check at once');
  console.log(code !== null && startsFromMenu(code, config)
    ? '>> STRICT: only the user can start this one. Ask them to choose "Start debugging" in the Tampermonkey menu on the target page. Do not look for another way'
    : `>> Start it yourself: send "on" on the control page ${config.controlPage}, then reload the target page and check data-debug-shell`);
}

function checkScript() {
  const code = fs.readFileSync(devFile, 'utf8');
  if (!canYield(code)) console.log(`>> This script cannot step aside yet. Put this at the very start of its main function (after 'use strict'):\n${yieldSnippet(code)}`);
  const bad = badUpdateUrls(code, repo, rel, config);
  if (bad.length) console.log(`>> Missing or wrong update address (${bad.join(', ')}). The header needs:\n${['updateURL', 'downloadURL'].map((k) => `// @${k.padEnd(13)}${rawUrl(repo, MAIN, rel)}`).join('\n')}`);
}

function start() {
  if (run(devRoot, 'status', '--porcelain').trim()) die(`${devRoot} has changes that were not pushed`);
  run(devRoot, 'reset', '-q', '--hard', `refs/remotes/origin/${DEV}`);
  setBase();
  const main = show(MAIN, rel);
  const dev = show(DEV, rel);
  if (main === null && dev === null) {
    fs.mkdirSync(path.dirname(devFile), { recursive: true });
    console.log('New script. Write it to:', devFile);
    console.log('>> Then run push; that also creates its debug shell');
    return;
  }
  if (main !== null && dev !== null && main !== dev && !force) die(`dev has work that was never released (dev ${label(dev)}, main ${label(main)}). Use --force only if it can really be thrown away`);
  let changed = false;
  if (main !== null) {
    fs.mkdirSync(path.dirname(devFile), { recursive: true });
    fs.writeFileSync(devFile, main);
    changed = writeShell();
    commitDev(`Start: ${path.basename(rel)} same as main`);
  }
  console.log('Edit this file:', devFile);
  report(changed);
  checkScript();
  remindOn(show(DEV, rel));
}

function push() {
  if (!fs.existsSync(devFile)) die(`${devFile} not found, run start first`);
  const changed = writeShell();
  commitDev(message);
  report(changed);
  checkScript();
  if (changed) remindOn(show(DEV, rel));
}

function finish() {
  if (run(devRoot, 'status', '--porcelain').trim()) die('dev has changes that were not pushed. Push and test them first');
  const dev = show(DEV, rel);
  if (dev === null) die('dev does not have this file');
  if (!canYield(dev) && !force) die('the script on dev cannot step aside (or the name in that code differs from @name). Add it first');
  const bad = badUpdateUrls(dev, repo, rel, config);
  if (bad.length && !force) die(`missing or wrong update address (${bad.join(', ')}), so users would not get updates. Fix it first`);
  if (show(MAIN, rel) !== dev) {
    run(root, 'pull', '-q', '--rebase', '--autostash', 'origin', MAIN);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, dev);
    run(root, 'add', '--', rel);
    run(root, 'commit', '-q', '-m', message, '--', rel); // only this one file
    run(root, 'push', '-q', 'origin', `HEAD:${MAIN}`);
    fetchBranch(MAIN);
  }
  report(false);
  if (show(MAIN, rel) !== dev) die('main and dev differ');
  console.log('main and dev are identical. Install the released script:', rawUrl(repo, MAIN, rel));
  console.log(`>> Send "off" on the control page ${config.controlPage}, and ask the user to reload tabs that are still open`);
}

fetchBranch(MAIN);
if (cmd === 'status') {
  if (remoteHas(DEV)) fetchBranch(DEV);
  report(false);
  console.log(show(MAIN, rel) === show(DEV, rel) ? 'same' : 'different');
} else {
  openDev();
  ({ start, push, finish })[cmd]();
}
