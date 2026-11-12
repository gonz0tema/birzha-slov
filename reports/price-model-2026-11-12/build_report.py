"""Local model review; run from any directory after build_game.py and the 200 games."""
import hashlib
import json
import math
from pathlib import Path
import statistics
import sys

OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[1]
sys.path.insert(0, str(ROOT/'scripts'))
from price_history import month_index, month_name


def read(path):
    return json.loads((ROOT/path).read_text())


def runs(asset, rising=False):
    result, start = [], asset['born']
    prices = asset['prices']
    for m in range(start+1,349):
        stop = m == 348 or (prices[m] <= prices[m-1] if rising else prices[m] != prices[start])
        if stop:
            if m-start >= (12 if rising else 6):
                result.append(dict(start=month_name(start),end=month_name(m-1),months=m-start,price=prices[start]))
            start = m
    return result


def correlation(x,y):
    a,b = statistics.mean(x),statistics.mean(y)
    den = math.sqrt(sum((v-a)**2 for v in x)*sum((v-b)**2 for v in y))
    return sum((u-a)*(v-b) for u,v in zip(x,y))/den if den else None


assets = read('data/game-data.json')['assets']
atlas = read('data/chart-series.json')['assets']
before = json.loads((OUT/'before-prices.json').read_text())
journal = read('data/price-history-audit.json')
rules = read('data/price-history-rules.json')
forecasts = read('data/price-projections.json')
spikes = read('data/google-spike-review.json')['points']
output, conversions, seams, new_cliffs = [], [], [], []
ws_points = 0
for a,b,s,entry,forecast in zip(assets,before,atlas,journal,forecasts):
    assert a['id']==b['id'] and a['born']==b['born'] and a['listed']==b['listed']
    for date,count,_ in s['wordstat']:
        if count>0:
            assert a['prices'][month_index(date)]==max(3,count)
            ws_points+=1
    for m in range(a['born']+1,348):
        old=max(b['prices'][m]/b['prices'][m-1],b['prices'][m-1]/b['prices'][m])
        new=max(a['prices'][m]/a['prices'][m-1],a['prices'][m-1]/a['prices'][m])
        if new>5 and new>old*2:new_cliffs.append([a['name'],month_name(m),old,new])
    for m in (72,240,345,347):
        if a['born']<m:
            seams.append(dict(name=a['name'],month=month_name(m),before=b['prices'][m]/b['prices'][m-1],after=a['prices'][m]/a['prices'][m-1],calibration=entry['calibration']))
    flats=runs(b)
    for f in flats:
        values=a['prices'][month_index(f['start']):month_index(f['end'])+1]
        f.update(new_min=min(values),new_max=max(values),decision='bounded-game-estimate')
    output.append(dict(**a,previous=b['prices'],changes=sum(x!=y for x,y in zip(a['prices'],b['prices'])),old_flats=flats,
                       remaining_flats=runs(a),old_rises=runs(b,True),new_rises=runs(a,True),forecast=forecast,
                       calibration=entry['calibration'],spikes=[p for p in spikes if p['name']==a['name']]))
    # Diagnostic backcast: use 2019-2021 to estimate known 2018, not vice versa.
    # This tests the simplistic conversion claim; it is NOT validation of 2004.
    gt={d:v for d,v in s['google'] if isinstance(v,int) and v>=1}
    paired=[(d,gt[d],v,float(p)) for d,v,p in s['wordstat'] if d in gt and v>0 and float(p)>0]
    train=[p for p in paired if '2019-01'<=p[0]<='2021-12']
    test=[p for p in paired if '2018-01'<=p[0]<='2018-12']
    row=dict(name=a['name'],positive_overlap=len(paired))
    for field,index in [('count_correlation',2),('share_correlation',3)]:
        row[field]=correlation([v[1] for v in paired],[v[index] for v in paired]) if len(paired)>=12 else None
    if len(train)>=24 and len(test)>=9:
        factor=statistics.median(v/g for _,g,v,p in train)
        row['holdout_2018_smape']=statistics.mean(2*abs(g*factor-v)/(g*factor+v) for _,g,v,p in test)
    conversions.append(row)

manifest=json.loads((OUT/'source-manifest.json').read_text())
assert all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==sha for p,sha in manifest.items())
assert not new_cliffs
assert not any(a['remaining_flats'] for a in output)
errors=[r['holdout_2018_smape'] for r in conversions if 'holdout_2018_smape' in r]
conversion=dict(method='Median count/index fitted on 2019-2021 positive integer observations; 2018 holdout; >=24 train and >=9 test months; diagnostic only, not a historical conversion.',rows=conversions,
                summary=dict(evaluated=len(errors),median_smape=statistics.median(errors),mean_smape=statistics.mean(errors),over_50_percent=sum(e>.5 for e in errors),fewer_than_12_positive_pairs=sum(r['positive_overlap']<12 for r in conversions)))
games=json.loads((OUT/'games-200.json').read_text())
old_games=read('reports/qa-200-2026-11-12/games-200.json')
digest=hashlib.sha256((ROOT/'slovo.html').read_bytes()).hexdigest()
assert len(games['runs'])==200 and games['html_sha256']==digest
assert all(r['rejections']==0 for r in games['runs'])
summary=dict(assets=180,prices=180*348,tradable_prices=sum(348-a['born'] for a in assets),
             changed_points=sum(a['changes'] for a in output),old_flats=sum(len(a['old_flats']) for a in output),remaining_flats=0,
             old_long_rises=sum(len(a['old_rises']) for a in output),new_long_rises=sum(len(a['new_rises']) for a in output),
             preserved_wordstat=ws_points,unchanged_source_files=len(manifest),new_large_cliffs=new_cliffs,spikes_checked=78,
             censored_2018_anchors=sum(bool(e['calibration'] and e['calibration']['censored_anchor']) for e in journal),
             games=200,trades=sum(r['trades'] for r in games['runs']),monthly_advances=sum((2027-r['year'])*12 for r in games['runs']),
             rejected_trades=0,final_min=min(r['final'] for r in games['runs']),final_max=max(r['final'] for r in games['runs']),
             previous_final_max=max(r['final'] for r in old_games['runs']))
limits=[
    'До 2018 года цены выражают игровую оценку относительного интереса. Они не восстанавливают число запросов Яндекса.',
    'Один коэффициент на весь период Google привязан к январю 2018-го ради игрового стыка. Один месяц не доказывает масштаб давнего спроса; цензурированные опоры отмечены в журнале.',
    'Колебания округлённых плато ограничены 5% и 0,45 пункта индекса. Это моделирование, а не новые измерения; нули и <1 также не раскрывают величину спроса.',
    'Короткая контрольная выгрузка Ночного дозора показывает колебания внутри прежнего плато, но содержит недельные нули. Она сохранена отдельно и не выдана за восстановленный месячный ряд.',
    'Положительные наблюдения Wordstat, даты допуска и все 78 прежних решений о Google-пиках сохранены. Сезонные пики, реальные тренды и условные исторические волны не выравнивались.',
    '200 партий используют пять фиксированных стратегий. Это проверка движка и сравнение баланса, не модель поведения всех игроков. Сезонные стратегии по-прежнему очень прибыльны.',
    'Все изменения локальные. Публикации и сетевого шеринга результатов не было. Проверка мобильной ширины в браузере не заменяет испытание на физическом телефоне.'
]
payload=dict(date='2026-11-12',game_sha256=digest,summary=summary,assets=output,historical=rules['historical'],seams=seams,conversion_check=conversion,limitations=limits)
(OUT/'audit.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n')
(OUT/'conversion-check.json').write_text(json.dumps(conversion,ensure_ascii=False,indent=2)+'\n')
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
template=(ROOT/'scripts/price-review-template.html').read_text()
template=template.replace('Проверка от 10 ноября 2026.','Локальная проверка от 12 ноября 2026.').replace('Статус публикации записан в DEPLOY.md.','Эта версия не опубликована.')
template=template.replace('пиков перепроверено','прежних решений о пиках сохранено').replace('ровных участков из округлённых наблюдений','плато от шести месяцев')
template=template.replace('Изменена игровая оценка; движение восстановлено','Добавлены ограниченные игровые колебания; исходный индекс сохранён')
start=template.index('<section><h2>Проверка оценки последних месяцев')
end=template.index('<section><h2>Ограничения',start)
research=f'''<section><h2>Что удалось проверить</h2><p>Плато: {summary['old_flats']} → 0. Участки непрерывного роста от 12 месяцев: {summary['old_long_rises']} → {summary['new_long_rises']}. Новых крупных разрывов по сравнению с предыдущей версией нет. Все {ws_points:,} положительных наблюдений Wordstat сохранены.</p>
<p>200 партий: {summary['trades']:,} сделок, {summary['monthly_advances']:,} переходов месяца, 0 неожиданных отказов. Максимальный итог: {summary['final_max']:,.0f} против {summary['previous_final_max']:,.0f} прежде. Сезонные стратегии остаются очень прибыльными.</p>
<h2>Google Trends не конвертируется в запросы автоматически</h2><p>Индекс 0–100 нормирует долю запроса относительно пика. Число 50 не означает 50 запросов, 50% всех запросов или половину абсолютного пикового объёма. Для абсолютного восстановления нужны дополнительные данные о размере поиска и сопоставимости аудиторий.</p>
<p>Проверка на наших данных: коэффициент по 2019–2021 годам применён к известному 2018-му. Для {len(errors)} слов медианная ошибка sMAPE — {statistics.median(errors)*100:.1f}%, средняя — {statistics.mean(errors)*100:.1f}%. Это диагностирует ограничения простого пересчёта, а не подтверждает точность старой истории. Подробности: <a href="conversion-check.json">расчёт по словам</a>.</p>
<p>В игре используется один постоянный масштаб на весь период Google с опорой на январь 2018-го. Он не создаёт роста при постоянном индексе. Его задача — согласовать игровые единицы, а не выдать оценку за число запросов. У {summary['censored_2018_anchors']} слов опорный индекс цензурирован: неопределённость особенно велика.</p>
<p>Источники: <a href="https://support.google.com/trends/answer/4365533?hl=ru">методика Google</a>; <a href="https://yandex.ru/support2/wordstat/ru/interface/new">метрики Wordstat</a>; <a href="https://dlab.epfl.ch/people/west/pub/West_CIKM-20.pdf">G-TAB: сопоставление индексов Google</a>; <a href="https://pages.di.unipi.it/ruggieri/Papers/www2019.pdf">оценка абсолютных объёмов по внешней опоре</a>; <a href="https://1economic.ru/lib/116419">исследование с сопоставлением Wordstat и Trends</a>.</p>
<p><a href="night-watch-2010-2012-check.csv">Контрольная выгрузка Ночного дозора</a> · <a href="games-200.json">200 партий</a> · <a href="game-tests.log">тесты механик</a></p></section>'''
template=template[:start]+research+template[end:]
start=template.index("const s=D.summary;$('backtest')")
end=template.index("$('limits')",start)
template=template[:start]+template[end:]
template=template.replace('<option value="late">2024–2026</option>','<option value="google">2004–2018</option><option value="late">2024–2026</option>')
template=template.replace("if($('range').value==='late')", "if($('range').value==='google'){lo=Math.max(lo,72);hi=240}if($('range').value==='late')")
template=template.replace("${a.changes} месячных цен.","${a.changes} месячных цен. ${a.calibration?.censored_anchor?'Опора 2018 года: цензурированный индекс, масштаб условный.':''}")
(OUT/'index.html').write_text(template.replace('__AUDIT_DATA__',json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')))
print(json.dumps(summary,ensure_ascii=False,indent=2))
