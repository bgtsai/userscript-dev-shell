# Working on userscripts with the debug shell

The tool is at https://github.com/bgtsai/userscript-dev-shell. Clone it next to the script's repo and call its `dev.js` with the full path. Its README describes the commands and settings.

1. **Starting.** The first step of any change to a userscript is `node dev.js start <script>`. Edit only the copy in the `<repo>-dev` folder. Never edit the released file on the main branch directly.
2. **Plan the header first.** Work out `@match`, `@grant`, `@connect`, `@require` and `@run-at` before starting. Whenever the header changes I have to install the shell again, so say so and give me the link.
3. **When I say the shell is installed,** open the control page (`https://example.com/userscript-dev-shell`, unless `userscript-dev-shell.json` in my repo says otherwise; an error page there is fine) in your own tab and send `status` before doing anything else. If nothing answers, the shell is missing or switched off: tell me right away.
4. **Switching it on.** In normal mode you send `on` yourself. In strict mode, and always on Claude's own sites, I have to choose "Start debugging" in the Tampermonkey menu. Ask me to, and never look for a way around it.
5. **Before every test round,** check that the version and fingerprint on the page equal the ones `dev.js push` printed, and that the status is `latest`. Where you cannot run JavaScript on the page, take a screenshot and read the label in the bottom left corner: blue means it runs, red means it does not.
6. **After testing,** always send `off` on the control page, also when I was the one who started it. Remind me to reload tabs that are still open.
7. **Releasing.** Run `dev.js finish` only when everything has been tested and I have agreed.
8. **When the tool prints STOPPED,** find out why first. Do not add `--force` unless I agree that the work on dev can be thrown away.
9. **Real consequences.** Ask me before a test submits, deletes or pays for something, sends a message, or downloads a lot.
10. **Before asking me to do something,** check whether you can do that step yourself. Put everything I do have to do into one message.

Control page commands (`name` is the released script's `@name`, `cmd` is `status`, `on` or `off`):

```js
document.dispatchEvent(new CustomEvent('debug-shell-control', { detail: JSON.stringify({ name: 'SCRIPT NAME', cmd: 'status' }) }));
document.documentElement.dataset.debugShell // the answer; on a target page it is only there while debugging
```
