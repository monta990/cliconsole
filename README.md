<p align="center">
  <img src="https://raw.githubusercontent.com/monta990/cliconsole/main/logo.png" alt="CLI Console logo" width="96">
</p>
<h1 align="center">CLI Console</h1>
<p align="center">
  <strong>GLPI plugin — Run GLPI bin/console commands through an authenticated web console when direct shell access is unavailable</strong>
</p>
<p align="center">
  <a href="https://github.com/glpi-project/glpi" target="_blank"><img src="https://img.shields.io/badge/GLPI-12%20%26%2013-blue" alt="GLPI 12 and 13 compatibility"></a>
  <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank"><img src="https://img.shields.io/badge/License-GPL%20v3%2B-green" alt="License"></a>
  <a href="https://php.net/" target="_blank"><img src="https://img.shields.io/badge/PHP-%3E%3D8.3-purple" alt="PHP"></a>
  <a href="https://github.com/monta990/cliconsole/releases" target="_blank"><img alt="GitHub Downloads (all assets, all releases)" src="https://img.shields.io/github/downloads/monta990/cliconsole/total"></a>
</p>

---

## Overview

# CLI Console

CLI Console is a GLPI plugin that provides an authenticated web terminal for `bin/console` commands.

It is intended for shared hosting and managed servers where a GLPI administrator can use the web interface but cannot open an SSH or local shell session.

## Features

- Modern GLPI Controllers under `src/Controller/`.
- Twig-based UI.
- Real-time streamed command output in the browser.
- Configurable absolute PHP CLI executable path (for example `/usr/bin/php86`).
- Execution permanently bound to the current GLPI installation's real `bin/console`.
- `realpath()` validation rejects a `bin/console` that resolves outside `GLPI_ROOT/bin`.
- `proc_open()` receives an argument array with `bypass_shell`, so user input is not interpreted by a shell.
- Shell operators are explicitly rejected from the command field.
- Access restricted to GLPI's native Super-Admin profiles.
- GLPI 12 and GLPI 13 native re-authentication (`sudo mode`) is requested before the sensitive console page is opened.
- English source strings and an Spanish México translation catalog.
- No Composer or third-party runtime dependency.

## Requirements

- GLPI 12.0.x and GLPI 13.0.x.
- Unix/Linux environments.
- PHP 8.3 or newer.
- `proc_open()` must not be disabled for the PHP web SAPI.
- The configured PHP CLI executable must exist and be executable by the web server account.
- The PHP cURL extension is optional and is used only to check GitHub releases; without it, the version indicator is unavailable, but console execution is unaffected.
- The GitHub release check restricts requests to HTTPS, uses modern cURL protocol options when available, and skips the check if a secure protocol restriction cannot be applied.

## Installation

1. Extract the `cliconsole` directory into the GLPI `plugins` directory.
2. Open **Setup > Plugins**.
3. Install and activate **CLI Console**.
4. Open **Tools > CLI Console > Configuration** (or the plugin configuration entry, depending on the GLPI menu presentation).
5. Enter the absolute PHP CLI path. On the user's shared-hosting environment this can be, for example:

```text
/usr/bin/php85
```

6. Open **Tools > CLI Console** and type a GLPI command, for example:

```text
migration:timestamps
```

## Security boundary

CLI Console is **not** a general-purpose server shell.

Each terminal session is bound to the GLPI user who created it, so another Super-Admin cannot operate a different user's session merely by obtaining its session identifier. The interface never asks the user for a script path. It always resolves `GLPI_ROOT/bin/console` and verifies that its real path is directly under the GLPI installation's `bin` directory. A symlink escaping that directory is rejected.

The PHP executable path is an administrator-controlled setting. It is resolved and validated as a real PHP CLI interpreter before it is stored and again before execution. The script argument is always the resolved GLPI `bin/console`.

The user's input is parsed into arguments and passed to `proc_open()` as an array. No shell command string is constructed, so shell metacharacters are not interpreted. Common shell operators are also rejected as an additional defensive measure.

Before execution, CLI Console verifies the command name against the command registry of the current GLPI installation. Only complete registered command names are accepted; Symfony-style command abbreviations and unknown command names are rejected. For compatibility, a complete command name may still be entered with or without the optional `glpi:` prefix when that exact alternate spelling maps to a registered command. The command name must be the first token; place command-specific options after it. Global options before the command are not supported.

This does not make GLPI console commands harmless. A Super-Admin may still execute any command exposed by GLPI's own `bin/console`, including commands that alter configuration or data. Access is intentionally limited to GLPI's native Super-Admin profiles.

On GLPI 12 and GLPI 13, the page itself requests GLPI's native re-authentication window before the console is available. If that window expires while the page is open, the streaming action is refused until the console page is reloaded and re-authenticated again.

## Building an installation ZIP

The repository includes a command-line package builder. Run it from the repository root with PHP 8.3 or newer and the PHP Zip extension enabled:

```bash
php tools/build-zip.php
```

By default, the installable archive is written to `dist/cliconsole-<version>.zip`. To choose another output directory:

```bash
php tools/build-zip.php /path/to/output-directory
```

Or provide an explicit ZIP file path. Replace `<version>` with the plugin's actual version number before running the command:

```bash
php tools/build-zip.php '/path/to/cliconsole-<version>.zip'
```

The builder reads the version from `setup.php`, verifies that `plugin.xml` matches, creates a `cliconsole/` top-level folder, checks the resulting archive, and includes only runtime plugin files. GLPI plugin stylesheets and scripts are stored under `public/css/` and `public/js/`, while the hooks refer to their public URL paths without the `public/` prefix. The package excludes GitHub workflows, CI scripts, the build tool itself, `HANDOFF.md`, and the source screenshots `user.png` and `config.png`. GitHub Actions runs this builder for pushes and pull requests and uploads the resulting ZIP as a raw downloadable workflow artifact with no additional ZIP archive around it.

## GLPI 12 and GLPI 13 compatibility

CLI Console supports GLPI 12.0.x and GLPI 13.0.x from one codebase. It uses browser-native Fetch Metadata (`Sec-Fetch-Site` / `Origin`) for CSRF protection and retains GLPI's native re-authentication (`sudo mode`) before exposing sensitive console actions. No Composer or third-party runtime dependency is required.

## Uninstall

Deactivation removes the menu entry. Uninstallation removes the stored PHP CLI path. The plugin creates no database table and does not create a custom profile right.

### Interactive terminal

CLI Console uses a long-lived HTTP streaming request for the running
`bin/console` process and separate authenticated HTTP requests for terminal
input and control actions. It releases the PHP session lock before the
long-running request so the same GLPI session can submit input concurrently.
This avoids requiring a WebSocket server or an external worker daemon and is
suitable for shared hosting.

### Resource limits and audit log

To reduce denial-of-service and accidental resource exhaustion risks, the plugin enforces bounded command and argument sizes, a maximum of three active terminal sessions, a 15-minute execution limit per command, a 5 MiB limit for each captured output stream, a 64 KiB input queue, an 8 KiB input payload limit, and a 256 KiB maximum output chunk per HTTP response.

Completed sessions are retained temporarily and cleaned only after inactivity. Active sessions are protected by a heartbeat and worker marker; a running session with a fresh heartbeat is never removed by normal cleanup.

Each command execution is recorded in a JSON Lines audit log at:

```text
<GLPI_LOG_DIR>/cliconsole.log
```

The log directory follows GLPI's configured `GLPI_LOG_DIR` location (for example, `files/_log` in a basic installation). The plugin does not place audit records inside its own plugin directory.

The log records the UTC timestamp, event (`start` or `finish`), GLPI user ID, username, session ID, sanitized command, resolved PHP CLI binary, final state, exit code, and duration when available. Secret-bearing command options such as `-p`, `--password`, `--pass`, `--db-password`, `--secret`, `--token`, `--key`, and `--credential` have their values redacted. The log is protected with filesystem permissions and rotates to `cliconsole.log.1` when it reaches 5 MiB. Interactive input values are not written to the audit log, which avoids recording passwords or other values entered interactively.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

---

## Author

**Edwin Elias Alvarez** — [GitHub](https://github.com/monta990)

---

## Buy me a coffee :)

If you like my work, you can support me by a donate here:

<a href="https://www.buymeacoffee.com/monta990" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/default-yellow.png" alt="Buy Me A Coffee" height="51px" width="210px"></a>

---

## License

GPL v3 or later. See [LICENSE](LICENSE).

## Issues

Report bugs or request features on the [issue tracker](https://github.com/monta990/cliconsole/issues).

---
