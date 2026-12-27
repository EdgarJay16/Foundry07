"""Derive full-resolution web textures from our procedural masters."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import argparse
import io
import numpy as np
from PIL import Image

assets = Path(__file__).resolve().parents[1] / 'public/assets'
out = assets / 'stream'
sources = [f'{prefix}{index}' for index in '012456' for prefix in 'cnm'] + ['yard', 'pane']

def derive(stem):
    src = assets / (stem + '.png')
    with Image.open(src) as image:
        image.load()
    # Only the floor shader samples the fourth ORM channel for displacement.
    # Other materials sample R/G/B independently. Never subsample chroma on
    # normal maps or channel-packed data. Never premultiply the wetness mask.
    data = io.BytesIO()
    if stem in ('m0','yard'):
        target = out / (stem + '.png')
        rgba = np.array(image)
        rgb = rgba[:,:,:3].astype(np.uint16)
        rgba[:,:,:3] = np.minimum(255, (rgb + 2) // 4 * 4)
        Image.fromarray(rgba).save(data, format='PNG', compress_level=6)
    else:
        target = out / (stem + '.jpg')
        image = image.convert('RGB')
        quality = dict(c=92,n=95,m=96,p=96)[stem[0]]
        image.save(data, format='JPEG', quality=quality, subsampling=0, optimize=True)
    if args.check:
        # JPEG encoders may vary slightly by platform. Validate the actual
        # distributed image against source pixels, not the encoder version.
        payload = target.read_bytes()
    else:
        payload = data.getvalue()
    with Image.open(io.BytesIO(payload)) as decoded:
        assert decoded.size == image.size and decoded.mode == image.mode
        error = np.asarray(decoded).astype(np.float32) - np.asarray(image)
        if image.mode == 'RGBA':
            assert not np.any(error[:,:,3]) and np.abs(error).max() <= 2
        worst = np.sqrt(np.mean(error*error, axis=(0,1), dtype=np.float64)).max()
        assert worst < 7, (stem, worst)
    if not args.check and (not target.exists() or target.read_bytes() != payload):
        target.write_bytes(payload)
    return src.stat().st_size, len(payload), worst

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--yard', action='store_true')
    args = parser.parse_args()
    if args.yard:
        sources = ['yard']
    out.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as workers:
        rows = list(workers.map(derive,sources))
    original, stream, errors = zip(*rows)
    print('Full resolution:',sum(original),'->',sum(stream),'bytes, worst channel RMS',round(max(errors),2))
    if not args.yard:assert sum(stream)<sum(original)*.55
