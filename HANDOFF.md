# HANDOFF — CLI Console 1.0.8

## Release status

- Target version: 1.0.8
- Base version: 1.0.7
- Branch: `fix/1.0.8-glpi-13-compatibility`
- Purpose: add GLPI 13.0.x compatibility while preserving GLPI 12.0.x support and remove the final obsolete CSRF token use from the configuration form.
- Status: pull request prepared for review; no public release has been published.

## Changes

- Bump the plugin version to 1.0.8.
- Retain GLPI 12.0.x compatibility and add GLPI 13.0.x compatibility in the marketplace manifest.
- Set the GLPI maximum to 13.1.0 (exclusive), allowing GLPI 13.0.x under GLPI's version-check semantics.
- Remove the obsolete `csrf_token()` Twig call and `_glpi_csrf_token` hidden input from the configuration form.
- Preserve browser-native Fetch Metadata CSRF protection; no custom token or third-party Composer dependency is introduced.
- Preserve GLPI's native `ReAuthManager` checks for both configuration and terminal actions.
- Extend plugin validation so every Twig template is scanned for removed CSRF helpers, not only the console template.
- Update README and changelog for GLPI 12.0.x and GLPI 13.0.x support.

## Architecture and security context

The terminal remains bound to the current GLPI installation's real `bin/console`. Commands are validated against the current installation's command registry and executed with an argument-array `proc_open()` call using `bypass_shell`. Shell operators are rejected, and access remains restricted to GLPI Super-Administrators.

Re-authentication remains mandatory before sensitive console pages and actions. This change does not bypass or replace GLPI's native re-authentication.

CSRF protection is provided by GLPI's browser-native Fetch Metadata / Origin validation. The plugin no longer emits the removed `csrf_token()` Twig function or `_glpi_csrf_token` hidden field.

## Package generation

- Run `php tools/build-zip.php` from the repository root (PHP 8.3+ with ext-zip).
- Expected output: `dist/cliconsole-1.0.8.zip`.
- The package contains a single installable `cliconsole/` directory.
- CI uploads the installable ZIP and SHA-256 sidecar as separate raw artifacts.
- Development tooling, workflows, screenshots, and this handoff file are excluded from the installable archive.

## Validation

- The local 1.0.8 package was installed and reported working by the maintainer.
- Repository CI validation must pass after the PR is opened.
- GLPI 12.0.x and GLPI 13.0.x should both be covered by deployment smoke tests for configuration, saving the PHP CLI path, re-authentication, terminal startup, command execution, streaming output, interactive input, and session cleanup.
- Do not claim both GLPI branches are fully certified based only on static validation; retain the runtime deployment check until it has been exercised on both lines.

## Deployment notes

- No database migration is required.
- Back up the current plugin directory before replacing it with 1.0.8.
- Preserve the existing `cliconsole.log` audit log during upgrades.
- The configured PHP CLI executable and GLPI root remain unchanged.
- No Composer or third-party runtime dependencies are introduced.

## Known behavior

The command name must be the first token. Symfony global options placed before the command are intentionally unsupported. Put command-specific options after the complete command name. Commands remain restricted to the current GLPI installation's registered console commands and are executed through the real `bin/console` without a shell.
