/**
 * CLI Console terminal UI.
 *
 * Registered through GLPI's add_javascript hook and served from the plugin public resources.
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
        const csrf = root.dataset.csrfToken;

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
        let stdoutOffset = 0;
        let stderrOffset = 0;
        let timer = null;

        function append(text, cls = '') {
            const span = document.createElement('span');
            span.textContent = text;
            if (cls) {
                span.className = cls;
            }
            output.appendChild(span);
            output.scrollTop = output.scrollHeight;
        }

        function setBadge(state) {
            const map = {
                ready: [messages.ready, 'bg-secondary-lt'],
                running: [messages.running, 'bg-blue-lt'],
                completed: [messages.completed, 'bg-green-lt'],
                error: [messages.error, 'bg-red-lt'],
                stopped: [messages.stopped, 'bg-yellow-lt']
            };
            const item = map[state] || map.ready;
            badge.className = 'badge px-2 py-2 ' + item[1];
            badge.textContent = item[0];
        }

        async function post(url, fields) {
            const body = new URLSearchParams(fields);
            body.set('_glpi_csrf_token', csrf);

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
            stopButton.classList.toggle('d-none', !value);
            clearButton.disabled = value;
            input.disabled = false;
            prefix.textContent = value ? '>' : '$';
        }

        async function startCommand() {
            const command = input.value.trim();
            if (!command || running) {
                return;
            }

            try {
                const started = await post(startUrl, {command});
                session = started.session;
                stdoutOffset = 0;
                stderrOffset = 0;

                output.textContent = '';
                append('$ ' + command + '\n\n', 'cliconsole-command');
                input.value = '';

                setRunning(true);
                setBadge('running');
                status.textContent = messages.starting;

                await post(runUrl, {session, command});
                poll();
            } catch (error) {
                append('\nERROR: ' + error.message + '\n', 'cliconsole-error');
                setBadge('error');
                status.textContent = messages.startFailed;
                session = null;
                setRunning(false);
            }
        }

        async function sendInput() {
            if (!session || !running || input.value === '') {
                return;
            }

            const value = input.value;
            try {
                await post(inputUrl, {session, input: value});
                append('> ' + value + '\n', 'cliconsole-input');
                input.value = '';
                status.textContent = messages.inputSent;
                input.focus();
            } catch (error) {
                append('\nERROR: ' + error.message + '\n', 'cliconsole-error');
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
                    append('\n' + messages.processSuccess + '\n');
                    setBadge('completed');
                    status.textContent = messages.processFinished;
                    setRunning(false);
                    session = null;
                    return;
                }

                if (state === 'terminated') {
                    append('\n' + messages.processStopped + '\n');
                    setBadge('stopped');
                    status.textContent = messages.processStopped;
                    setRunning(false);
                    session = null;
                    return;
                }

                if (state === 'error') {
                    append('\n' + messages.processError + '\n', 'cliconsole-error');
                    setBadge('error');
                    status.textContent = messages.processError;
                    setRunning(false);
                    session = null;
                    return;
                }

                status.textContent = messages.runningWaiting;
                timer = window.setTimeout(poll, 300);
            } catch (error) {
                append('\nERROR: ' + error.message + '\n', 'cliconsole-error');
                setBadge('error');
                status.textContent = messages.connectionInterrupted;
                setRunning(false);
                session = null;
            }
        }

        async function stopCommand() {
            if (!session) {
                return;
            }

            try {
                await post(controlUrl, {session, action: 'terminate'});
                status.textContent = messages.stopping;
            } catch (error) {
                append('\nERROR: ' + error.message + '\n', 'cliconsole-error');
            }
        }

        runButton.addEventListener('click', startCommand);
        stopButton.addEventListener('click', stopCommand);
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                if (running) {
                    sendInput();
                } else {
                    startCommand();
                }
            }
        });
        clearButton.addEventListener('click', () => {
            if (running) {
                return;
            }
            if (timer) {
                window.clearTimeout(timer);
            }
            const prompt = document.createElement('span');
            prompt.className = 'cliconsole-prompt';
            prompt.textContent = '$';
            output.replaceChildren(prompt, document.createTextNode(' '));
            setBadge('ready');
            status.textContent = messages.readyPrompt;
            input.focus();
        });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, {once: true});
    } else {
        initialize();
    }
})();
