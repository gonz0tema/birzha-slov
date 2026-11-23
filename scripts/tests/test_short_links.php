<?php
// Offline tests: no real YOURLS credential or external API calls.
declare(strict_types=1);
$fixture=sys_get_temp_dir().'/slovo-short-'.bin2hex(random_bytes(8));mkdir($fixture,0700);
mkdir($fixture.'/public_html/game',0700,true);
copy(__DIR__.'/../../hosting/share.php',$fixture.'/public_html/game/share.php');
copy(__DIR__.'/../../hosting/share-cache.php',$fixture.'/public_html/game/share-cache.php');
define('SLOVO_SHARE_TEST',true);require $fixture.'/public_html/game/share.php';
function short_check($ok,string $name): void {if(!$ok)throw new RuntimeException($name);}
function short_cleanup(string $path): void {foreach(scandir($path) as $name){if($name==='.'||$name==='..')continue;$file=$path.'/'.$name;if(is_dir($file))short_cleanup($file);else unlink($file);}rmdir($path);}
try{
    $id=str_repeat('a',32);$url=preview_url($id);
    putenv('SLOVO_YOURLS_SIGNATURE');
    short_check(result_short_links($id)===[],'unconfigured server keeps original URLs');
    short_check(yourls_short_link($url,fn()=>throw new RuntimeException('must not call'))===null,'no credential means no request');
    atomic_file(storage().'/server-config.php',json_encode(['yourls_signature'=>'PrivateTestOnly123']));
    short_check(yourls_signature()==='PrivateTestOnly123','guarded private server configuration');
    putenv('SLOVO_YOURLS_SIGNATURE=OfflineTestOnly123');
    short_check(yourls_signature()==='OfflineTestOnly123','environment takes priority over private file');

    $request=function($fields){
        short_check($fields['action']==='shorturl'&&$fields['format']==='json','API contract');
        short_check($fields['signature']==='OfflineTestOnly123','server credential');
        short_check(isset($fields['title']),'avoid title-fetch latency');
        return ['shorturl'=>'https://rschpk.ru/Ab12','url'=>['url'=>$fields['url']],'status'=>'fail','code'=>'error:url'];
    };
    short_check(yourls_short_link($url,$request)==='https://rschpk.ru/Ab12','existing YOURLS URL is reusable');
    short_check(yourls_short_link('https://external.test/',$request)===null,'external destinations rejected');
    foreach(['https://rschpk.ru.evil.test/a','https://rschpk.ru/@a','http://rschpk.ru/a','https://rschpk.ru/a?x=1',"https://rschpk.ru/a\n"] as $bad){
        short_check(!valid_short_link($bad),'unsafe short URL rejected');
        short_check(yourls_short_link($url,fn()=>['shorturl'=>$bad,'url'=>['url'=>$url]])===null,'unsafe response rejected');
    }
    short_check(yourls_short_link($url,fn()=>['shorturl'=>'https://rschpk.ru/good','url'=>['url'=>'https://wrong.test/']])===null,'wrong destination rejected');
    short_check(yourls_short_link($url,fn()=>null)===null,'HTTP failure fallback');
    short_check(yourls_short_link($url,fn()=>throw new RuntimeException('offline'))===null,'exception fallback');
    $duplicate=['code'=>'error:url','shorturl'=>'https://rschpk.ru/existing','url'=>['url'=>$url]];
    short_check(yourls_short_link($url,fn()=>yourls_response(400,json_encode($duplicate)))==='https://rschpk.ru/existing','real HTTP 400 duplicate contract');
    foreach([401,403,429,500] as $status)short_check(yourls_response($status,json_encode($duplicate))===null,'other HTTP failures stay rejected');
    short_check(yourls_response(400,json_encode(['code'=>'error:keyword']))===null,'unrelated 400 rejected');
    short_check(yourls_response(200,'not JSON')===null,'malformed success rejected');
    $calls=[];$shorten=function($dest)use(&$calls){$calls[]=$dest;return str_ends_with($dest,'-vk.html')?'https://rschpk.ru/vk123':'https://rschpk.ru/post123';};
    $links=result_short_links($id,$shorten);short_check(count($calls)===2&&count($links)===2,'separate normal and VK short URLs');
    short_check($calls===[$url,preview_url($id,'html','vk')],'canonical destinations');
    short_check(result_short_links($id,$shorten)===$links&&count($calls)===2,'cached repeat makes no API calls');
    $raw=file_get_contents(storage().'/short-'.$id.'.php');short_check(str_starts_with($raw,STORE_GUARD)&&!str_contains($raw,'OfflineTestOnly123'),'cache guarded, no credential stored');
    $failId=str_repeat('b',32);$failed=0;$unavailable=function()use(&$failed){$failed++;return null;};
    short_check(result_short_links($failId,$unavailable)===[]&&$failed===2,'outage returns original URL fallback');
    result_short_links($failId,$unavailable);short_check($failed===2,'failure backoff avoids repeated API waits');
    atomic_file(storage().'/short-'.$failId.'.php',json_encode(['retryAfter'=>0]));
    short_check(count(result_short_links($failId,$shorten))===2,'retry after recovery');
    $partialId=str_repeat('c',32);$partial=result_short_links($partialId,fn($dest)=>str_ends_with($dest,'-vk.html')?null:'https://rschpk.ru/partial');
    short_check($partial===['shortUrl'=>'https://rschpk.ru/partial'],'partial success preserves normal link');
    $busyId=str_repeat('d',32);$lock=fopen(storage().'/short-'.$busyId.'-lock.php','c');flock($lock,LOCK_EX);
    short_check(result_short_links($busyId,fn()=>throw new RuntimeException('must not call'))===[],'concurrent lookup falls back without waiting');flock($lock,LOCK_UN);fclose($lock);
    short_check(result_short_links('../bad',$shorten)===[],'invalid id rejected');
    echo "PASS: YOURLS contract, existing URLs, strict destination/host checks, separate VK link, protected cache, repeat, failure backoff, recovery, partial success and nonblocking concurrency.\n";
}finally{putenv('SLOVO_YOURLS_SIGNATURE');short_cleanup($fixture);}
