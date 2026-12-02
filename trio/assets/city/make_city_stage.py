"""Build the static, hand-composed SVG for the trio night stage.

The result is an illustration asset. There is no animation or live noise in it.
All geometry uses a 1500 x 1000 scene coordinate system.
"""

from pathlib import Path
import math
import random

W, H = 1500, 1000
OUT = Path(__file__).with_name("city-stage.svg")
INK = "#0a1826"
HAIR = "#172b39"
CREAM = "#d6caa9"
parts = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1000" '
    'viewBox="0 0 1500 1000" role="img" '
    'aria-label="Ink illustrated Seoul riverside night scene">',
    '<defs>',
    '<clipPath id="water"><path d="M700 1000 782 919 989 768 1200 652 1500 512V1000Z"/></clipPath>',
    '<clipPath id="quiet-floor"><path d="M0 920 700 715 700 1000H0Z"/></clipPath>',
    '</defs>',
]


def shape(d, fill, stroke=None, width=1, extra=""):
    edge = f' stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round"' if stroke else ""
    parts.append(f'<path d="{d}" fill="{fill}"{edge} {extra}/>')


def line(d, color, width=1, extra=""):
    parts.append(
        f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" '
        f'stroke-linecap="round" stroke-linejoin="round" {extra}/>'
    )


def poly(points, fill, stroke=None, width=1, extra=""):
    shape("M" + " ".join(f"{x:.1f},{y:.1f}" for x, y in points) + "Z", fill, stroke, width, extra)


def rect(x, y, w, h, fill, stroke=None, sw=1, extra=""):
    edge = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"{edge} {extra}/>')


def circle(x, y, r, fill, extra=""):
    parts.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" {extra}/>')


def bilinear(q, u, v):
    tl, tr, br, bl = q
    return (
        (1-u)*(1-v)*tl[0] + u*(1-v)*tr[0] + u*v*br[0] + (1-u)*v*bl[0],
        (1-u)*(1-v)*tl[1] + u*(1-v)*tr[1] + u*v*br[1] + (1-u)*v*bl[1],
    )


def patch(q, u0, v0, u1, v1, fill, stroke=None, sw=1):
    poly(
        [bilinear(q, u0, v0), bilinear(q, u1, v0),
         bilinear(q, u1, v1), bilinear(q, u0, v1)],
        fill, stroke, sw,
    )


def window_grid(q, cols, rows, seed, inset=(.09, .38, .89, .83), light=.48):
    rng = random.Random(seed)
    u0, v0, u1, v1 = inset
    du = (u1-u0) / cols
    dv = (v1-v0) / rows
    for row in range(rows):
        for col in range(cols):
            if rng.random() < .08:
                continue
            a = u0 + col*du + du*.18
            b = v0 + row*dv + dv*.18
            c = u0 + (col+1)*du - du*.16
            d = v0 + (row+1)*dv - dv*.17
            patch(q, a, b, c, d, "#132a3b", INK, .55)
            if rng.random() < light:
                patch(q, a+.012, b+.025, c-.012, d-.04,
                      rng.choice(["#e0d4b0", "#b8bfad", "#c6ae91", "#d4c9aa"]))
            else:
                patch(q, a+.012, b+.025, c-.012, d-.04, "#2d495a")
            if rng.random() < .45:
                p1 = bilinear(q, (a+c)/2, b+.025)
                p2 = bilinear(q, (a+c)/2, d-.04)
                line(f"M{p1[0]:.1f} {p1[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}",
                     "#263b49", .65)


def building(roof, height, roof_color, front_color, side_color,
             sign_color, seed, cols=5, rows=3, hatch=False):
    rl, rr, fr, fl = roof
    front = [fl, fr, (fr[0], fr[1]+height), (fl[0], fl[1]+height)]
    side = [rl, fl, (fl[0], fl[1]+height), (rl[0], rl[1]+height)]
    # The two large planes carry the material; the heavy line is selective.
    heavy = seed in (13, 23, 99)
    poly(side, side_color, INK, 3.7 if heavy else 2.8)
    poly(front, front_color, INK, 4.1 if heavy else 3.1)
    poly(roof, roof_color, INK, 3.8 if heavy else 2.7)
    if heavy:
        # Broken, slightly uneven accents reinforce selected silhouettes only.
        mx = (fl[0] + fr[0])*.5
        my = (fl[1] + fr[1])*.5
        line(f"M{fl[0]:.1f} {fl[1]:.1f}Q{(fl[0]+mx)*.5:.1f} {(fl[1]+my)*.5+1.5:.1f} "
             f"{mx-13:.1f} {my+1.0:.1f}",
             "#081421", 5.1)
        line(f"M{mx+9:.1f} {my-.5:.1f}Q{(mx+fr[0])*.5:.1f} "
             f"{(my+fr[1])*.5-1.2:.1f} {fr[0]:.1f} {fr[1]:.1f}",
             "#081421", 4.7)
        line(f"M{fl[0]:.1f} {fl[1]+3:.1f}l0 {min(64,height*.27):.1f}",
             "#081421", 4.4)
    p0, p1 = bilinear(roof, .07, .13), bilinear(roof, .89, .13)
    line(f"M{p0[0]:.1f} {p0[1]:.1f} {p1[0]:.1f} {p1[1]:.1f}",
         "#7b9095", 1.35)
    patch(roof, .15, .32, .31, .54, "#253c4b", INK, 1.35)
    patch(roof, .62, .34, .76, .51, "#627785", INK, 1.2)
    # A blank colored commercial sign takes only a controlled part of a face.
    patch(front, .07, .075, .92, .285, sign_color, "#102232", 2.0)
    patch(front, .07, .295, .92, .315, "#132c3d")
    window_grid(front, cols, rows, seed, light=.52)
    window_grid(side, max(2, cols//2), rows, seed+100,
                inset=(.11, .23, .91, .82), light=.28)
    p0, p1 = bilinear(front, 0, .34), bilinear(front, 1, .34)
    line(f"M{p0[0]:.1f} {p0[1]:.1f} {p1[0]:.1f} {p1[1]:.1f}",
         INK, 2.8)
    p0, p1 = bilinear(front, .03, .355), bilinear(front, .97, .355)
    line(f"M{p0[0]:.1f} {p0[1]:.1f} {p1[0]:.1f} {p1[1]:.1f}",
         "#9da5a0", 1.0)
    if hatch:
        hatch_rng = random.Random(seed + 901)
        for i in range(22):
            if i in (3, 8, 16, 20):
                continue
            u = .09 + i*.038 + hatch_rng.uniform(-.006, .006)
            v1 = .350 + hatch_rng.uniform(.004, .025)
            p0 = bilinear(front, u, .322)
            p1 = bilinear(front, u-hatch_rng.uniform(.006, .018), v1)
            line(f"M{p0[0]:.1f} {p0[1]:.1f} {p1[0]:.1f} {p1[1]:.1f}",
                 "#0b1d2c", hatch_rng.choice([1.0, 1.25, 1.55]))
    # No outlines around every panel; this one dark doorway establishes scale.
    patch(front, .70, .84, .83, 1, "#122536", INK, 1.15)
    p0, p1 = bilinear(front, 0, 1), bilinear(front, 1, 1)
    line(f"M{p0[0]:.1f} {p0[1]:.1f} {p1[0]:.1f} {p1[1]:.1f}",
         "#0b1724", 4.1)


# Sky: broad flat tonal steps instead of a global grain layer.
rect(0, 0, W, H, "#2f485f")
shape("M0 0H1500V103Q1098 144 774 101T0 99Z", "#3a526b")
shape("M0 108Q239 96 423 118T888 116Q1159 103 1500 132V206H0Z", "#344d65")
line("M72 99q62-9 130-2m104 14q104-9 190-1m689-15q74-11 155-5", "#6f8190", 1.3,
     'opacity=".42"')

# Namsan's irregular ridge remains behind the lookout deck.
shape("M0 241 76 203 141 210 214 177 287 193 348 156 421 171 488 144 "
      "555 167 623 151 694 178 760 163 831 189 913 148 977 155 "
      "1038 127 1114 145 1180 177 1245 169 1310 195 1390 183 "
      "1500 224V374H0Z", "#1a3043", "#15293a", 2.6)
shape("M0 260 167 215 292 223 427 183 546 203 673 188 804 222 "
      "954 191 1084 191 1187 219 1351 222 1500 249V385H0Z", "#22394a")
line("M799 190q101-50 208-38m107 15q81 35 159 40", "#3a5260", 1.5)
for x, y in [(377, 196), (442, 180), (904, 188), (959, 174), (1240, 209)]:
    line(f"M{x} {y}l-8 12m17-13-7 13m18-15-7 12", "#172b3b", 1.25)

# N Seoul Tower: recognizable saucer deck, slim lit shaft and separated antenna.
# Twenty-four pixels of additional sky protect the antenna from the top edge.
parts.append('<g transform="translate(0 24)">')
shape("M1032 184 1038 99 1058 99 1066 184Z", "#c1c4b5", "#142432", 2.1)
shape("M1035 154 1063 154 1067 184 1031 184Z", "#a5b1ae")
shape("M1019 91Q1022 75 1035 71H1059Q1072 75 1077 91L1071 99H1025Z",
      "#273c50", "#101f2e", 2.4)
shape("M1024 83Q1030 70 1045 67Q1066 68 1073 83Z", "#81969a", "#172a39", 1.4)
shape("M1017 90H1078L1073 103H1022Z", "#ced0bc", "#142533", 2.0)
rect(1026, 92, 45, 4, "#ccab86")
for x in range(1030, 1071, 6):
    rect(x, 93, 3, 3, "#243847")
shape("M1042 68 1043 26 1052 26 1054 68Z", "#b7b7ae", "#172837", 1.7)
line("M1047 27V9", "#142735", 2.7)
line("M1047 15l-6 8m6-8 6 8", "#172e3f", 1.4)
line("M1042 38h12m-12 11h12", "#903e49", 2.0)
rect(1043, 107, 11, 4, "#7b8c8b")
line("M1024 114h52m-48 13h42", "#112435", 1.25)
parts.append('</g>')

# Distant city: subdued rooflines keep the skyline behind the main blocks.
shape("M0 310V239H72V253H143V222H216V262H289V230H354V255H420V220H476 "
      "V263H545V244H603V262H674V232H727V257H800V227H864V268H938V244 "
      "H1007V273H1080V250H1134V268H1215V225H1288V248H1360V226H1438V262H1500V382H0Z",
      "#2a4254", INK, 2)
for x in range(28, 1500, 38):
    if (x // 38) % 5 == 1:
        continue
    y = 280 + ((x*7) % 27)
    rect(x, y, 5, 9, "#8a9a98", extra='opacity=".60"')
    if (x // 38) % 3 == 0:
        rect(x+11, y+13, 5, 8, "#bec5ae", extra='opacity=".72"')

# Composed commercial masses; each has roof, front and side in a stable perspective.
building([(900, 257), (1080, 206), (1282, 261), (1103, 315)], 190,
         "#455f6b", "#304c60", "#20384b", "#5c8582", 31, 5, 3)
building([(-52, 217), (108, 172), (324, 232), (155, 277)], 353,
         "#4f6772", "#294459", "#1a3247", "#7e5363", 7, 5, 4, True)
building([(537, 261), (750, 202), (1004, 265), (784, 330)], 210,
         "#4c6976", "#344f62", "#21394a", "#b76d62", 23, 6, 3, True)
building([(1170, 326), (1317, 282), (1512, 336), (1363, 386)], 178,
         "#526b74", "#2d4559", "#1f3549", "#c18b61", 57, 4, 3)
building([(233, 319), (410, 265), (638, 326), (458, 382)], 227,
         "#4b6673", "#2d4b5c", "#1d3549", "#aa926f", 13, 5, 3, True)
building([(44, 433), (196, 389), (416, 448), (258, 495)], 228,
         "#455e6b", "#305164", "#233b4d", "#aa6667", 99, 4, 3)

# A few roof details and side planes, no lettering on any colored board.
poly([(578, 275), (629, 259), (652, 264), (601, 281)], "#213748", INK, 1.5)
poly([(902, 307), (971, 287), (989, 293), (921, 315)], "#7c8d8e", INK, 1.5)
line("M986 282v-14m10 12v-17m-10 4 10-5", "#192c3b", 1.3)
poly([(140, 230), (197, 212), (218, 219), (161, 238)], "#243d50", INK, 1.3)

# Foreground street and branching connection form one readable junction.
shape("M0 907 1500 428V1000H0Z", "#2a4352")
shape("M560 431 940 641 940 653 557 446Z", "#172d3d", INK, 2.5)
shape("M612 365 968 557 940 641 560 431Z", "#384c5a", INK, 4)
line("M612 365 827 480M560 431 773 539", "#86999a", 1.65)
line("M639 402 809 511", "#70858e", 1.35)
line("M621 405 830 523", "#b5b8aa", 1.65,
     'stroke-dasharray="25 21" opacity=".78"')
shape("M-50 790 1515 295 1515 436-50 922Z", "#3c505d", INK, 5)
shape("M-50 790 1515 295 1515 310-50 806Z", "#70858b")
shape("M-50 914 1515 425 1515 441-50 932Z", "#172d3e")
line("M-50 790 738 540m240-77 537-168", "#aab2aa", 2.2)
line("M-50 922 1515 436", "#a4aaa2", 1.7)
line("M737 482Q825 528 911 571", "#a6b0aa", 1.7,
     'stroke-dasharray="22 18" opacity=".80"')
line("M782 540Q836 570 889 582", "#152b3d", 2.7)
# The diagonal lane marks are separate cream ink patches.
for x in range(50, 1510, 93):
    y = 855 - .315 * x
    line(f"M{x:.1f} {y:.1f}l48 -15", "#c7c3ae", 2.5, 'opacity=".75"')
for x in range(55, 1470, 156):
    y = 826 - .315 * x
    line(f"M{x:.1f} {y:.1f}l29 -9", "#6f8590", 1.35)
# Junction: pale crosswalks and turn guides, restrained at real display size.
for k in range(5):
    x = 812 + k*17
    y = 533 - k*5.4
    poly([(x, y), (x+8, y-3), (x+33, y+17), (x+24, y+20)],
         "#c3bdab")
line("M824 599q49-42 111-48m-95 76q51-31 108-29", "#c4c0ae", 1.8,
     'opacity=".75"')
# A couple of ink-drawn cars are enough to establish scale; no shining gloss.
for x, y, fill in [(361, 707, "#a4ada9"), (1162, 480, "#9f6e68"),
                   (1308, 394, "#bdbaa7")]:
    poly([(x, y), (x+30, y-10), (x+38, y-4), (x+8, y+7)],
         fill, INK, 1.9)
    line(f"M{x+12} {y-4}l18 -6", "#283947", 1.5)

# The promenade is a calm landing for future characters: no windows, rails or
# high-contrast marks in the central foreground.
shape("M0 934 292 844 700 715 817 889 700 1000H0Z", "#344e5e")
shape("M0 960 326 861 700 743 751 911 700 1000H0Z", "#30495a")
line("M1 939 692 720", "#81908f", 1.4, 'opacity=".75"')
line("M0 974 380 856", "#1c3548", 2)
line("M26 1000 178 947m601-138 34-28", "#526b76", 1.1, 'opacity=".65"')
# A broad bridge/shore edge gives the river a geometric, oblique opening.
shape("M700 1000 782 919 989 768 1200 652 1500 512V1000Z",
      "#0c2b41")
shape("M782 919 989 768 1200 652 1500 512V572L1212 696 1006 812 807 961Z",
      "#214256")
shape("M782 919 989 768 1200 652 1500 512V535L1204 674 996 793 793 944Z",
      "#55717a", INK, 3.7)
line("M782 919 989 768 1200 652 1500 512", "#bec0ad", 2.2)
line("M807 961 1006 812 1212 696 1500 572", INK, 4.0)
# The embankment shadow has sparse hatching only where its plane turns under.
rng = random.Random(95)
for i in range(25):
    if i in (2, 7, 14, 19):
        continue
    t = .10 + .88*i/24 + rng.uniform(-.009, .009)
    # Piecewise linear interpolation along the angled bank.
    p = [(807, 961), (1006, 812), (1212, 696), (1500, 572)]
    seg = min(int(t*3), 2)
    f = t*3-seg
    x = p[seg][0]*(1-f) + p[seg+1][0]*f
    y = p[seg][1]*(1-f) + p[seg+1][1]*f
    length = 8 + rng.randrange(18)
    line(f"M{x:.1f} {y:.1f}l{-length*.35:.1f} {length:.1f}",
         "#0c2639", rng.choice([1.1, 1.3, 1.6]))
# Railing is kept to the far bank, away from the reserved foot anchors.
line("M937 805 1495 533", "#0b1c2c", 2.9)
line("M937 813 1495 542", "#6a8184", 1.2)
for x, y in [(958, 800), (1011, 769), (1070, 737), (1135, 701),
             (1201, 670), (1272, 636), (1344, 602), (1415, 568), (1483, 536)]:
    line(f"M{x} {y}v31", "#0b1b2a", 2.4)
    circle(x, y, 2.4, "#98a8a2")

# Water has only locally placed interrupted horizontal marks. A fixed seed
# controls omission and width; SVG is static after export and never sparkles.
parts.append('<g clip-path="url(#water)" stroke-linecap="round">')
rng = random.Random(802)
for row in range(24):
    y = 620 + row*17.1
    for col in range(15):
        x = 695 + col*62 + rng.uniform(-16, 15)
        if rng.random() > .57:
            continue
        w = rng.choice([12, 18, 23, 31, 42, 56])
        colr = rng.choice(["#3c6470", "#678186", "#b6b7a3", "#d5c49d"])
        opacity = rng.choice([.35, .46, .56, .72])
        sw = rng.choice([1.3, 1.7, 2.2, 2.8])
        line(f"M{x:.1f} {y:.1f}h{w}", colr, sw,
             f'opacity="{opacity}"')
        if w > 28 and rng.random() < .35:
            line(f"M{x+w+7:.1f} {y:.1f}h{rng.randrange(6,14)}",
                 colr, max(1, sw-.3), f'opacity="{opacity}"')
parts.append('</g>')

# Only a few small bank details, with no print-like symbols or billboards.
poly([(1132, 683), (1171, 662), (1178, 669), (1137, 693)],
     "#a8ae9f", INK, 1.6)
poly([(1395, 557), (1435, 539), (1440, 546), (1401, 565)],
     "#b6b8a7", INK, 1.6)
line("M1110 857h35m19 0h16m154 35h30m13 0h8", "#93a4a0", 1.4)

parts.append("</svg>")
OUT.write_text("\n".join(parts), encoding="utf-8")
print(f"{OUT}: {len(parts)} vector elements")
