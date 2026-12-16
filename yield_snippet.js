    // -- Step aside for the debug shell --
    // Only matters in the author's own browser, while the debug version of this script is running. Does nothing for everyone else.
    if ((() => {
        if (typeof __runDebugPayload === 'function') return false; // this copy is being run by the debug shell
        const name = '__NAME__';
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
