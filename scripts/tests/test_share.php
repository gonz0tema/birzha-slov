<?php
declare(strict_types=1);
define('SLOVO_SHARE_TEST',true);
require $argv[1];
function check($ok,$name){if(!$ok)throw new RuntimeException($name);}
$p=['done'=>true,'startM'=>312,'m'=>324,'endReason'=>'cashout','hardcore'=>false,'total'=>127527.92];
$r=validate_result($p);check($r['total']===127527.92,'total');check(str_contains(result_text($r)[2],'2024–2025'),'period');
check(poster_copy($r)[1]==='27 528 ₽','profit excludes initial capital');
check(poster_copy(validate_result(array_replace($p,['total'=>50000])))[0]==='МОЙ УБЫТОК','loss verb');
$even=validate_result(array_replace($p,['total'=>100000]));
check(result_text($even)[0]==='Я ничего не заработал на словах' && poster_copy($even)[1]==='', 'new overall zero');
$calendarEven=array_replace($even,['endReason'=>'calendar','m'=>348]);
check(poster_note($calendarEven,poster_copy($calendarEven)[1])==='', 'zero poster has no settlement note');
check(poster_note(array_replace($calendarEven,['hardcore'=>true]),'')==='HARDCORE', 'neutral hardcore poster keeps mode label');
check(poster_note($calendarEven,'1 ₽')==='С учётом стоимости оставшихся слов', 'nonzero calendar result retains settlement note');
check(poster_copy(array_replace($even,['v'=>1]))[1]==='0 ₽','existing zero-result links keep their amount');
$evenWord=validate_result($p+['word'=>['id'=>0,'profit'=>0,'realized'=>0,'unrealized'=>0,'value'=>0]]);
check(result_text($evenWord)[0]==='Я ничего не заработал на слове «'.$evenWord['word']['name'].'»','word zero with profitable portfolio');
check(poster_copy(array_replace($evenWord,['v'=>1]))[0]==='Я ПОДНЯЛ','existing word link keeps its original caption');
check(poster_amount(1e18)==='1 000 квадрлн ₽','large amount');
check(poster_amount(0.25)==='0,25 ₽','fractional ruble');
check(!array_key_exists('series',$r) && validate_result($p+['series'=>[100000,127527.92]])===$r,'history is excluded from stored results and link identity');
foreach([['done'=>false],['startM'=>313],['m'=>311],['m'=>348],['m'=>349],['hardcore'=>true],['total'=>-1],['total'=>INF]] as $bad){$caught=false;try{validate_result(array_replace($p,$bad));}catch(InvalidArgumentException $e){$caught=true;}check($caught,'reject '.json_encode($bad));}
foreach ([312,313,324,325,347] as $end) {
    $cashout=validate_result(array_replace($p,['m'=>$end]));
    check(result_text($cashout)[2]==='2024–'.(1998+intdiv($end,12)),'cash-out month and displayed year');
}
$word=['id'=>0,'name'=>'<script>alert(1)</script>','profit'=>1000,'realized'=>1000,'unrealized'=>0,'value'=>0];$r=validate_result($p+['word'=>$word]);check(!str_contains($r['word']['name'],'<'),'server name');
check(poster_copy($r)[0]==='МОЙ ВЗЛЁТ'&&poster_copy($r)[1]==='1 000 ₽','word profit');
foreach([48,53,54] as $id){$caught=false;try{validate_result($p+['word'=>array_replace($word,['id'=>$id])]);}catch(InvalidArgumentException $e){$caught=true;}check($caught,'retired word rejected');}
foreach([49=>'Лига легенд',55=>'Чатрулетка',179=>'Бангаранга'] as $id=>$name){$current=validate_result($p+['word'=>array_replace($word,['id'=>$id])]);check($current['word']['name']===$name,'stable word IDs after retirement');}
check(str_contains(poster_copy(validate_result(array_replace($p,['startM'=>0,'m'=>348,'endReason'=>'calendar'])))[2],'до финала в 2027'),'calendar is not cashout');
foreach([$p,array_replace($p,['m'=>313]),$p+['word'=>$word],array_replace($p,['startM'=>0,'m'=>348,'endReason'=>'calendar','hardcore'=>true]),array_replace($p,['total'=>0]),array_replace($p,['total'=>1e18]),null] as $case){$png=card($case===null?null:validate_result($case));$size=getimagesizefromstring($png);check($size[0]===1200&&$size[1]===630&&$size['mime']==='image/png','png');}
file_put_contents($argv[2],card(validate_result($p)));
$id=str_repeat('a',32);$r=validate_result($p);$html=result_page($r,$id);$image=preview_url($id,'png');
check(str_contains($html,'property="og:image" content="'.$image.'"'),'static OG image');
check(str_contains($html,'name="twitter:image" content="'.$image.'"'),'static Twitter image');
check(str_contains($html,'rel="image_src" href="'.$image.'"'),'legacy image hint');
check(str_contains($html,'property="og:url" content="'.preview_url($id).'"'),'static canonical');
check(!str_contains($html,'image=1'),'no query image URL');
$r['word']=['name'=>'<script>"bad"</script>','profit'=>1,'realized'=>1,'unrealized'=>0,'value'=>0];
check(!str_contains(result_page($r,$id),'<script>'),'HTML escaping');
echo "PASS: schema, dates, finish-only, hardcore, bounds, compact results, authoritative word names, PNG rendering and cover.\n";
