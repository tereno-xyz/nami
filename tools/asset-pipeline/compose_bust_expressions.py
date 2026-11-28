import sys, math
from PIL import Image, ImageDraw
T = sys.argv[1]; OUT = sys.argv[2]
L = lambda n: Image.open(f"{T}/{n}.png").convert("RGBA")
hair, torso, head, bangs = L("hair_back"), L("torso"), L("head"), L("bangs_front")
eh, ec, ew = L("eyes_happy"), L("eyes_closed"), L("eyes_wink")
il, ir, mn = L("iris_l"), L("iris_r"), L("mouth_neutral")
EYES = {"l": dict(cx=451, cy=329, ecx=450, ecy=329, rx=45, ry=23, a=5, img=il),
        "r": dict(cx=591, cy=338, ecx=590.5, ecy=338.5, rx=43, ry=22, a=4, img=ir)}
PIV = (513.5, 483.4); MX, MY = 524.7, 427.2
S = 4
def iris_layer(which, dx, dy, scale):
    lay = Image.new("RGBA", (1024, 1024))
    for k in which:
        e = EYES[k]; im = e["img"]
        w, h = int(im.width*scale), int(im.height*scale)
        im2 = im.resize((w, h), Image.LANCZOS)
        tmp = Image.new("RGBA", (1024, 1024)); tmp.paste(im2, (int(e["cx"]+dx-w/2), int(e["cy"]+dy-h/2)), im2)
        # ellipse mask with rotation
        m = Image.new("L", (1024*S//4*4, 1024)); m = Image.new("L", (1024, 1024))
        mm = Image.new("L", (int(e["rx"]*2*S), int(e["ry"]*2*S)))
        ImageDraw.Draw(mm).ellipse([0, 0, mm.width-1, mm.height-1], fill=255)
        mm = mm.resize((int(e["rx"]*2), int(e["ry"]*2)), Image.LANCZOS).rotate(-e["a"], expand=True, resample=Image.BICUBIC)
        m.paste(mm, (int(e["ecx"]-mm.width/2), int(e["ecy"]-mm.height/2)))
        a = tmp.getchannel("A"); from PIL import ImageChops
        tmp.putalpha(ImageChops.multiply(a, m)); lay = Image.alpha_composite(lay, tmp)
    return lay
def mouth_layer(kind):
    lay = Image.new("RGBA", (1024, 1024))
    if kind == "neutral":
        lay.paste(mn, (int(MX-mn.width/2), int(MY-mn.height/2)), mn); return lay
    W = 80; c = Image.new("RGBA", (W*S, W*S)); d = ImageDraw.Draw(c)
    o = W*S/2
    def P(pts): return [(o+x*S, o+y*S) for x, y in pts]
    def curve(p0, p1, p2, n=16): return [((1-t)**2*p0[0]+2*(1-t)*t*p1[0]+t*t*p2[0], (1-t)**2*p0[1]+2*(1-t)*t*p1[1]+t*t*p2[1]) for t in [i/n for i in range(n+1)]]
    ink = (59, 32, 36, 255)
    if kind in ("smile", "talk"):
        ow, oh = (17, 14) if kind == "smile" else (13, 16)
        pts = curve((-ow, -3), (0, -1 if kind=="smile" else -5), (ow, -3)) + curve((ow, -3), (0, oh*1.9), (-ow, -3))[1:]
        d.polygon(P(pts), fill=(214, 115, 120, 255), outline=None)
        d.line(P(pts+[pts[0]]), fill=ink, width=int(2.3*S), joint="curve")
    elif kind == "flat":
        d.line(P(curve((-15, 4), (0, -5), (15, 4))), fill=ink, width=int(2.8*S), joint="curve")
    elif kind == "o":
        d.ellipse([o-6*S, o-4*S, o+6*S, o+7*S], fill=(190, 95, 100, 255), outline=ink, width=int(2.2*S))
    c = c.resize((W, W), Image.LANCZOS); lay.paste(c, (int(MX-W/2), int(MY-W/2)), c); return lay
def blush():
    lay = Image.new("RGBA", (1024*1, 1024)); d = ImageDraw.Draw(lay)
    for x, y in ((438, 378), (602, 386)): d.ellipse([x-36, y-18, x+36, y+18], fill=(244, 114, 128, 46))
    return lay
def compose(eyes="open", dx=0, dy=0, scale=1.0, mouth="neutral", tilt=0.0, blush_on=False):
    face = head.copy()
    if eyes == "open": face = Image.alpha_composite(face, iris_layer("lr", dx, dy, scale))
    elif eyes == "wink": face = Image.alpha_composite(face, iris_layer("r", dx, dy, scale)); face = Image.alpha_composite(face, ew)
    elif eyes == "happy": face = Image.alpha_composite(face, eh)
    elif eyes == "closed": face = Image.alpha_composite(face, ec)
    face = Image.alpha_composite(face, bangs)
    if blush_on: face = Image.alpha_composite(face, blush())
    face = Image.alpha_composite(face, mouth_layer(mouth))
    if tilt: face = face.rotate(-tilt, center=PIV, resample=Image.BICUBIC)
    out = Image.alpha_composite(hair, torso); out = Image.alpha_composite(out, face)
    return out
V = {
 "neutral": dict(),
 "happy": dict(eyes="happy", mouth="smile", blush_on=True, tilt=-3),
 "wink": dict(eyes="wink", mouth="smile", blush_on=True, tilt=4),
 "sleep": dict(eyes="closed", mouth="neutral", tilt=7),
 "focus": dict(dx=-5, dy=6, mouth="neutral", tilt=-4),
 "alert": dict(scale=0.78, mouth="flat", tilt=2),
 "talk": dict(mouth="talk", blush_on=True),
 "look": dict(dx=11, dy=-2, mouth="o", tilt=-5),
}
for k, v in V.items():
    im = compose(**v).crop((112, 0, 912, 1024)).resize((560, 717), Image.LANCZOS)
    im.save(f"{OUT}/nami-{k}.webp", "WEBP", quality=88, method=6)
print("ok")
