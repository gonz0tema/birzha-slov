"""Early proposal. Dates are historical; market responses and their scale are hypothetical."""
import csv
import io
import json
import math
import zipfile
from calendar import monthrange
from pathlib import Path
from statistics import median, quantiles

HERE = Path(__file__).resolve().parent
GOOGLE_WORDSTAT_ARCHIVE = HERE.parent / 'hidden-words-2026-11-18' / 'sources.zip'
SHOW_FILES = {'Последний герой':'e8a81b584597c47a','Фабрика звёзд':'622aab72d8cb6227'}
# One value per month from the event month. A value of .20 adds 20% of the pre-event level.
CAMPAIGNS = {
    'Яндекс': [
        ('2000-02', 'Народ.Ру', [.13, .07]),
        ('2000-04', 'Реклама «Найдётся всё»', [.42, .56, .25, .12, .04]),
        ('2000-06', 'Яндекс.Почта', [.14, .18, .10]),
        ('2000-10', 'Голосование ТЭФИ', [.32, .14, .03]),
        ('2001-11', '«Последний герой»', [.60, .23, .38, 1.02, .33, .12]),
        ('2002-10', '«Фабрика звёзд»', [.87, .06, .90, .27, .08]),
        ('2003-09', 'Оплата мобильной связи через Яндекс.Деньги', [.18, .26, .11]),
    ],
    'гугл': [
        ('1999-09', 'Обновление поиска GoogleScout', [.16, .23, .11]),
        ('2000-06', 'Google в поиске Yahoo!', [.36, .76, .65, .43, .22, .08]),
        ('2001-07', 'Поиск по картинкам Google', [.46, .66, .69, .49, .28, .15, .09]),
        ('2001-11', 'Русский каталог Google', [.33, .24, .10]),
        ('2003-05', 'Поиск Google на Mail.Ru', [.42, .60, .73, .58, .36, .21, .08]),
    ],
}
def median_step(values):
    return median(abs(math.log(b/a)) for a,b in zip(values,values[1:]))

def early_prices(brand, reference, january_price):
    with zipfile.ZipFile(GOOGLE_WORDSTAT_ARCHIVE) as z:
        raw = z.read(f'Вордстат/{brand.lower()}.csv').decode('utf-8-sig')
    rows=list(csv.reader(io.StringIO(raw,newline=''),delimiter=';'))
    assert rows[1][0]=='январь 2018' and rows[73][0]=='январь 2024'
    # Counts per day retain month-to-month changes while accounting for short months.
    levels=[math.log(int(row[1].replace(' ',''))/monthrange(2018+i//12,i%12+1)[1])
            for i,row in enumerate(rows[1:])]
    # Remove the modern long-term trend locally. Keep runs of stronger and weaker months.
    residual=[level-median(levels[max(0,i-11):i+12]) for i,level in enumerate(levels[:73])]
    target=median_step(reference)
    raw_step=median(abs(b-a) for a,b in zip(residual,residual[1:]))
    # Soften unusually large modern shocks before transferring their shape to another era.
    delta=[.65*math.tanh((r*target/raw_step)/.65) for r in residual]
    # Blend only the terminal offset over the final six months for a continuous Jan 2004 join.
    baseline=[january_price*math.exp(d-delta[-1]*max(0,(i-66)/6)) for i,d in enumerate(delta)]
    # Limit ordinary jumps to the upper decile of the 2004–06 benchmark.
    # Project from both ends so the join remains anchored at its observed price.
    steps=[abs(math.log(b/a)) for a,b in zip(reference,reference[1:])]
    limit=quantiles(steps,n=10,method='inclusive')[8]
    for i in range(1,len(baseline)-1):
        baseline[i]=max(baseline[i-1]*math.exp(-limit),min(baseline[i],baseline[i-1]*math.exp(limit)))
    for i in range(len(baseline)-2,-1,-1):
        baseline[i]=max(baseline[i+1]*math.exp(-limit),min(baseline[i],baseline[i+1]*math.exp(limit)))
    assert abs(baseline[-1]-january_price)<1e-6
    final=baseline.copy(); labels=[[] for _ in baseline]
    for start, label, profile in CAMPAIGNS[brand]:
        year,m=map(int,start.split('-')); i=(year-1998)*12+m-1
        unit=median(baseline[i-3:i])
        for j,add in enumerate(profile,i):
            final[j]+=unit*add
            labels[j].append(label)
    return [(round(p,2),round(b,2),' + '.join(names)) for p,b,names in zip(final[:72],baseline,labels)]

def read_show_windows():
    periods={'Последний герой':('2019-02','2019-06'),'Фабрика звёзд':('2024-02','2024-06')}
    references={}
    for name,stem in SHOW_FILES.items():
        record=json.loads((HERE.parents[1]/'data'/'wordstat'/(stem+'.json')).read_text())
        lo,hi=periods[name]
        assert record['request']['regions']==['225'] and record['request']['period']=='PERIOD_MONTHLY'
        references[name]=[(r['date'][:7],int(r['count'])) for r in record['data']['results'] if lo<=r['date'][:7]<=hi]
        assert len(references[name])==5
    return references
