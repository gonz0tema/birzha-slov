#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Render the offline balance audit as a standalone local HTML report."""
import json
from html import escape
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = json.loads((root / 'reports/balance-audit-2026-11-09.json').read_text())
labels = {
    'hold_market': 'Купить стартовый рынок и держать',
    'new_batch': 'Перекладывать всё в каждую новую партию слов',
    'new_window': 'Ежемесячно поровну в слова за последние 12 месяцев',
    'season_september': 'Третье сентября: август → сентябрь',
    'season_calendar': 'Евровидение + ЕГЭ + Третье сентября',
}

def money(value):
    if abs(value) >= 1e15:
        return f'{value / 1e15:,.2f}'.replace(',', ' ').replace('.', ',') + ' квадриллионов'
    return f'{value:,.2f}'.replace(',', ' ').replace('.', ',')

def date(month):
    return 'не достигнут' if month is None else f'{1998 + month // 12}-{month % 12 + 1:02}'

def table(headers, rows):
    return '<div class="scroll"><table><thead><tr>' + ''.join('<th>' + escape(str(h)) + '</th>' for h in headers) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join('<td>' + escape(str(v)) + '</td>' for v in row) + '</tr>' for row in rows) + '</tbody></table></div>'

rows = [[labels[r['strategy']], r['year'], money(r['min']), money(r['median']), money(r['max']), str(r['quadrillions']) + '/5', r['minTrades']] for r in data['summaries']]
summary = table(['Стратегия', 'Старт', 'Минимум', 'Медиана', 'Максимум', 'Квадриллион', 'Сделок'], rows)
september = next(r for r in data['representatives'] if r['strategy'] == 'season_september')
cycles = []
for sale in september['log']:
    if not sale.get('sell'):
        continue
    buy = next(t for t in september['log'] if not t.get('sell') and t['m'] == sale['m'] - 1)
    capital = next(h['total'] for h in september['history'] if h['m'] == sale['m'])
    cycles.append([date(buy['m']), money(buy['p']), date(sale['m']), money(sale['p']), f"×{sale['p']/buy['p']:.2f}", money(capital)])
cycle_table = table(['Покупка', 'Цена', 'Продажа', 'Цена', 'Множитель', 'Капитал после продажи'], cycles)
details = ''
for run in data['representatives']:
    sales = [[t['name'], date(t['m']), money(t['proceeds']), money(t['profit']), f"{100*t['roi']:,.1f}%"] for t in run['sales']]
    peak, drawdown = 100000, 0
    for h in run['history']:
        peak = max(peak, h['total'])
        drawdown = max(drawdown, 1-h['total']/peak)
    details += '<details><summary>' + escape(labels[run['strategy']]) + '</summary><p>' + escape(f"Старт {run['year']}, сценарий {run['seed']}. Итог {money(run['final'])}. Первый квадриллион: {date(run['firstQuadrillion'])}. Сделок {run['trades']}. Максимальная просадка {drawdown:.1%}.") + '</p>' + table(['Слово', 'Продажа', 'Получено', 'Прибыль', 'Доходность'], sales) + '</details>'

html = '''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Биржа слов — проверка баланса</title><style>body{font:16px/1.55 system-ui,sans-serif;color:#222;max-width:1200px;margin:32px auto;padding:0 20px}h1{font-size:30px}table{border-collapse:collapse;font-size:14px;width:100%}th,td{padding:10px;text-align:left;border-bottom:1px solid #ddd}th{background:#fff5bc}.scroll{overflow:auto}details{margin:20px 0;padding:12px;border:1px solid #ddd}summary{cursor:pointer;font-weight:600}.note{background:#fff5bc;padding:16px}code{overflow-wrap:anywhere}</style>
<h1>Биржа слов: проверка баланса</h1><p>9 ноября 2026 · локальная сборка · 125 партий · стартовый капитал 100 000.</p>
<p class="note"><b>Квадриллионы всё ещё достижимы простыми стратегиями.</b> Одно сезонное слово даёт около 78 квадриллионов за 30 сделок. Ротация новых слов даёт ещё большие результаты. Механика и котировки при этой проверке не менялись.</p>
<h2>Методика</h2><ul>
<li>Пять стартовых лет: 1998, 2004, 2011, 2018, 2023; пять фиксированных сценариев: 1, 42, 1998, 2026, 999998.</li>
<li>Настоящие функции цен, проверки количества, сделок, месячного шага и смены эпох извлечены из текущего slovo.html. Отключены только интерфейс, браузерное сохранение и ожидание реального времени.</li>
<li>Финал — январь 2027-го с учётом оставшихся слов. На каждой границе эпох выбирается продолжение.</li>
<li>Новые партии слов: на старте покупается доступный рынок; затем в месяц появления активов весь портфель продаётся и поровну покупаются все новинки этого месяца.</li>
<li>Окно 12 месяцев: каждый месяц портфель поровну распределяется между доступными словами, появившимися за последние 12 месяцев. Если таких нет, деньги остаются свободными.</li>
<li>Сезонные даты заданы заранее: Евровидение — апрель/май, ЕГЭ — май/июнь, Третье сентября — август/сентябрь. Между циклами деньги свободны. Даты не подбирались по будущим пикам; это предположения игрока, не утверждение о неизменных реальных датах событий.</li>
<li>Минимальная доля 0,001 и текущий предел количества сохранены. Неподъёмные минимальные доли пропускаются. Отклонённых сделок нет. Комиссий и ограничений ликвидности в игре нет.</li>
<li>Проверены 1 000 круговых сделок в одном месяце в 2018 и 2023 годах: существенной прибыли без движения времени нет.</li>
<li>Пять сценариев проверяют влияние вымышленных новостей. Это не статистическая оценка вероятности выигрыша.</li></ul>
<h2>Результаты</h2><p>Все суммы — игровые единицы. «Квадриллион» — число сценариев, завершившихся с капиталом не менее 10¹⁵.</p>SUMMARY
<h2>Простой пример: Третье сентября</h2><p>Первая покупка — август 2012-го. Далее покупка каждый август и продажа каждый сентябрь: 30 сделок за 15 сезонов. Первый квадриллион — сентябрь 2024-го. Итог в пяти сценариях: 77,25–78,35 квадриллиона.</p>CYCLES
<h2>Причины разгона</h2><p>Регулярный сезонный рост в 3–10 раз сочетается с возможностью каждый год вкладывать весь накопленный капитал по той же цене. У новых слов остаются условные минимумы: «Скибиди-туалет» куплен по 3 в феврале 2023-го и продан по 1 488 823 в августе — рост примерно в 496 тысяч раз. Исходный Wordstat за февраль равен нулю; цена 3 — игровая оценка.</p>
<p>Новые слова не гарантируют спокойную игру: максимальная просадка в наиболее доходном примере ротации новинок составляет около 99,6%, а для окна 12 месяцев — 71,9%. Тысячи ежемесячных сделок трудоёмки вручную. Сезонная стратегия с одним словом существенно проще.</p>
<p>Контрольная стратегия удержания стартового рынка не дала квадриллионов ни в одной из 25 партий: итог 1,9–46,2 млн.</p>
<p>Дальше следует отдельно проверить оставшиеся условные минимумы и выбрать ограничение повторного сезонного приумножения: преобразование интереса в цену, ликвидность или иной механизм. Обычная инфляция такие множители не компенсирует.</p>
<h2>Наиболее доходные сделки</h2>DETAILS
<p>Числа и журналы: balance-audit-2026-11-09.json. Повторить из папки проекта: <code>node scripts/check_balance.cjs</code>, затем <code>python3 scripts/balance_report.py</code>.</p><p>SHA-256 проверенного HTML: <code>HASH</code></p></html>'''
html = html.replace('SUMMARY', summary).replace('CYCLES', cycle_table).replace('DETAILS', details).replace('HASH', data['html_sha256'])
(root / 'reports/balance-audit-2026-11-09.html').write_text(html)
print('Built local balance report')
