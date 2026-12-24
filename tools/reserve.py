"""Read-only Windows commit and disk telemetry, no subprocesses or system changes."""
from pathlib import Path
import ctypes as c, time,sys,os,json,shutil
from datetime import datetime,timezone
class Memory(c.Structure):
    _fields_=[('length',c.c_uint32),('load',c.c_uint32)]+[(name,c.c_uint64) for name in ['total','physical','limit','commit','virtual','address','extended']]
def read():
    s=Memory()
    s.length=c.sizeof(s)
    if not c.windll.kernel32.GlobalMemoryStatusEx(c.byref(s)):raise c.WinError()
    out={k:round(getattr(s,k)/2**30,3) for k in ('physical','limit','commit')}
    out['disk']=round(shutil.disk_usage(os.environ['SystemDrive']+'/').free/2**30,3)
    out['at']=datetime.now(timezone.utc).isoformat(timespec='seconds')
    return out
if __name__=='__main__':
    if len(sys.argv)==1:print(json.dumps(read()))
    elif sys.argv[1]=='--when':
        # Read-only headless QA gate. Wait for a short run of safe samples.
        threshold=float(sys.argv[2])
        deadline=time.monotonic()+float(sys.argv[3])
        good=0
        while True:
            sample=read()
            if sample['disk']<2.5:sys.exit('System disk reserve too low')
            good=good+1 if sample['physical']>2.2 and sample['commit']>=threshold else 0
            if good>=3:
                print(json.dumps(sample),flush=True)
                break
            if time.monotonic()>=deadline:sys.exit('Still waiting for safe headroom '+json.dumps(sample))
            time.sleep(3)
    elif sys.argv[1]=='--watch':
        try:
            while True:
                print(json.dumps(read()),flush=True)
                time.sleep(.28)
        except (BrokenPipeError,OSError):pass
    else:
        end=datetime.fromisoformat(sys.argv[1]).timestamp()
        path=Path(__file__).resolve().parents[1]/'review/polish/night'
        path.mkdir(exist_ok=True,parents=True)
        while time.time()<end:
            with (path/'reserve.jsonl').open('a') as f:f.write(json.dumps(read())+'\n')
            time.sleep(30)
