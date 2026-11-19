<?php
// A result cached with the previous poster layout must get fresh page and image URLs.
declare(strict_types=1);
$source=realpath($argv[1]??__DIR__.'/../../hosting/share.php');
if(!$source)throw new RuntimeException('share.php not found');
$fixture=sys_get_temp_dir().'/slovo-share-cache-'.bin2hex(random_bytes(8));
mkdir($fixture.'/share-assets',0700,true);
copy($source,$fixture.'/share.php');
foreach(['words.json','yandex-sans.ttf','golos-black.ttf','wordmark.png'] as $name)copy(dirname($source).'/share-assets/'.$name,$fixture.'/share-assets/'.$name);
define('SLOVO_SHARE_TEST',true);
require $fixture.'/share.php';
function check($ok,$name){if(!$ok)throw new RuntimeException($name);}
function remove_fixture(string $path): void {
    foreach(scandir($path) as $name){if($name==='.'||$name==='..')continue;$file=$path.'/'.$name;if(is_dir($file))remove_fixture($file);else unlink($file);}
    rmdir($path);
}
try {
    $r=validate_result(['done'=>true,'startM'=>312,'m'=>324,'endReason'=>'cashout','hardcore'=>false,'total'=>127527.92,'series'=>[100000,110000,127527.92]]);
    $payload=json_encode($r,JSON_UNESCAPED_UNICODE|JSON_PRESERVE_ZERO_FRACTION|JSON_THROW_ON_ERROR);
    $oldId=str_repeat('a',32);$oldDigest=hash('sha256','poster-v4|preview-v3|'.$payload);$png=card($r);$store=storage();
    $oldPng=card(null); // A distinct raster stands in for the cached, previously published design.
    atomic_file($store.'/'.$oldId.'.php',json_encode(['payload'=>$payload,'image'=>base64_encode($oldPng)],JSON_THROW_ON_ERROR));
    atomic_file($store.'/index.php',json_encode(['results'=>[$oldDigest=>['id'=>$oldId,'created'=>time()]],'limits'=>[]],JSON_THROW_ON_ERROR));
    publish_preview($r,$oldId,$oldPng);
    $oldPaths=[$store.'/'.$oldId.'.php',$fixture.'/share-preview/'.$oldId.'.html',$fixture.'/share-preview/'.$oldId.'.png'];
    foreach(['-vk.html','-vk.png','-story.png'] as $suffix)$oldPaths[]=$fixture.'/share-preview/'.$oldId.$suffix;
    $oldHashes=array_map(fn($p)=>hash_file('sha256',$p),$oldPaths);

    $id=save_result($r);check($id!==$oldId&&preg_match('/^[a-f0-9]{32}$/D',$id),'fresh result identity');
    check(preview_url($id)!==preview_url($oldId),'fresh page URL');
    check(preview_url($id,'png')!==preview_url($oldId,'png'),'fresh image URL');
    $html=file_get_contents($fixture.'/share-preview/'.$id.'.html');$image=preview_url($id,'png');
    foreach(['<link rel="canonical" href="'.preview_url($id).'"','property="og:url" content="'.preview_url($id).'"','property="og:image" content="'.$image.'"','property="og:image:secure_url" content="'.$image.'"','name="twitter:image" content="'.$image.'"','<img src="'.$image.'"'] as $tag)check(str_contains($html,$tag),'new address in '.$tag);
    check(!str_contains($html,$oldId),'no old address in new page');
    check($png!==$oldPng&&file_get_contents($fixture.'/share-preview/'.$id.'.png')===$png,'new URL serves the current design');
    check(save_result($r)===$id,'stable repeat URL');
    $index=read_store($store.'/index.php');
    check(count($index['results'])===2&&$index['results'][$oldDigest]['id']===$oldId,'old and new index entries coexist');
    check(array_sum(array_column($index['limits'],'hits'))===1,'duplicate does not consume creation limit');
    foreach($oldPaths as $i=>$path)check(hash_file('sha256',$path)===$oldHashes[$i],'old file unchanged');
    check(read_store($store.'/'.$oldId.'.php')['payload']===$payload,'legacy result remains readable');
    echo "PASS: fresh HTML and PNG URLs, matching metadata, stable repeat, unchanged old files and preserved limits.\n";
} finally {remove_fixture($fixture);}
