#!/usr/bin/env python3
"""Reproducible full-calendar audit and a standalone before/after review."""
import collections
import hashlib
import html
import json
import math
from pathlib import Path
import statistics
from price_history import month_index, month_name, project, select_projection
ROOT=Path(__file__).resolve().parents[1]

def load(path):
    return json.loads((ROOT/path).read_text())

def flat_runs(a):
    result=[];start=a['born'];prices=a['prices']
    for j in range(start+1,349):
        if j==348 or prices[j]!=prices[start]:
            if j-start>=6:
                result.append(dict(start=month_name(start),end=month_name(j-1),months=j-start,price=prices[start]))
            start=j
    return result

def ratio(x,y):
    return max(x/y,y/x)

def main():
    data=load('data/game-data.json');atlas=load('data/chart-series.json')
    audit=load('data/price-history-audit.json');rules=load('data/price-history-rules.json')
    spikes=load('data/google-spike-review.json');forecasts=load('data/price-projections.json')
    before=json.loads(json.dumps(data['assets']))
    for a,row in zip(before,audit):
        for p in row['corrections']:a['prices'][month_index(p['month'])]=p['previous']
    output=[];changes=collections.Counter();new_cliffs=[];holdout=[]
    for a,b,source,entry,forecast in zip(data['assets'],before,atlas['assets'],audit,forecasts):
        gt=dict(source['google']);ws={month_index(d):v for d,v,_ in source['wordstat']}
        old_flats=flat_runs(b);new_flats=flat_runs(a)
        for row in old_flats:
            start,end=month_index(row['start']),month_index(row['end'])
            new=a['prices'][start:end+1]
            kinds=sorted({p['kind'] for p in entry['corrections'] if row['start']<=p['month']<=row['end']})
            row.update(decision='reconstructed-estimate' if len(set(new))>1 else 'retain-rounded-observation',new_min=min(new),new_max=max(new),reasons=kinds)
        for row in new_flats:
            row['decision']='retain-rounded-observation'
            row['reason']='Одинаковые положительные целые индексы Google; исходная месячная детализация не различает движение. Не ошибка часов и не заглушка.'
            values=[gt.get(month_name(j)) for j in range(month_index(row['start']),month_index(row['end'])+1)]
            assert len(set(values))==1 and isinstance(values[0],int) and values[0]>0,(a['name'],row)
            row['google_index']=values[0]
        jumps=[]
        for j in range(a['born']+1,348):
            previous_ratio=ratio(b['prices'][j],b['prices'][j-1]);now_ratio=ratio(a['prices'][j],a['prices'][j-1])
            if now_ratio>=5:
                m=month_name(j)
                origin='Wordstat observation' if j in ws and j-1 in ws and ws[j]>0 and ws[j-1]>0 else 'estimated/source transition'
                jumps.append(dict(month=m,ratio=round(now_ratio,4),previous_ratio=round(previous_ratio,4),origin=origin))
            if now_ratio>5 and now_ratio>previous_ratio*2:new_cliffs.append((a['name'],month_name(j),previous_ratio,now_ratio))
        changes.update(p['kind'] for p in entry['corrections'])
        # Holdout 2025: method selection ends in 2024. Neither selecting the
        # method nor predicting the curve may see Oct–Dec 2025.
        origin=month_index('2025-09');end=month_index('2025-12')
        eligible={m:v for m,v in ws.items() if m>=a['born']}
        if a['born']<=origin-11 and all(m in eligible for m in range(origin-11,end+1)):
            train={m:v for m,v in eligible.items() if m<=origin}
            method,_=select_projection(train)
            pred=project(train,end,method);naive=project(train,end,'last-value')
            def error(p):return statistics.mean(2*abs(p[m]-eligible[m])/max(6,p[m]+eligible[m]) for m in p)
            holdout.append(dict(name=a['name'],method=method,smape=error(pred),last_value_smape=error(naive),predicted={month_name(k):v for k,v in pred.items()},actual={month_name(k):eligible[k] for k in pred}))
        output.append(dict(id=a['id'],name=a['name'],listed=a['listed'],born=a['born'],previous=b['prices'],prices=a['prices'],changes=len(entry['corrections']),old_flats=old_flats,remaining_flats=new_flats,jumps=jumps,forecast=forecast,source_url=source['googleUrl'],spikes=[p for p in spikes['points'] if p['name']==a['name']]))
    assert len(output)==180 and not new_cliffs
    summary=dict(assets=180,months=348,prices=180*348,tradable_prices=sum(348-a['born'] for a in data['assets']),changed_points=sum(changes.values()),change_kinds=dict(changes),old_flats=sum(len(a['old_flats']) for a in output),remaining_flats=sum(len(a['remaining_flats']) for a in output),remaining_flat_words=sum(bool(a['remaining_flats']) for a in output),new_large_cliffs=new_cliffs,spikes_checked=78,spikes_repeated=38,spikes_unrepeated=40,spikes_estimated=37,event_exceptions=3,positive_wordstat_preserved=sum(v>0 for s in atlas['assets'] for d,v,_ in s['wordstat']),holdout_assets=len(holdout),holdout_mean_smape=statistics.mean(r['smape'] for r in holdout),holdout_naive_mean_smape=statistics.mean(r['last_value_smape'] for r in holdout),holdout_median_smape=statistics.median(r['smape'] for r in holdout),holdout_naive_median_smape=statistics.median(r['last_value_smape'] for r in holdout))
    payload=dict(
        date='2026-11-10',source_sha256=hashlib.sha256((ROOT/'data/chart-series.json').read_bytes()).hexdigest(),game_sha256=hashlib.sha256((ROOT/'slovo.html').read_bytes()).hexdigest(),summary=summary,assets=output,historical=rules['historical'],holdout_2025=holdout,
        limitations=[
        'Реконструкция, фон нулей и конец 2026 — игровые оценки, не точные исторические запросы.',
        'Повторная выборка Google не подтверждает отсутствие исторического интереса: 37 неповторившихся точек заменены только в игровой модели.',
        'Три неповторившихся пика оставлены по реальным событиям; их величина не подтверждена независимо.',
        'Черемша остаётся мемом с января 2025; исходный запрос Wordstat включает также растение.',
        'Новый октябрь Wordstat не получен: в проверенной живой таблице Сикс-севен последний месяц — сентябрь.'])
    out=ROOT/'reports/price-history-2026-11-10';out.mkdir(parents=True,exist_ok=True)
    (out/'audit.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n')
    template=(ROOT/'scripts/price-review-template.html').read_text()
    (out/'index.html').write_text(template.replace('__AUDIT_DATA__',json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')))
    print(json.dumps(summary,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
