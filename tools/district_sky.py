"""Sky and image-based lighting for the two expedition districts. No input images."""
from synthesize import clamp, noise, out
import numpy as np
from PIL import Image


def panorama(coop):
    # Project two turbulent layers onto a dome. Sample directions, not
    # longitudes, to keep the rear seam and the pole continuous.
    np.random.seed(7031 if coop else 549)
    n = 1024
    sun = np.array([-44, 39, -129] if coop else [-86, 14, -117], 'f')
    sun /= np.linalg.norm(sun)
    field = sum(.57 ** j * noise(6 << j, n) for j in range(9))
    field = (field - field.mean()) / field.std()

    def sample(x, z):
        x = x * 118 + 227
        z = z * 118 + 192
        i, j = np.floor(x).astype(int), np.floor(z).astype(int)
        u, v = x - i, z - j
        def row(j):
            return field[j % n, i % n] * (1 - u) + field[j % n, (i + 1) % n] * u
        return row(j) * (1 - v) + row(j + 1) * v

    def tint(amount, rgb):
        return amount[..., None] * np.array(rgb, 'f')

    def blend(a, b, f):
        return a + (b - a) * clamp(f)[..., None]

    strips = []
    for row in range(0, n, 64):
        y, x = np.mgrid[row:row+64, 0:2*n].astype('f') + .5
        a, b = (x / n - 1) * np.pi, (.5 - y / n) * np.pi
        u, v, w = np.cos(a) * np.cos(b), np.sin(b), np.sin(a) * np.cos(b)
        su, sv, sw = sun
        d = np.sqrt((u - su)**2 + (v - sv)**2 + (w - sw)**2)
        forward = np.exp(-1.85 * d)
        horizon = np.exp(-np.abs(v - .017) * (6 if coop else 7.6))
        k = 1. / (.102 + np.maximum(0, v))
        x, z = u * k * (.89 if coop else .54), w * k
        warp = sample(x + 1.6, z * 1.32)
        x += .127 * warp
        z += .081 * warp
        mass = sample(x, z)
        wisps = sample(x * 1.6 + 9, z * 3.1)
        edge = sample(x + su * .117, z + sw * .117)
        cloud = clamp((mass + .15 * wisps + (.35 if coop else -.15) - forward * 1.3) * 1.87)
        cloud *= clamp((v - .007) * 8)
        shelf = clamp((mass - edge) * .75 + .3)
        if coop:
            sky = tint(1 - horizon, [34, 72, 100]) + tint(horizon, [202, 217, 207])
            sky += tint(forward, [211, 129, 62])
            body = tint(1 - v * .32, [70, 92, 111]) + tint(horizon, [93, 97, 94])
            body += tint(shelf * (.55 + forward), [72, 69, 57])
            body += tint(forward, [128, 76, 43])
        else:
            sky = tint(1 - horizon, [21, 40, 90]) + tint(horizon, [255, 141, 102])
            sky += tint(np.exp(-abs(v - .16)*5.8), [36, 33, 49])
            sky += tint(forward, [136, 66, 27])
            body = tint(1 - v * .39, [52, 54, 103]) + tint(horizon, [126, 61, 39])
            body += tint(shelf * (.14 + forward + horizon * .56), [131, 49, 28])
            body += tint(forward, [103, 64, 57])
        sky += tint(clamp(.55 + wisps * .52) * clamp(v * 7), [24, 21, 20])
        color = blend(sky, body, cloud * .95) + tint(np.exp(-d * 10), [116, 137, 117])
        # Ground bounce stays subdued on the underside of painted metal.
        color = blend(tint(1 + v*.56, [97, 102, 110] if coop else [66, 56, 80]), color, (v + .065) * 16)
        color += np.random.standard_normal(v.shape)[..., None] * .62
        strips.append(color.clip(0, 255).astype('uint8'))
    Image.fromarray(np.vstack(strips)).save(out / ('estuary.jpg' if coop else 'starbay.jpg'), quality=94, subsampling=0)


if __name__ == '__main__':
    panorama(False)
    panorama(True)
