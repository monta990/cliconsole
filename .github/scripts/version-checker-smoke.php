<?php

declare(strict_types=1);

use GlpiPlugin\Cliconsole\VersionChecker;

if (!function_exists('__')) {
    function __(string $message, ?string $domain = null): string
    {
        return $message;
    }
}

$assert = static function (bool $condition, string $message): void {
    if (!$condition) {
        throw new RuntimeException($message);
    }
};

$temporaryRoot = sys_get_temp_dir() . '/cliconsole-version-' . bin2hex(random_bytes(8));
if (!mkdir($temporaryRoot, 0700, true)) {
    throw new RuntimeException('Unable to create version-checker smoke-test directory.');
}

if (!defined('GLPI_PLUGIN_DOC_DIR')) {
    define('GLPI_PLUGIN_DOC_DIR', $temporaryRoot);
}
if (!defined('PLUGIN_CLICONSOLE_VERSION')) {
    define('PLUGIN_CLICONSOLE_VERSION', '1.0.6');
}
if (!defined('GLPI_FILES_DIR')) {
    define('GLPI_FILES_DIR', $temporaryRoot);
}

require_once __DIR__ . '/../../src/VersionChecker.php';

try {
    $cacheFile = $temporaryRoot . '/cliconsole/github-version.json';
    if (!mkdir(dirname($cacheFile), 0700, true)) {
        throw new RuntimeException('Unable to create version-checker cache fixture.');
    }

    // A valid but expired 1.0.5 cache must not be served as fresh.
    file_put_contents($cacheFile, json_encode([
        'checked_at' => time() - 7200,
        'version' => '1.0.5',
        'url' => 'https://github.com/monta990/cliconsole/releases/tag/1.0.5',
        'success' => true,
    ], JSON_THROW_ON_ERROR));

    $fetchAttempts = 0;
    $status = VersionChecker::getStatus(static function () use (&$fetchAttempts): ?array {
        $fetchAttempts++;
        return null;
    });
    $assert($fetchAttempts === 1, 'The expired-cache case must invoke the controlled failing fetcher exactly once.');
    $assert(
        ($status['state'] ?? '') === 'unavailable',
        'An expired cache was incorrectly reported as a current authoritative version when remote GitHub access is unavailable.'
    );
    $assert(
        array_key_exists('latest', $status) && $status['latest'] === null,
        'An unavailable remote check must not expose the expired cached version as latest.'
    );

    // A fresh success cache is allowed only within the configured cache period.
    file_put_contents($cacheFile, json_encode([
        'checked_at' => time(),
        'version' => '1.0.7',
        'url' => 'https://github.com/monta990/cliconsole/releases/tag/1.0.7',
        'success' => true,
    ], JSON_THROW_ON_ERROR));

    $status = VersionChecker::getStatus();
    $assert(($status['state'] ?? '') === 'update', 'The checker did not recognize a newer cached release.');
    $assert(($status['latest'] ?? '') === '1.0.7', 'The checker did not preserve the newest cached version.');
    $assert(
        ($status['url'] ?? '') === 'https://github.com/monta990/cliconsole/releases/tag/1.0.7',
        'The checker returned an unexpected release URL.'
    );

    // A recent failed check should be unavailable, not stale-success fallback.
    file_put_contents($cacheFile, json_encode([
        'checked_at' => time(),
        'success' => false,
    ], JSON_THROW_ON_ERROR));

    $status = VersionChecker::getStatus();
    $assert(($status['state'] ?? '') === 'unavailable', 'A recent failed request was not treated as unavailable.');

    echo "CLI Console version-checker smoke tests passed.\n";
} finally {
    $remove = static function (string $path) use (&$remove): void {
        if (is_dir($path) && !is_link($path)) {
            foreach (scandir($path) ?: [] as $entry) {
                if ($entry !== '.' && $entry !== '..') {
                    $remove($path . DIRECTORY_SEPARATOR . $entry);
                }
            }
            @rmdir($path);
            return;
        }

        @unlink($path);
    };
    $remove($temporaryRoot);
}
