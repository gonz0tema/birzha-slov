"""Build the local staged-listing proposal, using the preceding six-word review."""
import csv
import json
import math
import sys
from pathlib import Path
from statistics import median

OUT = Path(__file__).resolve().parent
PREVIOUS = OUT.parent / 'hidden-words-2026-11-18'
sys.path.insert(0, str(OUT.parents[1] / 'scripts'))
from price_history import month_index, month_name, variation


OPENING = {'Яндекс': 0, 'гугл': 0, 'я': 72, 'порно': 72, 'слон': 120, 'говно': 120}
BRANDS = ('Яндекс', 'гугл')
REASONS = {
    'closed': 'Слово ещё закрыто',
    'model': 'Пример цены до первых измерений',
    'coarse': 'Оценка по округлённому индексу Google',
    'gap': 'Оценка между соседними измерениями Google',
    'trends': 'По форме относительного индекса Google',
    'plateau': 'Оценка внутри округлённого индекса Google',
    'ws': 'Число запросов Вордстата',
    'forecast': 'Сезонная модель по Вордстату',
}


def early_brands(a):
    raw, price, kind, scale = a['g'], a['p'], a['k'], a['scale']
    first = next(m for m, v in enumerate(raw) if v)
    # Only the coarse end of the first series. The 2008+ and Wordstat prices
    # in the previous review are preserved for both brands.
    for m in range(first, month_index('2008-01')):
        if raw[m] not in (1, 2):
            continue
        left = raw[m-1] or raw[m]
        right = raw[m+1] or raw[m]
        weighted = (left + 2*raw[m] + right)/4
        # Each estimated index must round back to the archived observation.
        index = max(raw[m]-.45, min(raw[m]+.45, weighted))
        price[m] = round(scale*index, 2)
        kind[m] = 'coarse'
    for m in range(first + 1, month_index('2008-01')):
        if raw[m] == 0:
            assert raw[m-1] and raw[m+1]
            price[m] = round(math.sqrt(price[m-1]*price[m+1]), 2)
            kind[m] = 'gap'
    # A deliberately hypothetical opening quote. The amplitude is estimated
    # from the same word's departures from its local median in 2010–2013.
    residuals = sorted(abs(math.log(raw[m]/median(raw[m-5:m+6])))
                       for m in range(month_index('2010-01'),month_index('2014-01')))
    amplitude = residuals[int(.8 * (len(residuals)-1))]
    for m in range(first):
        weighted_noise = sum(w*(variation(a['name'],m-offset)-1)/.05
                             for offset,w in enumerate((.55,.30,.15)))
        fade = min(1,(first-m)/3)
        price[m] = round(price[first]*math.exp(amplitude*weighted_noise*fade),2)
        kind[m] = 'model'
    return first, round(100 * math.expm1(amplitude), 1)


def build():
    html = (PREVIOUS / 'index.html').read_text()
    previous = json.loads(html.split('const all=',1)[1].split(';\nconst $',1)[0])
    data = []
    for entry in previous:
        a = {k:entry[k] for k in ('name','p','k','g','w','scale')}
        a['open'] = OPENING[a['name']]
        if a['name'] in BRANDS:
            a['first'],a['band'] = early_brands(a)
        for m in range(a['open']):
            a['p'][m] = None
            a['k'][m] = 'closed'
        assert all(k in REASONS for k in a['k'])
        data.append(a)
    with (OUT / 'monthly.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['Слово','Месяц','Доступно в поиске','Цена за единицу','Основание цены','Индекс Google','Запросы Вордстата'])
        for a in data:
            for m,p in enumerate(a['p']):
                writer.writerow([a['name'],month_name(m),'да' if p is not None else 'нет',p,REASONS[a['k'][m]],a['g'][m],a['w'][m]])
    return data


if __name__ == '__main__':
    data = build()
    template = (OUT / 'review-template.html').read_text()
    (OUT / 'index.html').write_text(template.replace('__SERIES__',json.dumps(data,ensure_ascii=False,separators=(',',':')))
                                     .replace('__REASONS__',json.dumps(REASONS,ensure_ascii=False)))
