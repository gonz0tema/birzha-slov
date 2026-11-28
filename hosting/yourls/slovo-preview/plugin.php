<?php
/*
Plugin Name: Slovo result previews
Description: Allow social previews for public Slovo result redirects only.
Version: 1.0
*/
if (!defined('YOURLS_ABSPATH')) die();

function slovo_result_preview_url($url): bool {
    return is_string($url) && preg_match('~^https://(?:birzha-slov\.ru/|roschupka\.ru/ya-u-mami-investor/)share-preview/[a-f0-9]{32}(?:-vk)?\.html$~D', $url) === 1;
}

yourls_add_action('redirect_shorturl', function ($args) {
    if (slovo_result_preview_url($args[0] ?? null)) {
        // Leave YOURLS's default noindex intact for every other destination.
        yourls_add_filter('shunt_robots_tag_header', fn() => true);
    }
});
