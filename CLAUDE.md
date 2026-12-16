# For Claude: working on this repo

This is the public reference version of the tool. If the user wants to *use* it, work in their own private copy and follow README.md and rules/.

- Never commit a filled-in `config.json` or anything under `shells/` here; they reveal where somebody's shells are.
- Claude's own sites are always strict. Do not add a setting, an exception or a workaround for that.
- The list of Claude hosts is in both `config.js` and `shell_template.js`; a test checks that they match.
- README.md and README.zh-TW.md, and the two files in rules/, have the same content. Change both.
- After changing `shell_template.js`, raise `SHELL_VERSION` in `build_shell.js`, run `npm test` and `npm run mutants`. A new rule in the shell gets its own counter-check.
