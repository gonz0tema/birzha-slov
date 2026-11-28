<?php
declare(strict_types=1);
$source = realpath($argv[1] ?? __DIR__.'/../../hosting/share.php');
$fixture = sys_get_temp_dir().'/slovo-cache-'.bin2hex(random_bytes(8));
mkdir($fixture.'/share-preview', 0700, true);
foreach (['share.php','share-cache.php'] as $name) copy(dirname($source).'/'.$name, $fixture.'/'.$name);
symlink(dirname($source).'/share-assets', $fixture.'/share-assets');
define('SLOVO_SHARE_TEST', true);
require $fixture.'/share.php';
function check($ok, string $name): void { if (!$ok) throw new RuntimeException($name); }
function remove_fixture(string $dir): void {
    foreach (new FilesystemIterator($dir) as $f) {
        if (!$f->isLink() && $f->isDir()) remove_fixture($f->getPathname());
        else unlink($f->getPathname());
    }
    rmdir($dir);
}
try {
    $base = ['done'=>true,'startM'=>312,'m'=>324,'endReason'=>'cashout','hardcore'=>false,'total'=>127527.92];
    $r = validate_result($base);
    $payload = json_encode($r, JSON_UNESCAPED_UNICODE|JSON_PRESERVE_ZERO_FRACTION|JSON_THROW_ON_ERROR);
    $oldId = str_repeat('a',32);
    $digest = hash('sha256',RESULT_CACHE_VERSION.'|'.$payload);
    $oldPng = card(null);
    atomic_file(storage().'/'.$oldId.'.php', json_encode(['payload'=>$payload,'image'=>base64_encode($oldPng)]));
    $index = [$digest=>['id'=>$oldId,'created'=>time()]];
    for ($i=0;$i<10000;$i++) $index['old'.$i]=['id'=>$oldId,'created'=>time()];
    atomic_file(storage().'/index.php', json_encode(['results'=>$index,'limits'=>[]]));
    check(save_result($r)===$oldId,'legacy identity');
    $row = read_store(storage().'/'.$oldId.'.php');
    check(result_image($oldId,'post',$row)===$oldPng,'historical raster');
    // This pair has no recoverable result. Maintenance must leave it alone.
    $pinned = $fixture.'/share-preview/'.str_repeat('f',32).'.png';
    file_put_contents($pinned,$oldPng);
    $r = validate_result($base + ['word'=>['id'=>10,'profit'=>1400,'realized'=>1400,'unrealized'=>0,'value'=>0]]);
    $id = save_result($r);
    check(save_result($r)===$id && $id!==$oldId,'duplicate URL and both global caps removed');
    $row = read_store(storage().'/'.$id.'.php');
    check(!isset($row['image']) && $row['renderer']===SHARE_RENDERER,'compact versioned record');
    $available = fn()=>800_000_000;
    maintain_cache($available,true);
    $main = preview_cache_dir().'/'.$id.'.png';
    $vk = preview_cache_dir().'/'.$id.'-vk.png';
    $post = result_image($id,'post',$row);
    check(is_file($main) && !is_file($vk),'only requested format created');
    $portrait = result_image($id,'story',$row);
    check(getimagesizefromstring($portrait)[1]===1920 && count(glob(preview_cache_dir().'/*.png'))===1,'ephemeral story');
    $wide = result_image($id,'vk',$row);
    touch($main,time()-20);
    touch($vk,time()-15);
    result_image($id,'post',$row);
    $target = cache_charge($pinned)+cache_charge($main);
    $partial = preview_cache_dir().'/.png-interrupted';
    file_put_contents($partial,'incomplete');
    $before = maintain_cache($available,false,1,$target);
    check($before['partialBytes']>0 && is_file($partial),'preview interrupted writes');
    check($before['imagesToRemove']===1 && is_file($vk),'dry run');
    maintain_cache($available,true,1,$target);
    check(is_file($main) && !is_file($vk) && is_file($pinned) && !is_file($partial),'LRU, pinned files and interrupted writes');
    check(result_image($id,'vk',$row)===$wide && is_file($vk),'identical regeneration');
    maintain_cache(fn()=>SHARE_ACCOUNT_BYTES-SHARE_RESERVE+10_000_000,true);
    check(!is_file($main) && result_image($id,'post',$row)===$post && !is_file($main),'reserve and delivery');
    maintain_cache(fn()=>null,true);
    check(result_image($id,'post',$row)===$post && !is_file($main),'unknown account quota');
    $word = validate_result($base+['word'=>['id'=>0,'profit'=>1000,'realized'=>1000,'unrealized'=>0,'value'=>0]]);
    $wordId = save_result($word);
    check($wordId!==$id && save_result($word)===$wordId,'word card has its own stable URL');
    for ($i=0;$i<28;$i++) save_result(validate_result(array_replace($base,['total'=>$i])));
    try { save_result(validate_result(array_replace($base,['total'=>50]))); throw new RuntimeException('hourly protection lost'); }
    catch (OverflowException $expected) {}
    check(save_result($r)===$id,'duplicates still allowed at hourly cap');
    echo "PASS: legacy, 10k/2k caps removed, hourly protection, lazy variants, LRU, dry run, PNG recovery, reserve and stale quota.\n";
} finally {remove_fixture($fixture);}
