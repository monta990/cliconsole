# HANDOFF — CLI Console 1.0.6

## Release status

- Target version: 1.0.6
- Base version: 1.0.5
- Branch: `fix/csp-twig-release-artifacts`
- Purpose: GLPI CSP compatibility, reproducible installation packaging, Node.js 24 artifact upload, and PHP 8.7 experimental CI coverage.
- Status: the resource layout now follows GLPI 12's public plugin asset resolver. Final CI and package validation for this 1.0.6 revision are running; live GLPI installation verification remains pending.

## Changes

- Preserve GLPI 12.0.0 as the minimum supported version.
- Restore the exact GLPI 12 available CLI commands documentation link on both the configuration and main console pages, with translatable English and Spanish (Mexico) labels.
- Remove inline JavaScript and the Twig `csp_nonce()` dependency from the console page.
- Register `public/js/console.js` and `public/css/cliconsole.css` with GLPI's `Hooks::ADD_JAVASCRIPT` and `Hooks::ADD_CSS` constants. GLPI resolves `/plugins/cliconsole/js/...` and `/plugins/cliconsole/css/...` to files under the plugin's `public/` directory and applies CSP nonce handling to hook-loaded JavaScript.
- Add regression checks for CSP nonce attribute boundaries, inline handlers, `javascript:` URLs, and `$.globalEval()` in every external JavaScript asset under `public/js/`, separately from template checks.
- Add CI assertions that both pages retain the exact GLPI 12 documentation URL and both localized message entries.
- Add a Node.js DOM smoke test for the console controls and terminal request sequence.
- Exclude `config.png` and `user.png` from the installable ZIP; retain both source screenshots in the repository only.
- Build and validate the final installation ZIP, including its required runtime entries and SHA-256 checksum.
- Upload the installable ZIP and checksum as separate raw GitHub Actions artifacts using `actions/upload-artifact@v7.0.2` with `archive: false`; this avoids a nested ZIP container and uses Node.js 24.
- Add a published-release workflow that requires an exact unprefixed version tag (for example, `1.0.6`) and attaches the versioned ZIP and portable SHA-256 sidecar to the matching GitHub Release.
- Keep PHP 8.3–8.6 as required CI versions and PHP 8.7 nightly as experimental/non-blocking.

## Architecture and security context

The browser controller parses user input, resolves the configured PHP CLI binary, verifies the GLPI installation's command list, normalizes the exact command name, and only then stores sanitized command metadata and creates the detached worker. The worker receives the original normalized execution arguments through an argument-array `proc_open()` call with `bypass_shell`.

The audit protection for `glpi:config:set` and `config:set` continues to withhold the full argument list. Command validation still rejects incomplete abbreviations and unknown command names before process creation.

The console page passes endpoints, CSRF token, and translated UI strings through escaped `data-*` attributes. No inline script or inline event handler is required.

## Package generation

- Run `php tools/build-zip.php` from the repository root (PHP 8.3+ with ext-zip). The explicit ZIP-path example in the README quotes the path and tells users to replace its version placeholder.
- Default output: `dist/cliconsole-1.0.6.zip`.
- An output directory or an explicit ZIP path can be supplied as the first argument.
- The ZIP contains the installable `cliconsole/` directory, including `public/css/cliconsole.css` and `public/js/console.js`, and excludes CI tooling, GitHub workflows, the builder, HANDOFF.md, `config.png` and `user.png`.
- The plugin workflow uploads the ZIP as a raw artifact and the SHA-256 sidecar separately; the download is the installable ZIP itself, not an artifact ZIP containing another ZIP.
- Published GitHub Releases receive the versioned installation ZIP and a portable `.sha256` sidecar that passes `sha256sum -c` after download.
- The CI upload uses `actions/upload-artifact@v7.0.2` (Node.js 24).

## Validation

1. Confirm GLPI 12.0.3 resolves plugin resources from the plugin `public/` directory.
2. Verify that `Hooks::ADD_CSS` registers `css/cliconsole.css` and `Hooks::ADD_JAVASCRIPT` registers `js/console.js`, while the corresponding files live under `public/css/` and `public/js/`.
3. Run PHP 8.3–8.6 required CI and PHP 8.7 experimental CI, including the Run/Clear UI smoke test.
4. Run CSP, security, quality and package workflows.
5. Verify the 1.0.6 ZIP includes the public CSS/JS paths, excludes legacy root `css/` and `js/` resources, and contains neither `config.png` nor `user.png`.
6. Install the resulting package on GLPI 12.0.3 and confirm both asset requests return HTTP 200 and the terminal controls respond.

## Deployment notes

- No database migration is required.
- Replace the existing plugin directory with the 1.0.6 package after backup.
- Keep the existing GLPI audit log; do not delete `cliconsole.log` during upgrade.
- The PHP CLI binary and GLPI root configuration remain unchanged.
- No Composer or third-party runtime dependencies are introduced.

## Known behavior

The command name must be the first token. Symfony global options placed before the command are intentionally unsupported. Put the exact command first and use its options afterwards. This constraint is documented in the README and is part of the security boundary.

## Next steps

- Complete live verification on the target GLPI 12 server.
- After validation, publish the matching 1.0.6 tag and release assets.
