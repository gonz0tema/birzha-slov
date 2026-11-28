<?php
// Personal results: no accounts, client-claimed scores, immutable public links.
declare(strict_types=1);
const GAME_URL = 'https://birzha-slov.ru/';
const SHARE_URL = GAME_URL . 'share.php';
// A new identity creates fresh HTML and PNG URLs, without touching previous cards.
const RESULT_CACHE_VERSION = 'poster-v5|preview-v3';
function invalid(): never { throw new InvalidArgumentException('Некорректный результат'); }
function num($v, float $min = 0, float $max = 1e18): float {
    if ((!is_int($v) && !is_float($v)) || !is_finite((float)$v) || $v < $min || $v > $max) invalid();
    return (float)$v;
}
function validate_result(array $p): array {
    if (($p['done'] ?? null) !== true || !is_int($p['startM'] ?? null) || !is_int($p['m'] ?? null)) invalid();
    $start=$p['startM']; $end=$p['m']; $reason=$p['endReason'] ?? ''; $hard=$p['hardcore'] ?? false;
    if ($start<0 || $start>336 || $start%12 || $end<$start || !is_bool($hard)) invalid();
    if (!(($reason==='calendar' && $end===348) || ($reason==='cashout' && $end<348))) invalid();
    if ($hard && ($start!==0 || $end!==348 || $reason!=='calendar')) invalid();
    $r=['v'=>3,'done'=>true,'startM'=>$start,'m'=>$end,'endReason'=>$reason,'hardcore'=>$hard,'total'=>num($p['total']??null),'word'=>null,'series'=>[]];
    $series=$p['series']??[];if(!is_array($series)||!array_is_list($series)||count($series)>70)invalid();
    foreach($series as $n)$r['series'][]=num($n);
    if (($p['word']??null)!==null) {
        $w=$p['word'];if(!is_array($w)||!is_int($w['id']??null))invalid();
        $words=json_decode(file_get_contents(__DIR__.'/share-assets/words.json'),true,512,JSON_THROW_ON_ERROR);
        $names=array_column($words,'name','id');if(!isset($names[$w['id']]))invalid();
        $r['word']=['id'=>$w['id'],'name'=>$names[$w['id']],'profit'=>num($w['profit']??null,-1e18),'realized'=>num($w['realized']??null,-1e18),'unrealized'=>num($w['unrealized']??null,-1e18),'value'=>num($w['value']??null)];
        if(abs($r['word']['profit']-$r['word']['realized']-$r['word']['unrealized'])>max(0.01,abs($r['word']['profit'])*1e-10))invalid();
        if($reason==='cashout' && ($r['word']['value']!=0 || $r['word']['unrealized']!=0))invalid();
    }
    return $r;
}
function amount(float $n): string { return number_format($n,abs($n)<1000000?2:0,',',' '); }
function signed(float $n): string { return ($n>=0?'+':'-').amount(abs($n)); }
function poster_amount(float $n): string {
    $n=abs($n);
    foreach([1e15=>'квадрлн',1e12=>'трлн',1e9=>'млрд'] as $scale=>$unit){
        if($n>=$scale)return rtrim(rtrim(number_format($n/$scale,2,',',' '),'0'),',').' '.$unit.' ₽';
    }
    return number_format($n,$n>0&&$n<1?2:0,',',' ').' ₽';
}
function poster_period(array $r): array {
    $start=1998+intdiv($r['startM'],12);$end=1998+intdiv($r['m'],12);
    if (($r['v'] ?? 1) >= 3) {
        return ['Мой путь: от '.$start,($r['endReason']==='cashout'?'до выхода в кэш':'до финала').' в '.$end.'.'];
    }
    return ['Начал в '.$start.'.',($r['endReason']==='cashout'?'Вышел в кэш':'Дошёл до финала').' в '.$end.'.'];
}
function poster_copy(array $r): array {
    $profit=$r['word']?$r['word']['profit']:$r['total']-100000;
    if (($r['v'] ?? 1) >= 2 && $profit == 0) return ['Я НИЧЕГО НЕ ЗАРАБОТАЛ','',implode(' ',poster_period($r))];
    if (($r['v'] ?? 1) >= 3) {
        $verb=$profit<0?'МОЙ УБЫТОК':($r['word']?'МОЙ ВЗЛЁТ':'МОЙ ЗАРАБОТОК');
        return [$verb,poster_amount($profit),implode(' ',poster_period($r))];
    }
    $verb=$profit<0?'Я ПОТЕРЯЛ':($r['word']?'Я ПОДНЯЛ':'Я ЗАРАБОТАЛ');
    return [$verb,poster_amount($profit),implode(' ',poster_period($r))];
}
function poster_note(array $r,string $value): string {
    $parts=[];
    if ($r['hardcore']) $parts[]='HARDCORE';
    if ($value!=='' && $r['endReason']==='calendar') $parts[]='С учётом стоимости оставшихся слов';
    return implode(' · ',$parts);
}
function result_text(array $r): array {
    $period=(1998+intdiv($r['startM'],12)).'–'.(1998+intdiv($r['m'],12));
    [$verb,$value]=poster_copy($r);
    $title=(mb_substr($verb,0,1,'UTF-8').mb_strtolower(mb_substr($verb,1,null,'UTF-8'),'UTF-8')).($r['word']?' на слове «'.$r['word']['name'].'»':' на словах');
    $status=$r['endReason']==='cashout'?'Выход в кэш · партия завершена':'Финал · стоимость слов включена в итог';
    $desc=$title.($value!==''?' '.$value:'').'. '.$period.'. '.$status.'. Игровые рубли.'.($r['hardcore']?' HARDCORE.':'');
    return [$title,$value,$period,$status,$desc];
}
function card(?array $r): string {
    if($r!==null)return poster_card($r);
    $im=imagecreatetruecolor(1200,630);$dark=$r && $r['hardcore'];
    $color=fn($hex)=>imagecolorallocate($im,hexdec(substr($hex,0,2)),hexdec(substr($hex,2,2)),hexdec(substr($hex,4,2)));
    $bg=$color($dark?'101a14':'ffffff');$ink=$color($dark?'e2eddf':'1a1a1a');$muted=$color($dark?'a3b98c':'737373');$accent=$color($dark?'c8ff80':'ffdb4d');$green=$color($dark?'c8ff80':'15804a');$line=$color($dark?'304c3a':'e6e6e6');
    imagefill($im,0,0,$bg);$font=__DIR__.'/share-assets/yandex-sans.ttf';
    $text=function($s,$x,$y,$size,$c,$max=1080)use($im,$font){do{$box=imagettfbbox($size,0,$font,$s);$width=$box[2]-$box[0];if($width<=$max||$size<=12)break;$size--;}while(true);imagettftext($im,$size,0,$x,$y,$c,$font,$s);};
    $text('Поиск Яндекса',60,72,28,$ink);$text('Биржа слов',60,110,21,$muted);imagefilledrectangle($im,60,137,1140,142,$accent);
    if(!$r){$text('Всё, чем живёт мир,',60,250,48,$ink);$text('становится поиском.',60,320,48,$ink);$text('Покупайте слова. Замечайте тренды.',60,400,27,$muted);$text('1998 — 2027',60,490,30,$green);}
    $text('Игровой результат · birzha-slov.ru',60,598,18,$muted);
    ob_start();imagepng($im,null,6);$png=ob_get_clean();imagedestroy($im);return $png;
}
// Text is fitted to real font bounds, including long names and very large results.
function poster_text($im,string $s,int $x,int $y,int $width,int $height,int $size,int $color,bool $alignRight=false): void {
    $font=__DIR__.'/share-assets/golos-black.ttf';
    do{$b=imagettfbbox($size,0,$font,$s);$w=$b[2]-$b[0];$h=$b[1]-$b[7];if($w<=$width&&$h<=$height)break;$size--;}while($size>1);
    $left=$alignRight?$x+$width-$w:$x;
    imagettftext($im,$size,0,$left-$b[0],$y+(int)(($height-$h)/2)-$b[7],$color,$font,$s);
}
function poster_logo($im,int $x,int $y,int $width): void {
    $logo=imagecreatefrompng(__DIR__.'/share-assets/wordmark.png');
    $height=(int)round($width*imagesy($logo)/imagesx($logo));
    imagecopyresampled($im,$logo,$x,$y,0,0,$width,$height,imagesx($logo),imagesy($logo));
    imagedestroy($logo);
}
function poster_card(array $r): string {
    $im=imagecreatetruecolor(1200,630);
    $ink=imagecolorallocate($im,25,25,25);$yellow=imagecolorallocate($im,255,219,77);$white=imagecolorallocate($im,250,250,246);
    $word=$r['word'];imagefill($im,0,0,$word?$white:$yellow);
    [$verb,$value,$period]=poster_copy($r);
    if($word || $value===''){
        poster_text($im,$value===''?'Я НИЧЕГО':$verb,30,22,1140,62,62,$ink);
        poster_text($im,$value===''?'НЕ ЗАРАБОТАЛ':$value,25,98,1150,175,174,$ink);
        poster_text($im,$word?'НА СЛОВЕ':'НА СЛОВАХ',32,284,1100,52,50,$ink);
    }else{
        poster_text($im,$verb,30,22,1140,72,72,$ink);
        poster_text($im,'НА СЛОВАХ',30,103,1140,72,72,$ink);
        poster_text($im,$value,22,198,1156,225,200,$ink);
    }
    if($word){
        $label='«'.mb_strtoupper($word['name'],'UTF-8').'»';
        $band=imagecreatetruecolor(1130,180);imagefill($band,0,0,imagecolorallocate($band,255,219,77));
        $black=imagecolorallocate($band,25,25,25);
        // A two-line label keeps long multiword names prominent.
        $parts=explode(' ',$label);$lines=[$label];
        if(mb_strlen($label,'UTF-8')>22&&count($parts)>1){
            $best=PHP_INT_MAX;
            for($i=1;$i<count($parts);$i++){$a=implode(' ',array_slice($parts,0,$i));$b=implode(' ',array_slice($parts,$i));$delta=abs(mb_strlen($a)-mb_strlen($b));if($delta<$best){$best=$delta;$lines=[$a,$b];}}
        }
        $height=count($lines)===1?152:72;
        foreach($lines as $i=>$line)poster_text($band,$line,22,14+$i*78,1086,$height,134,$black);
        $rotated=imagerotate($band,2,imagecolorallocatealpha($band,0,0,0,127));
        imagecopy($im,$rotated,(int)((1200-imagesx($rotated))/2),336,0,0,imagesx($rotated),imagesy($rotated));
        imagedestroy($band);imagedestroy($rotated);
    }else{
        $band=imagecreatetruecolor(1130,76);imagefill($band,0,0,imagecolorallocate($band,25,25,25));
        poster_text($band,$period,22,8,1086,60,42,imagecolorallocate($band,250,250,246));
        $rotated=imagerotate($band,2,imagecolorallocatealpha($band,0,0,0,127));
        imagecopy($im,$rotated,(int)((1200-imagesx($rotated))/2),436,0,0,imagesx($rotated),imagesy($rotated));
        imagedestroy($band);imagedestroy($rotated);
    }
    $note=poster_note($r,$value);
    poster_logo($im,32,550,490);
    if($note)poster_text($im,$note,538,554,630,20,14,$ink,true);
    poster_text($im,'Поиск Яндекса',650,579,518,36,24,$ink,true);
    ob_start();imagepng($im,null,6);$png=ob_get_clean();imagedestroy($im);return $png;
}
function vk_card(string $png): string {
    // VK's wide link preview must contain the full poster, including its footer.
    $source=imagecreatefromstring($png);$im=imagecreatetruecolor(1200,536);
    imagefill($im,0,0,imagecolorat($source,0,0));
    $scale=min(1168/imagesx($source),504/imagesy($source));$w=(int)round(imagesx($source)*$scale);$h=(int)round(imagesy($source)*$scale);
    imagecopyresampled($im,$source,(int)((1200-$w)/2),(int)((536-$h)/2),0,0,$w,$h,imagesx($source),imagesy($source));
    ob_start();imagepng($im,null,6);$png=ob_get_clean();imagedestroy($source);imagedestroy($im);return $png;
}
function story_period_band($im,string $text,int $x,int $y,int $angle): void {
    $size=44;$padding=30;$height=96;
    $box=imagettfbbox($size,0,__DIR__.'/share-assets/golos-black.ttf',$text);
    $width=min(1080-$x-48,$box[2]-$box[0]+2*$padding);
    $band=imagecreatetruecolor($width,$height);
    imagefill($band,0,0,imagecolorallocate($band,25,25,25));
    poster_text($band,$text,$padding,0,$width-2*$padding,$height,$size,imagecolorallocate($band,250,250,246));
    $rotated=imagerotate($band,$angle,imagecolorallocatealpha($band,0,0,0,127));
    imagecopy($im,$rotated,$x,$y,0,0,imagesx($rotated),imagesy($rotated));
    imagedestroy($rotated);imagedestroy($band);
}
function story_card(array $r): string {
    $im=imagecreatetruecolor(1080,1920);$ink=imagecolorallocate($im,25,25,25);$yellow=imagecolorallocate($im,255,219,77);$white=imagecolorallocate($im,250,250,246);
    imagefill($im,0,0,$r['word']?$white:$yellow);[$verb,$value]=poster_copy($r);
    // Keep essential content away from the story editor's top and bottom controls.
    poster_logo($im,60,183,895);
    poster_text($im,'Поиск Яндекса',64,328,952,43,28,$ink);
    poster_text($im,$value===''?'Я НИЧЕГО':$verb,64,448,952,90,90,$ink);
    if($r['word'] || $value===''){
        poster_text($im,$value===''?'НЕ ЗАРАБОТАЛ':$value,48,580,984,210,170,$ink);
        poster_text($im,$r['word']?'НА СЛОВЕ':'НА СЛОВАХ',64,830,952,70,66,$ink);
    }else{
        poster_text($im,'НА СЛОВАХ',64,550,952,90,90,$ink);poster_text($im,$value,48,760,984,260,180,$ink);
    }
    if($r['word']){
        $label='«'.mb_strtoupper($r['word']['name'],'UTF-8').'»';$parts=explode(' ',$label);$lines=[$label];
        if(mb_strlen($label,'UTF-8')>22&&count($parts)>1){$best=PHP_INT_MAX;for($i=1;$i<count($parts);$i++){$a=implode(' ',array_slice($parts,0,$i));$b=implode(' ',array_slice($parts,$i));$delta=abs(mb_strlen($a)-mb_strlen($b));if($delta<$best){$best=$delta;$lines=[$a,$b];}}}
        $band=imagecreatetruecolor(1010,230);imagefill($band,0,0,imagecolorallocate($band,255,219,77));$black=imagecolorallocate($band,25,25,25);
        foreach($lines as $i=>$line)poster_text($band,$line,28,16+$i*100,954,count($lines)===1?198:94,160,$black);
        $rotated=imagerotate($band,2,imagecolorallocatealpha($band,0,0,0,127));imagecopy($im,$rotated,(int)((1080-imagesx($rotated))/2),930,0,0,imagesx($rotated),imagesy($rotated));imagedestroy($band);imagedestroy($rotated);
    }
    [$start,$finish]=poster_period($r);
    $bandY=$r['word']?1236:1130;
    story_period_band($im,$start,48,$bandY,2);
    story_period_band($im,$finish,124,$bandY+120,-2);
    $note=poster_note($r,$value);
    if($note)poster_text($im,$note,64,$bandY+262,952,40,23,$ink);
    poster_text($im,'Сыграешь?',64,1584,952,80,64,$ink);
    ob_start();imagepng($im,null,6);$png=ob_get_clean();imagedestroy($im);return $png;
}
function preview_url(string $id,string $extension='html',string $variant='post'): string {return GAME_URL.'share-preview/'.$id.($variant==='post'?'':'-'.$variant).'.'.$extension;}
function result_page(array $r,string $id,string $variant='post'): string {
 [$title,$value,$period,$status,$desc]=result_text($r);$url=preview_url($id,'html',$variant);$image=preview_url($id,'png',$variant);$height=$variant==='vk'?536:630;$e=fn($s)=>htmlspecialchars((string)$s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
 ob_start();
?>
<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?= $e($title) ?> — Биржа слов</title><meta name="description" content="<?= $e($desc) ?>"><link rel="canonical" href="<?= $e($url) ?>"><meta name="robots" content="noindex,follow"><meta property="og:type" content="website"><meta property="og:locale" content="ru_RU"><meta property="og:site_name" content="Биржа слов — Поиск Яндекса"><meta property="og:title" content="<?= $e($title.($value!==''?' · '.$value:'')) ?>"><meta property="og:description" content="<?= $e($desc) ?>"><meta property="og:url" content="<?= $e($url) ?>"><meta property="og:image" content="<?= $e($image) ?>"><meta property="og:image:secure_url" content="<?= $e($image) ?>"><link rel="image_src" href="<?= $e($image) ?>"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="<?= $height ?>"><meta property="og:image:alt" content="<?= $e($desc) ?>"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="<?= $e($title) ?>"><meta name="twitter:description" content="<?= $e($desc) ?>"><meta name="twitter:image" content="<?= $e($image) ?>"><style>body{margin:0;background:#f5f5f5;color:#1a1a1a;font:18px/1.5 system-ui,sans-serif}main{max-width:1000px;margin:40px auto;padding:24px}img{display:block;width:100%;height:auto;border-radius:20px}a{display:inline-block;background:#ffdb4d;color:#1a1a1a;padding:14px 24px;border-radius:12px;text-decoration:none}p{color:#737373;font-size:14px}</style></head><body><main><h1><?= $e($title) ?></h1><img src="<?= $e($image) ?>" alt="<?= $e($desc) ?>"><p><?= $e($period.' · '.$status) ?>. Результат игрока в художественной симуляции.</p><a href="<?= GAME_URL ?>">Сыграть в «Биржу слов» →</a></main></body></html>
<?php
 return ob_get_clean();
}
const STORE_GUARD = "<?php http_response_code(404); exit; ?>\n";
function read_store(string $path): array {
 $raw=file_get_contents($path);if(!str_starts_with($raw,STORE_GUARD))throw new RuntimeException('guard');return json_decode(substr($raw,strlen(STORE_GUARD)),true,512,JSON_THROW_ON_ERROR);
}
function storage(): string {
    $dir=__DIR__.'/share-store';if(!is_dir($dir)&&!mkdir($dir,0700,true))throw new RuntimeException('storage');return $dir;
}
function atomic_file(string $path,string $data): void {
    $data=STORE_GUARD.$data;$tmp=$path.'.'.bin2hex(random_bytes(6)).'.tmp.php';
    if(file_put_contents($tmp,$data)!==strlen($data))throw new RuntimeException('write');
    chmod($tmp,0600);if(!rename($tmp,$path)){unlink($tmp);throw new RuntimeException('rename');}
}
require_once __DIR__.'/share-cache.php';

function save_result(array $r): string {
    $payload = json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR);
    $digest = hash('sha256', RESULT_CACHE_VERSION.'|'.$payload);
    $dir = storage();
    return share_locked('write-lock', static function () use ($dir, $digest, $payload) {
        // This index is now read-only. New IDs need no growing global index.
        $legacy = is_file($dir.'/index.php') ? read_store($dir.'/index.php') : [];
        if (isset($legacy['results'][$digest])) return $legacy['results'][$digest]['id'];
        $keyPath = $dir.'/result-key.php';
        if (!is_file($keyPath)) atomic_file($keyPath, json_encode(['key'=>bin2hex(random_bytes(32))], JSON_THROW_ON_ERROR));
        $id = substr(hash_hmac('sha256', $digest, read_store($keyPath)['key']), 0, 32);
        $path = $dir.'/'.$id.'.php';
        if (is_file($path)) return $id;

        $hour = intdiv(time(), 3600);
        $client = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? 'unknown').'|'.$hour);
        $limitPath = $dir.'/hourly-'.substr($client, 0, 2).'.php';
        $limits = is_file($limitPath) ? read_store($limitPath) : array_intersect_key($legacy['limits'] ?? [], [$client=>true]);
        $limits = array_filter($limits, static fn($row) => $row['hour'] === $hour);
        $hits = $limits[$client]['hits'] ?? ($legacy['limits'][$client]['hits'] ?? 0);
        if ($hits >= 30) throw new OverflowException('hourly limit');
        $limits[$client] = ['hour'=>$hour, 'hits'=>$hits+1];
        atomic_file($limitPath, json_encode($limits, JSON_THROW_ON_ERROR));
        atomic_file($path, json_encode(['payload'=>$payload, 'renderer'=>SHARE_RENDERER], JSON_THROW_ON_ERROR));
        return $id;
    });
}
// Optional YOURLS integration. Credentials stay on the server.
const SHORT_LINK_HOST = 'https://rschpk.ru';
function valid_short_link($url): bool {
    return is_string($url)&&preg_match('~^https://rschpk\.ru/[A-Za-z0-9_-]{1,80}$~D',$url)===1;
}
function yourls_response(int $status,string $body): ?array {
    $data=json_decode($body,true);
    if(!is_array($data))return null;
    // YOURLS returns an existing, reusable URL with HTTP 400.
    return $status===200||($status===400&&($data['code']??null)==='error:url')?$data:null;
}
function yourls_request(array $fields): ?array {
    if(!function_exists('curl_init'))return null;
    $ch=curl_init(SHORT_LINK_HOST.'/yourls-api.php');$body='';
    curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>http_build_query($fields,'','&',PHP_QUERY_RFC3986),CURLOPT_HTTPHEADER=>['Content-Type: application/x-www-form-urlencoded'],CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT_MS=>500,CURLOPT_TIMEOUT_MS=>1500,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_WRITEFUNCTION=>function($ch,$chunk)use(&$body){if(strlen($body)+strlen($chunk)>16384)return 0;$body.=$chunk;return strlen($chunk);}]);
    $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
    return $ok===false?null:yourls_response($status,$body);
}
function yourls_signature(): ?string {
    $signature=getenv('SLOVO_YOURLS_SIGNATURE');
    if(!$signature){
        // Protected server-only JSON: HTTP access exits before the data; never in Git.
        $path=__DIR__.'/share-store/server-config.php';
        try{if(is_file($path)&&is_readable($path))$signature=read_store($path)['yourls_signature']??null;}catch(Throwable $e){return null;}
    }
    return is_string($signature)&&preg_match('/^[A-Za-z0-9]{8,128}$/D',$signature)?$signature:null;
}
function yourls_short_link(string $url,?callable $request=null): ?string {
    // Never shorten a user-supplied external destination through our credential.
    if(!preg_match('~^https://birzha-slov\.ru/share-preview/[a-f0-9]{32}(?:-vk)?\.html$~D',$url))return null;
    $signature=yourls_signature();if(!$signature)return null;
    try{
        $data=($request??'yourls_request')(['signature'=>$signature,'action'=>'shorturl','format'=>'json','url'=>$url,'title'=>'Биржа слов — результат игры']);
        // YOURLS can return an existing link with a duplicate-URL status.
        if(!is_array($data)||($data['url']['url']??null)!==$url||!valid_short_link($data['shorturl']??null))return null;
        return $data['shorturl'];
    }catch(Throwable $e){return null;}
}
function result_short_links(string $id,?callable $shorten=null): array {
    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||(!$shorten&&!yourls_signature()))return [];
    $links=[];$lock=null;
    try{
        $dir=storage();$path=$dir.'/short-'.$id.'.php';
        $read=function()use($path){return is_file($path)?read_store($path):[];};
        $pick=function($row){return array_filter(array_intersect_key($row,array_flip(['shortUrl','shortVkUrl'])),'valid_short_link');};
        $row=$read();if(($row['gameUrl']??null)!==GAME_URL)$row=[];$links=$pick($row);
        if(count($links)===2||($row['retryAfter']??0)>time())return $links;
        // Independent, nonblocking lock: no network call holds the result-store lock.
        $lock=fopen($dir.'/short-'.$id.'-lock.php','c');if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))return $links;
        $row=$read();if(($row['gameUrl']??null)!==GAME_URL)$row=[];$links=$pick($row);
        if(count($links)===2||($row['retryAfter']??0)>time())return $links;
        foreach(['shortUrl'=>preview_url($id),'shortVkUrl'=>preview_url($id,'html','vk')] as $key=>$url){
            if(isset($links[$key]))continue;
            $short=($shorten??'yourls_short_link')($url);if(valid_short_link($short))$links[$key]=$short;
        }
        atomic_file($path,json_encode($links+['gameUrl'=>GAME_URL,'retryAfter'=>time()+60],JSON_THROW_ON_ERROR));
    }catch(Throwable $e){/* A shortener outage must not prevent ordinary sharing. */}
    finally{if(is_resource($lock)){flock($lock,LOCK_UN);fclose($lock);}}
    return $links;
}
function json_response(array $data,int $code=200): never {http_response_code($code);header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);exit;}
if(defined('SLOVO_SHARE_TEST'))return;
header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');
$origin=$_SERVER['HTTP_ORIGIN']??'';
if($origin==='null'||$origin.'/'===GAME_URL||preg_match('~^http://(localhost|127\.0\.0\.1)(:[0-9]+)?$~D',$origin)){header('Access-Control-Allow-Origin: '.$origin);header('Vary: Origin');header('Access-Control-Allow-Methods: POST, OPTIONS');header('Access-Control-Allow-Headers: Content-Type');}
$method=$_SERVER['REQUEST_METHOD']??'GET';if($method==='OPTIONS'){http_response_code(204);exit;}
try {
 if($method==='POST') {
    if($origin && !($origin==='null'||$origin.'/'===GAME_URL||preg_match('~^http://(localhost|127\.0\.0\.1)(:[0-9]+)?$~D',$origin)))json_response(['error'=>'Этот адрес не поддерживается'],403);
    if(stripos($_SERVER['CONTENT_TYPE']??'','application/json')!==0)json_response(['error'=>'Ожидается JSON'],415);
    $raw=file_get_contents('php://input',false,null,0,20001);if(strlen($raw)>20000)json_response(['error'=>'Слишком большой результат'],413);
    $p=json_decode($raw,true,32,JSON_THROW_ON_ERROR);if(!is_array($p))invalid();$r=validate_result($p);$id=save_result($r);json_response((isset($_GET['static'])?['url'=>preview_url($id),'image'=>preview_url($id,'png')]:['url'=>SHARE_URL.'?id='.$id,'image'=>SHARE_URL.'?id='.$id.'&image=1'])+['vkUrl'=>preview_url($id,'html','vk'),'storyImage'=>preview_url($id,'png','story')]+result_short_links($id));
 }
 if(!in_array($method,['GET','HEAD'],true)){header('Allow: GET, HEAD, POST, OPTIONS');json_response(['error'=>'Метод не поддерживается'],405);}
 if(isset($_GET['cover'])){$png=card(null);header('Content-Type: image/png');header('Content-Length: '.strlen($png));header('Cache-Control: public, max-age=86400');if($method!=='HEAD')echo $png;exit;}
 $id=$_GET['id']??'';if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id)){http_response_code(404);exit('Результат не найден');}
 $dir=storage();$path=$dir.'/'.$id.'.php';if(!is_file($path)){http_response_code(404);exit('Результат не найден');}$row=read_store($path);
 header('Cache-Control: public, max-age=86400');
 if(isset($_GET['image'])){
    $variant = match ($_GET['image']) { 'story'=>'story', 'vk'=>'vk', default=>'post' };
    $png = result_image($id, $variant, $row);
    header('Content-Type: image/png'); header('Content-Length: '.strlen($png));
    if ($method !== 'HEAD') echo $png;
    exit;
 }
 $r=json_decode($row['payload'],true,512,JSON_THROW_ON_ERROR);
 $html=result_page($r,$id,($_GET['view']??'')==='vk'?'vk':'post');
 header('Content-Type: text/html; charset=utf-8');header('Content-Length: '.strlen($html));
 header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
 if($method!=='HEAD')echo $html;
} catch(OverflowException $e){header('Retry-After: 3600');json_response(['error'=>'Слишком много карточек. Попробуйте позже.'],429);} catch(InvalidArgumentException|JsonException $e){json_response(['error'=>'Не удалось прочитать результат партии'],400);}catch(Throwable $e){json_response(['error'=>'Не удалось создать карточку. Попробуйте ещё раз.'],503);}
