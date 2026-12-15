<?php

declare(strict_types=1);

$root = dirname(__DIR__, 2);

$fail = static function (string $message): never {
    fwrite(STDERR, '[plugin-validation] ' . $message . PHP_EOL);
    exit(1);
};

$requiredFiles = [
    'setup.php',
    'hook.php',
    'plugin.xml',
    'src/CliConsole.php',
    'src/PhpCliValidator.php',
    'src/RuntimeLimits.php',
    'src/TerminalWorker.php',
    'src/AuditLogger.php',
    'src/VersionChecker.php',
    'tools/build-zip.php',
    'src/Controller/ConfigController.php',
    'src/Controller/ConsoleController.php',
    'templates/configuration.html.twig',
    'templates/console.html.twig',
    'public/js/console.js',
    '.github/scripts/console-ui-smoke.cjs',
    'public/css/cliconsole.css',
    'locales/cliconsole.po',
    'locales/es_MX.po',
    'locales/es_MX.mo',
];

foreach ($requiredFiles as $relativePath) {
    if (!is_file($root . '/' . $relativePath)) {
        $fail('Required plugin file is missing: ' . $relativePath);
    }
}

if (file_exists($root . '/composer.json') || file_exists($root . '/composer.lock') || is_dir($root . '/vendor')) {
    $fail('A Composer manifest, lockfile, or vendor directory was added; this plugin is intentionally Composer-free.');
}

if (!function_exists('simplexml_load_file')) {
    $fail('SimpleXML is required by the CI validation environment.');
}

libxml_use_internal_errors(true);
$manifest = simplexml_load_file($root . '/plugin.xml');
if ($manifest === false) {
    $errors = array_map(
        static fn (LibXMLError $error): string => trim($error->message),
        libxml_get_errors()
    );
    $fail('plugin.xml is not valid XML: ' . implode('; ', $errors));
}

if ((string) $manifest->key !== 'cliconsole') {
    $fail('plugin.xml key must remain cliconsole.');
}

$manifestVersion = (string) ($manifest->versions->version->num ?? '');
$setup = (string) file_get_contents($root . '/setup.php');

if (preg_match("/define\\(\\s*'PLUGIN_CLICONSOLE_VERSION'\\s*,\\s*'([^']+)'\\s*\\)/", $setup, $match) !== 1) {
    $fail('The plugin version constant could not be read from setup.php.');
}

if ($manifestVersion === '' || $manifestVersion !== $match[1]) {
    $fail('The version in plugin.xml does not match setup.php.');
}

$expectedDownloadUrl = 'https://github.com/monta990/cliconsole/releases/download/'
    . $manifestVersion . '/cliconsole-' . $manifestVersion . '.zip';
$manifestDownloadUrl = (string) ($manifest->versions->version->download_url ?? '');
if ($manifestDownloadUrl !== $expectedDownloadUrl) {
    $fail('The plugin download URL must use the exact unprefixed version tag and matching ZIP filename.');
}

$manifestCompatibilities = [];
foreach ($manifest->versions->version->compatibility as $compatibility) {
    $manifestCompatibilities[] = (string) $compatibility;
}
sort($manifestCompatibilities);

if ($manifestCompatibilities !== ['~12.0.0', '~13.0.0']) {
    $fail('The plugin manifest must declare both GLPI 12.0.x and GLPI 13.0.x compatibility ranges.');
}

if (
    preg_match("/define\\(\\s*'PLUGIN_CLICONSOLE_MIN_GLPI'\\s*,\\s*'([^']+)'\\s*\\)/", $setup, $minMatch) !== 1
    || preg_match("/define\\(\\s*'PLUGIN_CLICONSOLE_MAX_GLPI'\\s*,\\s*'([^']+)'\\s*\\)/", $setup, $maxMatch) !== 1
) {
    $fail('The minimum and maximum GLPI version constants could not be read from setup.php.');
}

$minimumGlpiVersion = $minMatch[1];
$maximumGlpiVersion = $maxMatch[1];
if ($minimumGlpiVersion !== '12.0.0' || $maximumGlpiVersion !== '13.1.0') {
    $fail('setup.php must declare a 12.0.0 minimum and a 13.1.0 exclusive maximum for GLPI 12/13 support.');
}

foreach (['12.0.0', '12.0.3', '13.0.0', '13.0.1'] as $supportedGlpiVersion) {
    if (
        version_compare($supportedGlpiVersion, $minimumGlpiVersion, '<')
        || !version_compare($supportedGlpiVersion, $maximumGlpiVersion, '<')
    ) {
        $fail('The setup.php version range rejects a supported GLPI version: ' . $supportedGlpiVersion);
    }
}

if (version_compare('13.1.0', $maximumGlpiVersion, '<')) {
    $fail('The setup.php exclusive maximum must not allow GLPI 13.1.x or later.');
}

if (!str_contains($setup, "'min' => '8.3'")) {
    $fail('setup.php must continue to declare PHP 8.3 as the minimum supported version.');
}

if (!str_contains($setup, "function_exists('proc_open')")) {
    $fail('The activation prerequisite for proc_open() is missing.');
}

if (preg_match("~'csp_compliant'\\s*=>\\s*true~", $setup) !== 1) {
    $fail('The plugin must explicitly declare csp_compliant => true after CSP validation.');
}

if (!str_contains($setup, 'Hooks::ADD_CSS') || !str_contains($setup, "'css/cliconsole.css'")) {
    $fail('The plugin stylesheet must be registered through GLPI Hooks::ADD_CSS.');
}
if (!str_contains($setup, 'Hooks::ADD_JAVASCRIPT') || !str_contains($setup, "'js/console.js'")) {
    $fail('The console client must be registered through GLPI Hooks::ADD_JAVASCRIPT for CSP-aware loading.');
}
foreach (['css/cliconsole.css', 'js/console.js'] as $legacyResource) {
    if (is_file($root . '/' . $legacyResource)) {
        $fail('GLPI plugin assets must be stored under public/: ' . $legacyResource);
    }
}
$consoleController = (string) file_get_contents($root . '/src/Controller/ConsoleController.php');
$consoleTemplate = (string) file_get_contents($root . '/templates/console.html.twig');
if (str_contains($consoleController, 'Html::script(') || str_contains($consoleTemplate, 'console_script')) {
    $fail('The console script must be registered with the GLPI JavaScript hook, not emitted manually from the controller.');
}

$consoleJavascript = (string) file_get_contents($root . '/public/js/console.js');
$configurationTemplate = (string) file_get_contents($root . '/templates/configuration.html.twig');
foreach (
    [
        'templates/console.html.twig' => $consoleTemplate,
        'templates/configuration.html.twig' => $configurationTemplate,
    ] as $templatePath => $templateSource
) {
    if (str_contains($templateSource, 'csrf_token()') || str_contains($templateSource, '_glpi_csrf_token')) {
        $fail('Removed CSRF token helpers must not appear in ' . $templatePath . '.');
    }
}
if (str_contains($consoleJavascript, '_glpi_csrf_token') || str_contains($consoleJavascript, 'X-Glpi-Csrf-Token')) {
    $fail('JavaScript requests must not send removed per-request CSRF token fields or headers.');
}
if (!str_contains($consoleTemplate, 'role="log"') || !str_contains($consoleTemplate, 'cliconsole-window-bar')) {
    $fail('The console page must expose an accessible terminal transcript and terminal window header.');
}
$zipBuilder = (string) file_get_contents($root . '/tools/build-zip.php');
$releaseFilesStart = strpos($zipBuilder, '$releaseFiles = [');
$releaseDirectoriesStart = strpos($zipBuilder, '$releaseDirectories = [');
if ($releaseFilesStart === false || $releaseDirectoriesStart === false || $releaseDirectoriesStart <= $releaseFilesStart) {
    $fail('The package builder release file list could not be inspected.');
}
$releaseFilesDeclaration = substr($zipBuilder, $releaseFilesStart, $releaseDirectoriesStart - $releaseFilesStart);
foreach (['config.png', 'user.png'] as $excludedScreenshot) {
    if (str_contains($releaseFilesDeclaration, "'" . $excludedScreenshot . "'")) {
        $fail('The installable ZIP must not include the source screenshot ' . $excludedScreenshot . '.');
    }
}
$screenshotGuard = "in_array(\$entryName, ['cliconsole/config.png', 'cliconsole/user.png'], true)";
if (!str_contains($zipBuilder, $screenshotGuard)) {
    $fail('The package builder must reject documentation screenshots if they are added to the archive by another path.');
}

$cliDocumentationUrl = 'https://help.glpi-project.org/glpi-12/glpi-command-line-interface-cli/available-commands';
$consoleTemplate = (string) file_get_contents($root . '/templates/console.html.twig');
if (!str_contains($consoleTemplate, 'href="' . $cliDocumentationUrl . '"')) {
    $fail('The main console page must link to GLPI 12 official CLI command documentation.');
}

$configurationTemplate = (string) file_get_contents($root . '/templates/configuration.html.twig');
if (
    str_contains($configurationTemplate, $cliDocumentationUrl)
    || str_contains($configurationTemplate, 'available GLPI console commands')
    || str_contains($configurationTemplate, "__('View CLI documentation', 'cliconsole')")
) {
    $fail('The configuration page must not duplicate the CLI documentation paragraph or link.');
}

$documentationMessages = [
    'You can consult the list of available GLPI console commands in the official documentation.',
    'View CLI documentation',
];
foreach ($documentationMessages as $message) {
    if (!str_contains($consoleTemplate, "__('" . $message . "', 'cliconsole')")) {
        $fail('The main console page must expose the translatable CLI documentation message: ' . $message);
    }

    foreach (['cliconsole.po', 'es_MX.po'] as $catalogFile) {
        $catalog = (string) file_get_contents($root . '/locales/' . $catalogFile);
        if (!str_contains($catalog, 'msgid "' . $message . '"')) {
            $fail('The CLI documentation message is missing from locales/' . $catalogFile . ': ' . $message);
        }
    }
}

foreach ($documentationMessages as $message) {
    foreach (['cliconsole.po', 'es_MX.po'] as $catalogFile) {
        $catalog = (string) file_get_contents($root . '/locales/' . $catalogFile);
        if (!str_contains($catalog, 'msgid "' . $message . '"')) {
            $fail('The CLI documentation message is missing from locales/' . $catalogFile . ': ' . $message);
        }
    }
}

$nonceAttributePattern = <<<'REGEX'
~(?:^|\s)nonce\s*=\s*(?:"\s*\{\{\s*csp_nonce\(\)\s*\}\}\s*"|'\s*\{\{\s*csp_nonce\(\)\s*\}\}\s*')(?=\s|/|$)~i
REGEX;
$javascriptUrlPattern = <<<'REGEX'
~(?:^|\s)(?:href|action)\s*=\s*(?:"\s*javascript:|'\s*javascript:|javascript:[^\s>]*)~i
REGEX;
$inlineEventPattern = <<<'REGEX'
~<[^>]+\s+on[a-z][a-z0-9:_-]*\s*=~i
REGEX;

$hasValidNonce = static function (string $attributes) use ($nonceAttributePattern): bool {
    return preg_match($nonceAttributePattern, trim($attributes)) === 1;
};
$hasJavascriptUrl = static function (string $source) use ($javascriptUrlPattern): bool {
    return preg_match($javascriptUrlPattern, $source) === 1;
};
$hasInlineEvent = static function (string $source) use ($inlineEventPattern): bool {
    return preg_match($inlineEventPattern, $source) === 1;
};

// Keep the security checks themselves covered against common bypass variants.
$nonceFixtures = [
    ['valid nonce attribute', 'nonce="{{ csp_nonce() }}"', true],
    ['valid single-quoted nonce attribute', " nonce='{{ csp_nonce() }}'", true],
    ['data-nonce must not count as nonce', 'data-nonce="{{ csp_nonce() }}"', false],
    ['nonce must use the Twig helper', 'nonce="static-value"', false],
];
foreach ($nonceFixtures as [$fixtureName, $fixture, $expected]) {
    if ($hasValidNonce($fixture) !== $expected) {
        $fail('CSP nonce validator self-test failed: ' . $fixtureName . '.');
    }
}

$javascriptFixtures = [
    ['double-quoted javascript URL', '<a href="javascript:alert(1)">', true],
    ['single-quoted javascript URL', "<a href='javascript:alert(1)'>", true],
    ['unquoted javascript URL', '<a href=javascript:alert(1)>', true],
    ['javascript action URL', '<form action="javascript:alert(1)">', true],
    ['normal relative URL', '<a href="/plugins/cliconsole/">', false],
];
foreach ($javascriptFixtures as [$fixtureName, $fixture, $expected]) {
    if ($hasJavascriptUrl($fixture) !== $expected) {
        $fail('CSP javascript URL validator self-test failed: ' . $fixtureName . '.');
    }
}

if ($hasInlineEvent('<button onclick="run()">Run</button>') !== true) {
    $fail('CSP inline event validator self-test failed.');
}
if ($hasInlineEvent('<button data-onclick="run">Run</button>') !== false) {
    $fail('CSP inline event validator incorrectly matched a data-* attribute.');
}

$hasGlobalEval = static function (string $source): bool {
    return preg_match('/(?:\\$|jQuery)\\s*\\.\\s*globalEval\\s*\\(/', $source) === 1;
};

$globalEvalFixtures = [
    ['jQuery globalEval call', "$.globalEval('x');", true],
    ['jQuery globalEval with spacing', 'jQuery . globalEval ( "x" );', true],
    ['normal JavaScript execution', 'const result = 1 + 1;', false],
];
foreach ($globalEvalFixtures as [$fixtureName, $fixture, $expected]) {
    if ($hasGlobalEval($fixture) !== $expected) {
        $fail('JavaScript globalEval validator self-test failed: ' . $fixtureName . '.');
    }
}

$javascriptRoot = $root . '/public/js';
$javascriptFiles = [];
$javascriptIterator = new RecursiveIteratorIterator(
    new RecursiveDirectoryIterator($javascriptRoot, FilesystemIterator::SKIP_DOTS)
);
foreach ($javascriptIterator as $javascriptFile) {
    if ($javascriptFile->isFile() && strtolower($javascriptFile->getExtension()) === 'js') {
        $javascriptFiles[] = $javascriptFile->getPathname();
    }
}

if ($javascriptFiles === []) {
    $fail('No JavaScript assets were found under public/js to validate.');
}

foreach ($javascriptFiles as $javascriptFile) {
    $javascriptSource = (string) file_get_contents($javascriptFile);
    $relativeFile = str_replace(DIRECTORY_SEPARATOR, '/', substr($javascriptFile, strlen($root) + 1));
    if ($hasGlobalEval($javascriptSource)) {
        $fail('$.globalEval() is forbidden by GLPI CSP in JavaScript asset ' . $relativeFile . '; use reExecuteTrustedScript() where needed.');
    }
}

$scanFiles = [$root . '/setup.php', $root . '/hook.php'];
foreach ([$root . '/templates', $root . '/src'] as $scanDirectory) {
    $scanIterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($scanDirectory, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($scanIterator as $scanFile) {
        if (
            $scanFile->isFile()
            && in_array($scanFile->getExtension(), ['php', 'twig'], true)
        ) {
            $scanFiles[] = $scanFile->getPathname();
        }
    }
}

foreach ($scanFiles as $scanFile) {
    $source = (string) file_get_contents($scanFile);
    $relativeFile = str_replace('\\', '/', substr($scanFile, strlen($root) + 1));

    if (
        str_ends_with($relativeFile, '.twig')
        && (str_contains($source, 'csrf_token()') || str_contains($source, '_glpi_csrf_token'))
    ) {
        $fail('Removed CSRF token helpers are forbidden in every Twig template: ' . $relativeFile . '.');
    }

    if (str_ends_with($relativeFile, '.twig') && str_contains($source, 'csp_nonce()')) {
        $fail('Twig csp_nonce() is unavailable before GLPI 12.0.4; use the add_javascript hook to preserve GLPI 12.0.0 compatibility.');
    }

    preg_match_all('~<script\b([^>]*)>~i', $source, $scriptTags, PREG_SET_ORDER);
    foreach ($scriptTags as $scriptTag) {
        if (!$hasValidNonce($scriptTag[1])) {
            $fail('Every script tag in ' . $relativeFile . ' must use a real nonce="{{ csp_nonce() }}" attribute.');
        }
    }

    if ($hasInlineEvent($source)) {
        $fail('Inline event handlers are forbidden by GLPI CSP in ' . $relativeFile . '.');
    }

    if ($hasJavascriptUrl($source)) {
        $fail('javascript: URLs are forbidden by GLPI CSP in ' . $relativeFile . '.');
    }
}


$sourceRoot = $root . '/src';
$iterator = new RecursiveIteratorIterator(
    new RecursiveDirectoryIterator($sourceRoot, FilesystemIterator::SKIP_DOTS)
);
$classCount = 0;

foreach ($iterator as $file) {
    if (!$file->isFile() || $file->getExtension() !== 'php' || $file->getFilename() === 'TerminalWorker.php') {
        continue;
    }

    $absolutePath = $file->getPathname();
    $relativePath = str_replace('\\', '/', substr($absolutePath, strlen($sourceRoot) + 1));
    $source = (string) file_get_contents($absolutePath);

    if (preg_match('/^namespace\\s+([^;]+);/m', $source, $namespaceMatch) !== 1) {
        $fail('An autoloadable PHP source file has no namespace: src/' . $relativePath);
    }

    preg_match_all(
        '/^(?:(?:final|abstract|readonly)\\s+)*(?:class|interface|trait|enum)\\s+([A-Za-z_][A-Za-z0-9_]*)/m',
        $source,
        $classMatches
    );

    foreach ($classMatches[1] as $className) {
        $namespace = trim($namespaceMatch[1]);
        $expectedNamespace = 'GlpiPlugin\\Cliconsole';
        $expectedPath = '';

        $directory = dirname($relativePath);
        if ($directory !== '.') {
            $namespaceSuffix = str_replace('/', '\\', $directory);
            $expectedNamespace .= '\\' . $namespaceSuffix;
            $expectedPath = $directory . '/';
        }

        if ($namespace !== $expectedNamespace) {
            $fail(
                'PSR-4 namespace mismatch in src/' . $relativePath
                . ': expected ' . $expectedNamespace . ', found ' . $namespace
            );
        }

        if ($relativePath !== $expectedPath . $className . '.php') {
            $fail(
                'PSR-4 filename mismatch for ' . $namespace . '\\' . $className
                . ': expected src/' . $expectedPath . $className . '.php'
            );
        }

        $classCount++;
    }
}

if ($classCount < 7) {
    $fail('The PSR-4 scan found fewer than the expected seven plugin classes.');
}

echo 'Plugin manifest, required files, Composer-free packaging, and PSR-4 checks passed (' . $classCount . " classes).\n";
