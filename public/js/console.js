/**
 * CLI Console terminal UI.
 *
 * Registered through GLPI's add_javascript hook and served from the plugin public resources.
 * GLPI 12 handles CSRF through browser Fetch Metadata; no request token is sent by this client.
 */
(() => {
    'use strict';

    const initialize = () => {
        const root = document.querySelector('.cliconsole-page[data-start-url]');
        if (!root) {
            return;
        }

        const input = document.getElementById('cliconsole-command');
        const runButton = document.getElementById('cliconsole-action');
        const stopButton = document.getElementById('cliconsole-stop');
        const clearButton = document.getElementById('cliconsole-clear');
        const output = document.getElementById('cliconsole-output');
        const status = document.getElementById('cliconsole-status');
        const badge = document.getElementById('cliconsole-status-badge');
        const prefix = document.getElementById('cliconsole-input-prefix');

        if (
            !input
            || !runButton
            || !stopButton
            || !clearButton
            || !output
            || !status
            || !badge
            || !prefix
        ) {
            return;
        }

        const startUrl = root.dataset.startUrl;
        const runUrl = root.dataset.runUrl;
        const inputUrl = root.dataset.inputUrl;
        const outputUrl = root.dataset.outputUrl;
        const controlUrl = root.dataset.controlUrl;

        const messages = {
            ready: root.dataset.messageReady,
            running: root.dataset.messageRunning,
            completed: root.dataset.messageCompleted,
            error: root.dataset.messageError,
            stopped: root.dataset.messageStopped,
            starting: root.dataset.messageStarting,
            startFailed: root.dataset.messageStartFailed,
            inputSent: root.dataset.messageInputSent,
            processSuccess: root.dataset.messageProcessSuccess,
            processFinished: root.dataset.messageProcessFinished,
            processStopped: root.dataset.messageProcessStopped,
            processError: root.dataset.messageProcessError,
            runningWaiting: root.dataset.messageRunningWaiting,
            connectionInterrupted: root.dataset.messageConnectionInterrupted,
            stopping: root.dataset.messageStopping,
            readyPrompt: root.dataset.messageReadyPrompt
        };

        let session = null;
        let running = false;
        let starting = false;
        let transcriptStarted = false;
        let stdoutOffset = 0;
        let stderrOffset = 0;
        let timer = null;
        const commandHistory = [];
        let historyCursor = 0;
        let historyDraft = '';

        function append(text, cls = '') {
            if (text === '') {
                return;
            }

            const span = document.createElement('span');
            span.textContent = text;
            if (cls) {
                span.className = cls;
            }
            output.appendChild(span);
            output.scrollTop = output.scrollHeight;
        }

        function appendLine(text, cls = '') {
            const current = output.textContent;
            if (current !== '' && !current.endsWith('\n')) {
                append('\n');
            }
            append(text + '\n', cls);
        }

        function appendCommand(command) {
            if (!transcriptStarted) {
                output.replaceChildren();
                transcriptStarted = true;
            }

            const current = output.textContent;
            if (current !== '' && !current.endsWith('\n')) {
                append('\n');
            }

            append('glpi$ ', 'cliconsole-prompt');
            append(command + '\n', 'cliconsole-command');
        }

        function renderReadyPrompt() {
            output.replaceChildren();

            const prompt = document.createElement('span');
            prompt.className = 'cliconsole-prompt';
            prompt.textContent = 'glpi' + String.fromCharCode(36);

            const cursor = document.createElement('span');
            cursor.className = 'cliconsole-cursor';
            cursor.setAttribute('aria-hidden', 'true');

            output.appendChild(prompt);
            output.appendChild(document.createTextNode(' '));
            output.appendChild(cursor);
            output.scrollTop = output.scrollHeight;
            transcriptStarted = false;
        }

        function setBadge(state) {
            const map = {
                ready: messages.ready,
                running: messages.running,
                completed: messages.completed,
                error: messages.error,
                stopped: messages.stopped
            };
            badge.className = 'badge cliconsole-status-badge cliconsole-status-' + state;
            badge.textContent = map[state] || messages.ready;
        }

        function setStatus(state, message) {
            status.className = 'small cliconsole-status cliconsole-status-' + state;
            status.textContent = message;
        }

        async function post(url, fields) {
            const body = new URLSearchParams(fields);
            const response = await fetch(url, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'Accept': 'application/json'
                },
                body
            });

            const responseText = await response.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch {
                throw new Error(responseText || ('HTTP ' + response.status));
            }

            if (!response.ok || data.success === false) {
                throw new Error(data.message || responseText || ('HTTP ' + response.status));
            }

            return data;
        }

        function setRunning(value) {
            running = value;
            runButton.classList.toggle('d-none', value);
            runButton.disabled = value || starting;
            stopButton.classList.toggle('d-none', !value);
            clearButton.disabled = value;
            prefix.textContent = value ? '>' : '$';
        }

        async function startCommand() {
            const command = input.value.trim();
            if (!command || running || starting) {
                return;
            }

            starting = true;
            runButton.disabled = true;
            setBadge('running');
            setStatus('running', messages.starting);

            try {
                const started = await post(startUrl, {command});
                if (typeof started.session !== 'string' || !/^[a-f0-9]{64}$/.test(started.session)) {
                    throw new Error(messages.startFailed);
                }

                session = started.session;
                stdoutOffset = 0;
                stderrOffset = 0;

                appendCommand(command);
                commandHistory.push(command);
                historyCursor = commandHistory.length;
                historyDraft = '';
                input.value = '';

                setRunning(true);
                setStatus('running', messages.starting);

                await post(runUrl, {session, command});
                await poll();
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setBadge('error');
                setStatus('error', messages.startFailed);
                session = null;
                setRunning(false);
            } finally {
                starting = false;
                runButton.disabled = running;
            }
        }

        async function sendInput() {
            if (!session || !running || input.value === '') {
                return;
            }

            const value = input.value;
            try {
                await post(inputUrl, {session, input: value});
                appendLine('> ' + value, 'cliconsole-input');
                input.value = '';
                setStatus('running', messages.inputSent);
                input.focus();
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setStatus('error', messages.connectionInterrupted);
            }
        }

        async function poll() {
            if (!session) {
                return;
            }

            try {
                const data = await post(outputUrl, {
                    session,
                    stdout_offset: String(stdoutOffset),
                    stderr_offset: String(stderrOffset)
                });

                if (data.stdout) {
                    append(data.stdout);
                }
                if (data.stderr) {
                    append(data.stderr, 'cliconsole-error');
                }

                stdoutOffset = data.stdout_offset ?? stdoutOffset;
                stderrOffset = data.stderr_offset ?? stderrOffset;

                const state = data.status?.state || 'running';
                if (state === 'finished') {
                    const successful = Number(data.status?.exit_code ?? 0) === 0;
                    appendLine(
                        successful ? messages.processSuccess : messages.processError,
                        successful ? 'cliconsole-process-success' : 'cliconsole-error'
                    );
                    setBadge(successful ? 'completed' : 'error');
                    setStatus(successful ? 'completed' : 'error', successful ? messages.processFinished : messages.processError);
                    setRunning(false);
                    session = null;
                    timer = null;
                    return;
                }

                if (state === 'terminated') {
                    appendLine(messages.processStopped, 'cliconsole-process-stopped');
                    setBadge('stopped');
                    setStatus('stopped', messages.processStopped);
                    setRunning(false);
                    session = null;
                    timer = null;
                    return;
                }

                if (state === 'error') {
                    appendLine(messages.processError, 'cliconsole-error');
                    setBadge('error');
                    setStatus('error', messages.processError);
                    setRunning(false);
                    session = null;
                    timer = null;
                    return;
                }

                setStatus('running', messages.runningWaiting);
                timer = window.setTimeout(poll, 300);
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setBadge('error');
                setStatus('error', messages.connectionInterrupted);
                setRunning(false);
                session = null;
                timer = null;
            }
        }

        async function stopCommand() {
            if (!session || !running) {
                return;
            }

            try {
                await post(controlUrl, {session, action: 'terminate'});
                setStatus('running', messages.stopping);
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setStatus('error', messages.connectionInterrupted);
            }
        }

        runButton.addEventListener('click', startCommand);
        stopButton.addEventListener('click', stopCommand);
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                if (running) {
                    void sendInput();
                } else {
                    void startCommand();
                }
                return;
            }

            if (running || event.ctrlKey || event.altKey || event.metaKey) {
                return;
            }

            if (event.key === 'ArrowUp' && commandHistory.length > 0) {
                event.preventDefault();
                if (historyCursor === commandHistory.length) {
                    historyDraft = input.value;
                }
                historyCursor = Math.max(0, historyCursor - 1);
                input.value = commandHistory[historyCursor];
            } else if (event.key === 'ArrowDown' && historyCursor < commandHistory.length) {
                event.preventDefault();
                historyCursor = Math.min(commandHistory.length, historyCursor + 1);
                input.value = historyCursor === commandHistory.length
                    ? historyDraft
                    : commandHistory[historyCursor];
            }
        });

        clearButton.addEventListener('click', () => {
            if (running || starting) {
                return;
            }
            if (timer !== null) {
                window.clearTimeout(timer);
                timer = null;
            }

            renderReadyPrompt();
            historyCursor = commandHistory.length;
            historyDraft = '';
            setBadge('ready');
            setStatus('ready', messages.readyPrompt);
            input.value = '';
            input.focus();
        });

        setBadge('ready');
        setStatus('ready', messages.readyPrompt);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, {once: true});
    } else {
        initialize();
    }
})();
;

            const cursor = document.createElement('span');
            cursor.className = 'cliconsole-cursor';
            cursor.setAttribute('aria-hidden', 'true');

            output.appendChild(prompt);
            output.appendChild(document.createTextNode(' '));
            output.appendChild(cursor);
            output.scrollTop = output.scrollHeight;
            transcriptStarted = false;
        }

        function setBadge(state) {
            const map = {
                ready: messages.ready,
                running: messages.running,
                completed: messages.completed,
                error: messages.error,
                stopped: messages.stopped
            };
            badge.className = 'badge cliconsole-status-badge cliconsole-status-' + state;
            badge.textContent = map[state] || messages.ready;
        }

        function setStatus(state, message) {
            status.className = 'small cliconsole-status cliconsole-status-' + state;
            status.textContent = message;
        }

        async function post(url, fields) {
            const body = new URLSearchParams(fields);
            const response = await fetch(url, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'Accept': 'application/json'
                },
                body
            });

            const responseText = await response.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch {
                throw new Error(responseText || ('HTTP ' + response.status));
            }

            if (!response.ok || data.success === false) {
                throw new Error(data.message || responseText || ('HTTP ' + response.status));
            }

            return data;
        }

        function setRunning(value) {
            running = value;
            runButton.classList.toggle('d-none', value);
            runButton.disabled = value || starting;
            stopButton.classList.toggle('d-none', !value);
            clearButton.disabled = value;
            prefix.textContent = value ? '>' : '$';
        }

        async function startCommand() {
            const command = input.value.trim();
            if (!command || running || starting) {
                return;
            }

            starting = true;
            runButton.disabled = true;
            setBadge('running');
            setStatus('running', messages.starting);

            try {
                const started = await post(startUrl, {command});
                if (typeof started.session !== 'string' || !/^[a-f0-9]{64}$/.test(started.session)) {
                    throw new Error(messages.startFailed);
                }

                session = started.session;
                stdoutOffset = 0;
                stderrOffset = 0;

                appendCommand(command);
                commandHistory.push(command);
                historyCursor = commandHistory.length;
                historyDraft = '';
                input.value = '';

                setRunning(true);
                setStatus('running', messages.starting);

                await post(runUrl, {session, command});
                await poll();
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setBadge('error');
                setStatus('error', messages.startFailed);
                session = null;
                setRunning(false);
            } finally {
                starting = false;
                runButton.disabled = running;
            }
        }

        async function sendInput() {
            if (!session || !running || input.value === '') {
                return;
            }

            const value = input.value;
            try {
                await post(inputUrl, {session, input: value});
                appendLine('> ' + value, 'cliconsole-input');
                input.value = '';
                setStatus('running', messages.inputSent);
                input.focus();
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setStatus('error', messages.connectionInterrupted);
            }
        }

        async function poll() {
            if (!session) {
                return;
            }

            try {
                const data = await post(outputUrl, {
                    session,
                    stdout_offset: String(stdoutOffset),
                    stderr_offset: String(stderrOffset)
                });

                if (data.stdout) {
                    append(data.stdout);
                }
                if (data.stderr) {
                    append(data.stderr, 'cliconsole-error');
                }

                stdoutOffset = data.stdout_offset ?? stdoutOffset;
                stderrOffset = data.stderr_offset ?? stderrOffset;

                const state = data.status?.state || 'running';
                if (state === 'finished') {
                    const successful = Number(data.status?.exit_code ?? 0) === 0;
                    appendLine(
                        successful ? messages.processSuccess : messages.processError,
                        successful ? 'cliconsole-process-success' : 'cliconsole-error'
                    );
                    setBadge(successful ? 'completed' : 'error');
                    setStatus(successful ? 'completed' : 'error', successful ? messages.processFinished : messages.processError);
                    setRunning(false);
                    session = null;
                    timer = null;
                    return;
                }

                if (state === 'terminated') {
                    appendLine(messages.processStopped, 'cliconsole-process-stopped');
                    setBadge('stopped');
                    setStatus('stopped', messages.processStopped);
                    setRunning(false);
                    session = null;
                    timer = null;
                    return;
                }

                if (state === 'error') {
                    appendLine(messages.processError, 'cliconsole-error');
                    setBadge('error');
                    setStatus('error', messages.processError);
                    setRunning(false);
                    session = null;
                    timer = null;
                    return;
                }

                setStatus('running', messages.runningWaiting);
                timer = window.setTimeout(poll, 300);
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setBadge('error');
                setStatus('error', messages.connectionInterrupted);
                setRunning(false);
                session = null;
                timer = null;
            }
        }

        async function stopCommand() {
            if (!session || !running) {
                return;
            }

            try {
                await post(controlUrl, {session, action: 'terminate'});
                setStatus('running', messages.stopping);
            } catch (error) {
                appendLine('ERROR: ' + error.message, 'cliconsole-error');
                setStatus('error', messages.connectionInterrupted);
            }
        }

        runButton.addEventListener('click', startCommand);
        stopButton.addEventListener('click', stopCommand);
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                if (running) {
                    void sendInput();
                } else {
                    void startCommand();
                }
                return;
            }

            if (running || event.ctrlKey || event.altKey || event.metaKey) {
                return;
            }

            if (event.key === 'ArrowUp' && commandHistory.length > 0) {
                event.preventDefault();
                if (historyCursor === commandHistory.length) {
                    historyDraft = input.value;
                }
                historyCursor = Math.max(0, historyCursor - 1);
                input.value = commandHistory[historyCursor];
            } else if (event.key === 'ArrowDown' && historyCursor < commandHistory.length) {
                event.preventDefault();
                historyCursor = Math.min(commandHistory.length, historyCursor + 1);
                input.value = historyCursor === commandHistory.length
                    ? historyDraft
                    : commandHistory[historyCursor];
            }
        });

        clearButton.addEventListener('click', () => {
            if (running || starting) {
                return;
            }
            if (timer !== null) {
                window.clearTimeout(timer);
                timer = null;
            }

            output.replaceChildren();
            transcriptStarted = true;
            historyCursor = commandHistory.length;
            historyDraft = '';
            setBadge('ready');
            setStatus('ready', messages.readyPrompt);
            input.value = '';
            input.focus();
        });

        setBadge('ready');
        setStatus('ready', messages.readyPrompt);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, {once: true});
    } else {
        initialize();
    }
})();
