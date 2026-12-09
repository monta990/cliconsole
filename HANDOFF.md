# HANDOFF — CLI Console 1.0.7

## Release status

- Target version: 1.0.7
- Base version: 1.0.6
- Branch: `fix/1.0.7-release-version-detection`
- Purpose: correct GitHub release detection, polish the terminal and configuration UI, and retain the GLPI 12 CSP and reproducible package hardening.
- Status: PR #11 contains the 1.0.7 changes. PHP 8.3–8.6 and experimental PHP 8.7 CI, security invariants, CSP, code quality, plugin structure, and package validation passed. Merge and public release publication remain pending.

## Changes

- Preserve GLPI 12.0.0 as the minimum supported version.
- Display `PLUGIN_CLICONSOLE_VERSION` dynamically after the `GLPI CLI` label in the terminal title bar.
- Restore the terminal-ready prompt and CSS blinking cursor after the Clear action.
- Ensure the next command replaces the ready prompt before writing its command line.
- Place the Save button beside the PHP CLI path field and reuse the console Run button's gold warning style.
- Remove the redundant Cancel action; retain the Back to console navigation.
- Refresh successful GitHub release checks hourly, retry failed requests after a five-minute backoff, and never present stale cache data as the latest stable version.
- Add regression coverage for expired and fresh version caches, failed requests, the cleared terminal prompt and cursor, the inline Save control, the dynamic version label, and configuration navigation.
- Keep the official GLPI 12 CLI documentation link on the main console page, with English and Spanish (Mexico) translations; omit the duplicate paragraph from configuration.
- Register the public JavaScript and CSS through GLPI's native hooks. Avoid inline scripts, inline event handlers, and the Twig `csp_nonce()` dependency so GLPI 12.0.0 remains supported.
- Exclude the source screenshots `config.png` and `user.png` from the installation ZIP.
- Publish the versioned installation ZIP and portable SHA-256 sidecar through the release workflow.

## Architecture and security context

The browser controller parses user input, resolves the configured PHP CLI binary, verifies the GLPI installation's command list, normalizes the exact command name, and only then stores sanitized command metadata and creates the detached worker. The worker receives the normalized execution arguments through an argument-array `proc_open()` call with `bypass_shell`.

The audit protection for `glpi:config:set` and `config:set` withholds the full argument list. Command validation rejects incomplete abbreviations and unknown command names before process creation.

The console page passes endpoints and translated UI strings through escaped `data-*` attributes. No inline script or inline event handler is required.

## Package generation

- Run `php tools/build-zip.php` from the repository root (PHP 8.3+ with ext-zip).
- Default output: `dist/cliconsole-1.0.7.zip`.
- An output directory or explicit ZIP path can be supplied as the first argument.
- The ZIP contains the installable `cliconsole/` directory, including `public/css/cliconsole.css` and `public/js/console.js`, and excludes CI tooling, GitHub workflows, the builder, HANDOFF.md, `config.png`, and `user.png`.
- The plugin workflow uploads the installable ZIP and SHA-256 sidecar as separate raw artifacts, not as a nested ZIP.
- The published-release workflow attaches the versioned installation ZIP and portable `.sha256` sidecar to the matching GitHub release.
- Artifact upload uses `actions/upload-artifact@v7.0.2` (Node.js 24).

## Validation

1. **Passed:** PHP 8.3, 8.4, 8.5, 8.6, and experimental PHP 8.7 CI matrix, including JavaScript syntax, console UI smoke tests, runtime smoke tests, and release-version checker regression tests.
2. **Passed:** security invariants and shell-free process/session boundaries.
3. **Passed:** PSR-12 quality checks and Twig CSP validation.
4. **Passed:** plugin metadata, structure, installable ZIP generation, archive integrity, and SHA-256 validation.
5. **Passed:** UI smoke assertions for the Cancel icon, dynamically provided version label, and the ready prompt with blinking cursor after Clear.
6. **Pending deployment verification:** install the 1.0.7 package on GLPI 12.0.3 and confirm the console controls and asset requests work in the target instance.

## Deployment notes

- No database migration is required.
- Back up the current plugin directory before replacing it with the 1.0.7 package.
- Keep the existing GLPI audit log; do not delete `cliconsole.log` during upgrade.
- The configured PHP CLI binary and GLPI root remain unchanged.
- No Composer or third-party runtime dependencies are introduced.

## Known behavior

The command name must be the first token. Symfony global options placed before the command are intentionally unsupported. Put command-specific options after the complete command name. Commands are restricted to the current GLPI installation's registered console commands and continue to execute through the real `bin/console` without a shell.
