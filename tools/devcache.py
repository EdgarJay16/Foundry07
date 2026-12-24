"""Per-process tool and Blender directories on the project volume."""
import os,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]/'.cache'
for line in Path(__file__).with_name('cache.env').read_text(encoding='utf8').splitlines():
    name,subdir=line.split('=',1)
    path=ROOT/subdir
    path.mkdir(exist_ok=True,parents=True)
    os.environ[name]=str(path)
os.environ['F07_DEV_CACHE']=str(ROOT)
tempfile.tempdir=os.environ['TEMP']
sys.pycache_prefix=os.environ['PYTHONPYCACHEPREFIX']
def blender(module):
    prefs=module.context.preferences.filepaths
    prefs.temporary_directory=os.environ['TEMP']+os.sep
    if hasattr(prefs,'use_auto_save_temporary_files'):
        prefs.use_auto_save_temporary_files=False
