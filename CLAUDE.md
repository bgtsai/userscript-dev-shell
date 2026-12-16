# For Claude: working on this repo

This repo holds only the tool. To *use* it on a script, run `dev.js` from here against the script's repo and follow rules/; the shells go to the `dev` branch of that repo.

- Nothing about a particular user's scripts, sites or repos belongs here, and no generated shells.
- Claude's own sites are always strict. Do not add a setting, an exception or a workaround for that.
- The list of Claude hosts is in both `config.js` and `shell_template.js`; a test checks that they match.
- README.md and README.zh-TW.md, and the two files in rules/, have the same content. Change both.
- After changing `shell_template.js`, raise `SHELL_VERSION` in `build_shell.js`, run `npm test` and `npm run mutants`. A new rule in the shell gets its own counter-check.
