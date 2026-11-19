"""Reproduce the local proposal from the untouched weekly download and the preceding pricing review."""
import csv
import json
from calendar import monthrange
from collections import defaultdict
from datetime import date, timedelta
from html import escape
from pathlib import Path
from statistics import mean, median
from early_scenario import early_prices, read_show_windows

ROOT = Path(__file__).resolve().parent
OLD = ROOT.parent / 'hidden-words-staged-2026-11-19' / 'monthly.csv'
BLUE, INK, GOLD, PURPLE = '#2059b0', '#162833', '#985605', '#806427'
TEAL, QUIET, GRID = '#047666', '#52636a', '#dbe1e2'
DATE_TRENDS = 'https://trends.google.com/trends/explore?date=2004-01-01%202006-12-31&geo=RU&q=Google,%D0%B3%D1%83%D0%B3%D0%BB'
def month(n):
    return f'{1998+n//12}-{n%12+1:02d}'

def load_data():
    with (ROOT/'trends-google-gugl-ru.csv').open(encoding='utf-8-sig') as f:
        next(f);next(f);r=csv.reader(f)
        assert next(r)==['Week','Google: (Russia)','гугл: (Russia)']
        weeks=[(date.fromisoformat(d),int(a),int(b)) for d,a,b in r]
    assert all((b[0]-a[0]).days==7 for a,b in zip(weeks,weeks[1:]))
    days=defaultdict(list)
    for first,latin,cyr in weeks:
        for offset in range(7):
            day=first+timedelta(days=offset)
            if 2004<=day.year<=2006:
                days[day.isoformat()[:7]].append((latin,cyr))
    assert len(days)==36 and all(len(v)==monthrange(int(k[:4]),int(k[5:]))[1] for k,v in days.items())
    joint={k:[mean(a for a,_ in v),mean(b for _,b in v)] for k,v in days.items()}
    with OLD.open(encoding='utf-8-sig') as f:
        previous={(r['Слово'],r['Месяц']):r for r in csv.DictReader(f) if r['Слово'] in ('Яндекс','гугл')}
    # Scale only the Latin proxy. It meets the existing quote exactly in February 2006.
    anchor='2006-02'
    factor=float(previous['гугл',anchor]['Цена за единицу'])/joint[anchor][0]
    recent_y=[float(previous['Яндекс',month(i)]['Цена за единицу']) for i in range(72,108)]
    early_y=early_prices('Яндекс',recent_y,recent_y[0])
    early_g=early_prices('гугл',[joint[month(i)][0] for i in range(72,108)],joint['2004-01'][0]*factor)
    result=[]
    for i in range(108):
        m=month(i); y=previous['Яндекс',m]; g=previous['гугл',m]
        yp=float(y['Цена за единицу'])
        ybase=yp; gbase=None; yevent=''; gevent=''
        desc_y='цена по индексу «яндекс»'
        if i<72:
            yp,ybase,yevent=early_y[i]
            gp,gbase,gevent=early_g[i]
            desc_y=desc_g='игровая реконструкция'
        elif m<anchor:
            gp=joint[m][0]*factor
            desc_g='оценка по написанию Google'
        else:
            gp=float(g['Цена за единицу'])
            desc_g='оценка между соседними месяцами' if g['Индекс Google']=='0' else 'цена по индексу «гугл»'
        latin,cyr=joint.get(m,(None,None))
        result.append(dict(month=m,y=yp,g=round(gp,2),yb=ybase,gb=gbase,yevent=yevent,gevent=gevent,
                           ym=desc_y,gm=desc_g,latin=latin,cyr=cyr,yraw=y['Индекс Google'],graw=g['Индекс Google']))
    assert all(month(i)==v['month'] for i,v in enumerate(result))
    assert round(joint[anchor][0]*factor,2)==result[97]['g']
    assert all(r['y']==r['yb'] for r in result[72:])
    for start,low,high in [(46,47,49),(57,58,59)]:
        assert result[high]['y']>result[start]['y']>result[low]['y']
    return result,factor
data,factor=load_data()

def chart(name,rows,mobile=False):
    early=name in ('yearly','gearly')
    series='y' if name in ('yearly','y') else 'g'
    W,H=(414,239) if mobile else (920,228)
    left,right=(43,W-12) if mobile else (60,W-25)
    top,bottom=(46 if early else 22),H-31
    last=len(rows)-1
    if name=='comp':
        limit,ticks,divisor,units=100,[0,25,50,75,100],1,'баллы Trends'
    elif series=='y':
        limit,ticks,divisor,units=(2.4e6,[.5e6,1e6,1.5e6,2e6],1e6,'млн игровых единиц') if early else (4.5e6,[0,1e6,2e6,3e6,4e6],1e6,'млн игровых единиц')
    else:
        limit,ticks,divisor,units=(80000,[20000,40000,60000,80000],1000,'тыс. игровых единиц') if early else (300000,[0,100000,200000,300000],1000,'тыс. игровых единиц')
    minimum=(.4e6 if series=='y' else 15000) if early else 0
    x=lambda i: left+(right-left)*i/last
    y=lambda v: bottom-(bottom-top)*(v-minimum)/(limit-minimum)
    def label(xx,yy,msg,size=12,align='start',col=QUIET):
        return f'<text x="{xx:.1f}" y="{yy:.1f}" font-size="{size}" fill="{col}" text-anchor="{align}">{escape(str(msg))}</text>'
    def line(x1,y1,x2,y2,col=GRID,dashes='none'):
        return f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" stroke="{col}" stroke-dasharray="{dashes}"/>'
    def band(a,b,col):
        return f'<rect x="{x(a):.2f}" y="{top}" width="{x(b)-x(a):.2f}" height="{bottom-top}" fill="{col}"/>'
    def curve(key,a,b,col):
        pts=' '.join(f'{x(i):.2f},{y(rows[i][key]):.2f}' for i in range(a,b+1))
        return f'<polyline points="{pts}" stroke="{col}" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.7" fill="none"/>'
    marks=[f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="{escape(name if name=="comp" else ("Яндекс" if series=="y" else "гугл"))}" viewBox="0 0 {W} {H}" style="font-family:Arial,sans-serif">',label(left,13,units)]
    if early:
        windows=([(27,30,'ТВ-реклама','ТВ'),(46,49,'«Последний герой»','Герой'),(57,59,'«Фабрика звёзд»','Фабрика')]
                 if series=='y' else [(20,22,'GoogleScout','Scout'),(29,33,'Поиск для Yahoo!','Yahoo!'),(42,48,'Картинки и русский каталог','Картинки'),(64,68,'Поиск на Mail.Ru','Mail.Ru')])
        for a,b,name_l,name_s in windows:
            marks.append(band(a-.42,b+.42,'#f8efdd'))
            marks.append(label(x((a+b)/2),37,name_s if mobile else name_l,11 if mobile else 12,'middle',GOLD))
    elif name!='comp':
        marks.append(band(0,72,'#faf5ec'))
    for tick in ticks:
        formatted_tick=f'{tick/divisor:g}'.replace('.',',')
        marks.extend((line(left,y(tick),right,y(tick)),label(left-8,y(tick)+4,formatted_tick,12,'end')))
    for i,row in enumerate(rows):
        year=int(row['month'][:4])
        if row['month'].endswith('-01') and (not mobile or early or name=='comp' or year%2==0):
            marks.extend((line(x(i),bottom,x(i),bottom+4),label(x(i),bottom+20,year,12,'middle')))
    if name=='comp':
        marks.extend([curve('latin',0,last,BLUE),curve('cyr',0,last,TEAL)])
    elif early:
        marks.append(curve(series,0,last,GOLD))
        if series=='y':
            for i in [46,49,57,59]:
                marks.append(f'<circle cx="{x(i):.2f}" cy="{y(rows[i][series]):.2f}" r="3.6" fill="{GOLD}"/>')
    elif series=='y':
        marks.extend((line(x(72),top,x(72),bottom,QUIET,'3 5'),curve(series,0,72,GOLD),curve(series,72,last,BLUE)))
    else:
        marks.extend((line(x(72),top,x(72),bottom,QUIET,'3 5'),line(x(97),top,x(97),bottom,QUIET,'3 5'),
                      curve(series,0,72,GOLD),curve(series,72,97,'#855197'),curve(series,97,last,TEAL)))
    return ''.join(marks)+'</svg>'

def save_csv():
    columns={'month':'Месяц','y':'Цена Яндекса','ym':'Основание цены Яндекса','yevent':'Событие Яндекса','yb':'Фон Яндекса до добавки в модели',
             'g':'Цена гугл','gm':'Основание цены гугл','gevent':'Событие Google','gb':'Фон Google до добавки в модели',
             'latin':'Google, парный индекс','cyr':'гугл, парный индекс','yraw':'яндекс, отдельный индекс','graw':'гугл, отдельный индекс'}
    with (ROOT/'scenario-monthly.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(columns.values())
        for row in data:
            w.writerow([round(row[k],5) if isinstance(row[k],float) and k in ('latin','cyr') else ('' if k=='yb' and row['month']>='2004-01' else row[k]) for k in columns])

def card(name,title,sub,rows,legend):
    badges=''.join(f'<span><i style="border-color:{col};border-top-style:solid"></i>{escape(lab)}</span>' for col,lab in legend)
    return f'<section class="card" id="{name}"><h2>{title}</h2><p class="sub">{sub}</p><div class="legend">{badges}</div><div class="wide">{chart(name,rows)}</div><div class="small">{chart(name,rows,True)}</div></section>'

comp=card('comp','Как люди писали название Google','Россия · 2004–2006 · среднее недельных индексов по месяцам',data[72:],[(BLUE,'Google'),(TEAL,'гугл')])
early=''.join(card(name,title,'Январь 1998 — декабрь 2003 · игровая реконструкция',data[:72],[]) for name,title in [('yearly','Яндекс'),('gearly','гугл')])
full=card('y','Яндекс','Январь 1998 — декабрь 2006',data,[(GOLD,'модель'),(BLUE,'по индексу «яндекс»')])+card('g','гугл','Январь 1998 — декабрь 2006',data,[(GOLD,'модель'),('#855197','оценка по Google'),(TEAL,'по индексу «гугл»')])
references=read_show_windows()
body=''.join('<tr><th scope="row">'+label+' · '+points[0][0][:4]+'</th>'+''.join(f'<td>{v:,}</td>'.replace(',',' ') for _,v in points)+'</tr>' for label,points in references.items())
def typical(vals):
    return 100*median(abs(b/a-1) for a,b in zip(vals,vals[1:]))
stats=[round(typical([r[k] for r in values]),1) for values,k in [(data[:72],'y'),(data[72:],'y'),(data[:72],'g'),(data[72:],'latin')]]
save_csv()
template=(ROOT/'review-template.html').read_text()
for k,v in {'EARLY':early,'FULL':full,'COMP':comp,'URL':DATE_TRENDS.replace('&','&amp;'),'TABLE':body,**{k:str(v).replace('.',',')+'%' for k,v in zip(('YMODEL','YREF','GMODEL','GREF'),stats)},'SERIES':json.dumps(data,ensure_ascii=False,separators=(',',':'))}.items():
    template=template.replace('@@'+k+'@@',v)
(ROOT/'index.html').write_text(template)
