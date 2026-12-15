'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('public/js/console.js', 'utf8');
const consoleTemplate = fs.readFileSync('templates/console.html.twig', 'utf8');
const configurationTemplate = fs.readFileSync('templates/configuration.html.twig', 'utf8');
const setupSource = fs.readFileSync('setup.php', 'utf8');

const configurationSaveGroupStart = configurationTemplate.indexOf(
    '<div class="input-group input-group-lg cliconsole-input-group">'
);
const configurationSaveGroupEnd = configurationTemplate.indexOf('</div>', configurationSaveGroupStart);
const configurationSaveGroup = configurationSaveGroupStart >= 0 && configurationSaveGroupEnd > configurationSaveGroupStart
    ? configurationTemplate.slice(configurationSaveGroupStart, configurationSaveGroupEnd)
    : '';
assert.ok(
    configurationSaveGroup.includes('class="btn btn-warning cliconsole-run-button"')
        && configurationSaveGroup.includes('type="submit"')
        && configurationSaveGroup.includes("__('Save', 'cliconsole')"),
    'The Save action must sit beside the executable path and reuse the console Run button style.'
);
assert.ok(
    configurationTemplate.includes("__('Back to console', 'cliconsole')"),
    'The configuration page must retain its Back to console navigation.'
);
assert.ok(
    !configurationTemplate.includes('available GLPI console commands')
        && !configurationTemplate.includes('help.glpi-project.org/glpi-12/glpi-command-line-interface-cli/available-commands')
        && !configurationTemplate.includes("__('View CLI documentation', 'cliconsole')"),
    'The redundant command documentation paragraph must not appear on the configuration page.'
);
assert.ok(
    consoleTemplate.includes('https://help.glpi-project.org/glpi-12/glpi-command-line-interface-cli/available-commands'),
    'The official command documentation link must remain available on the main console page.'
);
assert.ok(
    !configurationTemplate.includes("__('Cancel', 'cliconsole')")
        && !configurationTemplate.includes('ti ti-x me-1'),
    'The redundant Cancel action must not be rendered.'
);
assert.ok(
    consoleTemplate.includes("<span class=\"cliconsole-window-context\">GLPI CLI {{ constant('PLUGIN_CLICONSOLE_VERSION') }}</span>"),
    'The terminal header must render the plugin version directly from its PHP constant.'
);
const pluginVersionMatch = setupSource.match(
    /define\('PLUGIN_CLICONSOLE_VERSION',\s*'(\d+\.\d+\.\d+)'\)/
);
assert.ok(
    pluginVersionMatch,
    'The plugin setup must declare a valid semantic version used by the terminal label.'
);

const listeners = new Map();
const requests = [];
const sessionId = 'a'.repeat(64);
let lastCommand = '';
let pollCount = 0;
let scheduledPoll = null;

function makeElement(id) {
    const handlers = new Map();
    const classes = new Set();
    const element = {
        id,
        value: id === 'cliconsole-command' ? 'glpi:system:status' : '',
        disabled: false,
        className: '',
        children: [],
        attributes: {},
        scrollTop: 0,
        scrollHeight: 100,
        focused: false,
        classList: {
            toggle(name, force) {
                const shouldAdd = force === undefined ? !classes.has(name) : Boolean(force);
                if (shouldAdd) {
                    classes.add(name);
                } else {
                    classes.delete(name);
                }
                element.className = [...classes].join(' ');
                return shouldAdd;
            },
            contains(name) {
                return classes.has(name);
            },
        },
        addEventListener(type, callback) {
            handlers.set(type, callback);
            listeners.set(id + ':' + type, callback);
        },
        setAttribute(name, value) {
            this.attributes[name] = String(value);
        },
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            this._textContent = '';
            return child;
        },
        replaceChildren(...children) {
            this.children = [];
            this._textContent = '';
            for (const child of children) {
                this.appendChild(child);
            }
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
            this.children = [];
        },
        get textContent() {
            if (this.children.length > 0) {
                return this.children.map((child) => child.textContent || '').join('');
            }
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
const initialPrompt = makeElement('cliconsole-initial-prompt');
initialPrompt.textContent = 'glpi$ ';
elements['cliconsole-output'].appendChild(initialPrompt);

const root = {
    dataset: {
        startUrl: '/plugins/cliconsole/ajax/Console/Start',
        runUrl: '/plugins/cliconsole/ajax/Console/Run',
        inputUrl: '/plugins/cliconsole/ajax/Console/Input',
        outputUrl: '/plugins/cliconsole/ajax/Console/Output',
        controlUrl: '/plugins/cliconsole/ajax/Console/Control',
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

const response = (data, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    async text() {
        return JSON.stringify(data);
    },
});

async function fetchMock(url, options) {
    requests.push({url, options});
    const body = new URLSearchParams(options.body);

    assert.equal(
        body.has('_glpi_csrf_token'),
        false,
        'GLPI 12 must use browser Fetch Metadata CSRF protection, not a legacy request token.'
    );

    if (url === root.dataset.startUrl) {
        lastCommand = body.get('command');
        assert.ok(lastCommand, 'Start must receive a command.');
        return response({success: true, session: sessionId});
    }
    if (url === root.dataset.runUrl) {
        assert.equal(body.get('session'), sessionId);
        assert.equal(body.get('command'), lastCommand);
        return response({success: true});
    }
    if (url === root.dataset.inputUrl) {
        assert.equal(body.get('session'), sessionId);
        assert.equal(body.get('input'), 'yes');
        return response({success: true});
    }
    if (url === root.dataset.controlUrl) {
        assert.equal(body.get('session'), sessionId);
        assert.equal(body.get('action'), 'terminate');
        return response({success: true});
    }
    if (url === root.dataset.outputUrl) {
        assert.equal(body.get('session'), sessionId);
        pollCount++;
        if (pollCount === 1) {
            return response({
                success: true,
                stdout: 'Waiting for confirmation...\n',
                stderr: '',
                stdout_offset: 30,
                stderr_offset: 0,
                status: {state: 'running', exit_code: null},
            });
        }
        if (pollCount === 2) {
            return response({
                success: true,
                stdout: '',
                stderr: '',
                stdout_offset: 30,
                stderr_offset: 0,
                status: {state: 'terminated', exit_code: 143},
            });
        }
        return response({
            success: true,
            stdout: 'Cache cleared.\n',
            stderr: '',
            stdout_offset: 14,
            stderr_offset: 0,
            status: {state: 'finished', exit_code: 0},
        });
    }

    throw new Error('Unexpected request URL: ' + url);
}

const sandbox = {
    document,
    window: {
        setTimeout(callback) {
            scheduledPoll = callback;
            return 1;
        },
        clearTimeout() {
            scheduledPoll = null;
        },
    },
    fetch: fetchMock,
    URLSearchParams,
    console,
};

vm.runInNewContext(source, sandbox, {filename: 'public/js/console.js'});

const runHandler = listeners.get('cliconsole-action:click');
const stopHandler = listeners.get('cliconsole-stop:click');
const clearHandler = listeners.get('cliconsole-clear:click');
const inputHandler = listeners.get('cliconsole-command:keydown');

assert.equal(typeof runHandler, 'function', 'Run button must receive a click handler.');
assert.equal(typeof stopHandler, 'function', 'Stop button must receive a click handler.');
assert.equal(typeof clearHandler, 'function', 'Clear button must receive a click handler.');
assert.equal(typeof inputHandler, 'function', 'The command input must support keyboard interaction.');

(async () => {
    await runHandler();

    assert.deepEqual(
        requests.slice(0, 3).map((request) => request.url),
        [root.dataset.startUrl, root.dataset.runUrl, root.dataset.outputUrl],
        'Run must create, launch, and poll the CLI session.'
    );
    assert.equal(elements['cliconsole-status-badge'].textContent, 'Running');
    assert.equal(elements['cliconsole-input-prefix'].textContent, '>');
    assert.equal(typeof scheduledPoll, 'function', 'A running command must continue polling.');

    elements['cliconsole-command'].value = 'yes';
    inputHandler({key: 'Enter', preventDefault() {}});
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(
        requests.some((request) => request.url === root.dataset.inputUrl),
        'Enter must send interactive input to the running command.'
    );

    await stopHandler();
    assert.ok(
        requests.some((request) => request.url === root.dataset.controlUrl),
        'Stop must send the terminate control action.'
    );

    await scheduledPoll();
    assert.equal(elements['cliconsole-status-badge'].textContent, 'Stopped');
    assert.equal(elements['cliconsole-input-prefix'].textContent, '$');

    elements['cliconsole-command'].value = 'glpi:cache:clear';
    await runHandler();

    const transcript = elements['cliconsole-output'].textContent;
    assert.match(transcript, /glpi\$ glpi:system:status/);
    assert.match(transcript, /Waiting for confirmation/);
    assert.match(transcript, /> yes/);
    assert.match(transcript, /Process stopped/);
    assert.match(transcript, /glpi\$ glpi:cache:clear/);
    assert.match(transcript, /Cache cleared/);
    assert.equal(elements['cliconsole-status-badge'].textContent, 'Completed');

    inputHandler({key: 'ArrowUp', preventDefault() {}});
    assert.equal(elements['cliconsole-command'].value, 'glpi:cache:clear', 'ArrowUp must recall the latest command.');
    inputHandler({key: 'ArrowUp', preventDefault() {}});
    assert.equal(elements['cliconsole-command'].value, 'glpi:system:status', 'ArrowUp must walk command history.');
    inputHandler({key: 'ArrowDown', preventDefault() {}});
    assert.equal(elements['cliconsole-command'].value, 'glpi:cache:clear', 'ArrowDown must move forward in command history.');

    await clearHandler();
    assert.equal(
        elements['cliconsole-output'].textContent,
        'glpi' + String.fromCharCode(36) + ' ',
        'Clear must leave a fresh GLPI prompt in the terminal transcript.'
    );
    const readyCursor = elements['cliconsole-output'].children.find(
        (child) => child.className === 'cliconsole-cursor'
    );
    assert.ok(readyCursor, 'Clear must restore the blinking terminal cursor.');
    assert.equal(readyCursor.attributes['aria-hidden'], 'true', 'The decorative cursor must remain hidden from assistive technology.');
    assert.equal(elements['cliconsole-status-badge'].textContent, 'Ready');
    assert.equal(elements['cliconsole-status'].textContent, 'Ready. Enter a GLPI console command.');
    assert.equal(elements['cliconsole-command'].focused, true);

    inputHandler({key: 'ArrowUp', preventDefault() {}});
    assert.equal(elements['cliconsole-command'].value, 'glpi:cache:clear', 'Clear must not erase the in-memory command history.');

    process.stdout.write('Console UI smoke passed: transcript history, interactive input, stop, command recall, and clear behavior.\n');
})().catch((error) => {
    process.stderr.write(error.stack + '\n');
    process.exitCode = 1;
});
