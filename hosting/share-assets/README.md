The TTF is converted from the Yandex Sans Text WOFF2 already embedded in the game (Wordstat stylesheet, yastatic.net/islands). Word names come from data/game-data.json.

Rebuild: `python3 scripts/build_share_assets.py` with fontTools and Brotli installed.

Poster cards use Golos Text Black (weight 900), a static instance of https://github.com/google/fonts/blob/main/ofl/golostext/GolosText%5Bwght%5D.ttf under SIL OFL 1.1 (Golos-OFL.txt). The committed golos-black.ttf is ready for PHP/GD; build_share_assets.py preserves it.

Post and story cards use the transparent `wordmark.png`. Run `python3 scripts/build_share_logo.py` with Pillow and fontTools to regenerate it from the game's embedded Druk font and blue graph line.
