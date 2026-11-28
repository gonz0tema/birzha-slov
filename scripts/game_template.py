"""Expand the shared markup in the game and the copy desk preview."""

def prepare_game_template(template, assets, credits):
    public_words = sum(not asset.get('searchOnly') for asset in assets)
    return template.replace('__PUBLIC_WORD_COUNT__', str(public_words)).replace('__GAME_CREDITS__', credits.strip())
