<?php
// Rebuild the common cover. Personal previews now render on request.
declare(strict_types=1);
define('SLOVO_SHARE_TEST',true);
require $argv[1];
$dir=dirname(realpath($argv[1])).'/share-preview';
if(!is_dir($dir)&&!mkdir($dir,0755,true))throw new RuntimeException('preview directory');
$tmp=$dir.'/cover.'.bin2hex(random_bytes(6)).'.tmp';
$png=card(null);
if(file_put_contents($tmp,$png)!==strlen($png))throw new RuntimeException('cover write');
chmod($tmp,0644);
if(!rename($tmp,$dir.'/cover.png'))throw new RuntimeException('cover rename');
echo "Published common cover.\n";
