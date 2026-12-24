# Read-only brightness check on the upper world area. Exclude the radar,
# central reticle and hands so a live HUD cannot hide a missing 3D render.
from PIL import Image, ImageStat
import json,sys
with Image.open(sys.argv[1]) as frame:
    w,h=frame.size
    area=frame.crop((int(.21*w),int(.22*h),int(.81*w),int(.47*h))).convert('L')
    print(json.dumps(dict(visible=round(1-sum(area.histogram()[:5])/(area.width*area.height),4),spread=round(ImageStat.Stat(area).stddev[0],2))))
