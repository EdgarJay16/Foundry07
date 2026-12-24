# Pack transparent Blender tiles verbatim into one compact texture.
# Render with kit_atlas.py --fittings after fitting-matrices.mjs.
from PIL import Image
import json
from pathlib import Path
import devcache
root=Path(__file__).resolve().parents[1]/'public'
raw=Image.open(devcache.ROOT/'fittings-render.png')
assert raw.size==(5280,1920)
targets=json.loads((devcache.ROOT/'fitting-matrices.json').read_text(encoding='utf-8'))
tiles=[]
frames=[[None]*11 for i in range(len(targets))]
for row in range(len(targets)):
    for col in range(11):
        tile=raw.crop((480*col,160*row,480*(col+1),160*(row+1)))
        box=tile.getchannel('A').getbbox()
        if box:
            x,y,r,b=box
            assert x>0 and y>0 and r<480 and b<160, (row,col,box)
            tiles.append((row,col,x,y,tile.crop(box)))
    assert sum(v[0]==row and v[1]>1 for v in tiles)==len(targets[row])
    assert any(v[0]==row and not v[1] for v in tiles)
width=1024
atlas=Image.new('RGBA',(width,1024))
left=top=2
next_row=0
for i,j,x,y,tile in sorted(tiles,key=lambda k:-k[-1].height):
    w,h=tile.size
    if left+w+2>width:
        top=next_row
        left=2
    atlas.paste(tile,(left,top))
    frames[i][j]=[x,y,w,h,left,top]
    left+=w+4
    next_row=max(next_row,top+h+4)
assert next_row<=atlas.height
atlas=atlas.crop((0,0,width,next_row))
atlas.save(root/'assets'/'fittings.png',compress_level=8)
meta=json.dumps(dict(width=width,height=next_row,frames=frames),separators=(',',':'))
(root/'fitting-sheet.mjs').write_text('// Blender projections. Run tools/fitting-sheet.py to regenerate.\nexport const projection='+meta+'\n',encoding='utf-8')
print(len(tiles),'projected components',atlas.size)
