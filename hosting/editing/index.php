<?php
declare(strict_types=1);

// The HTML is appended after __halt_compiler(), so every request passes this gate.
header('Cache-Control: private, no-store, max-age=0');
header('Pragma: no-cache');
header('Vary: Authorization');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('Content-Type: text/html; charset=utf-8');

$https = ($_SERVER['HTTPS'] ?? '') === 'on'
    || ($_SERVER['SERVER_PORT'] ?? '') === '443'
    || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
if (!$https) {
    header('Location: https://roschupka.ru/ya-u-mami-investor/editing/', true, 308);
    exit;
}

if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', ['GET', 'HEAD'], true)) {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit;
}

define('SLOVO_EDITING_AUTH', true);
$credentialsFile = __DIR__ . '/credentials.php';
$credentials = is_file($credentialsFile) ? require $credentialsFile : null;
if (!is_array($credentials) || empty($credentials['username']) || empty($credentials['password_hash'])) {
    http_response_code(503);
    echo '<!doctype html><meta charset="utf-8"><title>Редактор недоступен</title><p>Редактор временно недоступен.</p>';
    exit;
}

$username = $_SERVER['PHP_AUTH_USER'] ?? '';
$password = $_SERVER['PHP_AUTH_PW'] ?? '';
if ($username === '') {
    $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Basic\s+(.+)$/i', $authorization, $match)) {
        $decoded = base64_decode($match[1], true);
        if ($decoded !== false && str_contains($decoded, ':')) {
            [$username, $password] = explode(':', $decoded, 2);
        }
    }
}

$passwordValid = password_verify($password, $credentials['password_hash']);
if (!$passwordValid || !hash_equals($credentials['username'], $username)) {
    header('WWW-Authenticate: Basic realm="Slovo editing", charset="UTF-8"');
    http_response_code(401);
    echo '<!doctype html><html lang="ru"><meta charset="utf-8"><title>Вход в редактор</title><h1>Биржа слов — редактор</h1><p>Для доступа введите логин и пароль в окне браузера.</p></html>';
    exit;
}

$stream = fopen(__FILE__, 'rb');
fseek($stream, __COMPILER_HALT_OFFSET__);
header('Content-Length: ' . (filesize(__FILE__) - __COMPILER_HALT_OFFSET__));
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'HEAD') {
    fpassthru($stream);
}
fclose($stream);
__halt_compiler();
