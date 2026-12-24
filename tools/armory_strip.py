"""Assemble full-size Blender renders in the development cache, then filter for UI."""
from pathlib import Path
import devcache
from PIL import Image

cache=devcache.ROOT/'armory-atlas'
assets=Path(__file__).resolve().parents[1]/'public'/'assets'
atlas=Image.new('RGBA',(576,192*20))
clearance=192
for index in range(0,20,2):
    source=cache/f'strip-{index:02d}.png'
    with Image.open(source) as tile:
        assert tile.size==(576,384) and tile.mode=='RGBA', source
        atlas.paste(tile,(0,192*index))
        for row in range(2):
            box=tile.getchannel('A').crop((0,192*row,576,192*(row+1))).getbbox()
            assert box and box[1]>2 and box[3]<190,(index+row,box)
            clearance=min(clearance,box[1],192-box[3])
target=cache/'rack-complete.png'
atlas.save(cache/'rack-native.png',compress_level=6)
# The largest visible icon spans 108 CSS pixels. Preserve high-DPI samples
# while reducing transfer and GPU memory for the in-game inventory.
atlas.resize((288,1920),Image.Resampling.LANCZOS).save(target,compress_level=8)
target.replace(assets/'rack.png')
print('20 rendered slots, minimum vertical margin',clearance,'px')
