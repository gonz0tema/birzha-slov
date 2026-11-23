<?php
// Install outside public_html. Cron entry point: php this-file /absolute/path/to/share.php --apply
declare(strict_types=1);
if (PHP_SAPI !== 'cli' || $argc !== 3 || !in_array($argv[2], ['--dry-run','--apply'], true)) exit(2);
define('SLOVO_SHARE_TEST', true);
require $argv[1];

function measured_bytes(array $command): int {
    $process = proc_open($command, [1=>['pipe','w'], 2=>['file','/dev/null','a']], $pipes);
    if (!is_resource($process)) throw new RuntimeException('account measurement unavailable');
    $text = trim(stream_get_contents($pipes[1]));
    fclose($pipes[1]);
    if (proc_close($process) !== 0 || !preg_match('/^([0-9]+)(?:\s+[^\n]+)?$/D', $text, $m)) throw new RuntimeException('account measurement failed');
    return (int)$m[1];
}

$report = share_locked('maintenance', static function () use ($argv) {
    return maintain_cache(static function () {
        try {
            $home = posix_getpwuid(posix_geteuid())['dir'];
            $files = measured_bytes(['du','-skx', $home]) * 1024;
            $bytes = 0;
            foreach (['blog','shorts'] as $app) $bytes += measured_bytes([PHP_BINARY,__DIR__.'/share_database_size.php',$app]);
            if (!$files || !$bytes) throw new RuntimeException('empty usage');
            return $files + $bytes;
        } catch (Throwable $e) { return null; }
    }, $argv[2] === '--apply');
});
echo json_encode($report, JSON_THROW_ON_ERROR), PHP_EOL;
exit($report['accountBytes'] === null ? 1 : 0);
