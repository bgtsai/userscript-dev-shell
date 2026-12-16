[切換中文](README.zh-TW.md)

# userscript-dev-shell

Let Claude change and test your Tampermonkey userscripts without you confirming an installation for every version.

You install a small **debug shell** once. It normally does nothing. Once started, it runs the newest version from your `dev` branch on every page load, and your released script steps aside. Other people who use your script never receive unfinished versions.

> [!CAUTION]
> **Read this before you install anything.**
>
> While debugging is on, whatever is pushed to your `dev` branch runs on websites **you are signed in to, without asking**. Anyone who can push to the script's repo can run code in your browser.
>
> This is not new: Tampermonkey also installs updates of ordinary scripts in the background without asking. Debugging only makes it immediate. In both cases the real protection is **who can push**:
>
> - Turn on two-factor authentication for your GitHub account.
> - Give tokens and apps access only to the repos they need.
> - Be careful about who else can push to the repo.

This is a reference version: use it as a starting point. It may not be kept up to date. The automated tests run in Chromium with simulated Tampermonkey functions. Starting, running and ending a debug session, with the released script stepping aside, has also been tried with the real Tampermonkey in Chrome. Other browsers have not been tried.

## What you need

- Chrome with [Tampermonkey](https://www.tampermonkey.net/)
- A Claude that can run commands and push to GitHub, such as Claude Code
- Claude in Chrome, so Claude can open pages and look at the result
- Node.js and git where Claude works

## Set up

1. Give your Claude the rules in the next section. They tell it to clone this repo and use the tool from there, so you do not need a copy of your own.
2. Optional: add a settings file to your script's repo (see below).

Claude runs the code in this repo and puts it into your shells. If you would rather not depend on changes made here, fork it and use your fork's address in the rules.

## Agree on the rules with your Claude

The tool only works if Claude follows a routine: edit the right copy, check which version is really running, and switch debugging off afterwards. Claude does not know this by itself.

Copy all of [rules/claude-rules.en.md](rules/claude-rules.en.md) and put it in **one** of these places:

| Where | Good when |
|---|---|
| The instructions of a Claude Project | You keep your script work in one Project |
| `CLAUDE.md` in the root of the script's repo | You use Claude Code |
| The first message of a conversation | You want to try it once |

## Daily use

| When | Command | What it does |
|---|---|---|
| First step | `node dev.js start <script>` | Copies the script from `main` to `dev` and creates its shell beside it |
| After each change | `node dev.js push <script> "message"` | Pushes to `dev`. Prints an install link if the shell changed |
| Everything tested | `node dev.js finish <script> "message"` | Makes the file on `main` identical to `dev` |
| Any time | `node dev.js status <script>` | Are the two the same? |

`<script>` is the path of the script in its own repo. The copy to edit is in the `<repo>-dev` folder next to it. The shell is the `.debug.user.js` file beside the script on `dev`; it never appears on `main`. In a public repo others can see it, but they have no reason to install it.

You install the shell the first time and whenever the script's header changes. Leave both the shell and the released script switched on.

The released script needs a short piece of code so that it can step aside. `dev.js` prints it with the right name filled in, and `finish` refuses scripts without it. `finish` also checks that `@updateURL` and `@downloadURL` point to the same file on `main`.

While debugging, the bottom left corner of the page shows the version and a fingerprint of the code. Red means it is not running properly and says why. Debugging ends by itself 12 hours after it was last started.

### Try it with the demo

Copy [demo/hello.user.js](demo/hello.user.js) into one of your script repos, replace the two addresses in its header, push it to `main`, and ask Claude to change the text in the box.

## Two modes

| | Normal | Strict |
|---|---|---|
| Start | Claude, from the control page | Only you, from the Tampermonkey menu |
| Stop | Claude or you | Claude or you |

The **control page** is an address you do not use for anything else. The shell only listens for commands there, so no other website can switch debugging on. An error page at that address is fine.

Claude's own sites (`claude.ai`, `claude.com`, `anthropic.com`, `claudeusercontent.com`) are **always strict and there is no setting to change that**. Otherwise Claude could run its own code in your Claude account. Add other sensitive sites, such as your bank or mail, to `strictSites`.

When debugging stops, tabs that are still open change their label to "Debugging ended". They are not reloaded for you, so nothing you typed is lost. Reload them to get the released script back.

## Settings

Everything has a default. To change something, add a file named `userscript-dev-shell.json` to the root of the script's repo, for example:

```json
{ "strictSites": ["mail.example"], "language": "en" }
```

| Setting | Meaning |
|---|---|
| `controlPage` | Address of the control page, `https://` without `?` or `#`. Default `https://example.com/userscript-dev-shell` |
| `mode` | `normal`, or `strict` to make every site strict |
| `strictSites` | More strict sites, for example `["bank.example"]`. Subdomains are included. In a public repo everyone can read this list; use `"mode": "strict"` if you would rather not name the sites |
| `language` | Language of the shell's menu and label: `en` or `zh-TW` |
| `mainBranch`, `devBranch` | Branch names in your script repos |

After changing a setting, run `push` for each script and install its shell again. **Until you do, the installed shell keeps the old settings, including the old strict list.**

## Limits

- Scripts with `@grant none` are not supported.
- The shell has its own `GM_getValue` storage, so settings are separate from the released script. `GM_info` describes the shell.
- Some sites forbid `eval`. There the script runs through an inserted page script, which is only safe before the page's own code starts. Scripts that run later (`document-idle`) are refused on those sites, except on Claude's own sites.
- The `dev` branch is created by the tool and holds only scripts. A `dev` branch you already had is never touched; choose another name with `devBranch`.

## Tests

```sh
npm install
npx playwright install chromium
npm test
npm run mutants   # breaks the shell on purpose and checks that the tests notice
```

## License

[MIT](LICENSE)
