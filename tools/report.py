"""Compute reproducible playtest totals from local, timestamped runs. No wall time is added for concurrent jobs."""
from pathlib import Path
from datetime import datetime
import json,sys
proof=Path(__file__).resolve().parents[1]/'review'/'polish'
def read(k):
    return [json.loads(line) for line in (proof/(k+'.jsonl')).read_text(encoding='utf-8-sig').splitlines() if line]
endurance=('overnight','resumed','closing')
def rounds(tag):
    rows=read(tag)
    games=[r for r in rows if r.get('type')=='match']
    times=[r['seconds'] for r in games if 'seconds' in r]
    if not times:times=[r['seconds'] for r in rows if r.get('type')=='end']
    return dict(first=rows[0]['at'],last=rows[-1]['at'],elapsed=rows[-1]['elapsed'],matches=len(games),
        unfinished=len([r for r in rows if r.get('type')=='launch'])-len(games) if tag in endurance else None,
        restored=sum(r.get('type') in ('resumed','restore','restored') for r in rows),
        errors=max((r.get('errors',0) for r in rows),default=0),final=rows[-1]['type'],
        stalls=sum(r['stalls'] for r in games) if tag in endurance else None,
        gapsOver250ms=sum(r['lagCount'] for r in games) if tag in endurance else None,
        shortest=min(times,default=None),longest=max(times,default=None),
        armorGrabs=sum(r['grabs'].get('3',0) for r in games) if tag in ('routes','squadsTest') else None)
def mix(tag):
    logs=read(tag)
    s=next(r for r in reversed(logs) if 'seconds' in r)
    return {**s,'complete':logs[-1].get('ok',False)}
def browser(tag):
    rows=[r for r in read(tag) if 'pass' in r]
    return {r['mode']:{k:round(v,3) if isinstance(v,float) else v for k,v in r.items() if k not in ('mode','at')} for r in rows}
def cadence():
    runs=[]
    for f in proof.glob('ordered-*-latency.json'):
        runs += [r['score'] for r in json.loads(f.read_text())]
    return dict(groups=len(runs),shots=sum(r['shots'] for r in runs),mismatches=sum(not (r['shots']==r['confirmed']==r['feedback']==r['muzzle']) for r in runs),
            maxTriggerToMotionMs=max(r['motionMs'] for r in runs),maxTriggerToSoundMs=max(r['soundMs'] for r in runs))
sessions={tag:rounds(tag) for tag in [*endurance,'squadsTest','routes','sixlive']}
series=[sessions[tag] for tag in endurance]
assert all(a['last']<b['first'] for a,b in zip(series,series[1:]))
elapsed=sum((datetime.fromisoformat(r['last'])-datetime.fromisoformat(r['first'])).total_seconds() for r in series)
report={'nonOverlappingSeconds':round(elapsed,3),'enduranceGames':sum(r['matches'] for r in series),
        'sessions':sessions,'playback':{k:mix(k) for k in ['audio2','crossfade']},'acceptance':browser('acceptance'),'extracted':browser('shipped'),'trigger':cadence()}
if '--final' in sys.argv:
    assert elapsed>=21600
    # The two interrupted runs must stay identifiable. Count only their recorded
    # windows, and verify a separate clean run finishes after the interruptions.
    for tag in endurance:
        rows=read(tag)
        assert rows[0]['type']=='start'
        assert all(r['at']<=s['at'] for r,s in zip(rows,rows[1:]))
        assert all(r['kills']==5 and r['winner'] is not None for r in rows if r['type']=='match')
        assert all(r['type'] not in ('failed','invariant') for r in rows)
        assert sessions[tag]['matches']>0
    assert all(s['final']=='pulse' and s['unfinished']==1 for s in series[:-1])
    assert series[-1]['final']=='complete' and not series[-1]['unfinished']
    assert all(s['errors']==0 for s in sessions.values())
    assert all(sessions[k]['final']=='complete' for k in ['squadsTest','routes','sixlive'])
    assert len(report['extracted'])==2 and all(r['pass'] for r in report['extracted'].values())
    assert len({r['build'] for key in ('extracted','acceptance') for r in report[key].values()})==1
    assert len(report['acceptance'])==10 and all(r['pass'] for r in report['acceptance'].values())
    assert all(a['complete'] and not(a['missed'] or a['unfed'] or a['gaps']) for a in report['playback'].values())
    assert report['trigger']['groups']==50 and report['trigger']['mismatches']==0
(proof/'summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Non-overlapping seconds',report['nonOverlappingSeconds'],'full endurance games',report['enduranceGames'])
print('Trigger checks',report['trigger'])
for tag,s in sessions.items():print(tag,s)
