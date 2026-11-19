<?php
declare(strict_types=1);
define('SLOVO_SHARE_TEST',true);
require $argv[1];
function format_check($ok,string $name): void {if(!$ok)throw new RuntimeException($name);}
$p=['done'=>true,'startM'=>312,'m'=>324,'endReason'=>'cashout','hardcore'=>false,'total'=>328450.25,'series'=>[100000,328450.25]];
$r=validate_result($p);$cases=[$r];
$word=validate_result($p+['word'=>['id'=>10,'profit'=>228450.25,'realized'=>228450.25,'unrealized'=>0,'value'=>0]]);$cases[]=$word;
$long=$word;$long['word']['name']='Чемпионат мира по хоккею';$cases[]=$long;
$cases[]=validate_result(array_replace($p,['total'=>0]));$cases[]=validate_result(array_replace($p,['total'=>1e18]));
$cases[]=validate_result(array_replace($p,['startM'=>0,'m'=>348,'endReason'=>'calendar','hardcore'=>true]));
foreach($cases as $case){
    foreach(['post'=>card($case),'vk'=>vk_card(card($case)),'story'=>story_card($case)] as $format=>$png){
        $size=getimagesizefromstring($png);$expected=['post'=>[1200,630],'vk'=>[1200,536],'story'=>[1080,1920]][$format];
        format_check([$size[0],$size[1]]===$expected&&$size['mime']==='image/png',$format.' dimensions and MIME');
        [$left,$top,$width,$height]=['post'=>[30,546,500,78],'vk'=>[142,450,400,65],'story'=>[55,177,910,144]][$format];
        $image=imagecreatefromstring($png);
        $firstBlue=$left+$width;$lastBlue=$left;
        for($y=$top;$y<$top+$height;$y++)for($x=$left;$x<$left+$width;$x++){
            $rgb=imagecolorsforindex($image,imagecolorat($image,$x,$y));
            if($rgb['blue']>$rgb['red']+75 && $rgb['blue']>$rgb['green']+50){
                $firstBlue=min($firstBlue,$x);$lastBlue=max($lastBlue,$x);
            }
        }
        format_check($lastBlue-$firstBlue>$width*.85,$format.' full-size wordmark');
        if($format==='story'){
            $bandY=$case['word']?1236:1130;
            format_check(imagecolorat($image,60,$bandY+55)===0x191919,'story start band');
            format_check(imagecolorat($image,138,$bandY+175)===0x191919,'story finish band');
        }
        imagedestroy($image);
    }
}
$id=str_repeat('b',32);$html=result_page($r,$id,'vk');
format_check(str_contains($html,'property="og:image" content="'.preview_url($id,'png','vk').'"'),'VK-specific OG image');
format_check(str_contains($html,'property="og:url" content="'.preview_url($id,'html','vk').'"'),'VK-specific page URL');
format_check(str_contains($html,'property="og:image:height" content="536"'),'VK image height');
format_check(str_contains(result_page($r,$id),'property="og:image:height" content="630"'),'default preview unchanged');
// All four source corners must survive. A cover/crop transform would lose them.
$source=imagecreatetruecolor(1200,630);imagefill($source,0,0,0xffffff);
foreach([[0,0,0xff0000],[1180,0,0x00ff00],[0,610,0x0000ff],[1180,610,0x000000]] as [$x,$y,$color])imagefilledrectangle($source,$x,$y,$x+19,$y+19,$color);
ob_start();imagepng($source);$png=ob_get_clean();imagedestroy($source);$image=imagecreatefromstring(vk_card($png));
foreach([[128,24,0xff0000],[1072,24,0x00ff00],[128,512,0x0000ff],[1072,512,0x000000]] as [$x,$y,$color])format_check(imagecolorat($image,$x,$y)===$color,'full poster remains visible');
imagedestroy($image);
echo "PASS: VK contains all poster edges, independent OG page, 9:16 stories, long word, large/loss totals and hardcore.\n";
