<?php
// Hosting maintenance: run outside public_html, with the path to deployed share.php.
declare(strict_types=1);
define('SLOVO_SHARE_TEST',true);
require $argv[1];
$dir=dirname(realpath($argv[1])).'/share-preview';
if(!is_dir($dir)&&!mkdir($dir,0755,true))throw new RuntimeException('preview directory');
if(!chmod($dir,0755))throw new RuntimeException('preview permissions');
$tmp=$dir.'/cover.'.bin2hex(random_bytes(6)).'.tmp';$png=card(null);
if(file_put_contents($tmp,$png)!==strlen($png))throw new RuntimeException('cover write');
chmod($tmp,0644);if(!rename($tmp,$dir.'/cover.png'))throw new RuntimeException('cover rename');
$count=0;
foreach(glob(storage().'/*.php') as $path){
    $id=basename($path,'.php');if(!preg_match('/^[a-f0-9]{32}$/D',$id))continue;
    $row=read_store($path);$r=json_decode($row['payload'],true,512,JSON_THROW_ON_ERROR);
    publish_preview($r,$id,base64_decode($row['image'],true));$count++;
}
echo "Published cover and $count existing previews.\n";
