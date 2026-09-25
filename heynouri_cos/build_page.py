"""Injects output/metrics.json into page_template.html -> output/nouri_capacity_teardown.html."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
M = json.load(open(os.path.join(HERE, 'output', 'metrics.json')))


def pct(v, d=0):
    return f'{v * 100:.{d}f}%'


b = M['cpd_runrate']
after = M['bridge']['steps'][-1]['cpd']
kpis = [
    ('1', 'Care per dollar (CPD)', f"{b['CPD'] * 100:.1f}¢", f'{after * 100:.0f}¢', 'Down 2 weeks running: read the slash line to find which leak moved', 'CoS'),
    ('1', 'Quality start rate (QS%)', pct(M['csr']['csr8']), pct(M['qs_model']['target']), 'Never trade QS for CPD: roll back any CPD gain that lowers QS', 'CoS / Growth'),
    ('1', 'RDs with show-rate lift ≤ −10 pts', '4', '0', 'Pause new families; pair with a top-quartile RD for 4 weeks', 'Clinical lead'),
    ('2', 'FILL', f"{b['FILL']:.3f}".lstrip('0'), '.960', 'Below .85: routing or refill problem; check R1, R6', 'Clinical ops'),
    ('2', 'SHOW', f"{b['SHOW']:.3f}".lstrip('0'), '.869', 'Below .84: check the miss-streak queue and confirmations (R5, R7, R12)', 'Care ops'),
    ('2', 'RATE', f"{b['RATE']:.3f}".lstrip('0'), '.960', 'Below .95: hourly mix too high for the current bench (R1, R3)', 'Clinical ops'),
    ('3', 'Contracted RD utilization', pct(M['rd_contracted']['util'], 1), '85%', 'Below 80%: hiring gate closed. Over 100% for 3 weeks: raise that contract', 'Clinical ops'),
    ('3', 'New families to contracted RDs', pct(1 - M['routing'][-2]['hourly_share']), '90%', 'Below 90% while contracted RDs are under 85%: fix the booking rule', 'Clinical ops'),
    ('3', 'Refill rate, >24h cancellations', pct(M['refill']['early']), '65%', 'Below 50%: check the offer engine and waiting-list depth', 'Care ops'),
    ('3', 'Families on a 2-miss streak holding a slot', f"{M['tiers']['On a 2+ miss streak']['sessions']:.0f}/wk", '0', 'Any: release the slot within 24h and move the family to Flex', 'Care ops'),
    ('3', 'Uncovered clinician-absence hours', f"{M['waterfall']['Clinician absence']['h']:.0f} h/wk", '0', 'PTO with under 14 days notice: manager review; buddy covers', 'Clinical ops'),
    ('3', 'First-MD-visit show rate', pct(1 - M['md_initial_runrate']['noshow_rate'] - M['md_initial_runrate']['late_rate']), '85%', 'Below 80%: audit reminders and confirmations', 'Growth'),
    ('3', 'MD visit → first RD ≤ 4 days', pct(M['handoff']['within_4']), '80%', 'Below 70%: check RD-initial slot supply for the next 4 days', 'Care ops'),
    ('3', 'Parent check-in coverage', pct(1 - M['parent']['share_no_parent_session']), '80%', 'Low RD: move their parent sessions into school-day hours', 'Clinical lead'),
    ('3', 'Notes not finalized > 72h', str(M['facts']['past_in_draft']), '0', 'Daily list to managers', 'Clinical ops'),
    ('3', 'Contracted clinicians with 0 sessions in 14 days', '4', '0', 'Same-day payroll and roster review', 'Finance'),
]
data = {
    'cpd_weekly': M['cpd_weekly'],
    'weekly': M['weekly'],
    'routing': M['routing'],
    'waterfall': M['waterfall'],
    'p_attend_after_streak': M['p_attend_after_streak'],
    'handoff_vs_start': M['handoff_vs_start'],
    'funnel': M['funnel'],
    'bridge': M['bridge']['steps'],
    'kpis': [dict(zip(['tier', 'name', 'base', 'target', 'action', 'owner'], k)) for k in kpis],
}
html = open(os.path.join(HERE, 'page_template.html')).read().replace('/*__DATA__*/null', json.dumps(data, separators=(',', ':')))
out = os.path.join(HERE, 'output', 'nouri_capacity_teardown.html')
open(out, 'w').write(html)
print('wrote', out, len(html))
