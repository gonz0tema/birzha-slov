<?php
declare(strict_types=1);

// Decimal bytes, shared by the web handler and the CLI maintenance job.
const SHARE_CACHE_HIGH = 2_000_000_000;
const SHARE_CACHE_LOW = 1_500_000_000;
const SHARE_ACCOUNT_BYTES = 15_000_000_000;
const SHARE_RESERVE = 3_000_000_000;
const SHARE_QUOTA_MAX_AGE = 180;
const SHARE_RENDERER = 'poster-v5';

function share_locked(string $key, callable $work): mixed {
    $handle = fopen(storage().'/'.$key.'.php', 'c');
    if (!$handle || !flock($handle, LOCK_EX)) throw new RuntimeException('share lock');
    try { return $work(); }
    finally { flock($handle, LOCK_UN); fclose($handle); }
}

function preview_cache_dir(): string {
    return __DIR__.'/share-preview/cache';
}

function cache_state(): array {
    $path = storage().'/cache-budget.php';
    return is_file($path) ? read_store($path) : [
        'bytes'=>0, 'allowance'=>0, 'measured'=>0, 'trim'=>false
    ];
}

function save_cache_state(array $state): void {
    atomic_file(storage().'/cache-budget.php', json_encode($state, JSON_THROW_ON_ERROR));
}

function cache_charge(string $file): int {
    $s = stat($file);
    if (!$s) throw new RuntimeException('cache stat');
    return max($s['size'], $s['blocks'] * 512);
}

function cache_hit(string $file): ?string {
    if (!is_file($file)) return null;
    return share_locked('cache-write', static function () use ($file) {
        $png = @file_get_contents($file);
        if ($png === false) return null;
        touch($file);
        return $png;
    });
}

function cache_png(string $file, string $png): void {
    share_locked('cache-write', static function () use ($file, $png) {
        $state = cache_state();
        $size = (int)(ceil(strlen($png) / 4096) * 4096) + 8192;
        if ($state['bytes'] + $size >= SHARE_CACHE_HIGH) {
            if (!$state['trim']) { $state['trim'] = true; save_cache_state($state); }
            return;
        }
        if ($state['measured'] < time() - SHARE_QUOTA_MAX_AGE || $state['allowance'] < $size) return;
        $dir = dirname($file);
        if (!is_dir($dir) && !mkdir($dir, 0755, true)) return;
        $tmp = tempnam($dir, '.png-');
        if (!$tmp) return;
        try {
            if (file_put_contents($tmp, $png) !== strlen($png)) return;
            $charge = cache_charge($tmp);
            if ($state['allowance'] < $charge || $state['bytes'] + $charge > SHARE_CACHE_HIGH) return;
            $state['bytes'] += $charge;
            $state['allowance'] -= $charge;
            $state['written'] = ($state['written'] ?? 0) + $charge;
            // Reserve before publication. A failed rename is reconciled by cron.
            save_cache_state($state);
            if (!rename($tmp, $file)) throw new RuntimeException('cache publish');
        } finally { if (is_file($tmp)) unlink($tmp); }
    });
}

function result_image(string $id, string $variant, array $row): string {
    $r = json_decode($row['payload'], true, 512, JSON_THROW_ON_ERROR);
    // Historical static posters may use a different layout from the current one.
    $suffix = $variant === 'post' ? '' : '-'.$variant;
    if (isset($row['image'])) {
        $legacy = __DIR__.'/share-preview/'.$id.$suffix.'.png';
        $existing = @file_get_contents($legacy);
        if ($existing !== false) return $existing;
    } elseif (($row['renderer'] ?? '') !== SHARE_RENDERER) {
        throw new RuntimeException('unknown poster version');
    }
    if ($variant === 'story') return story_card($r);
    $file = preview_cache_dir().'/'.$id.$suffix.'.png';
    return share_locked('render-'.substr($id, 0, 2), static function () use ($file, $row, $r, $variant) {
        $existing = cache_hit($file);
        if ($existing !== null) return $existing;
        $png = null;
        if ($variant === 'vk') $png = cache_hit(substr($file, 0, -7).'.png');
        $png ??= isset($row['image']) ? base64_decode($row['image'], true) : card($r);
        if ($variant === 'vk') $png = vk_card($png);
        try { cache_png($file, $png); } catch (Throwable $e) { error_log('Slovo: PNG cache unavailable'); }
        return $png;
    });
}

// The caller measures the whole account including MySQL. An unknown/expired
// measurement disables disk caching, while PNG responses still work.
function maintain_cache(callable $measure, bool $apply, int $high=SHARE_CACHE_HIGH, int $low=SHARE_CACHE_LOW): array {
    // Independent readers can still serve PNGs while the account is being measured.
    $before = cache_state()['written'] ?? 0;
    $used = $measure();
    return share_locked('cache-write', static function () use ($used, $before, $apply, $high, $low) {
        $state = cache_state();
        $files = [];
        $partialBytes = 0;
        $bytes = 0;
        $dir = preview_cache_dir();
        foreach (is_dir($dir) ? new DirectoryIterator($dir) : [] as $entry) {
            $name = $entry->getFilename();
            if (!$entry->isFile() || $entry->isLink()) continue;
            // tempnam files can survive a worker exit. All publishers use this
            // same lock, so no write is in progress during reconciliation.
            if (str_starts_with($name, '.png-')) {
                $partialBytes += cache_charge($entry->getPathname());
                if ($apply && !unlink($entry->getPathname())) throw new RuntimeException('partial PNG cleanup');
                continue;
            }
            if (!preg_match('/^([a-f0-9]{32})(?:-vk)?\.png$/D', $name, $m)) continue;
            $path = $entry->getPathname();
            $size = cache_charge($path);
            $bytes += $size;
            $files[] = [$entry->getMTime(), $path, $size, $m[1]];
        }
        // Historical public images are pinned. Include them in the 2 GB budget.
        foreach (glob(__DIR__.'/share-preview/*.png') ?: [] as $pinned) $bytes += cache_charge($pinned);
        $free = $used === null ? null : SHARE_ACCOUNT_BYTES - $used - max(0, ($state['written'] ?? 0) - $before);
        $target = ($state['trim'] || $bytes >= $high) ? $low : $bytes;
        if ($free !== null && $free < SHARE_RESERVE) $target = min($target, max(0, $bytes - (SHARE_RESERVE - $free)));
        $remaining = $bytes;
        $removed = 0;
        if ($remaining > $target) {
            sort($files);
            foreach ($files as [, $file, $size, $id]) {
                if ($remaining <= $target) break;
                $path = storage().'/'.$id.'.php';
                if (!is_file($path)) continue;
                $row = read_store($path);
                if (($row['renderer'] ?? '') !== SHARE_RENDERER || !isset($row['payload'])) continue;
                if ($apply && !unlink($file)) continue;
                $remaining -= $size;
                $removed++;
            }
        }
        if ($apply) {
            // Leave a further margin for independent site/DB writes between samples.
            save_cache_state(['bytes'=>$remaining, 'allowance'=>$free === null ? 0 : max(0, $free - SHARE_RESERVE - 128_000_000),
                'measured'=>$free === null ? 0 : time(), 'written'=>$state['written'] ?? 0, 'trim'=>false]);
        }
        return ['apply'=>$apply, 'accountBytes'=>$used, 'cacheBytes'=>$bytes+$partialBytes, 'partialBytes'=>$partialBytes, 'afterBytes'=>$remaining, 'imagesToRemove'=>$removed];
    });
}
