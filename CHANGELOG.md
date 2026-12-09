# Changelog - CLI Console

All notable changes to this project are documented in this file.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

Versioning follows [Semantic Versioning](https://semver.org/).

## [1.0.7] - 2026-12-09

### Fixed

- Load the console JavaScript directly from the console route using GLPI's `Html::script()` helper, so the script is emitted after the terminal controls and receives the CSP nonce on GLPI versions where CSP is enabled.
- Add an automated UI smoke test that exercises the Run and Clear button handlers, including the Start, Run, and Output request flow.
- Exclude `config.png` and `user.png` from the installable ZIP while retaining the screenshots in the source repository and manifest metadata.

---

## [1.0.6] - 2026-12-09

### Added

- Restore the contextual link to GLPI 12's official available CLI commands documentation on both the configuration and main console pages, with English and Spanish (Mexico) translations.
- Load console behavior from the external `js/console.js` asset registered through GLPI's `add_javascript` hook.
- Add CSP regression checks for nonce attribute boundaries, inline event handlers, and `javascript:` URLs; scan external JavaScript assets separately for `$.globalEval()`.
- Add a release workflow that attaches the versioned installation ZIP and its portable SHA-256 checksum to GitHub Releases.
- Add experimental, non-blocking PHP 8.7 nightly coverage alongside the required PHP 8.3–8.6 test matrix.

### Changed

- Require published release tags to match the plugin version exactly, without a leading `v`, so the publisher and manifest download URL use the same tag.
- Quote the explicit ZIP output path in the README example and explain that the version placeholder must be replaced.

- Keep the minimum GLPI version at 12.0.0 while avoiding the `csp_nonce()` Twig function, which is unavailable on GLPI 12.0.0–12.0.3.
- Upload the installable ZIP as a raw GitHub Actions artifact with `archive: false`, and publish its checksum separately.
- Use `actions/upload-artifact@v7.0.2` to run the artifact upload action on Node.js 24.

### Fixed

- Extend CSP regression validation to scan external JavaScript assets for deprecated `$.globalEval()` calls, separately from Twig/HTML attribute checks.
- Remove inline JavaScript from the console Twig template and register the external script through GLPI's JavaScript hook for CSP compatibility.
- Verify the generated ZIP's required runtime files, archive integrity, and portable SHA-256 checksum before upload.

---

## [1.0.5] - 2026-11-18

### Security

- Reject abbreviated and unknown console command names before execution so Symfony cannot resolve a command that the audit redactor did not identify.
- Require the command name as the first token; options before the command are rejected, while command options after the complete command name remain supported.
- Fail closed when the current GLPI command registry cannot be read completely, exits unsuccessfully, times out, or exceeds the bounded output size.
- Preserve support for complete registered command names with or without the optional `glpi:` prefix.
- Add regression coverage for the 1.0.2 positional-secret scenarios and the 1.0.4 abbreviated `config:set` bypass.

### Quality

- Extend the isolated runtime smoke tests and security invariants to cover exact command resolution, alias normalization, abbreviation rejection, and fail-closed audit safety.
- Add `php tools/build-zip.php` to build and integrity-check an installable ZIP from the command line.
- Generate and upload a versioned installation ZIP as a GitHub Actions artifact on pushes and pull requests.

---

## [1.0.4] - 2026-10-22

### Security

- Harden the optional GitHub release check by preferring HTTPS-only cURL protocol-string options when available and using equivalent bitmask restrictions on compatible older builds.
- Fail closed when the installed PHP/cURL combination cannot apply an explicit HTTPS-only protocol restriction; the optional check remains unavailable without affecting terminal execution.

### Compatibility

- Keep the GitHub release checker optional for PHP installations without the cURL extension or without a supported protocol restriction option.

---

## [1.0.3] - 2026-10-11

### Security

- Withhold the full argument list from audit metadata for `glpi:config:set` and its `config:set` alias, preventing credential leakage regardless of option order or configuration-key naming.
- Detect the exact `config:set` command token anywhere in the parsed token list, covering leading Symfony global options (including options with separate values) without changing the arguments passed to the worker.

---

## [1.0.2] - 2026-09-08

### Security

- Extended audit-log redaction to cover sensitive positional values used by `glpi:config:set`, including keys such as `smtp_passwd`.

---

## [1.0.1] - 2026-09-07

### Security

- Fixed short password-option redaction so attached values such as `-pSECRET` are never written to the audit log.
- Removed an unused local variable from command redaction logic.
- Hardened audit-log writes to require complete line writes and successful flushes.
- Added exception-safe worker finalization so unexpected failures terminate child processes when needed, release locks, close resources, remove worker markers, and emit a final audit event when possible.
- Preserved the standard GLPI audit log during uninstall while cleaning plugin-owned temporary session and version-cache data when no worker is active.
- Documented supported Unix/Linux environments.
- Fixed the command shell-operator validation regex that could cause a PCRE compilation warning at runtime.
- Correctly rejects shell metacharacters, backslashes, and NUL bytes without blocking valid command characters such as `x` or `0`.
- Made GLPI 12 re-authentication fail closed when `ReAuthManager` is unavailable, for both console and configuration routes.
- Validate the configured PHP executable as the actual PHP CLI interpreter before storing it and again before use; store its resolved real path.
- Added the resolved PHP binary to the audit log.
- Expanded command redaction to cover GLPI password and credential options such as `-p`, `--pass`, and `--db-password`.
- Corrected shell-operator parsing so ordinary `x` and `0` characters are accepted while NUL, backslash, and shell metacharacters remain blocked.
- Hardened audit-log creation and rotation to require restrictive `0600` permissions and to avoid silent permission failures.
- Added a per-session owner binding to prevent one Super-Admin from operating another user's session when a session identifier is known.
- Changed the output polling endpoint to POST so terminal session identifiers are not exposed in query strings or normal web access logs.

### Code quality

- Centralized worker limits in a shared `RuntimeLimits` class.
- Removed the unused execution-time constant from `CliConsole`.
- Centralized audit-log writing in `AuditLogger` instead of maintaining divergent controller/worker implementations.
- Centralized PHP CLI validation in `PhpCliValidator`.
- Cached the Super-Admin profile check for the current request.

---

## [1.0.0] - 2026-09-06

### Security hardening

- Hardened audit-log redaction for sensitive positional values used by `glpi:config:set`, including configuration keys such as `smtp_passwd`.
- Added execution, command, argument, input, queue, output, and concurrency limits.
- Prevented reuse of an initialized terminal session with an atomic worker marker and lock.
- Reworked session cleanup to protect live workers using a filesystem lock and heartbeat-based stale-session handling.
- Added a protected JSON Lines audit log containing timestamp, GLPI user ID, username, sanitized command, session ID, final status, exit code, and duration.
- Added size-based audit log rotation.
- Audit events are written to GLPI's standard `GLPI_LOG_DIR/cliconsole.log` using a shared filesystem lock for concurrent writers.
- Made the active-session limit allocation atomic to prevent concurrent requests from exceeding the configured limit.
- Ready sessions reserve a slot immediately and expire after 15 minutes if not started.

### Added

- Accept GLPI console commands entered either with or without the `glpi:` prefix.
- Initial stable release of CLI Console.
- Modern GLPI Controllers under `src/Controller/`.
- Native GLPI Super-Admin access control.
- Web terminal for GLPI `bin/console` commands without direct shell access.
- Configurable absolute PHP CLI executable path.
- Execution permanently bound to the current GLPI installation's real `GLPI_ROOT/bin/console`.
- `realpath()` validation to reject a `bin/console` outside the current GLPI installation.
- Explicit rejection of shell operators in the command input.
- Interactive command input through authenticated HTTP requests.
- Process stop and EOF controls.
- Session isolation using random 256-bit session identifiers.
- GLPI 12 re-authentication support for sensitive console access.
- GitHub release version checking with HTTPS validation and cached results.
- Official GLPI CLI documentation link from the console interface.

### Compatibility

- Initial release targets GLPI 12.x only.
