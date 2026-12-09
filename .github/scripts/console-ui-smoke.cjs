'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('public/js/console.js', 'utf8');
const listeners = new Map();
const requests = [];
const sessionId = 'a'.repeat(64);

function makeElement(id) {
    const handlers = new Map();
    const element = {
        id,
        value: id === 'cliconsole-command' ? 'glpi:system:status' : '',
        disabled: false,
        className: '',
        classList: {
            toggle() {},
        },
        children: [],
        scrollTop: 0,
        focused: false,
        addEventListener(type, callback) {
            handlers.set(type, callback);
            listeners.set(id + ':' + type, callback);
        },
        appendChild(child) {
            this.children.push(child);
        },
        replaceChildren(...children) {
            this.children = children;
            this.wasCleared = true;
        },
        focus() {
            this.focused = true;
        },
        getHandler(type) {
            return handlers.get(type);
        },
        set textContent(value) {
            this._textContent = String(value);
        },
        get textContent() {
            return this._textContent || '';
        },
    };
    return element;
}

const elements = {
    'cliconsole-command': makeElement('cliconsole-command'),
    'cliconsole-action': makeElement('cliconsole-action'),
    'cliconsole-stop': makeElement('cliconsole-stop'),
    'cliconsole-clear': makeElement('cliconsole-clear'),
    'cliconsole-output': makeElement('cliconsole-output'),
    'cliconsole-status': makeElement('cliconsole-status'),
    'cliconsole-status-badge': makeElement('cliconsole-status-badge'),
    'cliconsole-input-prefix': makeElement('cliconsole-input-prefix'),
};

const root = {
    dataset: {
        startUrl: '/plugins/cliconsole/ajax/Console/Start',
        runUrl: '/plugins/cliconsole/ajax/Console/Run',
        inputUrl: '/plugins/cliconsole/ajax/Console/Input',
        outputUrl: '/plugins/cliconsole/ajax/Console/Output',
        controlUrl: '/plugins/cliconsole/ajax/Console/Control',
        csrfToken: 'csrf-smoke-token',
        messageReady: 'Ready',
        messageRunning: 'Running',
        messageCompleted: 'Completed',
        messageError: 'Error',
        messageStopped: 'Stopped',
        messageStarting: 'Starting process...',
        messageStartFailed: 'The command could not be started.',
        messageInputSent: 'Input sent to the running command.',
        messageProcessSuccess: 'Process finished successfully.',
        messageProcessFinished: 'Process finished.',
        messageProcessStopped: 'Process stopped.',
        messageProcessError: 'Process finished with errors.',
        messageRunningWaiting: 'Running... waiting for output or input.',
        messageConnectionInterrupted: 'The terminal connection was interrupted.',
        messageStopping: 'Stopping process...',
        messageReadyPrompt: 'Ready. Enter a GLPI console command.',
    },
};

const document = {
    readyState: 'complete',
    querySelector(selector) {
        return selector === '.cliconsole-page[data-start-url]' ? root : null;
    },
    getElementById(id) {
        return elements[id] || null;
    },
    createElement() {
        return makeElement('created');
    },
    createTextNode(text) {
        return {textContent: String(text)};
    },
    addEventListener() {
        throw new Error('DOMContentLoaded should not be used after document readiness.');
    },
};

const response = (data) => ({
    ok: true,
    status: 200,
    async text() {
        return JSON.stringify(data);
    },
});

async function fetchMock(url, options) {
    requests.push({url, options});
    const body = new URLSearchParams(options.body);

    assert.equal(body.get('_glpi_csrf_token'), 'csrf-smoke-token');

    if (url === root.dataset.startUrl) {
        assert.equal(body.get('command'), 'glpi:system:status');
        return response({success: true, session: sessionId});
    }
    if (url === root.dataset.runUrl) {
        assert.equal(body.get('session'), sessionId);
        assert.equal(body.get('command'), 'glpi:system:status');
        return response({success: true});
    }
    if (url === root.dataset.outputUrl) {
        assert.equal(body.get('session'), sessionId);
        return response({
            success: true,
            stdout: 'CLI Console UI smoke passed',
            stderr: '',
            stdout_offset: 27,
            stderr_offset: 0,
            status: {state: 'finished', exit_code: 0},
        });
    }

    throw new Error('Unexpected request URL: ' + url);
}

const sandbox = {
    document,
    window: {
        setTimeout() {
            return 1;
        },
        clearTimeout() {},
    },
    fetch: fetchMock,
    URLSearchParams,
    console,
};

vm.runInNewContext(source, sandbox, {filename: 'public/js/console.js'});

const runHandler = listeners.get('cliconsole-action:click');
const clearHandler = listeners.get('cliconsole-clear:click');

assert.equal(typeof runHandler, 'function', 'Run button must receive a click handler.');
assert.equal(typeof clearHandler, 'function', 'Clear button must receive a click handler.');

(async () => {
    await runHandler();
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(
        requests.map((request) => request.url),
        [root.dataset.startUrl, root.dataset.runUrl, root.dataset.outputUrl],
        'Run must create, launch, and poll the CLI session.'
    );
    assert.equal(elements['cliconsole-status-badge'].textContent, 'Completed');
    assert.match(
        elements['cliconsole-output'].children.map((child) => child.textContent || '').join(''),
        /CLI Console UI smoke passed/
    );

    await clearHandler();

    assert.equal(elements['cliconsole-output'].wasCleared, true, 'Clear must reset terminal output.');
    assert.equal(elements['cliconsole-status-badge'].textContent, 'Ready');
    assert.equal(elements['cliconsole-status'].textContent, 'Ready. Enter a GLPI console command.');
    assert.equal(elements['cliconsole-command'].focused, true);

    process.stdout.write('Console UI smoke passed: Run starts and polls a command; Clear resets the terminal.\n');
})().catch((error) => {
    process.stderr.write(error.stack + '\n');
    process.exitCode = 1;
});
