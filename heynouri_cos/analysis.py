"""Hey Nouri CoS exercise - capacity & cost exploration.

Reproduces every number in the write-up from the raw workbook.
    python analysis.py [path/to/HeyNouri_CoS_Exercise_Data.xlsx]
Writes output/metrics.json (chart + headline data) and output/tables/*.csv,
which build_model.py turns into the working-model workbook.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'data', 'HeyNouri_CoS_Exercise_Data.xlsx')
OUT = os.path.join(HERE, 'output')
TAB = os.path.join(OUT, 'tables')
os.makedirs(TAB, exist_ok=True)

# ---------------------------------------------------------------- assumptions
CUTOFF = pd.Timestamp('2026-09-21')          # first date with no finalized sessions -> data pulled Mon 21 Sep
RUN_WEEKS = pd.to_datetime(['2026-08-31', '2026-09-07', '2026-09-14'])  # "current run-rate" = last 3 full weeks
FULL_WEEKS_FROM = pd.Timestamp('2026-07-06')
MIN_PER_MSG = 1.5                             # clinician minutes per message sent (sensitivity 1-3 tested)
RATE = {'RD': 45.0, 'MD': 120.0}             # illustrative contracted $/hr; hourly = x1.2
PREMIUM = 1.2
SEP_MSG_DAYS = 20                             # September message counts cover 1-20 Sep
TEST_PATIENT = 'PAT87'                        # placeholder patient booked across 32 clinicians

# ---------------------------------------------------------------- load
x = pd.read_excel(DATA, sheet_name=None)
s = x['Sessions'].copy()
s.columns = ['ptype', 'pid', 'ts', 'stype', 'pat', 'status', 'dur', 'paidmin', 'paidhr']
roster = x['Roster'].copy()
roster.columns = ['pid', 'ptype', 'eng', 'chrs']
msgs = x['Messages'].copy()
msgs.columns = ['pid', 'ptype', 'month', 'sent', 'recv', 'fams']
msgs = msgs.drop_duplicates(['pid', 'month'])

s = s[s.pat != TEST_PATIENT].merge(roster[['pid', 'eng', 'chrs']], on='pid', how='left')
s['past'] = s.ts < CUTOFF
s['d'] = s.ts.dt.normalize()
s['wk'] = s.ts.dt.to_period('W-SUN').dt.start_time
s['dow'] = s.ts.dt.dayofweek
s['h'] = s.ts.dt.hour
s['late'] = (s.status == 'Cancelled') & (s.paidmin > 0)
s['early'] = (s.status == 'Cancelled') & (s.paidmin == 0)
s['initial'] = (((s.stype == 'Kid coaching') & (s.dur == 45)) |
                ((s.stype == 'Parent check-in') & (s.dur == 30)) |
                ((s.stype == 'Medical visit') & (s.dur >= 30)))
s['st'] = np.where(s.status == 'Cancelled', np.where(s.late, 'LateCx', 'EarlyCx'), s.status)
s['ok'] = (s.status == 'Finalized').astype(int)
# past sessions still 'In draft' = held but notes not finalized; treat as delivered at the usual paid minutes
paid_equiv = s[s.status == 'Finalized'].groupby(['stype', 'dur']).paidmin.median()
s['deliv_min'] = np.where(s.status == 'Finalized', s.paidmin,
                          np.where((s.status == 'In draft') & (s.ts < CUTOFF),
                                   [paid_equiv.get((a, b), b) for a, b in zip(s.stype, s.dur)], 0))
s['end'] = s.ts + pd.to_timedelta(s.dur, unit='m')

# clinician-absence days: every session a clinician had that day (>=3) was cancelled
day = s.groupby(['pid', 'd']).agg(n=('ts', 'size'), cx=('status', lambda v: (v == 'Cancelled').mean()))
absent = set(day[(day.n >= 3) & (day.cx == 1)].index)
s['absday'] = [k in absent for k in zip(s.pid, s.d)]

# refill: a cancelled slot overlapped by another non-cancelled session of the same clinician
s = s.sort_values(['pid', 'ts']).reset_index(drop=True)
s['refilled'] = False
for pid, g in s.groupby('pid'):
    act = g[g.status != 'Cancelled']
    a0, a1 = act.ts.values, act.end.values
    for i, row in g[g.status == 'Cancelled'].iterrows():
        s.at[i, 'refilled'] = bool(((a0 < np.datetime64(row.end)) & (a1 > np.datetime64(row.ts))).any())

P = s[s.past & (s.status != 'In draft')]
M = {}  # everything exported for the write-up


def r(v, n=1):
    return None if pd.isna(v) else round(float(v), n)


# ---------------------------------------------------------------- 0. data facts
M['facts'] = {
    'sessions': int(len(x['Sessions'])), 'clinicians': int(roster.shape[0]),
    'patients': int(x['Sessions']['Patient ID'].nunique()),
    'first': str(s.ts.min().date()), 'last': str(s.ts.max().date()), 'cutoff': str(CUTOFF.date()),
    'past_in_draft': int(((s.status == 'In draft') & s.past).sum()),
}

# ---------------------------------------------------------------- 1. clinician-week economics
first_wk = s.groupby('pid').wk.min()
msg_wk = msgs[msgs.month == 'September'].set_index('pid').sent / (SEP_MSG_DAYS / 7)


def clinician_week(weeks, min_per_msg=MIN_PER_MSG):
    X = s[s.wk.isin(weeks)]
    X = X.assign(deliv=X.deliv_min / 60,
                 waste_t=np.where((X.status == 'No show') | X.late, X.dur / 60, 0),
                 waste_paid=np.where((X.status == 'No show') | X.late, X.paidmin / 60, 0),
                 early_h=np.where(X.early, X.dur / 60, 0),
                 undrafted=np.where((X.status == 'In draft') & X.past, X.dur / 60, 0))
    g = X.groupby('pid')[['deliv', 'waste_t', 'waste_paid', 'early_h', 'undrafted']].sum() / len(weeks)
    g = roster.set_index('pid').join(g).fillna(0)
    # contracted pay starts the week of a clinician's first session: prorate new starters in the window
    fw = s.groupby('pid').wk.min().reindex(g.index)
    g['active_share'] = [sum(w >= f for w in weeks) / len(weeks) if pd.notna(f) else 1.0 for f in fw]
    g['chrs_roster'] = g.chrs
    g['chrs'] = g.chrs * g.active_share
    g['msgs_wk'] = msg_wk.reindex(g.index).fillna(0)
    g['msg_h'] = g.msgs_wk * min_per_msg / 60
    c = g.eng == 'Contracted'
    g['prod'] = g.deliv + g.msg_h
    g['util'] = np.where(c, g['prod'] / g.chrs, np.nan)
    g['idle'] = np.where(c, (g.chrs - g['prod'] - g.waste_t).clip(lower=0), 0)
    g['paid_h'] = np.where(c, np.maximum(g.chrs, g['prod'] + g.waste_t), g.deliv + g.waste_paid + g.msg_h)
    g['rate'] = g.ptype.map(RATE) * np.where(c, 1, PREMIUM)
    g['cost'] = g.paid_h * g.rate
    return g


cw = clinician_week(RUN_WEEKS)
cw.to_csv(os.path.join(TAB, 'clinician_runrate.csv'))
tot = cw.groupby(['ptype', 'eng'])[['chrs', 'deliv', 'msg_h', 'waste_t', 'waste_paid', 'idle', 'paid_h', 'cost']].sum()
tot.to_csv(os.path.join(TAB, 'runrate_totals.csv'))
waste_paid_h = (cw.waste_t.where(cw.eng == 'Contracted', cw.waste_paid)).sum()
split = {'Delivered sessions': cw.deliv.sum(), 'Messaging': cw.msg_h.sum(),
         'No-shows & late cancels': waste_paid_h, 'Idle contracted time': cw.idle.sum()}
M['paid_hour_split'] = {k: r(v) for k, v in split.items()}
M['paid_hours_total'] = r(cw.paid_h.sum())
M['cost_total_wk'] = r(cw.cost.sum(), 0)
rdc = cw[(cw.ptype == 'RD') & (cw.eng == 'Contracted')]
M['rd_contracted'] = {'contract_h': r(rdc.chrs.sum()), 'deliv_h': r(rdc.deliv.sum()), 'msg_h': r(rdc.msg_h.sum()),
                      'idle_h': r(rdc.idle.sum()), 'util': r(rdc['prod'].sum() / rdc.chrs.sum(), 3),
                      'n_below_50': int((rdc.util < .5).sum()), 'n_above_100': int((rdc.util > 1).sum()),
                      'idle_cost_wk': r(rdc.idle.sum() * RATE['RD'], 0)}
M['sensitivity_min_per_msg'] = []
for mpm in [1, 1.5, 2, 3]:
    g = clinician_week(RUN_WEEKS, mpm)
    c = g[(g.ptype == 'RD') & (g.eng == 'Contracted')]
    M['sensitivity_min_per_msg'].append({'min_per_msg': mpm, 'util': r(c['prod'].sum() / c.chrs.sum(), 3), 'idle_h': r(c.idle.sum())})

util_list = rdc.sort_values('util')[['chrs', 'util', 'idle']].reset_index()
M['rd_util_by_clinician'] = [{'pid': a.pid, 'chrs': r(a.chrs, 1), 'util': r(a.util, 3), 'idle': r(a.idle)} for a in util_list.itertuples()]

# ghost / ramping contracts
last_seen = s.groupby('pid').ts.max()
fut_active = s[~s.past & (s.status == 'In draft')].groupby('pid').size()
ghost = []
for pid, why in [('MD14', '1 session ever (30 Jul); 0 messages in Sep'),
                 ('RD3', '5 sessions 10-13 Aug, none delivered; none since'),
                 ('RD44', 'last session 5 Sep; nothing booked'),
                 ('RD54', 'every session cancelled from 7 Sep; 0 future bookings')]:
    rr = roster.set_index('pid').loc[pid]
    ghost.append({'pid': pid, 'ptype': rr.ptype, 'chrs': r(rr.chrs, 0), 'why': why,
                  'cost_wk': r(rr.chrs * RATE[rr.ptype], 0)})
M['ghost_contracts'] = ghost
ramp = rdc[first_wk.reindex(rdc.index) >= '2026-09-01']
M['ramp_contracts'] = [{'pid': p, 'chrs': r(v.chrs_roster, 0), 'util': r(v.util, 3)} for p, v in ramp.iterrows()]

# ---------------------------------------------------------------- 2. capacity vs demand trend
F = s[s.past & (s.wk >= FULL_WEEKS_FROM)]
F = F.assign(deliv=F.deliv_min / 60)
wk = F.groupby(['wk', 'ptype', 'eng']).deliv.sum().unstack([1, 2]).fillna(0)
wk.columns = [f'{a}_{b}' for a, b in wk.columns]
cap = pd.DataFrame({w: roster[roster.eng == 'Contracted'].set_index('pid').join(first_wk.rename('fw'))
                    .query('fw <= @w').groupby('ptype').chrs.sum() for w in wk.index}).T.fillna(0)
wk['RD_contract_capacity'] = cap['RD']
wk['MD_contract_capacity'] = cap['MD']
wk['RD_contracted_session_util'] = wk['RD_Contracted'] / wk['RD_contract_capacity']
wk.to_csv(os.path.join(TAB, 'weekly_trend.csv'))
M['weekly'] = [{'wk': str(i.date()), 'rd_cap': r(v.RD_contract_capacity), 'rd_c': r(v.RD_Contracted),
                'rd_h': r(v.RD_Hourly), 'md_c': r(v.MD_Contracted), 'md_h': r(v.MD_Hourly),
                'util': r(v.RD_contracted_session_util, 3)} for i, v in wk.iterrows()]

# new RD families routed to contracted vs hourly
K = s[s.stype == 'Kid coaching'].sort_values('ts')
firstk = K.groupby('pat').head(1)
firstk = firstk[firstk.initial]
route = firstk.groupby(['wk', 'eng']).size().unstack().fillna(0)
route = route[(route.index >= FULL_WEEKS_FROM) & (route.index <= '2026-09-21')]
route['hourly_share'] = route.Hourly / route.sum(axis=1)
route.to_csv(os.path.join(TAB, 'new_family_routing.csv'))
M['new_to_hourly_since_0831'] = int(firstk[(firstk.ts >= '2026-08-31') & (firstk.eng == 'Hourly')].shape[0])
M['routing'] = [{'wk': str(i.date()), 'contracted': int(v.Contracted), 'hourly': int(v.Hourly),
                 'hourly_share': r(v.hourly_share, 3)} for i, v in route.iterrows()]
recent_new = firstk[firstk.ts >= '2026-08-31'].groupby('pid').size()
starved = rdc[(rdc.util < .6) & (recent_new.reindex(rdc.index).fillna(0) == 0) & (first_wk.reindex(rdc.index) < '2026-08-15')]
M['starved_rds'] = sorted(starved.index.tolist())
fwd = s[(s.wk == '2026-09-21') & (s.status == 'In draft') & (s.ptype == 'RD')]
fb = fwd.groupby('eng').dur.sum() / 60
M['next_week'] = {'contracted_booked_h': r(fb.get('Contracted', 0)), 'hourly_booked_h': r(fb.get('Hourly', 0)),
                  'contracted_booked_share_of_contract': r(fb.get('Contracted', 0) / rdc.chrs.sum(), 3)}
panel = s[s.ptype == 'RD'].groupby(['wk', 'eng']).pat.nunique().unstack()
M['hourly_panel'] = {'wk_0914': int(panel.loc['2026-09-14', 'Hourly']), 'wk_0921': int(panel.loc['2026-09-21', 'Hourly'])}

# time-of-day profile: idle contracted RDs vs hourly RDs (school period)
T = s[(s.ptype == 'RD') & (s.ts >= '2026-08-24') & s.past]
T = T.assign(band=pd.cut(T.h, [0, 15, 18, 21, 24], right=False, labels=['before 3pm', '3-6pm', '6-9pm', '9pm+']))
low = rdc[rdc.util < .6].index
grp = np.where(T.eng == 'Hourly', 'Hourly RDs', np.where(T.pid.isin(low), 'Contracted RDs <60% utilised', 'Other contracted RDs'))
tod = pd.crosstab(grp, T.band, normalize='index')
tod.to_csv(os.path.join(TAB, 'time_of_day_profile.csv'))
M['time_of_day'] = {k: {c: r(v, 3) for c, v in row.items()} for k, row in tod.iterrows()}

# ---------------------------------------------------------------- 3. RD slot waterfall (run-rate)
X = s[s.wk.isin(RUN_WEEKS) & (s.ptype == 'RD')]


def cat(row):
    if row.status in ('Finalized', 'In draft'):
        return 'Delivered'
    if row.absday:
        return 'Clinician absence'
    if row.status == 'No show':
        return 'No-show'
    if row.late:
        return 'Late cancel (<24h)'
    return 'Early cancel, refilled' if row.refilled else 'Early cancel, never refilled'


X = X.assign(cat=X.apply(cat, axis=1))
wf = X.groupby('cat').agg(sessions=('ts', 'size'), booked_h=('dur', 'sum'))
wf['sessions'] /= len(RUN_WEEKS)
wf['booked_h'] = wf.booked_h / 60 / len(RUN_WEEKS)
wf['share'] = wf.booked_h / wf.booked_h.sum()
wf.to_csv(os.path.join(TAB, 'rd_slot_waterfall.csv'))
M['waterfall'] = {k: {'h': r(v.booked_h), 'sessions': r(v.sessions, 0), 'share': r(v.share, 3)} for k, v in wf.iterrows()}

RP = P[P.ptype == 'RD']
cx = RP[RP.status == 'Cancelled']
M['refill'] = {'early': r(cx[cx.early].refilled.mean(), 3), 'late': r(cx[cx.late].refilled.mean(), 3)}
M['rd_status_mix'] = {k: r(v, 3) for k, v in RP.st.value_counts(normalize=True).items()}
M['absence_share_of_cancels'] = r(cx.absday.mean(), 3)

# RD54 departure
x54 = s[s.pid == 'RD54']
p54 = x54.pat.unique()
rehomed = s[s.pat.isin(p54) & (s.ptype == 'RD') & (s.pid != 'RD54') & (s.ts >= '2026-09-01')].pat.nunique()
M['rd54'] = {'families': int(len(p54)), 'rehomed': int(rehomed)}

# ---------------------------------------------------------------- 4. family behaviour: predictability
KP = s[(s.stype == 'Kid coaching') & s.past & (s.status != 'In draft')].sort_values('ts').copy()
KP['okc'] = np.where(KP.absday, np.nan, KP.ok)
g = KP.groupby('pat')
KP['k'] = g.cumcount()
KP['prior_n'] = g.okc.transform(lambda v: v.notna().cumsum().shift().fillna(0))
KP['prior_att'] = g.okc.transform(lambda v: v.fillna(0).cumsum().shift() / v.notna().cumsum().shift())


def streak(v):
    out, run = [], 0
    for val in v:
        out.append(run)
        if np.isnan(val):
            continue
        run = run + 1 if val == 0 else 0
    return pd.Series(out, index=v.index)


KP['prior_streak'] = g.okc.transform(streak)
Kc = KP[~KP.absday]
st_tab = Kc.groupby(Kc.prior_streak.clip(upper=5)).ok.agg(['mean', 'size'])
M['p_attend_after_streak'] = [{'misses': int(i), 'p': r(v['mean'], 3), 'n': int(v['size'])} for i, v in st_tab.iterrows()]

f8 = Kc.groupby('pat').filter(lambda d: len(d) >= 8)
f8 = f8.assign(k2=f8.groupby('pat').cumcount())
e = f8[f8.k2 < 4].groupby('pat').ok.mean()
l = f8[(f8.k2 >= 4) & (f8.k2 < 8)].groupby('pat').ok.mean()
M['first4_next4_corr'] = r(pd.concat([e, l], axis=1).corr().iloc[0, 1], 2)

Y = Kc[Kc.wk.isin(RUN_WEEKS)].copy()
Y['tier'] = np.select([Y.prior_n < 4, Y.prior_streak >= 2, Y.prior_att < .5, Y.prior_att < .75],
                      ['New (<4 prior sessions)', 'On a 2+ miss streak', 'History <50% attendance', 'History 50-75%'],
                      'History >=75%')
tier = Y.groupby('tier').agg(sessions=('ok', 'size'), att=('ok', 'mean'), booked_h=('dur', 'sum'))
tier['sessions'] /= len(RUN_WEEKS)
tier['booked_h'] = tier.booked_h / 60 / len(RUN_WEEKS)
tier['undeliv_h'] = tier.booked_h * (1 - tier.att)
tier['share_sessions'] = tier.sessions / tier.sessions.sum()
tier['share_undeliv'] = tier.undeliv_h / tier.undeliv_h.sum()
tier.to_csv(os.path.join(TAB, 'family_tiers_out_of_sample.csv'))
M['tiers'] = {k: {kk: r(vv, 3) for kk, vv in v.items()} for k, v in tier.iterrows()}

pa = Kc.groupby('pat').agg(n=('ok', 'size'), att=('ok', 'mean'))
pa = pa[pa.n >= 6]
lost = Kc[Kc.pat.isin(pa.index)].groupby('pat').ok.apply(lambda v: (1 - v).sum())
M['low_attenders'] = {'share_families_le50': r((pa.att <= .5).mean(), 3),
                      'share_missed_from_le50': r(lost[pa.att <= .5].sum() / lost.sum(), 3)}

# school-year effect on midday slots
Kc2 = Kc.assign(period=np.where(Kc.ts >= '2026-08-24', 'school', 'summer'))
mid = Kc2[(Kc2.h >= 11) & (Kc2.h < 14)].groupby('period').ok.mean()
M['midday_attendance'] = {'summer': r(mid['summer'], 3), 'school': r(mid['school'], 3)}

# parent check-ins
kid = RP[RP.stype == 'Kid coaching'].groupby('pat').agg(kn=('ts', 'size'), katt=('ok', 'mean'))
par = RP[RP.stype == 'Parent check-in'].groupby('pat').size().rename('pn')
kp = kid.join(par).fillna(0)
kp = kp[kp.kn >= 6]
M['parent'] = {'share_no_parent_session': r((kp.pn == 0).mean(), 3),
               'kid_att_with_parent': r(kp[kp.pn > 0].katt.mean(), 3),
               'kid_att_without_parent': r(kp[kp.pn == 0].katt.mean(), 3),
               'share_parent_in_peak': r(((RP.stype == 'Parent check-in') & RP.h.between(15, 20)).sum() / (RP.stype == 'Parent check-in').sum(), 3)}

# RD quality: tenure / time-slot / month adjusted attendance lift
Q = Kc.copy()
Q['kb'] = pd.cut(Q.k, [-1, 0, 3, 7, 11, 100]).astype(str)
Q['hb'] = pd.cut(Q.h, [0, 15, 18, 21, 24], right=False).astype(str)
Q['mo'] = Q.ts.dt.month
Q['exp'] = Q.groupby(['kb', 'hb', 'mo']).ok.transform('mean')
qa = Q.groupby('pid').agg(n=('ok', 'size'), att=('ok', 'mean'), exp=('exp', 'mean'))
qa['lift'] = qa.att - qa.exp
qa = qa[qa.n >= 100].join(roster.set_index('pid')[['eng']]).join(cw[['util']])
qa.sort_values('lift').to_csv(os.path.join(TAB, 'rd_attendance_lift.csv'))
p_ = np.average(qa.att, weights=qa.n)
M['rd_lift'] = {'min': r(qa.lift.min(), 3), 'max': r(qa.lift.max(), 3), 'sd': r(qa.lift.std(), 3),
                'noise_sd': r(np.sqrt(p_ * (1 - p_) / qa.n).mean(), 3),
                'rows': [{'pid': i, 'lift': r(v.lift, 3), 'util': r(v.util, 3), 'eng': v.eng} for i, v in qa.sort_values('lift').iterrows()]}

# messaging
aug = msgs[msgs.month == 'August'].set_index('pid')
aug_rd = aug[aug.ptype == 'RD']
dh = s[(s.ts >= '2026-08-01') & (s.ts < '2026-09-01') & (s.status == 'Finalized') & (s.ptype == 'RD')].groupby('pid').paidmin.sum() / 60
mpf = (aug_rd.sent / aug_rd.fams)
att_rd = qa.att.reindex(mpf.index)
M['messaging'] = {'rd_sent_aug': int(aug_rd.sent.sum()), 'rd_session_h_aug': r(dh.sum(), 0),
                  'msg_h_aug_at_assumption': r(aug_rd.sent.sum() * MIN_PER_MSG / 60, 0),
                  'per_family_min': r(mpf[aug_rd.fams >= 10].min()), 'per_family_max': r(mpf[aug_rd.fams >= 10].max()),
                  'corr_with_attendance': r(pd.concat([mpf, att_rd], axis=1).dropna().corr().iloc[0, 1], 2),
                  'md_recv_aug': int(aug[aug.ptype == 'MD'].recv.sum()), 'md_sent_aug': int(aug[aug.ptype == 'MD'].sent.sum())}

# ---------------------------------------------------------------- 5. MD layer & front door
MDs = s[s.ptype == 'MD'].sort_values('ts')
fm = MDs.groupby('pat').head(1)
newp = fm[fm.initial & (fm.ts >= FULL_WEEKS_FROM) & (fm.ts < '2026-09-07')]
Mi = MDs[MDs.pat.isin(newp.pat)]
done = Mi[Mi.status == 'Finalized'].groupby('pat').ts.min()
att_before = Mi.join(done.rename('done'), on='pat')
att_before = att_before[att_before.done.isna() | (att_before.ts <= att_before.done)].groupby('pat').size()
M['md_front_door'] = {'new_families': int(len(newp)), 'completed': r(newp.pat.isin(done.index).mean(), 3),
                      'first_try': r(((att_before == 1) & att_before.index.isin(done.index)).sum() / len(newp), 3)}
MI = P[(P.ptype == 'MD') & P.initial]
M['md_initial_mix'] = {k: r(v, 3) for k, v in MI.st.value_counts(normalize=True).items()}
MR = s[s.wk.isin(RUN_WEEKS) & (s.ptype == 'MD')]
hw = MR[(MR.eng == 'Hourly') & ((MR.status == 'No show') | MR.late)]
M['md_paid_waste_h_wk'] = r(hw.paidmin.sum() / 60 / len(RUN_WEEKS))
mri = MR[MR.initial & (MR.status != 'In draft')]
M['md_initial_runrate'] = {'scheduled_wk': r(len(mri) / len(RUN_WEEKS)), 'noshow_rate': r((mri.status == 'No show').mean(), 3),
                           'late_rate': r(mri.late.mean(), 3)}
M['md_hours_split'] = {'contracted_deliv': r(cw[(cw.ptype == 'MD') & (cw.eng == 'Contracted')].deliv.sum()),
                       'hourly_deliv': r(cw[(cw.ptype == 'MD') & (cw.eng == 'Hourly')].deliv.sum())}
mdt = cw[cw.ptype == 'MD'].groupby('eng').deliv.sum()
M['md_hourly_share'] = r(mdt['Hourly'] / mdt.sum(), 3)

# handoff MD -> first RD
rd_first = K.groupby('pat').ts.min()
first_md = MDs[(MDs.status == 'Finalized') & MDs.initial].groupby('pat').head(1).set_index('pat')[['pid', 'ts']]
H = first_md.join(rd_first.rename('rd'), how='inner')
H['lag'] = (H.rd - H.ts).dt.total_seconds() / 86400
H = H[(H.ts < '2026-09-14') & H.lag.between(0, 60)]
M['handoff'] = {'median_days': r(H.lag.median()), 'within_4': r((H.lag <= 4).mean(), 3), 'over_7': r((H.lag > 7).mean(), 3),
                'hist': [{'d': int(d), 'n': int(n)} for d, n in H.lag.round().clip(upper=21).value_counts().sort_index().items()]}
hm = H.groupby('pid').lag.agg(n='size', med='median', within4=lambda v: (v <= 4).mean())
hm = hm[hm.n >= 20].sort_values('within4')
hm.to_csv(os.path.join(TAB, 'handoff_by_md.csv'))
M['handoff_by_md'] = [{'pid': i, 'n': int(v.n), 'median': r(v.med), 'within4': r(v.within4, 3)} for i, v in hm.iterrows()]

fu = MDs[(MDs.status == 'Finalized')].copy()
fu['gap'] = fu.groupby('pat').ts.diff().dt.total_seconds() / 86400
M['md_followup_median_gap'] = r(fu[~fu.initial].gap.median())

# ---------------------------------------------------------------- 6. contract sizing (newsvendor)
# Contract hour costs c; if unused we still pay c. Hourly hour costs 1.2c. Contract the h-th hour only if
# P(demand >= h) >= 1/1.2 = 83%  ->  guaranteed hours = 17th percentile of weekly productive hours.
CRIT = 1 - 1 / PREMIUM
W = s[s.past & (s.wk >= '2026-08-03') & (s.wk <= '2026-09-14')]
W = W.assign(paid=np.where((W.status == 'Finalized') | (W.status == 'No show') | W.late, W.paidmin / 60, 0))
wkh = W.groupby(['pid', 'wk']).paid.sum().unstack().fillna(0)
wkh = wkh.add(msg_wk.reindex(wkh.index).fillna(0) * MIN_PER_MSG / 60, axis=0)
tenure_ok = first_wk.reindex(wkh.index) <= '2026-08-03'
# drop PTO / absence weeks (< 30% of the clinician's median week) before taking the percentile
work = wkh.where(wkh.ge(0.3 * wkh.median(axis=1), axis=0))
cs = pd.DataFrame({'mean_h': work.mean(axis=1), 'p17_h': work.quantile(CRIT, axis=1),
                   'weeks_used': work.notna().sum(axis=1), 'pto_weeks': (work.isna()).sum(axis=1)})
cs = roster.set_index('pid').join(cs, how='inner')
cs['tenure_ok'] = tenure_ok
cs['newsvendor_contract_h'] = np.floor(cs.p17_h).where(cs.tenure_ok & (cs.mean_h >= 5))
cs.to_csv(os.path.join(TAB, 'contract_sizing.csv'))
work.columns = [c.strftime('%Y-%m-%d') for c in work.columns]
work.to_csv(os.path.join(TAB, 'contract_weekly_hours.csv'))
M['critical_ratio'] = r(CRIT, 3)


# ---------------------------------------------------------------- 7. KEY METRICS
# (a) CARE PER DOLLAR (CPD) = care delivered, valued at contracted base rates / clinician spend
#     care = delivered session paid hours + messaging hours. Exact identity:
#     CPD = FILL x SHOW x RATE
#       FILL = (care + missed) / paid hours      share of paid time with a family booked in it at session time
#                                                (idle contracted time and un-refilled >24h cancels lower it)
#       SHOW = care / (care + missed)            share of that booked-and-paid time that became care
#                                                (no-shows and <24h cancels lower it)
#       RATE = base-rate cost / actual cost      share of spend bought at contracted rates (hourly premium lowers it)
#     every quantity is value-weighted by the contracted base rate of the clinician type (an MD hour > an RD hour)
msg_aug = msgs[msgs.month == 'August'].set_index('pid').sent / (31 / 7)


def cpd_parts(g):
    base = g.ptype.map(RATE)
    prem = np.where(g.eng == 'Contracted', 1, PREMIUM)
    C = (g.care * base).sum()
    Mv = (g.missed * base).sum()
    B = (g.paid * base).sum()
    S = (g.paid * base * prem).sum()
    return {'CPD': C / S, 'FILL': (C + Mv) / B, 'SHOW': C / (C + Mv), 'RATE': B / S,
            'care_value': C, 'missed_value': Mv, 'idle_value': B - C - Mv, 'base_value': B, 'spend': S,
            'care_h': g.care.sum(), 'paid_h': g.paid.sum()}


g = cw.copy()
g['care'] = g.deliv + g.msg_h
g['missed'] = np.where(g.eng == 'Contracted', g.waste_t, g.waste_paid)
g['paid'] = g.paid_h
M['cpd_runrate'] = {k: r(v, 4) for k, v in cpd_parts(g).items()}
by_type = {}
for t in ['RD', 'MD']:
    by_type[t] = {k: r(v, 4) for k, v in cpd_parts(g[g.ptype == t]).items()}
M['cpd_by_type'] = by_type

rows = []
for w in sorted(s[s.past & (s.wk >= FULL_WEEKS_FROM)].wk.unique()):
    X = s[s.wk == w]
    X = X.assign(deliv=X.deliv_min / 60,
                 missed=np.where((X.status == 'No show') | X.late, np.where(X.eng == 'Contracted', X.dur, X.paidmin), 0) / 60)
    gw = X.groupby('pid')[['deliv', 'missed']].sum()
    gw = roster.set_index('pid').join(gw).fillna({'deliv': 0, 'missed': 0})
    mw = msg_wk if w >= pd.Timestamp('2026-08-31') else msg_aug   # no July message data: August rate used as proxy
    gw['care'] = gw.deliv + mw.reindex(gw.index).fillna(0) * MIN_PER_MSG / 60
    c = gw.eng == 'Contracted'
    gw = gw[~c | (first_wk.reindex(gw.index) <= w)]
    c = gw.eng == 'Contracted'
    gw['paid'] = np.where(c, np.maximum(gw.chrs, gw.care + gw.missed), gw.care + gw.missed)
    d = cpd_parts(gw)
    d['wk'] = str(pd.Timestamp(w).date())
    rows.append(d)
cpdw = pd.DataFrame(rows).set_index('wk')
cpdw.to_csv(os.path.join(TAB, 'cpd_weekly.csv'))
M['cpd_weekly'] = [{'wk': i, **{k: r(v[k], 4) for k in ['CPD', 'FILL', 'SHOW', 'RATE']}, 'spend': r(v.spend, 0), 'care_h': r(v.care_h)}
                   for i, v in cpdw.iterrows()]

# (b) CARE START RATE (CSR-8): share of families who book a first MD visit and have their first RD session
#     DELIVERED within 8 days of that first scheduled MD visit (= the 1-4 + 1-4 day promise, back to back).
#     Components: MD first-try show x hand-off <=4 days x first RD session attended.
MDs_ = s[s.ptype == 'MD'].sort_values('ts')
fm_ = MDs_.groupby('pat').head(1)
coh = fm_[fm_.initial & (fm_.ts >= FULL_WEEKS_FROM) & (fm_.ts < CUTOFF - pd.Timedelta(days=8))].set_index('pat')[['ts', 'wk']]
md_ok = MDs_[(MDs_.status == 'Finalized') & MDs_.initial].groupby('pat').ts.min()
kid = s[s.stype == 'Kid coaching'].sort_values('ts')
rd_first_any = kid.groupby('pat').ts.min()
rd_first_ok = kid[kid.status == 'Finalized'].groupby('pat').ts.min()
coh = coh.join(md_ok.rename('md_ok')).join(rd_first_any.rename('rd_sched')).join(rd_first_ok.rename('rd_ok'))
coh = coh[~(coh.rd_sched < coh.ts)]                      # drop families already in RD care
coh['dtc'] = (coh.rd_ok - coh.ts).dt.total_seconds() / 86400
coh['csr8'] = coh.dtc <= 8
coh['md_first_try'] = (coh.md_ok - coh.ts).dt.total_seconds() < 3600
coh['handoff'] = (coh.rd_sched - coh.md_ok).dt.total_seconds() / 86400
first_rd_row = kid.groupby('pat').head(1).set_index('pat')
coh['rd_first_show'] = first_rd_row.status.reindex(coh.index) == 'Finalized'
ho = coh[coh.md_ok.notna() & coh.rd_sched.notna()]
M['csr'] = {'families': int(len(coh)), 'csr8': r(coh.csr8.mean(), 3), 'csr14': r((coh.dtc <= 14).mean(), 3),
            'ever_started': r(coh.rd_ok.notna().mean(), 3),
            'median_days_to_care': r(coh.dtc.median()),
            'md_first_try': r(coh.md_first_try.mean(), 3),
            'handoff_le4': r((ho.handoff <= 4).mean(), 3),
            'rd_first_show': r(ho.rd_first_show.mean(), 3)}
coh.to_csv(os.path.join(TAB, 'new_family_cohort.csv'))
# driver model: QS rate by (MD kept on first booking) x (hand-off <= 4 days) x (first RD session attended)
dm = coh.copy()
dm['md_first'] = dm.md_first_try
dm['fast'] = dm.handoff <= 4
dm['show1'] = dm.rd_first_show
cells = dm.groupby(['md_first', 'fast', 'show1']).csr8.agg(['mean', 'size']).reset_index()
cells.to_csv(os.path.join(TAB, 'qs_driver_cells.csv'), index=False)
csr_w = coh.groupby('wk').csr8.agg(['mean', 'size'])
M['csr_weekly'] = [{'wk': str(i.date()), 'csr8': r(v['mean'], 3), 'n': int(v['size'])} for i, v in csr_w.iterrows()]

# funnel for the Jul 6 - Aug 23 cohort (>=4 weeks to convert)
fc = coh[coh.ts < '2026-08-24']
booked_rd = fc.rd_sched.notna()
M['funnel'] = {'booked_md': int(len(fc)), 'completed_md': int(fc.md_ok.notna().sum()),
               'rd_booked': int((fc.md_ok.notna() & booked_rd).sum()),
               'rd_started': int((fc.md_ok.notna() & fc.rd_ok.notna()).sum())}

# the currency conversion: hand-off delay -> chance a family ever starts RD care
ho2 = coh[coh.md_ok.notna() & coh.rd_sched.notna() & (coh.ts < '2026-08-24') & (coh.handoff >= 0)].copy()
ho2['started'] = ho2.rd_ok.notna()
ho2['band'] = pd.cut(ho2.handoff, [-.1, 2, 4, 7, 10, 14, 60], labels=['0-2', '3-4', '5-7', '8-10', '11-14', '15+'])
hb = ho2.groupby('band').agg(n=('started', 'size'), first_show=('rd_first_show', 'mean'), started=('started', 'mean'))
M['handoff_vs_start'] = [{'band': str(i), 'n': int(v.n), 'first_show': r(v.first_show, 3), 'started': r(v.started, 3)} for i, v in hb.iterrows()]
fit = ho2[ho2.handoff <= 21]
M['start_rate_per_day'] = r(np.polyfit(fit.handoff, fit.started.astype(float), 1)[0], 4)
new_per_wk = coh[coh.ts >= '2026-08-10'].groupby('wk').size().mean()
M['new_md_families_per_wk'] = r(new_per_wk)

# (c) CLINICIAN SKILL STAT - SHOW-RATE LIFT (SRL): the RD's kid-session attendance minus what the same
#     families would be expected to show (same tenure bucket x ET time band x month). Isolates what the RD
#     controls from how many families routing sends them (the FIP idea). SAE = sessions above expected per 100 booked.
qa2 = qa.copy()
qa2['SAE_per_100'] = qa2.lift * 100
qa2['sessions_above_expected'] = qa2.lift * qa2.n
qa2.to_csv(os.path.join(TAB, 'rd_show_rate_lift.csv'))
top = qa2.lift.quantile(.75)
bot = qa2.lift.quantile(.25)
M['srl'] = {'p75': r(top, 3), 'p25': r(bot, 3),
            'underused_high_srl': sorted(qa2[(qa2.lift > .05) & (qa2.util < .7) & (qa2.eng == 'Contracted')].index.tolist())}

# ---------------------------------------------------------------- 8. CPD BRIDGE (redesign levers, today's volume)
L = {'ghost_share': 1.0, 'routing_share': 0.4, 'md_ns_target': 0.10, 'refill_target': 0.65, 'buddy_cover': 0.5}
b = M['cpd_runrate']
C, S = b['care_value'], b['spend']
steps = [('Today', C / S)]
ghost_usd = sum(gg['chrs'] * RATE[gg['ptype']] for gg in ghost) * L['ghost_share']
S -= ghost_usd; steps.append(('Roster clean-up (ghost contracts)', C / S))
hr_rd_paid = cw[(cw.ptype == 'RD') & (cw.eng == 'Hourly')].paid_h.sum()
moved = min(rdc.idle.sum(), hr_rd_paid * L['routing_share'])
S -= moved * RATE['RD'] * PREMIUM; steps.append(('Contracted-first routing', C / S))
conv = cs[(cs.eng == 'Hourly') & (cs.ptype == 'MD') & (cs.newsvendor_contract_h >= 10)]  # RD hourly hours are handled by routing
conv_save = 0.0
for pid, v in conv.iterrows():
    wv = work.loc[pid].dropna().values
    base_r = RATE[v.ptype]
    h = v.newsvendor_contract_h
    conv_save += wv.mean() * base_r * PREMIUM - (h * base_r + np.maximum(wv - h, 0).mean() * base_r * PREMIUM)
S -= conv_save; steps.append(('Newsvendor contracts for steady hourly clinicians', C / S))
mdns = M['md_initial_runrate']
md_save = mdns['scheduled_wk'] * max(0, mdns['noshow_rate'] - L['md_ns_target']) * 0.5 * RATE['MD'] * PREMIUM * M['md_hourly_share']
S -= md_save; steps.append(('First-MD-visit no-show programme', C / S))
refill_h = M['waterfall']['Early cancel, never refilled']['h'] * max(0, L['refill_target'] - M['refill']['early']) / (1 - M['refill']['early'])
C += refill_h * RATE['RD']; steps.append(('Instant refill of cancelled slots', C / S))
buddy_h = M['waterfall']['Clinician absence']['h'] * L['buddy_cover']
C += buddy_h * RATE['RD']; steps.append(('Buddy-RD absence cover', C / S))
M['bridge'] = {'levers': L, 'steps': [{'step': a, 'cpd': r(v, 4)} for a, v in steps],
               'spend_saved_wk': r(b['spend'] - S, 0), 'care_h_added_wk': r(refill_h + buddy_h),
               'ghost_usd': r(ghost_usd, 0), 'routing_moved_h': r(moved), 'routing_usd': r(moved * RATE['RD'] * PREMIUM, 0),
               'conversions_usd': r(conv_save, 0), 'conversions': conv.index.tolist(), 'md_noshow_usd': r(md_save, 0),
               'refill_h': r(refill_h), 'buddy_h': r(buddy_h)}
tb = M['tiers']['On a 2+ miss streak']
M['freed_prime_h'] = r(tb['booked_h'] * (1 - tb['att']))

# Quality Start driver model -> target
cells_i = cells.set_index(['md_first', 'fast', 'show1'])
p_first = dm.md_first.mean()
a_ = dm[dm.md_first]
p_booked = a_.rd_sched.notna().mean()
bk = a_[a_.rd_sched.notna()]
p_fast = bk.fast.mean()
qs_fast = bk[bk.fast].csr8.mean()
qs_slow = bk[~bk.fast].csr8.mean()
qs_notfirst = dm[~dm.md_first].csr8.mean()


def qs_model(pf, pb, pfa):
    return pf * pb * (pfa * qs_fast + (1 - pfa) * qs_slow) + (1 - pf) * qs_notfirst


M['qs_model'] = {'p_first_try': r(p_first, 3), 'p_rd_booked': r(p_booked, 3), 'p_fast': r(p_fast, 3),
                 'qs_given_fast': r(qs_fast, 3), 'qs_given_slow': r(qs_slow, 3), 'qs_given_not_first': r(qs_notfirst, 3),
                 'baseline_model': r(qs_model(p_first, p_booked, p_fast), 3),
                 'target_inputs': {'p_first_try': 0.75, 'p_rd_booked': 0.97, 'p_fast': 0.80},
                 'target': r(qs_model(0.75, 0.97, 0.80), 3)}
st_fast = hb.loc[['0-2', '3-4']]
st_slow = hb.loc[['5-7', '8-10', '11-14', '15+']]
start_fast = (st_fast.started * st_fast.n).sum() / st_fast.n.sum()
start_slow = (st_slow.started * st_slow.n).sum() / st_slow.n.sum()
booked_per_wk = new_per_wk * M['funnel']['rd_booked'] / M['funnel']['booked_md']
extra_from_speed = booked_per_wk * (0.80 - p_fast) * (start_fast - start_slow)
M['families_gained'] = {'start_fast': r(start_fast, 3), 'start_slow': r(start_slow, 3),
                        'rd_booked_per_wk': r(booked_per_wk), 'extra_starts_per_wk_from_speed': r(extra_from_speed)}

with open(os.path.join(OUT, 'metrics.json'), 'w') as fh:
    json.dump(M, fh, indent=1, default=str)
print(json.dumps({k: M[k] for k in ['paid_hour_split', 'cost_total_wk', 'rd_contracted', 'cpd_runrate', 'cpd_by_type', 'csr', 'funnel',
                                    'handoff_vs_start', 'start_rate_per_day', 'new_md_families_per_wk', 'srl', 'ramp_contracts',
                                    'sensitivity_min_per_msg']}, indent=1, default=str))
print(json.dumps({k: M[k] for k in ['bridge', 'freed_prime_h', 'qs_model', 'families_gained']}, indent=1, default=str))
print('CPD weekly:', [(w['wk'], w['CPD'], w['FILL'], w['SHOW'], w['RATE']) for w in M['cpd_weekly']])
print('CSR weekly:', [(w['wk'], w['csr8'], w['n']) for w in M['csr_weekly']])
