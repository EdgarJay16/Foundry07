"""Assemble full-size Blender renders in the development cache, then filter for UI."""
from pathlib import Path
import sys
import devcache
from PIL import Image

cache=devcache.ROOT/'armory-atlas'
assets=Path(__file__).resolve().parents[1]/'public'/'assets'
single='--single' in sys.argv
full=cache/'rack-native.png'
atlas=Image.open(full) if single else Image.new('RGBA',(576,192*21))
assert atlas.size==(576,192*21) and atlas.mode=='RGBA'
clearance=192
for index in range(0,21,21 if single else 2):
    source=full if single else cache/f'strip-{index:02d}.png'
    with Image.open(source) as tile:
        count=21 if single else min(2,21-index)
        assert tile.size==(576,192*count) and tile.mode=='RGBA', source
        if not single:atlas.paste(tile,(0,192*index))
        for row in range(count):
            box=tile.getchannel('A').crop((0,192*row,576,192*(row+1))).getbbox()
            assert box and box[1]>2 and box[3]<190,(index+row,box)
            clearance=min(clearance,box[1],192-box[3])
target=cache/'rack-complete.png'
if not single:atlas.save(full,compress_level=6)
# The largest visible icon spans 108 CSS pixels. Preserve high-DPI samples
# while reducing transfer and GPU memory for the in-game inventory.
atlas.resize((288,2016),Image.Resampling.LANCZOS).save(target,compress_level=8)
target.replace(assets/'rack.png')
import weapon_marks
weapon_marks.write(assets.parent)
print('21 rendered slots, minimum vertical margin',clearance,'px')
