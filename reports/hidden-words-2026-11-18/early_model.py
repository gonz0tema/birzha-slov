"""Local review scenario. Inputs are the baseline game prices and raw Trends indices.

Ratios at historical milestones are design choices relative to the first
positive quote. Contemporary sources and dates are documented in index.html.
"""
import math
from statistics import median

from price_history import month_index, variation


BRAND_ANCHORS = {
    'Яндекс': [('1998-01', .10), ('2000-10', .26), ('2002-02', .65), ('2004-01', 1.)],
    'гугл': [('1998-01', .10), ('1998-04', .12), ('2001-08', .28),
             ('2003-05', .55), ('2005-12', .94), ('2006-02', 1.)],
}


def interpolate(left, right, progress):
    return math.exp(math.log(left) * (1 - progress) + math.log(right) * progress)


def reconstruct(name, price, kinds, raw, scale):
    """Change only unobserved early months in the four agreed series, in place."""
    if name in BRAND_ANCHORS:
        anchors = [(month_index(date), ratio) for date, ratio in BRAND_ANCHORS[name]]
        first = anchors[-1][0]
        assert raw[first] > 0 and all(raw.get(m, 0) == 0 for m in range(first))
        for (a, left), (b, right) in zip(anchors, anchors[1:]):
            for m in range(a, b):
                progress = (m - a) / (b - a)
                texture = 1 + .5 * (variation(name, m) - 1) * math.sin(math.pi * progress)
                price[m] = round(price[first] * interpolate(left, right, progress) * texture, 2)
                kinds[m] = 'brand'
        return
    if name not in ('слон', 'говно'):
        return
    measured = sorted(m for m in raw if m < 240 and raw[m] > 0)
    first = measured[0]
    base = median(raw[m] for m in measured[:12]) * scale
    for m in range(first):
        price[m] = round(base * (1 + .5 * (variation(name, m) - 1)), 2)
        kinds[m] = 'noun'
    # Ease into the first measured point over six months. A single censored
    # month cannot establish a sudden return, or date the rise precisely.
    start = first - 6
    for m in range(start + 1, first):
        price[m] = round(interpolate(price[start], price[first], (m - start) / 6), 2)
        kinds[m] = 'entry'
    for a, b in zip(measured, measured[1:]):
        for m in range(a + 1, b):
            price[m] = round(interpolate(price[a], price[b], (m - a) / (b - a)), 2)
            kinds[m] = 'between'
