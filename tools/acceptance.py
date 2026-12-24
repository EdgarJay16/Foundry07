"""Summarize only completed rounds and verified artifacts for the yanfa build."""
import json,sys,hashlib
from pathlib import Path
from datetime import datetime,timezone
base=Path(__file__).resolve().parents[1]
proof=base/'review'/'polish'
stage='--final' not in sys.argv
def lines(key):
    return [json.loads(s) for s in (proof/(key+'.jsonl')).read_text(encoding='utf-8-sig').splitlines() if s.strip()]
def records(rows,name):
    return [x for x in rows if x.get('type')==name]
def digest(path):
    with path.open('rb') as file:return hashlib.file_digest(file,'sha256').hexdigest()
report={}
for key in ['marathon-y','jitter-y','cohort-c','network-a']:
    rows=lines(key)
    matches=records(rows,'match')
    done=rows[-1].get('type')=='complete'
    assert stage or done,key+' has not completed yet'
    assert not any(r.get('errors') or r.get('type') in ('fault','fatal','failed','invariant','loss') for r in rows)
    if done:assert rows[-1].get('count',rows[-1]['round'])==len(matches)
    summary=dict(matches=len(matches),complete=done,elapsed=rows[-1]['elapsed'],errors=0)
    for name in ['restore','restored','resumed','update']:
        if a:=records(rows,name):summary[name]=len(a)
    times=[r['seconds'] for r in matches if 'seconds' in r]
    if times:summary.update(minSeconds=min(times),maxSeconds=max(times),meanSeconds=round(sum(times)/len(times),1))
    if key=='marathon-y':
        assert all(r['kills']==5 and r['winner'] in range(6) for r in matches)
        summary.update(stalls=sum(r['stalls'] for r in matches),over250ms=sum(r['lagCount'] for r in matches),builds=sorted(set(r['version'] for r in matches)))
        if done:assert summary['resumed']==len(matches) and summary['elapsed']>=rows[0]['duration']
    if key=='jitter-y':
        assert all(len(r['kills'])==5 and r['winner'] in range(6) for r in matches)
        summary.update(rtt=records(rows,'launch')[0]['rtt'],states=sum(r['states'] for r in matches),operations=sum(r['changed'] for r in matches),shots=sum(sum(r['shots']) for r in matches))
        if done:assert summary['restore']==len(matches)
    report[key]=summary
mix=lines('mix90')
assert mix[-1]['ok']
report['audio']=mix[-2]
assert not any(report['audio'][k] for k in ('gaps','unfed','missed'))
modes=[x for x in lines('matrix-y') if x.get('mode')]
assert len(modes)==8 and all(x['pass'] for x in modes)
report['profile']=[{k:round(r[k],3) if isinstance(r[k],float) else r[k] for k in ('build','backend','level','meanFPS','p95Ms','minScale','maxScale','medianGPUms','frames')} for r in modes]
report['latency']={}
for p in sorted(proof.glob('final-lag*-latency.json')):
    trials=[r['score'] for r in json.loads(p.read_text())]
    assert all(t['shots']==t['confirmed']==t['muzzle']==t['feedback'] and t['shots']>0 for t in trials)
    report['latency'][p.stem]=dict(shots=sum(t['shots'] for t in trials),maxInvocationMs=max(max(t['motionMs'],t['soundMs']) for t in trials),meanConfirmationMs=round(sum(t['echoMs'] for t in trials)/len(trials),1))
assert len(report['latency'])==6
report['p2p']=lines('rtc-a')
assert len(report['p2p'])==2 and all(t['pass'] for t in report['p2p'])
report['bots']=lines('balanceB')
assert len(report['bots'])==5 and all(b['kills']==5 and 'V-21' in b['used'] for b in report['bots'])
artifact=base.parent/(base.name+'.html')
if artifact.is_file():report['portable']={'size':artifact.stat().st_size,'sha256':digest(artifact)}
report['checkedUTC']=datetime.now(timezone.utc).isoformat()
if not stage:(proof/'validation.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps({k:report[k] for k in ['marathon-y','jitter-y','cohort-c','network-a']}))
