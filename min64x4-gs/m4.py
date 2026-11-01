import numpy as np
from PIL import Image
src = Image.open('/home/bz/code/arm6309/software/toolbox/reference/parrots-image.jpg').convert('RGB')
# 4:3 crop of the 16:9 photo, then squeeze to 200x240 (pixels are 1.6:1 wide on screen)
src = src.crop((240, 0, 1680, 1080)).resize((200, 240), Image.LANCZOS)
a = np.asarray(src, dtype=np.float32)

def fs(a, quant):
    a = a.copy(); h, w, _ = a.shape; out = np.zeros_like(a)
    for y in range(h):
        for x in range(w):
            o = a[y, x]; n = quant(o); out[y, x] = n; e = o - n
            if x+1 < w: a[y, x+1] += e*7/16
            if y+1 < h:
                if x > 0: a[y+1, x-1] += e*3/16
                a[y+1, x] += e*5/16
                if x+1 < w: a[y+1, x+1] += e*1/16
    return out.clip(0,255).astype(np.uint8)

def q332(c):
    c = np.clip(c, 0, 255)
    r = np.round(c[0]/255*7)*255/7; g = np.round(c[1]/255*7)*255/7; b = np.round(c[2]/255*3)*255/3
    return np.array([r, g, b])
fixed = fs(a, q332)

# adaptive 256-colour palette, entries rounded to RGB565 as a LUT would hold them
pal = np.asarray(src.quantize(256, method=Image.MEDIANCUT, dither=Image.NONE).getpalette()[:768], dtype=np.float32).reshape(-1,3)
pal = np.stack([np.round(pal[:,0]/255*31)*255/31, np.round(pal[:,1]/255*63)*255/63, np.round(pal[:,2]/255*31)*255/31], 1)
def qpal(c): return pal[((pal - c)**2).sum(1).argmin()]
lut = fs(a, qpal)

def screen(px):  # 200x240 -> 1600x1200 (4:3): 8x5 per pixel, nearest
    return Image.fromarray(px).resize((1600, 1200), Image.NEAREST)
screen(fixed).save('parrots-200x240-rgb332.png')
screen(lut).save('parrots-200x240-lut.png')
both = Image.new('RGB', (3240, 1200), (40,40,40)); both.paste(screen(fixed), (0,0)); both.paste(screen(lut), (1640,0)); both.save('parrots-compare.png')
print(len(np.unique(fixed.reshape(-1,3),axis=0)), len(np.unique(lut.reshape(-1,3),axis=0)))
