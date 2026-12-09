# HANDOFF — CLI Console 1.0.7

## Release status

- Target version: 1.0.7
- Base version: 1.0.5
- Branch: `fix/1.0.7-release-version-detection`
- Purpose: release version-checker cache correction, terminal prompt restoration, visible plugin version, accessible configuration controls, and the existing GLPI CSP/package hardening.
- Status: implementation is in PR #11. Automated CI is being rerun for the final UI changes before a 1.0.7 release package is produced.

## Changes

- Preserve GLPI 12.0.0 as the minimum supported version.
- Display `PLUGIN_CLICONSOLE_VERSION` dynamically after the `GLPI CLI` label in the terminal title bar.
- Restore the `glpi# HANDOFF — CLI Console 1.0.7

## Release status

- Target version: 1.0.7
- Base version: 1.0.5
- Branch: `fix/1.0.7-release-version-detection`
- Purpose: release version-checker cache correction, terminal prompt restoration, visible plugin version, accessible configuration controls, and the existing GLPI CSP/package hardening.
- Status: implementation is in PR #11. Automated CI is being rerun for the final UI changes before a 1.0.7 release package is produced.

## Changes

 prompt and CSS blinking cursor after the Clear action; the next command replaces this ready prompt before writing its command line.
- Add a Tabler close icon to the configuration Cancel action.
- Refresh the GitHub release check once per hour, use a five-minute failed-request backoff, and avoid reporting stale cache content as the latest release.
- Restore the exact GLPI 12 available CLI commands documentation link on both the configuration and main console pages, with translatable English and Spanish (Mexico) labels.
- Remove inline JavaScript and the Twig `csp_nonce()` dependency from the console page.
- Register `public/js/console.js` and `public/css/cliconsole.css` with GLPI's `Hooks::ADD_JAVASCRIPT` and `Hooks::ADD_CSS` constants. GLPI resolves `/plugins/cliconsole/js/...` and `/plugins/cliconsole/css/...` to files under the plugin's `public/` directory and applies CSP nonce handling to hook-loaded JavaScript.
- Add regression checks for CSP nonce attribute boundaries, inline handlers, `javascript:` URLs, and `$.globalEval()` in every external JavaScript asset under `public/js/`, separately from template checks.
- Add CI assertions that both pages retain the exact GLPI 12 documentation URL and both localized message entries.
- Add a Node.js DOM smoke test for the console controls and terminal request sequence.
- Exclude `config.png` and `user.png` from the installable ZIP; retain both source screenshots in the repository only.
- Build and validate the final installation ZIP, including its required runtime entries and SHA-256 checksum.
- Upload the installable ZIP and checksum as separate raw GitHub Actions artifacts using `actions/upload-artifact@v7.0.2` with `archive: false`; this avoids a nested ZIP container and uses Node.js 24.
- Add a published-release workflow that requires an exact unprefixed version tag (for example, `1.0.7`) and attaches the versioned ZIP and portable SHA-256 sidecar to the matching GitHub Release.
- Keep PHP 8.3–8.6 as required CI versions and PHP 8.7 nightly as experimental/non-blocking.

## Architecture and security context

The browser controller parses user input, resolves the configured PHP CLI binary, verifies the GLPI installation's command list, normalizes the exact command name, and only then stores sanitized command metadata and creates the detached worker. The worker receives the original normalized execution arguments through an argument-array `proc_open()` call with `bypass_shell`.

The audit protection for `glpi:config:set` and `config:set` continues to withhold the full argument list. Command validation still rejects incomplete abbreviations and unknown command names before process creation.

The console page passes endpoints, CSRF token, and translated UI strings through escaped `data-*` attributes. No inline script or inline event handler is required.

## Package generation

- Run `php tools/build-zip.php` from the repository root (PHP 8.3+ with ext-zip). The explicit ZIP-path example in the README quotes the path and tells users to replace its version placeholder.
- Default output: `dist/cliconsole-1.0.7.zip`.
- An output directory or an explicit ZIP path can be supplied as the first argument.
- The ZIP contains the installable `cliconsole/` directory, including `public/css/cliconsole.css` and `public/js/console.js`, and excludes CI tooling, GitHub workflows, the builder, HANDOFF.md, `config.png` and `user.png`.
- The plugin workflow uploads the ZIP as a raw artifact and the SHA-256 sidecar separately; the download is the installable ZIP itself, not an artifact ZIP containing another ZIP.
- Published GitHub Releases receive the versioned installation ZIP and a portable `.sha256` sidecar that passes `sha256sum -c` after download.
- The CI upload uses `actions/upload-artifact@v7.0.2` (Node.js 24).

## Validation

1. **Passed:** verified against GLPI 12.0.3 core behavior: plugin URLs without `public/` resolve to files under the plugin's `public/` directory.
2. **Passed:** `Hooks::ADD_CSS` registers `css/cliconsole.css` and `Hooks::ADD_JAVASCRIPT` registers `js/console.js`; physical assets are stored under `public/css/` and `public/js/`.
3. **Pending final rerun:** PHP 8.3, 8.4, 8.5, 8.6 and experimental PHP 8.7 nightly CI, including the new Clear-prompt and version-label UI smoke assertions.
4. **Passed:** security invariants, PSR-12 quality, Twig CSP validation, plugin structure, package generation and SHA-256.
5. **Passed:** generated `cliconsole-1.0.7.zip` (65,770 bytes, 22 entries); archive integrity and SHA-256 verified.
6. **Passed:** ZIP contains `cliconsole/public/css/cliconsole.css` and `cliconsole/public/js/console.js`; excludes root `css/`, root `js/`, `config.png` and `user.png`.
7. Install the resulting package on GLPI 12.0.3 and confirm both asset requests return HTTP 200 and the terminal controls respond.

## Deployment notes

- No database migration is required.
- Replace the existing plugin directory with the 1.0.7 package after backup.
- Keep the existing GLPI audit log; do not delete `cliconsole.log` during upgrade.
- The PHP CLI binary and GLPI root configuration remain unchanged.
- No Composer or third-party runtime dependencies are introduced.

## Known behavior

The command name must be the first token. Symfony global options placed before the command are intentionally unsupported. Put the exact command first and use its options afterwards. This constraint is documented in the README and is part of the security boundary.

## Next steps

- Complete live verification on the target GLPI 12 server.
- After validation, publish the matching 1.0.7 tag and release assets.
