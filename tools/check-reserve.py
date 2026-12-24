"""Read-only telemetry gate for short, isolated test sessions on Windows."""
from reserve import read
import sys,time,json
duration,commit,physical,repeats=map(float,sys.argv[1:5])
disk=float(sys.argv[5]) if len(sys.argv)>5 else 5.3
deadline=time.monotonic()+duration
stable=0
while True:
    s=read()
    stable=stable+1 if s['commit']>=commit and s['physical']>=physical and s['disk']>=disk else 0
    if stable>=repeats or time.monotonic()>=deadline:
        print(json.dumps(s))
        sys.exit(0 if stable>=repeats else 1)
    time.sleep(10)
