<?php
declare(strict_types=1);
define('YOURLS_ABSPATH', __DIR__);
$actions=[];$filters=[];
function yourls_add_action($name,$callback){global $actions;$actions[$name]=$callback;}
function yourls_add_filter($name,$callback){global $filters;$filters[$name]=$callback;}
require __DIR__.'/../../hosting/yourls/slovo-preview/plugin.php';
$base='https://roschupka.ru/ya-u-mami-investor/share-preview/'.str_repeat('a',32);
foreach([$base.'.html',$base.'-vk.html'] as $url){
    $filters=[];$actions['redirect_shorturl']([$url,'test']);
    if(!isset($filters['shunt_robots_tag_header'])||$filters['shunt_robots_tag_header'](false)!==true)throw new RuntimeException('public game preview remains blocked');
}
foreach(['https://example.org/',$base.'.html?extra=1',$base.".html\n",str_replace('roschupka.ru','roschupka.ru.evil.test',$base).'.html',$base.'.png',null] as $url){
    $filters=[];$actions['redirect_shorturl']([$url,'test']);
    if($filters)throw new RuntimeException('unrelated redirect changed');
}
echo "PASS: only canonical game-result redirects omit noindex; unrelated URLs retain YOURLS defaults.\n";
