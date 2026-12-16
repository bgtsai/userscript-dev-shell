// ==UserScript==
// @name         Dev Shell Demo
// @namespace    userscript-dev-shell-demo
// @version      1.0.0
// @description  Shows a small box on example.org. Copy it into your own script repo to try the workflow.
// @match        https://example.org/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// @updateURL    https://github.com/YOUR_NAME/YOUR_SCRIPT_REPO/raw/refs/heads/main/hello.user.js
// @downloadURL  https://github.com/YOUR_NAME/YOUR_SCRIPT_REPO/raw/refs/heads/main/hello.user.js
// ==/UserScript==

(function () {
    'use strict';

    // -- Step aside for the debug shell --
    // Only matters in the author's own browser, while the debug version of this script is running. Does nothing for everyone else.
    if ((() => {
        if (typeof __runDebugPayload === 'function') return false; // this copy is being run by the debug shell
        const name = 'Dev Shell Demo';
        const key = `__debug_shell__:${name}`;
        const debugShellAnswers = () => !document.dispatchEvent(new CustomEvent('debug-shell-ask', { detail: name, cancelable: true }));
        if (debugShellAnswers()) return true;
        let expected = false; // the shell may run later than this script; its marker means "I am coming"
        try { expected = localStorage.getItem(key) === '1'; } catch { /* the site blocks localStorage */ }
        if (!expected) {
            document.addEventListener('debug-shell-here', (e) => { if (e.detail === name) e.preventDefault(); });
            return false;
        }
        setTimeout(() => { if (!debugShellAnswers()) { localStorage.removeItem(key); location.reload(); } }, 1000); // it never came: go back to normal
        return true;
    })()) return;

    // The debug shell keeps its own GM_ storage, so this number differs between the released and the dev version
    const visits = GM_getValue('visits', 0) + 1;
    GM_setValue('visits', visits);

    const box = document.createElement('div');
    box.id = 'dev-shell-demo';
    box.textContent = `Hello from v1.0.0, visit ${visits}`;
    box.style.cssText = 'position:fixed;right:16px;bottom:16px;padding:12px 16px;border-radius:8px;font:16px/1.5 sans-serif;background:#222;color:#fff';
    document.body.appendChild(box);
})();
