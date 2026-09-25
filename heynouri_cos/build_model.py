"""Builds output/HeyNouri_Capacity_Model.xlsx from analysis.py outputs.

All economics are live formulas driven by the Inputs tab (rates, hourly premium,
minutes per message, policy targets). Measured data from the sessions file is
written as values in blue; formulas are black; cross-sheet links are green.
"""
import json
import os

import pandas as pd
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'output')
TAB = os.path.join(OUT, 'tables')
M = json.load(open(os.path.join(OUT, 'metrics.json')))

FONT = 'Arial'
BLUE = Font(name=FONT, color='0000FF', size=10)
BLACK = Font(name=FONT, color='000000', size=10)
GREEN = Font(name=FONT, color='008000', size=10)
BOLD = Font(name=FONT, bold=True, size=10)
HEAD = Font(name=FONT, bold=True, color='FFFFFF', size=10)
TITLE = Font(name=FONT, bold=True, size=14)
NOTE = Font(name=FONT, italic=True, color='555555', size=9)
HFILL = PatternFill('solid', fgColor='1F3A5F')
YELLOW = PatternFill('solid', fgColor='FFFF00')
GREY = PatternFill('solid', fgColor='F2F2F2')
THIN = Border(bottom=Side(style='thin', color='BFBFBF'))
WRAP = Alignment(wrap_text=True, vertical='top')

USD = '$#,##0;($#,##0);-'
HRS = '#,##0.0;(#,##0.0);-'
INT = '#,##0;(#,##0);-'
PCT = '0.0%;(0.0%);-'

wb = Workbook()


def sheet(name, title, subtitle=None):
    ws = wb.create_sheet(name)
    ws['A1'] = title
    ws['A1'].font = TITLE
    if subtitle:
        ws['A2'] = subtitle
        ws['A2'].font = NOTE
    ws.sheet_view.showGridLines = False
    return ws


def header(ws, row, cols, widths=None):
    for j, c in enumerate(cols, 1):
        cell = ws.cell(row=row, column=j, value=c)
        cell.font = HEAD
        cell.fill = HFILL
        cell.alignment = Alignment(wrap_text=True, vertical='center')
    ws.row_dimensions[row].height = 42
    if widths:
        for j, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(j)].width = w


def put(ws, ref, value, font=BLACK, fmt=None, fill=None):
    c = ws[ref]
    c.value = value
    c.font = font
    if fmt:
        c.number_format = fmt
    if fill:
        c.fill = fill
    return c


# ============================================================ README
ws = wb.active
ws.title = 'README'
ws.sheet_view.showGridLines = False
ws.column_dimensions['A'].width = 26
ws.column_dimensions['B'].width = 110
ws['A1'] = 'Hey Nouri - clinical capacity & cost model'
ws['A1'].font = TITLE
rows = [
    ('Objective', 'Deliver as much high-quality care as possible per dollar of clinician spend.'),
    ('Data', f"Sessions 1 Jul - 30 Sep 2026 ({M['facts']['sessions']:,} rows); data pulled Mon 21 Sep (no finalized sessions after 20 Sep). "
             "Rows after 20 Sep are future bookings. PAT87 is a placeholder patient booked across 32 clinicians and is excluded."),
    ('Run-rate window', 'Weeks starting 31 Aug, 7 Sep, 14 Sep (Mon-Sun). All "per week" figures are the average of these 3 weeks unless stated.'),
    ('How to use', 'Change the yellow cells on Inputs (rates, premium, minutes per message, policy targets). Every $ figure recalculates.'),
    ('Colour legend', 'Blue text = hard-coded input or measured data (from analysis.py). Black = formula. Green = link to another tab. Yellow fill = key assumption to review.'),
    ('Rates', 'The brief gives no pay rates. $45/hr (RD) and $120/hr (MD) contracted are ILLUSTRATIVE placeholders; hourly = contracted x 1.2 per the brief. '
              'Findings are robust in hours and % terms; $ scale with whatever rates you enter.'),
    ('Utilisation', 'Contracted utilisation = (delivered session paid hours + messaging hours) / contracted hours. Paid minutes include the admin buffer. '
                    'Past sessions still "In draft" (notes not finalized) are counted as delivered.'),
    ('Messaging', 'Messages tab counts are converted to time at the Inputs minutes-per-message cell (default 1.5; results tested at 1-3). '
                  'September counts cover 1-20 Sep, so they are scaled per week by 20/7.'),
    ('Clinician absence', 'A clinician-day where every session (>=3) was cancelled is treated as a clinician absence, not a family cancellation.'),
    ('Headline metrics', 'CARE PER DOLLAR (CPD) = cents of care (session + messaging hrs at contracted rates) per $1 of clinician pay = FILL x SHOW x RATE, one factor per opportunity. '
                         'QUALITY START RATE = first RD session delivered <=8 days after first MD booking (speed + conversion guardrail). '
                         'SHOW-RATE LIFT = RD attendance above expected (clinician skill, used for routing).'),
    ('Tabs', 'Inputs | Scorecard (the 3 numbers) | KPIs (weekly dashboard) | Impact (CPD bridge) | Economics | Clinicians | Trend | Routing | Slots | Families | FrontDoor | ContractSizing'),
    ('Reproduce', 'python analysis.py <data.xlsx>  then  python build_model.py'),
]
for i, (a, b) in enumerate(rows, 3):
    ws.cell(row=i, column=1, value=a).font = BOLD
    c = ws.cell(row=i, column=2, value=b)
    c.font = BLACK
    c.alignment = WRAP
    ws.row_dimensions[i].height = 30

# ============================================================ INPUTS
ws = sheet('Inputs', 'Inputs & assumptions', 'Yellow cells are the levers. Everything else in the workbook is driven from here.')
ws.column_dimensions['A'].width = 4
ws.column_dimensions['B'].width = 58
ws.column_dimensions['C'].width = 14
ws.column_dimensions['D'].width = 70
inp = [
    ('Economics', None, None, None),
    ('RD contracted rate ($/hr)', 45, USD, 'Illustrative placeholder - replace with actual.'),
    ('MD contracted rate ($/hr)', 120, USD, 'Illustrative placeholder - replace with actual.'),
    ('Hourly premium (x contracted rate)', 1.2, '0.00x', 'Brief: hourly clinicians cost ~20% more per delivered hour.'),
    ('Weeks per year', 52, INT, ''),
    ('Minutes of clinician time per message sent', 1.5, '0.0', 'Assumption. Sensitivity on Economics tab: 1 min -> 62% contracted RD util, 3 min -> 73%.'),
    ('Policy targets (Impact tab)', None, None, None),
    ('Share of ghost-contract hours confirmed still on payroll', 1.0, PCT, 'Verify MD14 / RD3 / RD44 / RD54 against payroll.'),
    ('Share of hourly-RD paid hours moved into idle contracted time', 0.4, PCT, 'Contracted-first routing + stop new hourly intake; hourly panels shrink ~3%/wk (12 wks ~ -30%) plus next week\'s 44 new families re-pointed.'),
    ('Target first-MD-visit no-show rate', 0.10, PCT, 'Baseline 18.3%. Confirmation + 2h reminder + one-tap reschedule + book <=4 days out.'),
    ('Paid hours per first-visit no-show (hourly MD)', 0.5, HRS, 'Data: 30-min initial no-shows are paid 30 min.'),
    ('Target refill rate of >24h-notice RD cancellations', 0.65, PCT, 'Baseline 41%. Instant open-slot offers to Flex + waiting families.'),
    ('Share of clinician-absence sessions covered by buddy RD', 0.5, PCT, 'Baseline ~15% rescheduled.'),
    ('Attendance of released 2-miss-streak slots if kept (baseline)', 0.26, PCT, 'Measured out-of-sample (Families tab).'),
    ('Quality Start targets (Scorecard tab)', None, None, None),
    ('Target: first MD visit kept on first booking', 0.75, PCT, 'Baseline 66.7%. No-show programme + book <=4 days out.'),
    ('Target: RD session booked after MD visit', 0.97, PCT, 'Baseline 93.6%. RD initial auto-offered at MD booking.'),
    ('Target: first RD session <=4 days after MD visit', 0.80, PCT, 'Baseline 32.6%. Parent self-schedules RD initial from contracted-first pool.'),
]
row = 4
ref = {}
for label, val, fmt, note in inp:
    if val is None:
        ws.cell(row=row, column=2, value=label).font = BOLD
        row += 1
        continue
    ws.cell(row=row, column=2, value=label).font = BLACK
    put(ws, f'C{row}', val, BLUE, fmt, YELLOW)
    ws.cell(row=row, column=4, value=note).font = NOTE
    ref[label] = f'Inputs!$C${row}'
    row += 1
RD_RATE = ref['RD contracted rate ($/hr)']
MD_RATE = ref['MD contracted rate ($/hr)']
PREM = ref['Hourly premium (x contracted rate)']
WPY = ref['Weeks per year']
MPM = ref['Minutes of clinician time per message sent']

# ============================================================ CLINICIANS
cw = pd.read_csv(os.path.join(TAB, 'clinician_runrate.csv'), index_col=0)
cs = pd.read_csv(os.path.join(TAB, 'contract_sizing.csv'), index_col=0)
lift = pd.read_csv(os.path.join(TAB, 'rd_attendance_lift.csv'), index_col=0)
routing_new = {}
for rr in M['rd_util_by_clinician']:
    pass
ws = sheet('Clinicians', 'Per-clinician run-rate (avg of weeks 31 Aug - 14 Sep)',
           'Blue = measured from sessions/messages. Black = formulas using Inputs. Sorted by type, engagement, utilisation.')
cols = ['Provider', 'Type', 'Engagement', 'Contract hrs/wk (prorated from start week)', 'Delivered session hrs/wk', 'Messages sent/wk',
        'No-show + late-cx hrs/wk (scheduled)', 'No-show + late-cx paid hrs/wk', 'Early-cancel hrs/wk',
        'Messaging hrs/wk', 'Productive hrs/wk', 'Utilisation', 'Idle contracted hrs/wk', 'Paid hrs/wk',
        '$ rate/hr', 'Weekly cost $', 'Idle cost $', 'No-show/late cost $', 'Hourly premium $',
        'Show-Rate Lift (RD)', 'Base rate $/hr', 'Missed hrs (paid basis)', 'Care value $ (base)', 'Missed value $ (base)',
        'Paid hrs value $ (base)', 'Roster contract hrs/wk', 'Share of window active']
header(ws, 4, cols, [10, 6, 11, 11, 10, 10, 11, 11, 10, 10, 10, 10, 11, 10, 9, 11, 10, 11, 11, 11, 9, 10, 11, 11, 11, 10, 10])
order = cw.copy()
order['k'] = order.util.fillna(9)
order = order.sort_values(['ptype', 'eng', 'k'])
r0 = 5
for i, (pid, v) in enumerate(order.iterrows()):
    rr = r0 + i
    put(ws, f'A{rr}', pid, BLUE)
    put(ws, f'B{rr}', v.ptype, BLUE)
    put(ws, f'C{rr}', v.eng, BLUE)
    put(ws, f'D{rr}', None if pd.isna(v.chrs) else float(v.chrs), BLUE, INT)
    put(ws, f'E{rr}', round(v.deliv, 3), BLUE, HRS)
    put(ws, f'F{rr}', round(v.msgs_wk, 2), BLUE, HRS)
    put(ws, f'G{rr}', round(v.waste_t, 3), BLUE, HRS)
    put(ws, f'H{rr}', round(v.waste_paid, 3), BLUE, HRS)
    put(ws, f'I{rr}', round(v.early_h, 3), BLUE, HRS)
    put(ws, f'J{rr}', f'=F{rr}*{MPM}/60', BLACK, HRS)
    put(ws, f'K{rr}', f'=E{rr}+J{rr}', BLACK, HRS)
    put(ws, f'L{rr}', f'=IF(C{rr}="Contracted",IF(D{rr}>0,K{rr}/D{rr},0),"")', BLACK, PCT)
    put(ws, f'M{rr}', f'=IF(C{rr}="Contracted",MAX(0,D{rr}-K{rr}-G{rr}),0)', BLACK, HRS)
    put(ws, f'N{rr}', f'=IF(C{rr}="Contracted",MAX(D{rr},K{rr}+G{rr}),E{rr}+H{rr}+J{rr})', BLACK, HRS)
    put(ws, f'O{rr}', f'=IF(B{rr}="RD",{RD_RATE},{MD_RATE})*IF(C{rr}="Contracted",1,{PREM})', BLACK, USD)
    put(ws, f'P{rr}', f'=N{rr}*O{rr}', BLACK, USD)
    put(ws, f'Q{rr}', f'=M{rr}*IF(B{rr}="RD",{RD_RATE},{MD_RATE})', BLACK, USD)
    put(ws, f'R{rr}', f'=IF(C{rr}="Contracted",G{rr},H{rr})*O{rr}', BLACK, USD)
    put(ws, f'S{rr}', f'=IF(C{rr}="Hourly",N{rr}*IF(B{rr}="RD",{RD_RATE},{MD_RATE})*({PREM}-1),0)', BLACK, USD)
    lv = lift.lift.get(pid)
    put(ws, f'T{rr}', None if lv is None or pd.isna(lv) else round(float(lv), 3), BLUE, '+0.0%;-0.0%;0.0%')
    put(ws, f'U{rr}', f'=IF(B{rr}="RD",{RD_RATE},{MD_RATE})', BLACK, USD)
    put(ws, f'V{rr}', f'=IF(C{rr}="Contracted",G{rr},H{rr})', BLACK, HRS)
    put(ws, f'W{rr}', f'=K{rr}*U{rr}', BLACK, USD)
    put(ws, f'X{rr}', f'=V{rr}*U{rr}', BLACK, USD)
    put(ws, f'Y{rr}', f'=N{rr}*U{rr}', BLACK, USD)
    put(ws, f'Z{rr}', None if pd.isna(v.chrs_roster) else float(v.chrs_roster), BLUE, INT)
    put(ws, f'AA{rr}', float(v.active_share) if v.eng == 'Contracted' else None, BLUE, PCT)
CL_LAST = r0 + len(order) - 1
ws.freeze_panes = 'B5'
ws.conditional_formatting.add(f'L5:L{CL_LAST}', CellIsRule(operator='lessThan', formula=['0.6'], fill=PatternFill('solid', fgColor='F8CBAD')))
ws.conditional_formatting.add(f'L5:L{CL_LAST}', CellIsRule(operator='greaterThan', formula=['1'], fill=PatternFill('solid', fgColor='C6E0B4')))
ws[f'A{CL_LAST + 2}'] = ('Notes: contracted pay starts the week of a clinician\'s first session (new starters prorated; col AA). Over-contract clinicians (>100%) are assumed paid for extra hours at the contracted rate. '
                         'Show-Rate Lift = RD\'s kid-session attendance minus the average for the same tenure bucket x ET time band x month (>=100 sessions). '
                         'Cols U-Y value every hour at the contracted base rate of its clinician type - they feed Care per Dollar on the Scorecard.')
ws[f'A{CL_LAST + 2}'].font = NOTE
CL = f'Clinicians!$A$5:$A${CL_LAST}'


def crange(col):
    return f'Clinicians!${col}$5:${col}${CL_LAST}'


# ============================================================ ECONOMICS
ws = sheet('Economics', 'Where the paid clinician hours go (per week, run-rate)', 'All formulas on the Clinicians tab.')
ws.column_dimensions['A'].width = 34
for c in 'BCDEFG':
    ws.column_dimensions[c].width = 15
header(ws, 4, ['Segment', 'Contract hrs', 'Delivered session hrs', 'Messaging hrs', 'No-show + late-cx hrs', 'Idle contracted hrs', 'Paid hrs'])
segs = [('RD', 'Contracted'), ('RD', 'Hourly'), ('MD', 'Contracted'), ('MD', 'Hourly')]
for i, (t, e) in enumerate(segs):
    rr = 5 + i
    put(ws, f'A{rr}', f'{t} - {e}', BLACK)
    crit = f'{crange("B")},"{t}",{crange("C")},"{e}"'
    put(ws, f'B{rr}', f'=SUMIFS({crange("D")},{crit})', GREEN, HRS)
    put(ws, f'C{rr}', f'=SUMIFS({crange("E")},{crit})', GREEN, HRS)
    put(ws, f'D{rr}', f'=SUMIFS({crange("J")},{crit})', GREEN, HRS)
    wcol = 'G' if e == 'Contracted' else 'H'
    put(ws, f'E{rr}', f'=SUMIFS({crange(wcol)},{crit})', GREEN, HRS)
    put(ws, f'F{rr}', f'=SUMIFS({crange("M")},{crit})', GREEN, HRS)
    put(ws, f'G{rr}', f'=SUMIFS({crange("N")},{crit})', GREEN, HRS)
put(ws, 'A9', 'Total', BOLD)
for c in 'BCDEFG':
    put(ws, f'{c}9', f'=SUM({c}5:{c}8)', BOLD, HRS)
put(ws, 'A10', 'Share of paid hours', BLACK)
for c in 'CDEF':
    put(ws, f'{c}10', f'=IF($G$9>0,{c}9/$G$9,0)', BLACK, PCT)

header(ws, 12, ['Money view ($/wk)', 'Spend', 'Idle contracted', 'No-show / late-cx paid', 'Hourly premium', 'Delivered session hrs', 'Cost per delivered hr'])
for i, (t, e) in enumerate(segs):
    rr = 13 + i
    crit = f'{crange("B")},"{t}",{crange("C")},"{e}"'
    put(ws, f'A{rr}', f'{t} - {e}', BLACK)
    for c, src in zip('BCDE', 'PQRS'):
        put(ws, f'{c}{rr}', f'=SUMIFS({crange(src)},{crit})', GREEN, USD)
    put(ws, f'F{rr}', f'=C{5 + i}', BLACK, HRS)
    put(ws, f'G{rr}', f'=IF(F{rr}>0,B{rr}/F{rr},0)', BLACK, USD)
put(ws, 'A17', 'Total', BOLD)
for c in 'BCDEF':
    put(ws, f'{c}17', f'=SUM({c}13:{c}16)', BOLD, USD if c != 'F' else HRS)
put(ws, 'G17', '=IF(F17>0,B17/F17,0)', BOLD, USD)
put(ws, 'A18', 'Annualised', BLACK)
for c in 'BCDE':
    put(ws, f'{c}18', f'={c}17*{WPY}', BLACK, USD)
put(ws, 'A20', 'North-star: delivered session hrs per $1k clinician spend', BOLD)
put(ws, 'B20', '=IF(B17>0,F17/(B17/1000),0)', BOLD, '0.00')
put(ws, 'A21', 'Contracted RD utilisation (sessions + messaging)', BOLD)
put(ws, 'B21', '=IF(B5>0,(C5+D5)/B5,0)', BOLD, PCT)
put(ws, 'A22', 'Break-even contracted utilisation vs hourly (=1/premium)', BLACK)
put(ws, 'B22', f'=1/{PREM}', BLACK, PCT)

header(ws, 24, ['Sensitivity: min per message', 'Contracted RD util', 'Idle contracted RD hrs', '', '', '', ''])
for i, sdat in enumerate(M['sensitivity_min_per_msg']):
    put(ws, f'A{25 + i}', sdat['min_per_msg'], BLUE, '0.0')
    put(ws, f'B{25 + i}', sdat['util'], BLUE, PCT)
    put(ws, f'C{25 + i}', sdat['idle_h'], BLUE, HRS)
ws['A30'] = 'Sensitivity values are computed in analysis.py (static); the live model uses the Inputs minutes-per-message cell.'
ws['A30'].font = NOTE

# ============================================================ TREND
wk = pd.read_csv(os.path.join(TAB, 'weekly_trend.csv'))
ws = sheet('Trend', 'Contracted RD capacity grew ~3x; RD demand grew ~1.9x',
           'Delivered session paid hours per week (full weeks). Capacity = contracted hrs of clinicians whose first session is on/before that week.')
cols = ['Week of', 'RD contracted delivered', 'RD hourly delivered', 'RD total delivered', 'RD contracted capacity',
        'Contracted RD session utilisation', 'MD contracted delivered', 'MD hourly delivered', 'MD hourly share']
header(ws, 4, cols, [12, 13, 13, 13, 13, 14, 13, 13, 12])
for i, v in wk.iterrows():
    rr = 5 + i
    put(ws, f'A{rr}', v.wk[:10], BLUE)
    put(ws, f'B{rr}', round(v.RD_Contracted, 2), BLUE, HRS)
    put(ws, f'C{rr}', round(v.RD_Hourly, 2), BLUE, HRS)
    put(ws, f'D{rr}', f'=B{rr}+C{rr}', BLACK, HRS)
    put(ws, f'E{rr}', float(v.RD_contract_capacity), BLUE, HRS)
    put(ws, f'F{rr}', f'=IF(E{rr}>0,B{rr}/E{rr},0)', BLACK, PCT)
    put(ws, f'G{rr}', round(v.MD_Contracted, 2), BLUE, HRS)
    put(ws, f'H{rr}', round(v.MD_Hourly, 2), BLUE, HRS)
    put(ws, f'I{rr}', f'=IF(G{rr}+H{rr}>0,H{rr}/(G{rr}+H{rr}),0)', BLACK, PCT)
last = 5 + len(wk) - 1
put(ws, f'A{last + 2}', 'Growth first->last week', BOLD)
put(ws, f'D{last + 2}', f'=D{last}/D5', BOLD, '0.00x')
put(ws, f'E{last + 2}', f'=E{last}/E5', BOLD, '0.00x')

# ============================================================ ROUTING
ws = sheet('Routing', 'Where new RD families are sent (first kid session = 45-min initial)',
           'Week of 21 Sep = bookings already made at data pull. Contracted RDs were ~60% utilised throughout September.')
header(ws, 4, ['Week of', 'To contracted RDs', 'To hourly RDs', 'Hourly share'], [12, 14, 14, 12])
for i, v in enumerate(M['routing']):
    rr = 5 + i
    put(ws, f'A{rr}', v['wk'], BLUE)
    put(ws, f'B{rr}', v['contracted'], BLUE, INT)
    put(ws, f'C{rr}', v['hourly'], BLUE, INT)
    put(ws, f'D{rr}', f'=IF(B{rr}+C{rr}>0,C{rr}/(B{rr}+C{rr}),0)', BLACK, PCT)
rr = 5 + len(M['routing']) + 1
tod = M['time_of_day']
header(ws, rr, ['Time-of-day mix (school period, ET)', 'before 3pm', '3-6pm', '6-9pm', '9pm+'])
for j, (k, v) in enumerate(tod.items()):
    put(ws, f'A{rr + 1 + j}', k, BLACK)
    for c, band in zip('BCDE', ['before 3pm', '3-6pm', '6-9pm', '9pm+']):
        put(ws, f'{c}{rr + 1 + j}', v[band], BLUE, PCT)
ws.column_dimensions['A'].width = 34
ws[f'A{rr + 5}'] = 'Under-used contracted RDs work the same peak windows as the hourly RDs receiving new families -> the gap is routing, not availability.'
ws[f'A{rr + 5}'].font = NOTE

# ============================================================ SLOTS
ws = sheet('Slots', 'RD booked time: what happens to a booked hour (per week, run-rate)',
           'Refilled = the clinician held another session overlapping the cancelled slot. Absence = whole clinician-day cancelled.')
header(ws, 4, ['Outcome', 'Sessions/wk', 'Booked hrs/wk', 'Share of booked hrs'], [34, 12, 13, 14])
wf_order = ['Delivered', 'Early cancel, refilled', 'Early cancel, never refilled', 'Late cancel (<24h)', 'No-show', 'Clinician absence']
for i, k in enumerate(wf_order):
    rr = 5 + i
    put(ws, f'A{rr}', k, BLACK)
    put(ws, f'B{rr}', M['waterfall'][k]['sessions'], BLUE, INT)
    put(ws, f'C{rr}', M['waterfall'][k]['h'], BLUE, HRS)
    put(ws, f'D{rr}', f'=C{rr}/$C$11', BLACK, PCT)
put(ws, 'A11', 'Total booked', BOLD)
put(ws, 'B11', '=SUM(B5:B10)', BOLD, INT)
put(ws, 'C11', '=SUM(C5:C10)', BOLD, HRS)
put(ws, 'A13', 'Refill rate: >24h-notice cancellations', BLACK)
put(ws, 'B13', M['refill']['early'], BLUE, PCT)
put(ws, 'A14', 'Refill rate: <24h cancellations', BLACK)
put(ws, 'B14', M['refill']['late'], BLUE, PCT)
put(ws, 'A15', 'Share of all RD cancellations that are clinician-absence days', BLACK)
put(ws, 'B15', M['absence_share_of_cancels'], BLUE, PCT)
put(ws, 'A16', 'RD54 departure: families / re-homed with another RD', BLACK)
put(ws, 'B16', M['rd54']['families'], BLUE, INT)
put(ws, 'C16', M['rd54']['rehomed'], BLUE, INT)
put(ws, 'A17', '11am-2pm ET kid-session attendance: summer vs school', BLACK)
put(ws, 'B17', M['midday_attendance']['summer'], BLUE, PCT)
put(ws, 'C17', M['midday_attendance']['school'], BLUE, PCT)
SLOT = {k: f'Slots!$C${5 + i}' for i, k in enumerate(wf_order)}

# ============================================================ FAMILIES
ws = sheet('Families', 'Missed RD sessions are concentrated and predictable',
           'Out-of-sample: each Sept (run-rate) kid session is tagged using ONLY that family\'s earlier sessions; clinician-absence days excluded.')
header(ws, 4, ['Family state before the session', 'Sessions/wk', 'Attendance', 'Booked hrs/wk', 'Undelivered hrs/wk', 'Share of sessions', 'Share of undelivered hrs'],
       [34, 12, 12, 13, 14, 13, 14])
t_order = ['New (<4 prior sessions)', 'History >=75%', 'History 50-75%', 'History <50% attendance', 'On a 2+ miss streak']
for i, k in enumerate(t_order):
    rr = 5 + i
    v = M['tiers'][k]
    put(ws, f'A{rr}', k, BLACK)
    put(ws, f'B{rr}', v['sessions'], BLUE, HRS)
    put(ws, f'C{rr}', v['att'], BLUE, PCT)
    put(ws, f'D{rr}', v['booked_h'], BLUE, HRS)
    put(ws, f'E{rr}', f'=D{rr}*(1-C{rr})', BLACK, HRS)
    put(ws, f'F{rr}', f'=B{rr}/SUM($B$5:$B$9)', BLACK, PCT)
    put(ws, f'G{rr}', f'=E{rr}/SUM($E$5:$E$9)', BLACK, PCT)
TIER_B = 9
header(ws, 12, ['Consecutive misses before session', 'P(attend)', 'Sessions (all history)'])
for i, v in enumerate(M['p_attend_after_streak']):
    put(ws, f'A{13 + i}', f"{v['misses']}{'+' if v['misses'] == 5 else ''}", BLUE)
    put(ws, f'B{13 + i}', v['p'], BLUE, PCT)
    put(ws, f'C{13 + i}', v['n'], BLUE, INT)
put(ws, 'A20', 'Correlation: attendance in sessions 1-4 vs sessions 5-8', BLACK)
put(ws, 'B20', M['first4_next4_corr'], BLUE, '0.00')
put(ws, 'A21', 'Families (>=6 sessions) attending <=50%', BLACK)
put(ws, 'B21', M['low_attenders']['share_families_le50'], BLUE, PCT)
put(ws, 'A22', '...their share of all missed kid sessions', BLACK)
put(ws, 'B22', M['low_attenders']['share_missed_from_le50'], BLUE, PCT)
put(ws, 'A23', 'Established families with no parent check-in in window', BLACK)
put(ws, 'B23', M['parent']['share_no_parent_session'], BLUE, PCT)
put(ws, 'A24', 'Kid attendance: families with vs without parent sessions', BLACK)
put(ws, 'B24', M['parent']['kid_att_with_parent'], BLUE, PCT)
put(ws, 'C24', M['parent']['kid_att_without_parent'], BLUE, PCT)

# ============================================================ FRONT DOOR
ws = sheet('FrontDoor', 'MD layer: first visit and the hand-off to the RD', 'Target: first RD session within 1-4 days of the first MD visit.')
ws.column_dimensions['A'].width = 46
for c in 'BCD':
    ws.column_dimensions[c].width = 13
put(ws, 'A4', 'First MD visits scheduled per week (run-rate)', BLACK)
put(ws, 'B4', M['md_initial_runrate']['scheduled_wk'], BLUE, HRS)
put(ws, 'A5', 'First-visit no-show rate (run-rate)', BLACK)
put(ws, 'B5', M['md_initial_runrate']['noshow_rate'], BLUE, PCT)
put(ws, 'A6', 'First-visit late-cancel rate (run-rate)', BLACK)
put(ws, 'B6', M['md_initial_runrate']['late_rate'], BLUE, PCT)
put(ws, 'A7', 'New families (6 Jul-6 Sep) completing first MD visit at all', BLACK)
put(ws, 'B7', M['md_front_door']['completed'], BLUE, PCT)
put(ws, 'A8', '... on the first booking', BLACK)
put(ws, 'B8', M['md_front_door']['first_try'], BLUE, PCT)
put(ws, 'A9', 'Hourly MD paid hours on no-shows + late cancels / wk', BLACK)
put(ws, 'B9', M['md_paid_waste_h_wk'], BLUE, HRS)
put(ws, 'A10', 'Share of MD delivered hours from hourly MDs', BLACK)
put(ws, 'B10', M['md_hourly_share'], BLUE, PCT)
put(ws, 'A11', 'MD visit -> first RD session: median days', BLACK)
put(ws, 'B11', M['handoff']['median_days'], BLUE, '0.0')
put(ws, 'A12', 'MD visit -> first RD session: share within 4 days', BLACK)
put(ws, 'B12', M['handoff']['within_4'], BLUE, PCT)
put(ws, 'A13', 'MD follow-up interval (median days) - on protocol', BLACK)
put(ws, 'B13', M['md_followup_median_gap'], BLUE, '0.0')
header(ws, 15, ['Booking MD (>=20 hand-offs)', 'Hand-offs', 'Median days', 'Within 4 days'])
for i, v in enumerate(M['handoff_by_md']):
    put(ws, f'A{16 + i}', v['pid'], BLUE)
    put(ws, f'B{16 + i}', v['n'], BLUE, INT)
    put(ws, f'C{16 + i}', v['median'], BLUE, '0.0')
    put(ws, f'D{16 + i}', v['within4'], BLUE, PCT)
FD = {'sched': 'FrontDoor!$B$4', 'ns': 'FrontDoor!$B$5', 'hourly_share': 'FrontDoor!$B$10'}

# ============================================================ CONTRACT SIZING
wkh = pd.read_csv(os.path.join(TAB, 'contract_weekly_hours.csv'), index_col=0)
ws = sheet('ContractSizing', 'Newsvendor contract sizing: guarantee only hours used >= 83% of weeks',
           'A contracted hour costs c whether used or not; an hourly hour costs 1.2c. Guarantee the h-th hour only if P(weekly hours >= h) >= 1/1.2. '
           '=> guaranteed hours = 17th percentile of weekly productive hours (PTO weeks <30% of median excluded).')
wcols = list(wkh.columns)
cols = ['Provider', 'Type', 'Engagement', 'Current contract hrs'] + [f'Wk {c[5:]}' for c in wcols] + \
       ['Mean hrs/wk', 'Critical fractile', 'Recommended guarantee hrs', 'Change vs today',
        'Cost today $/wk (avg)', 'Cost at recommendation $/wk (avg)', 'Saving $/wk']
header(ws, 4, cols, [10, 6, 11, 10] + [8] * len(wcols) + [10, 10, 12, 10, 12, 13, 11])
put(ws, 'A3', 'Critical fractile (1 - 1/premium):', BOLD)
put(ws, f'{get_column_letter(4 + len(wcols) + 2)}3', f'=1-1/{PREM}', BLACK, PCT)
CRIT = f'${get_column_letter(4 + len(wcols) + 2)}$3'
elig = cs[(cs.tenure_ok == True) & (cs.mean_h >= 5)].copy()
elig['k'] = elig.eng.map({'Hourly': 0, 'Contracted': 1})
elig = elig.sort_values(['k', 'ptype', 'mean_h'], ascending=[True, True, False])
fw, lw = get_column_letter(5), get_column_letter(4 + len(wcols))
cm, cc, crec, cchg, ctoday, cnew, csave = [get_column_letter(4 + len(wcols) + k) for k in range(1, 8)]
for i, (pid, v) in enumerate(elig.iterrows()):
    rr = 5 + i
    put(ws, f'A{rr}', pid, BLUE)
    put(ws, f'B{rr}', v.ptype, BLUE)
    put(ws, f'C{rr}', v.eng, BLUE)
    put(ws, f'D{rr}', None if pd.isna(v.chrs) else float(v.chrs), BLUE, INT)
    for j, c in enumerate(wcols):
        val = wkh.loc[pid, c]
        put(ws, f'{get_column_letter(5 + j)}{rr}', None if pd.isna(val) else round(float(val), 2), BLUE, HRS)
    rng = f'{fw}{rr}:{lw}{rr}'
    base = f'IF($B{rr}="RD",{RD_RATE},{MD_RATE})'
    put(ws, f'{cm}{rr}', f'=AVERAGE({rng})', BLACK, HRS)
    put(ws, f'{cc}{rr}', f'={CRIT}', BLACK, PCT)
    put(ws, f'{crec}{rr}', f'=ROUNDDOWN(PERCENTILE({rng},{cc}{rr}),0)', BLACK, INT)
    put(ws, f'{cchg}{rr}', f'=IF(C{rr}="Contracted",{crec}{rr}-D{rr},{crec}{rr})', BLACK, '+#,##0;-#,##0;0')
    # today: contracted pays max(contract, hours) at base; hourly pays hours x premium
    put(ws, f'{ctoday}{rr}',
        f'=IF(C{rr}="Contracted",SUMPRODUCT(({rng}>D{rr})*({rng}-D{rr}))/COUNT({rng})*{base}+D{rr}*{base},{cm}{rr}*{base}*{PREM})', BLACK, USD)
    # recommendation: guarantee at base + overflow above guarantee paid hourly at premium
    put(ws, f'{cnew}{rr}', f'={crec}{rr}*{base}+SUMPRODUCT(({rng}>{crec}{rr})*({rng}-{crec}{rr}))/COUNT({rng})*{base}*{PREM}', BLACK, USD)
    put(ws, f'{csave}{rr}', f'={ctoday}{rr}-{cnew}{rr}', BLACK, USD)
CS_LAST = 5 + len(elig) - 1
put(ws, f'A{CS_LAST + 2}', 'Hourly MD -> contract conversions (saving $/wk)', BOLD)
put(ws, f'{csave}{CS_LAST + 2}', f'=SUMIFS({csave}5:{csave}{CS_LAST},B5:B{CS_LAST},"MD",C5:C{CS_LAST},"Hourly",{crec}5:{crec}{CS_LAST},">=10")', BOLD, USD)
put(ws, f'A{CS_LAST + 3}', 'Contracted right-sizing at renewal (saving $/wk; negative = raise contract)', BOLD)
put(ws, f'{csave}{CS_LAST + 3}', f'=SUMIFS({csave}5:{csave}{CS_LAST},C5:C{CS_LAST},"Contracted")', BOLD, USD)
ws[f'A{CS_LAST + 4}'] = ('Conversions counted for hourly MDs only where the recommended guarantee is >=10 hrs/wk (hourly RD hours are handled by the routing lever, so converting them too would double count). Right-sizing is shown for reference: the recommendation is to FILL idle contracts via routing first, '
                         'and resize only clinicians still <70% after 6 weeks of priority routing. Clinicians who started after 3 Aug are excluded (not enough history).')
ws[f'A{CS_LAST + 4}'].font = NOTE
ws.freeze_panes = 'B5'
CONV = f'ContractSizing!${csave}${CS_LAST + 2}'

# ============================================================ IMPACT (CPD bridge)
ws = sheet('Impact', 'Redesign bridge: Care per Dollar today -> after the rules (today\'s volume, ~10-12 weeks)',
           'Each step is cumulative. Spend levers lower the denominator; care levers fill idle contracted time (numerator). Growth is excluded.')
ws.column_dimensions['A'].width = 5
ws.column_dimensions['B'].width = 58
for c in 'CDEFGHI':
    ws.column_dimensions[c].width = 14
header(ws, 4, ['#', 'Lever / rule', 'Driver baseline', 'Spend saved $/wk', 'Care value added $/wk', 'Cum. spend $/wk',
               'Cum. care value $/wk', 'CPD after step', 'Change (cents)'])
ghosts = ['MD14', 'RD3', 'RD44', 'RD54']


def cl(pid, col):
    return f'INDEX({crange(col)},MATCH("{pid}",{CL},0))'


ghost_h = '+'.join(f'{cl(p, "Z")}' for p in ghosts)
ghost_usd = '+'.join(f'{cl(p, "Z")}*IF({cl(p, "B")}="RD",{RD_RATE},{MD_RATE})' for p in ghosts)
put(ws, 'A5', '0', BLACK)
put(ws, 'B5', 'Today (run-rate)', BOLD)
put(ws, 'F5', f'=SUM({crange("P")})', GREEN, USD)
put(ws, 'G5', f'=SUM({crange("W")})', GREEN, USD)
put(ws, 'H5', '=IF(F5>0,G5/F5,0)', BOLD, '0.0%')
MOVED = f'MIN(Economics!$F$5,Economics!$G$6*{ref["Share of hourly-RD paid hours moved into idle contracted time"]})'
MDNS_H = (f'{FD["sched"]}*MAX(0,{FD["ns"]}-{ref["Target first-MD-visit no-show rate"]})'
          f'*{ref["Paid hours per first-visit no-show (hourly MD)"]}*{FD["hourly_share"]}')
levers = [
    ('1', 'Roster clean-up: MD14, RD3, RD44, RD54 contracts with no care being delivered (verify payroll)', f'={ghost_h}', HRS,
     f'=({ghost_usd})*{ref["Share of ghost-contract hours confirmed still on payroll"]}', None),
    ('2', 'Contracted-first routing + hiring gate: hourly-RD work moves into idle contracted time', '=Economics!G6', HRS,
     f'={MOVED}*{RD_RATE}*{PREM}', None),
    ('3', 'Newsvendor contracts for steady hourly MDs (MD26, MD52, MD22, MD21, MD17)', None, None, f'={CONV}', None),
    ('4', 'First-MD-visit no-show programme (confirm, remind, one-tap reschedule, book <=4 days out)', f'={FD["ns"]}', PCT,
     f'={MDNS_H}*{MD_RATE}*{PREM}', None),
    ('5', 'Instant refill of >24h-notice RD cancellations (open-slot offers to Flex + waiting families)',
     f'={SLOT["Early cancel, never refilled"]}', HRS, None,
     f'=C10*MAX(0,{ref["Target refill rate of >24h-notice RD cancellations"]}-Slots!$B$13)/(1-Slots!$B$13)*{RD_RATE}'),
    ('6', 'Buddy-RD cover for clinician absence (continuity kept at pod level)', f'={SLOT["Clinician absence"]}', HRS, None,
     f'=C11*{ref["Share of clinician-absence sessions covered by buddy RD"]}*{RD_RATE}'),
]
for i, (n, label, base, bfmt, save, care) in enumerate(levers):
    rr = 6 + i
    put(ws, f'A{rr}', n, BLACK)
    ws.cell(row=rr, column=2, value=label).font = BLACK
    ws.cell(row=rr, column=2).alignment = WRAP
    ws.row_dimensions[rr].height = 30
    if base:
        put(ws, f'C{rr}', base, GREEN, bfmt)
    put(ws, f'D{rr}', save or 0, BLACK, USD)
    put(ws, f'E{rr}', care or 0, BLACK, USD)
    put(ws, f'F{rr}', f'=F{rr - 1}-D{rr}', BLACK, USD)
    put(ws, f'G{rr}', f'=G{rr - 1}+E{rr}', BLACK, USD)
    put(ws, f'H{rr}', f'=IF(F{rr}>0,G{rr}/F{rr},0)', BLACK, '0.0%')
    put(ws, f'I{rr}', f'=(H{rr}-H{rr - 1})*100', BLACK, '+0.0;-0.0;0.0')
put(ws, 'B12', 'After redesign', BOLD)
put(ws, 'D12', '=SUM(D6:D11)', BOLD, USD)
put(ws, 'E12', '=SUM(E6:E11)', BOLD, USD)
put(ws, 'F12', '=F11', BOLD, USD)
put(ws, 'G12', '=G11', BOLD, USD)
put(ws, 'H12', '=H11', BOLD, '0.0%')
put(ws, 'I12', '=(H12-H5)*100', BOLD, '+0.0;-0.0;0.0')
put(ws, 'B13', 'Spend saved per year / share of clinician spend', BLACK)
put(ws, 'D13', f'=D12*{WPY}', BLACK, USD)
put(ws, 'E13', '=IF(F5>0,D12/F5,0)', BLACK, PCT)
put(ws, 'B14', 'Care hours added per week (filled into idle contracted time)', BLACK)
put(ws, 'E14', f'=E12/{RD_RATE}', BLACK, HRS)

header(ws, 16, ['', 'After-state slash line (same identity: CPD = FILL x SHOW x RATE)', 'Today', 'After', 'Change', '', '', '', ''])
put(ws, 'B17', 'Care value $ (base)', BLACK)
put(ws, 'C17', f'=SUM({crange("W")})', GREEN, USD)
put(ws, 'D17', '=C17+E12', BLACK, USD)
put(ws, 'B18', 'Missed value $ (paid no-shows + late cancels, base)', BLACK)
put(ws, 'C18', f'=SUM({crange("X")})', GREEN, USD)
put(ws, 'D18', f'=C18-{MDNS_H}*{MD_RATE}', BLACK, USD)
put(ws, 'B19', 'Paid hours at base rate $', BLACK)
put(ws, 'C19', f'=SUM({crange("Y")})', GREEN, USD)
put(ws, 'D19', f'=C19-D6-{MOVED}*{RD_RATE}-{MDNS_H}*{MD_RATE}', BLACK, USD)
put(ws, 'B20', 'Actual spend $', BLACK)
put(ws, 'C20', '=F5', BLACK, USD)
put(ws, 'D20', '=F12', BLACK, USD)
for rr, name, num in [(21, 'FILL  = (care + missed) / paid-at-base', '({c}17+{c}18)/{c}19'),
                      (22, 'SHOW  = care / (care + missed)', '{c}17/({c}17+{c}18)'),
                      (23, 'RATE  = paid-at-base / actual spend', '{c}19/{c}20'),
                      (24, 'CARE PER DOLLAR = FILL x SHOW x RATE', '{c}21*{c}22*{c}23')]:
    put(ws, f'B{rr}', name, BOLD if rr == 24 else BLACK)
    put(ws, f'C{rr}', '=' + num.format(c='C'), BOLD if rr == 24 else BLACK, '0.0%')
    put(ws, f'D{rr}', '=' + num.format(c='D'), BOLD if rr == 24 else BLACK, '0.0%')
    put(ws, f'E{rr}', f'=(D{rr}-C{rr})*100', BLACK, '+0.0 "pts";-0.0 "pts";0.0')
put(ws, 'B25', 'Check: bridge CPD = identity CPD', NOTE)
put(ws, 'D25', '=ROUND(D24-H12,6)', NOTE, '0.000000')
header(ws, 27, ['', 'Capacity created (not in CPD above - it absorbs growth without new hires)', 'Hrs/wk', '', '', '', '', '', ''])
put(ws, 'B28', '2-miss rule: reserved prime-time hours released from families on a miss streak', BLACK)
put(ws, 'C28', f'=Families!$D${9}*(1-{ref["Attendance of released 2-miss-streak slots if kept (baseline)"]})', BLACK, HRS)
put(ws, 'B29', 'Idle contracted RD hours still available after levers 2, 5, 6', BLACK)
put(ws, 'C29', f'=MAX(0,Economics!$F$5-{MOVED}-E12/{RD_RATE})', BLACK, HRS)
put(ws, 'B30', 'Each +10 care hrs/wk of growth landing in that idle time adds (cents of CPD)', BLACK)
put(ws, 'C30', f'=10*{RD_RATE}/F12*100', BLACK, '+0.0')
put(ws, 'B31', 'Hiring gate: no new contracted RD offers while contracted RD utilisation < 80%', NOTE)
ws.cell(row=31, column=2).alignment = WRAP

# ============================================================ SCORECARD
ws = sheet('Scorecard', 'Scorecard - the three numbers we run clinical ops on',
           'CPD = efficiency (the headline). Quality Start = speed/growth guardrail. Show-Rate Lift = clinician skill. Formulas; blue = measured.')
ws.column_dimensions['A'].width = 46
for c in 'BCDEFGH':
    ws.column_dimensions[c].width = 13
ws.column_dimensions['F'].width = 62
put(ws, 'A4', '1. CARE PER DOLLAR (CPD)', Font(name=FONT, bold=True, size=12))
put(ws, 'A5', 'Cents of clinical care delivered - sessions + messaging, valued at contracted rates - per $1 of clinician pay. 100 = every paid dollar buys care at contract price.', NOTE)
header(ws, 6, ['Metric', 'All', 'RD', 'MD', '90-day target', 'What moves it (maps to the 3 opportunities)'])


def seg_sum(col, t=None):
    return f'SUM({crange(col)})' if t is None else f'SUMIFS({crange(col)},{crange("B")},"{t}")'


for j, t in enumerate([None, 'RD', 'MD']):
    c = 'BCD'[j]
    W_, X_, Y_, P_ = (seg_sum(k, t) for k in 'WXYP')
    put(ws, f'{c}7', f'={W_}/{P_}', BOLD, '0.0%')
    put(ws, f'{c}8', f'=({W_}+{X_})/{Y_}', BLACK, '0.0%')
    put(ws, f'{c}9', f'={W_}/({W_}+{X_})', BLACK, '0.0%')
    put(ws, f'{c}10', f'={Y_}/{P_}', BLACK, '0.0%')
    put(ws, f'{c}11', f'={c}8*{c}9*{c}10', NOTE, '0.0%')
    put(ws, f'{c}12', f'={P_}', GREEN, USD)
labels = [('CARE PER DOLLAR = FILL x SHOW x RATE', '=Impact!D24',
           'The one number. Fell from 75c (w/c 6 Jul) to ~66c (Sep) as contracted hours outgrew demand.'),
          ('FILL - paid time with a family booked in it', '=Impact!D21',
           'Opp 1 idle bench: contracted-first routing, hiring gate, ghost contracts, instant refill, absence cover.'),
          ('SHOW - booked-and-paid time that became care', '=Impact!D22',
           'Opp 2 slot leakage: 2-miss rule, 72h confirm-to-keep, first-MD-visit no-show programme.'),
          ('RATE - spend bought at contracted prices', '=Impact!D23',
           'Opp 3 MD layer: newsvendor contracts for steady hourly MDs; fewer hours sent to hourly RDs.'),
          ('check: FILL x SHOW x RATE', None, 'Identity - equals CPD exactly.'),
          ('Weekly clinician spend $', '=Impact!D20', '')]
for i, (lab, tgt, why) in enumerate(labels):
    rr = 7 + i
    put(ws, f'A{rr}', lab, BOLD if i == 0 else BLACK)
    if tgt:
        put(ws, f'E{rr}', tgt, GREEN, USD if rr == 12 else '0.0%')
    c = ws.cell(row=rr, column=6, value=why)
    c.font = NOTE
    c.alignment = WRAP
    ws.row_dimensions[rr].height = 26

cpdw = pd.read_csv(os.path.join(TAB, 'cpd_weekly.csv'))
header(ws, 14, ['CPD by week (full weeks)', 'CPD', 'FILL', 'SHOW', 'RATE', 'Care hrs/wk'])
for i, v in cpdw.iterrows():
    rr = 15 + i
    put(ws, f'A{rr}', v.wk, BLUE)
    for c, k in zip('BCDE', ['CPD', 'FILL', 'SHOW', 'RATE']):
        put(ws, f'{c}{rr}', round(float(v[k]), 4), BLUE, '0.0%')
    put(ws, f'F{rr}', round(float(v.care_h), 1), BLUE, HRS)
wlast = 15 + len(cpdw) - 1
put(ws, f'A{wlast + 1}', 'Weekly values computed in analysis.py (July messaging uses August rates - no July message data).', NOTE)

q0 = wlast + 3
put(ws, f'A{q0}', '2. QUALITY START RATE (QS%)', Font(name=FONT, bold=True, size=12))
put(ws, f'A{q0 + 1}', 'Share of families who book a first MD visit and have their first RD session DELIVERED within 8 days of that booking (the 1-4 + 1-4 day promise). Like a quality start in baseball: a binary bar that captures conversion AND speed.', NOTE)
header(ws, q0 + 2, ['Driver', 'Today (measured)', '90-day target', 'Conditional QS', '', 'Why it matters'])
qm = M['qs_model']
put(ws, f'A{q0 + 3}', 'P(first MD visit kept on first booking)', BLACK)
put(ws, f'B{q0 + 3}', qm['p_first_try'], BLUE, PCT)
put(ws, f'C{q0 + 3}', f'={ref["Target: first MD visit kept on first booking"]}', GREEN, PCT)
put(ws, f'A{q0 + 4}', 'P(RD session booked | MD visit kept)', BLACK)
put(ws, f'B{q0 + 4}', qm['p_rd_booked'], BLUE, PCT)
put(ws, f'C{q0 + 4}', f'={ref["Target: RD session booked after MD visit"]}', GREEN, PCT)
put(ws, f'A{q0 + 5}', 'P(first RD session <=4 days after MD visit)', BLACK)
put(ws, f'B{q0 + 5}', qm['p_fast'], BLUE, PCT)
put(ws, f'C{q0 + 5}', f'={ref["Target: first RD session <=4 days after MD visit"]}', GREEN, PCT)
put(ws, f'A{q0 + 6}', 'QS | kept first visit, hand-off <=4 days', BLACK)
put(ws, f'D{q0 + 6}', qm['qs_given_fast'], BLUE, PCT)
put(ws, f'A{q0 + 7}', 'QS | kept first visit, hand-off >4 days', BLACK)
put(ws, f'D{q0 + 7}', qm['qs_given_slow'], BLUE, PCT)
put(ws, f'A{q0 + 8}', 'QS | first MD visit missed / rebooked', BLACK)
put(ws, f'D{q0 + 8}', qm['qs_given_not_first'], BLUE, PCT)
qs_f = '={c}{a}*{c}{b}*({c}{f}*$D${x}+(1-{c}{f})*$D${y})+(1-{c}{a})*$D${z}'
put(ws, f'A{q0 + 9}', 'QUALITY START RATE (driver model)', BOLD)
for c in 'BC':
    put(ws, f'{c}{q0 + 9}', qs_f.format(c=c, a=q0 + 3, b=q0 + 4, f=q0 + 5, x=q0 + 6, y=q0 + 7, z=q0 + 8), BOLD, PCT)
put(ws, f'A{q0 + 10}', 'QS measured directly (check)', NOTE)
put(ws, f'B{q0 + 10}', M['csr']['csr8'], BLUE, PCT)
why = [('Median days from first MD booking to first RD session', M['csr']['median_days_to_care'], '0.0'),
       ('Share of MD-booking families who ever start RD care', M['csr']['ever_started'], PCT),
       ('Ever start care if first RD session <=4 days after MD visit', M['families_gained']['start_fast'], PCT),
       ('Ever start care if first RD session >4 days after MD visit', M['families_gained']['start_slow'], PCT),
       ('Each extra day of hand-off: change in P(ever start care)', M['start_rate_per_day'], '+0.0%;-0.0%'),
       ('Families reaching an RD booking per week', M['families_gained']['rd_booked_per_wk'], HRS)]
for i, (lab, val, fmt) in enumerate(why):
    put(ws, f'A{q0 + 12 + i}', lab, BLACK)
    put(ws, f'B{q0 + 12 + i}', val, BLUE, fmt)
g0 = q0 + 12 + len(why)
put(ws, f'A{g0}', 'Extra families starting care per week from faster hand-off', BOLD)
put(ws, f'B{g0}', f'=B{g0 - 1}*MAX(0,C{q0 + 5}-B{q0 + 5})*(B{q0 + 14}-B{q0 + 15})', BOLD, HRS)
put(ws, f'A{g0 + 1}', '... per year', BLACK)
put(ws, f'B{g0 + 1}', f'=B{g0}*{WPY}', BLACK, INT)
put(ws, f'F{q0 + 3}', 'A family that waits >10 days for its first RD session attends it ~49% of the time (vs 76% within 2 days) and only 67-74% ever start care (vs 95%). '
                      'Speed is growth: the same acquisition spend yields more families in care.', NOTE)
ws[f'F{q0 + 3}'].alignment = WRAP
ws.merge_cells(f'F{q0 + 3}:F{q0 + 8}')

s0 = g0 + 3
put(ws, f'A{s0}', '3. SHOW-RATE LIFT (SRL) - clinician skill stat', Font(name=FONT, bold=True, size=12))
put(ws, f'A{s0 + 1}', 'RD kid-session attendance minus what the same families would be expected to show (same tenure bucket x ET time band x month). Isolates what the RD controls from how many families routing sends them - the FIP idea. Spread (sd 7.5 pts) is ~2.5x what chance alone produces.', NOTE)
header(ws, s0 + 2, ['RD (>=100 kid sessions)', 'SRL (pts)', 'Sessions above expected per 100 booked', 'Utilisation (run-rate)', 'Engagement', 'Routing / coaching call'])
srl = pd.read_csv(os.path.join(TAB, 'rd_show_rate_lift.csv'), index_col=0).sort_values('lift', ascending=False)
for i, (pid, v) in enumerate(srl.iterrows()):
    rr = s0 + 3 + i
    put(ws, f'A{rr}', pid, BLUE)
    put(ws, f'B{rr}', round(float(v.lift), 4), BLUE, '+0.0%;-0.0%;0.0%')
    put(ws, f'C{rr}', f'=B{rr}*100', BLACK, '+0.0;-0.0;0.0')
    put(ws, f'D{rr}', f'=IFERROR({cl(pid, "L")},"")', GREEN, PCT)
    put(ws, f'E{rr}', v.eng, BLUE)
    put(ws, f'F{rr}', f'=IF(AND(B{rr}>=0.05,E{rr}="Contracted",D{rr}<0.85),"Route new families here first",'
                      f'IF(B{rr}<=-0.1,"Pause new families; pair with a top-quartile RD",IF(AND(E{rr}="Contracted",D{rr}<0.7),"Priority routing","Normal")))', BLACK)
ws.freeze_panes = 'A4'

# ============================================================ KPIs
ws = sheet('KPIs', 'Weekly operating dashboard', 'Reviewed every Monday. Tier 1 = the three numbers. Tier 2 = CPD slash line. Tier 3 = the operational drivers owners act on.')
cols = ['Tier', 'KPI', 'Definition', 'Baseline', '90-day target', 'Trigger -> action', 'Owner']
header(ws, 4, cols, [8, 32, 50, 11, 11, 54, 14])
kpis = [
    ('1', 'CARE PER DOLLAR (CPD)', 'Care value (session + messaging hrs x contracted rate) / clinician pay', '=Scorecard!B7', '=Scorecard!E7', 'Down 2 weeks running -> read the slash line to see which leak moved', 'CoS', '0.0%'),
    ('1', 'QUALITY START RATE (QS%)', 'First RD session delivered <=8 days after first MD booking', '=Scorecard!B{}'.format(q0 + 10), '=Scorecard!C{}'.format(q0 + 9), 'Never trade QS for CPD: any CPD gain that drops QS is rolled back', 'CoS / Growth', PCT),
    ('1', 'RDs with Show-Rate Lift below -10 pts', 'Count of RDs whose tenure-adjusted attendance is 10+ pts below expected', '=COUNTIF(Scorecard!B{}:B{},"<=-0.1")'.format(s0 + 3, s0 + 3 + len(srl) - 1), 0, 'Pause new families; pair with a top-quartile RD for 4 weeks', 'Clinical Lead', '#,##0'),
    ('2', 'FILL', '(care + missed) / paid hours, value-weighted', '=Scorecard!B8', '=Scorecard!E8', '<85% -> routing / refill problem', 'Clinical Ops', '0.0%'),
    ('2', 'SHOW', 'care / (care + paid no-shows & late cancels)', '=Scorecard!B9', '=Scorecard!E9', '<86% -> miss-streak queue, confirmations', 'Care Ops', '0.0%'),
    ('2', 'RATE', 'spend at contracted prices / actual spend', '=Scorecard!B10', '=Scorecard!E10', '<95% -> hourly mix too high for current bench', 'Clinical Ops', '0.0%'),
    ('3', 'Contracted RD utilisation', '(delivered + messaging hrs) / contracted hrs, trailing 2 wks', '=Economics!B21', 0.85, '<80% -> hiring gate closed; >100% for 3 wks -> raise that contract', 'Clinical Ops', PCT),
    ('3', 'New families routed to contracted RDs', 'Share of first RD sessions booked with a contracted RD (week of 14 Sep)', '=Routing!B15/(Routing!B15+Routing!C15)', 0.9, '<90% while contracted <85% -> fix booking rule', 'Clinical Ops', PCT),
    ('3', 'Refill rate of >24h cancellations', 'Cancelled-with-notice slots re-used / all such cancellations', '=Slots!B13', f'={ref["Target refill rate of >24h-notice RD cancellations"]}', '<50% -> check offer engine / waiting-list depth', 'Care Ops', PCT),
    ('3', 'Families on a 2+ miss streak holding a reserved slot', 'Kid sessions/wk booked for families who missed their last 2+', f'=Families!B{9}', 0, 'Any -> slot released within 24h, family moved to Flex', 'Care Ops', HRS),
    ('3', 'Uncovered clinician-absence hours', 'Booked RD hrs/wk cancelled on whole-day clinician absences', f'={SLOT["Clinician absence"]}', 0, 'PTO without 14-day notice -> manager review; buddy RD covers', 'Clinical Ops', HRS),
    ('3', 'First-MD-visit show rate', 'Delivered / scheduled first visits', '=1-FrontDoor!B5-FrontDoor!B6', 0.85, '<80% -> reminder / confirmation audit', 'Growth', PCT),
    ('3', 'MD visit -> first RD <=4 days', 'Share of new families', '=FrontDoor!B12', f'={ref["Target: first RD session <=4 days after MD visit"]}', '<70% -> RD-initial slot supply in next 4 days; MD booking behaviour', 'Care Ops', PCT),
    ('3', 'Parent check-in coverage', 'Established families with >=1 parent session in window', '=1-Families!B23', 0.8, 'Low RD -> move parent sessions into school-day hours (off-peak)', 'Clinical Lead', PCT),
    ('3', 'Sessions not finalized', 'Past sessions still In draft', M['facts']['past_in_draft'], 0, '>72h -> clinician list to managers daily', 'Clinical Ops', '#,##0'),
    ('3', 'Contracted clinicians with 0 sessions in 14 days', 'Roster vs sessions', 4, 0, 'Immediate payroll / roster review', 'Finance', '#,##0'),
]
for i, (tier, k, d, base, tgt, act, own, fmt) in enumerate(kpis):
    rr = 5 + i
    vals = [tier, k, d, base, tgt, act, own]
    for j, val in enumerate(vals, 1):
        c = ws.cell(row=rr, column=j, value=val)
        c.alignment = WRAP
        if j in (4, 5):
            c.font = GREEN if isinstance(val, str) and val.startswith('=') else BLUE
            c.number_format = fmt
        else:
            c.font = BOLD if tier == '1' and j == 2 else BLACK
    if tier == '1':
        for j in range(1, 8):
            ws.cell(row=rr, column=j).fill = GREY
    ws.row_dimensions[rr].height = 34
ws.freeze_panes = 'A5'

assert wb['Routing']['A15'].value == '2026-09-14', wb['Routing']['A15'].value
wb.move_sheet('Scorecard', offset=-(len(wb.sheetnames) - 3))
wb.move_sheet('KPIs', offset=-(len(wb.sheetnames) - 4))
wb.move_sheet('Impact', offset=-(len(wb.sheetnames) - 5))


for w in wb.worksheets:
    for row in w.iter_rows():
        for c in row:
            if c.font and c.font.name != FONT:
                c.font = Font(name=FONT, size=c.font.size or 10, bold=c.font.bold, italic=c.font.italic, color=c.font.color)

path = os.path.join(OUT, 'HeyNouri_Capacity_Model.xlsx')
wb.save(path)
print('saved', path)
