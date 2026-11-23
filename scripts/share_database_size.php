<?php
// CLI only. Ask each installed application for its own aggregate table footprint.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
ini_set('display_errors', '0');
ob_start();
try {
    $home = posix_getpwuid(posix_geteuid())['dir'];
    $query = 'SELECT SUM(data_length + index_length + data_free) AS bytes FROM information_schema.tables WHERE table_schema = DATABASE()';
    if (($argv[1] ?? '') === 'blog') {
        chdir($home . '/public_html/blog');
        $_SERVER['HTTP_HOST'] = 'roschupka.ru';
        $_SERVER['SERVER_PORT'] = 443;
        $_SERVER['PHP_SELF'] = '/blog/index.php';
        require 'system/core.php';
        $settings = e2_load_settings_from_user_folder_(USER_DIR);
        xm($query, 'measure database size');
        $bytes = rm()[0]['bytes'] ?? null;
    } elseif (($argv[1] ?? '') === 'shorts') {
        chdir($home . '/shorts/public_html');
        $_SERVER['HTTP_HOST'] = 'rschpk.ru';
        require 'includes/load-yourls.php';
        $bytes = yourls_get_db('read-bytes')->fetchValue($query);
    }
    if (!isset($bytes) || !ctype_digit((string)$bytes) || $bytes < 1) exit(1);
    ob_end_clean();
    echo (int)$bytes, PHP_EOL;
} catch (Throwable $error) {
    ob_end_clean();
    exit(1);
}
