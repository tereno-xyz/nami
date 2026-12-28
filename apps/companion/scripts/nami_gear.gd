class_name NamiGear
extends Node2D
## Outfits, artifacts, headgear and pets, drawn in code in the art's texture
## space (1024 x 1024) with the same flat colour + ink line as the bust.
## An outfit is a cloth recipe for nami_look.gdshader plus the pieces drawn here.

const INK := Color("0a0908")
const BONE := Color("f6ede0")
const RED := Color("f0281e")
const GOLD := Color("e9b44c")
const GOLD_D := Color("9a6a1e")

const SLOT_OF := {
	"fit-signal": "outfit", "fit-ronin": "outfit", "fit-redsun": "outfit", "fit-idol": "outfit", "fit-oni": "outfit", "fit-zero": "outfit",
	"dye-ember": "dye", "dye-sakura": "dye", "dye-glacier": "dye", "dye-ultra": "dye", "dye-gold": "dye", "dye-venom": "dye",
	"ears-cat": "head", "ears-fox": "head", "horns-oni": "head", "halo-signal": "head", "mask-kitsune": "head", "crown-core": "head",
	"art-redsun": "back", "art-katana": "back", "art-talismans": "back", "art-wings": "back",
	"pet-miojo": "pet", "pet-energy": "pet",
}

## Cloth recipes. a/b: gradient; m: motif colour; p: pattern; l: worn open over the hoodie.
const FITS := {
	"fit-signal": {"a": "231919", "b": "231919", "accent": "f0281e", "m": "f0281e", "p": 0, "l": 0.0, "s": 0.0},
	"fit-ronin": {"a": "33393c", "b": "1c2022", "accent": "c6f135", "m": "c6f135", "p": 2, "l": 0.0, "s": 0.25},
	"fit-redsun": {"a": "f6ede0", "b": "f2dcc4", "accent": "f0281e", "m": "f0281e", "p": 1, "l": 1.0, "s": 0.0},
	"fit-idol": {"a": "2b1a5e", "b": "7a2f8f", "accent": "e9b44c", "m": "ffe9a8", "p": 3, "l": 0.0, "s": 0.9},
	"fit-oni": {"a": "4a0d12", "b": "26070b", "accent": "e9b44c", "m": "a8742a", "p": 4, "l": 1.0, "s": 0.35},
	"fit-zero": {"a": "f3f1ee", "b": "dcdad6", "accent": "f0281e", "m": "14110f", "p": 5, "l": 1.0, "s": 0.5},
}
const DYES := {
	"dye-ember": ["f0281e", "000000"], "dye-sakura": ["ff8fb3", "1a0610"], "dye-glacier": ["8fe3ff", "04101c"],
	"dye-ultra": ["a77bff", "0e0620"], "dye-gold": ["ffc64a", "140b02"], "dye-venom": ["b6f13a", "061206"],
}

var item_id := ""
var time := 0.0
var swing := 0.0  # chest and hair momentum, for chains and tassels
var spot := Vector2(940, 1010)
var _pet: Texture2D


func _ready() -> void:
	if item_id == "pet-miojo":
		_pet = load("res://art/nami-zero/pet_miojo.webp")
	elif item_id == "pet-energy":
		_pet = load("res://art/nami-zero/pet_energy.webp")


static func layer_for(id: String) -> String:
	match SLOT_OF.get(id, ""):
		"outfit": return "mid"
		"back": return "back"
		"pet": return "root"
		"head": return "back_head" if id == "halo-signal" else "head"
	return ""


func _draw() -> void:
	match item_id:
		"fit-ronin": _ronin()
		"fit-redsun": _redsun_fit()
		"fit-idol": _idol()
		"fit-oni": _oni()
		"fit-zero": _zero()
		"ears-cat": _ears(Color("17110f"), Color("ff6d78"), false)
		"ears-fox": _ears(Color("ef7f35"), Color("ffe6cf"), true)
		"horns-oni": _horns()
		"halo-signal": _halo()
		"mask-kitsune": _kitsune()
		"crown-core": _crown()
		"art-redsun": _sun()
		"art-katana": _katana()
		"art-talismans": _talismans()
		"art-wings": _wings()
		"pet-miojo", "pet-energy": _mascot()


# --- drawing helpers ----------------------------------------------------------

static func smooth(pts: Array, steps := 8) -> PackedVector2Array:
	var out := PackedVector2Array()
	var n := pts.size()
	for i in n:
		for k in steps:
			out.append((pts[i] as Vector2).cubic_interpolate(pts[(i + 1) % n], pts[(i - 1 + n) % n], pts[(i + 2) % n], float(k) / steps))
	return out


static func mir(pts: Array) -> Array:
	var out := []
	for p in pts:
		out.append(Vector2(1054.0 - p.x, p.y))
	return out


func _poly(pts, fill: Color, line := 5.0, ink := INK) -> void:
	var a := PackedVector2Array(pts)
	if Geometry2D.triangulate_polygon(a).is_empty():
		push_warning("NAMI gear: bad polygon in " + item_id)
		return
	draw_colored_polygon(a, fill)
	if line > 0.0:
		a.append(a[0])
		draw_polyline(a, ink, line, true)


## Fill with a top and a bottom colour.
func _grad(pts, top: Color, bottom: Color, line := 5.0) -> void:
	var a := PackedVector2Array(pts)
	var y0 := INF
	var y1 := -INF
	for p in a:
		y0 = minf(y0, p.y)
		y1 = maxf(y1, p.y)
	var cols := PackedColorArray()
	for p in a:
		cols.append(top.lerp(bottom, (p.y - y0) / maxf(1.0, y1 - y0)))
	draw_polygon(a, cols)
	if line > 0.0:
		a.append(a[0])
		draw_polyline(a, INK, line, true)


func _glow(pts, c: Color, w := 4.0) -> void:
	var a := PackedVector2Array(pts)
	draw_polyline(a, Color(c, 0.18), w * 4.0, true)
	draw_polyline(a, Color(c, 0.35), w * 2.0, true)
	draw_polyline(a, c, w, true)


func _arc(a: Vector2, b: Vector2, sag: float, n := 18) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in n + 1:
		var t := float(i) / n
		out.append(a.lerp(b, t) + Vector2(swing * 60.0 * sin(t * PI), sag * sin(t * PI)))
	return out


func _chain(a: Vector2, b: Vector2, sag: float, c := GOLD) -> void:
	var pts := _arc(a, b, sag)
	draw_polyline(pts, INK, 11.0, true)
	draw_polyline(pts, c, 5.0, true)
	for i in range(1, pts.size() - 1, 2):
		draw_circle(pts[i], 5.5, INK)
		draw_circle(pts[i], 3.4, c.lightened(0.3))


func _tassel(at: Vector2, c: Color, len := 74.0) -> void:
	var tip := at + Vector2(swing * 110.0 + sin(time * 1.6 + at.x) * 3.0, len)
	draw_line(at, at.lerp(tip, 0.4), INK, 9.0, true)
	draw_line(at, at.lerp(tip, 0.4), GOLD, 4.0, true)
	var k := at.lerp(tip, 0.42)
	_poly([k + Vector2(-10, 0), k + Vector2(10, 0), tip + Vector2(15, 0), tip + Vector2(5, 7), tip + Vector2(-6, 4), tip + Vector2(-15, 0)], c, 4.0)
	draw_circle(k, 10.0, INK)
	draw_circle(k, 6.5, GOLD)


func _lapels(fill: Color, trim: Color, inner_w := 62.0) -> void:
	for s in 2:
		var pts := [Vector2(452, 520), Vector2(392, 566), Vector2(368, 700), Vector2(334, 860), Vector2(306, 1040), Vector2(306 + inner_w + 18, 1040), Vector2(392, 870), Vector2(424, 700), Vector2(462, 588)]
		if s == 1:
			pts = mir(pts)
		_poly(pts, fill)
		var edge := PackedVector2Array(pts.slice(5) + [pts[0]])
		draw_polyline(edge, INK, 13.0, true)
		draw_polyline(edge, trim, 7.0, true)


# --- outfits ------------------------------------------------------------------

func _ronin() -> void:
	var lime := Color("c6f135")
	for s in 2:
		for k in range(2, -1, -1):
			var o := Vector2(-16.0 * k, 62.0 * k)
			var pts := [Vector2(322, 566) + o, Vector2(356, 612) + o, Vector2(344, 684) + o, Vector2(246, 716) + o, Vector2(150, 742) + o, Vector2(112, 700) + o, Vector2(150, 624) + o, Vector2(226, 574) + o]
			if s == 1:
				pts = mir(pts)
			_grad(pts, Color("5a6468"), Color("1b1f21"), 6.0)
			_glow([pts[2], pts[3], pts[4]], lime.darkened(0.12 * k), 3.6)
			if k == 0:
				var top := [pts[0], pts[7], pts[6], pts[6].lerp(pts[7], 0.5) + Vector2(0, 26), pts[0] + Vector2(-8 if s == 0 else 8, 24)]
				_poly(top, Color("8d999d"), 0.0)
				var c: Vector2 = (pts[1] + pts[6]) * 0.5 + Vector2(0, 16)
				draw_circle(c, 23.0, INK)
				draw_circle(c, 17.0, lime.darkened(0.55))
				draw_circle(c, 11.0 + sin(time * 3.0) * 1.5, lime)
		var strap := [Vector2(372, 650), Vector2(402, 640), Vector2(420, 760), Vector2(470, 1030), Vector2(430, 1030), Vector2(390, 770)]
		strap = mir(strap) if s == 1 else strap
		_poly(strap, Color("14171a"))
		_glow([strap[0].lerp(strap[1], 0.5), strap[5].lerp(strap[2], 0.5), strap[4].lerp(strap[3], 0.5)], lime, 2.0)
	_poly([Vector2(410, 716), Vector2(644, 716), Vector2(630, 752), Vector2(424, 752)], Color("14171a"))
	_poly([Vector2(500, 706), Vector2(554, 706), Vector2(566, 734), Vector2(527, 766), Vector2(488, 734)], Color("8d999d"))
	draw_circle(Vector2(527, 732), 10.0 + sin(time * 3.0), lime)


func _redsun_fit() -> void:
	_lapels(RED, GOLD)
	for s in 2:
		# Shoulder crest: a small sun over two waves.
		var c := Vector2(244, 676) if s == 0 else Vector2(810, 676)
		draw_circle(c, 40.0, INK)
		draw_circle(c, 34.0, RED)
		for k in 3:
			draw_arc(c + Vector2(0, 26), 10.0 + k * 9.0, PI, TAU, 18, BONE, 4.0, true)
	# Twisted cord that closes the coat.
	var cord := _arc(Vector2(398, 716), Vector2(656, 716), 20.0, 26)
	draw_polyline(cord, INK, 30.0, true)
	draw_polyline(cord, BONE, 20.0, true)
	for i in range(1, cord.size() - 1):
		draw_line(cord[i] + Vector2(-5, -9), cord[i] + Vector2(5, 9), Color("c9a77f"), 3.5, true)
	_tassel(Vector2(470, 736), RED)
	_tassel(Vector2(584, 736), RED)
	_poly(smooth([Vector2(527, 700), Vector2(556, 728), Vector2(527, 764), Vector2(498, 728)]), GOLD)
	draw_circle(Vector2(527, 731), 9.0, RED)


func _idol() -> void:
	for s in 2:
		var cape := [Vector2(398, 560), Vector2(300, 566), Vector2(196, 612), Vector2(118, 716), Vector2(96, 836), Vector2(150, 822), Vector2(186, 850), Vector2(232, 812), Vector2(280, 832), Vector2(318, 782), Vector2(356, 790), Vector2(386, 690)]
		cape = mir(cape) if s == 1 else cape
		_grad(cape, Color("4a2ba0"), Color("1c0f42"), 6.0)
		var hem := PackedVector2Array(cape.slice(4, 11))
		draw_polyline(hem, INK, 15.0, true)
		draw_polyline(hem, GOLD, 8.0, true)
		for k in 5:
			var at: Vector2 = (cape[2] as Vector2).lerp(cape[10], 0.15 + 0.17 * k) + Vector2(0, 26.0 * sin(k * 2.1))
			_star(at, 9.0 + 4.0 * sin(time * 2.4 + k * 1.7), Color("ffe9a8"))
		var ep := [Vector2(296, 560), Vector2(180, 606), Vector2(140, 668), Vector2(206, 676), Vector2(318, 624)]
		ep = mir(ep) if s == 1 else ep
		_grad(ep, Color("ffd778"), GOLD_D, 6.0)
		for k in 7:
			var a: Vector2 = (ep[2] as Vector2).lerp(ep[4], k / 6.0) + Vector2(0, -2)
			draw_line(a, a + Vector2(swing * 40.0, 34), INK, 9.0, true)
			draw_line(a, a + Vector2(swing * 40.0, 32), GOLD, 4.5, true)
	_chain(Vector2(352, 640), Vector2(702, 640), 92.0)
	_chain(Vector2(372, 650), Vector2(682, 650), 48.0, Color("f4e3b8"))
	# Ribbon collar with a stone.
	for s in 2:
		var bow := [Vector2(527, 566), Vector2(470, 536), Vector2(436, 560), Vector2(446, 604), Vector2(500, 598)]
		_poly(smooth(mir(bow) if s == 1 else bow), Color("d9418c"))
	_poly([Vector2(527, 546), Vector2(550, 570), Vector2(527, 604), Vector2(504, 570)], Color("8fe3ff"))
	_poly([Vector2(527, 546), Vector2(550, 570), Vector2(527, 574)], Color("e8fbff"), 0.0)


func _oni() -> void:
	_lapels(Color("17090a"), GOLD, 54.0)
	# Fur mantle: rows of spikes, back row dark, front row lit.
	for s in 2:
		for ring in 3:
			var n := 12
			for i in n:
				var t := (i + 0.5 * (ring % 2)) / float(n)
				var at := Vector2(410, 556).bezier_interpolate(Vector2(330, 540), Vector2(180, 580), Vector2(122 + ring * 16, 716 - ring * 14), t) + Vector2(0, -6 + ring * -10)
				var d := Vector2(-0.5 - 0.35 * t, 1.0 - 0.45 * t).normalized().rotated(0.12 * sin(i * 2.3 + ring) + 0.03 * sin(time * 1.4 + i))
				var ln := (128.0 - ring * 30.0) * (1.0 + 0.2 * sin(i * 3.1 + ring * 2.0))
				var w := d.orthogonal() * 21.0
				var tri := [at + w, at + d * ln, at - w, at - d * 18.0]
				_poly(mir(tri) if s == 1 else tri, [Color("120c0c"), Color("2c1514"), Color("5a2a22")][ring], 4.0)
	# Oni mask worn on the shoulder.
	var c := Vector2(232, 700)
	_poly(smooth([c + Vector2(-58, -44), c + Vector2(0, -60), c + Vector2(58, -44), c + Vector2(62, 14), c + Vector2(30, 62), c + Vector2(-30, 62), c + Vector2(-62, 14)]), Color("c81e1a"), 6.0)
	for k in [-1, 1]:
		_poly([c + Vector2(k * 26, -52), c + Vector2(k * 60, -106), c + Vector2(k * 52, -42)], GOLD)
		_poly([c + Vector2(k * 12, -14), c + Vector2(k * 46, -28), c + Vector2(k * 40, -4)], Color("ffd36b"), 4.0)
		draw_circle(c + Vector2(k * 30, -13), 5.0, INK)
		_poly([c + Vector2(k * 16, 26), c + Vector2(k * 32, 24), c + Vector2(k * 25, -2 + 6)], BONE, 3.5)
	draw_line(c + Vector2(-34, 30), c + Vector2(34, 30), INK, 7.0, true)
	_chain(Vector2(290, 730), Vector2(700, 676), 70.0)
	_tassel(Vector2(776, 716), Color("c81e1a"), 96.0)


func _zero() -> void:
	_lapels(BONE.lightened(0.4), RED, 58.0)
	for s in 2:
		var tab := [Vector2(312, 574), Vector2(190, 620), Vector2(168, 664), Vector2(206, 676), Vector2(330, 622)]
		tab = mir(tab) if s == 1 else tab
		_poly(tab, Color("14110f"))
		var a: Vector2 = tab[1]
		var b: Vector2 = tab[4]
		for k in 9:
			var q := a.lerp(b, 0.2 + k * 0.075)
			draw_line(q + Vector2(0, -8), q + Vector2(0, 18), BONE, 2.0 + float((k * 5) % 4), false)
		# Red signal lamp, as in the Protocol Zero portraits.
		var l: Vector2 = (tab[2] as Vector2) + Vector2(-6 if s == 0 else 6, -6)
		var on := 0.55 + 0.45 * sin(time * 4.0 + s * PI)
		draw_circle(l, 46.0, Color(RED, 0.16 * on))
		draw_circle(l, 20.0, INK)
		draw_circle(l, 14.0, RED.darkened(0.5).lerp(Color("ff6a5c"), on))
	_poly([Vector2(686, 720), Vector2(760, 706), Vector2(768, 748), Vector2(694, 762)], RED)
	for k in 5:
		draw_line(Vector2(700 + k * 11, 726 - k * 2), Vector2(705 + k * 11, 752 - k * 2), BONE, 3.0 + (k % 2) * 3.0)


func _star(c: Vector2, r: float, col: Color) -> void:
	var pts := PackedVector2Array()
	for k in 8:
		pts.append(c + Vector2.from_angle(k * TAU / 8.0 - PI / 2.0) * (r if k % 2 == 0 else r * 0.3))
	draw_colored_polygon(pts, col)


# --- head ---------------------------------------------------------------------

func _ears(fur: Color, inner: Color, fox: bool) -> void:
	for s in 2:
		var tw := maxf(0.0, sin(time * 0.9 + s * 2.0) - 0.93) * 120.0
		var pts := [Vector2(338, 172), Vector2(334, 78), Vector2(352 - tw, -44 if fox else -26), Vector2(420, 24), Vector2(470, 78), Vector2(404, 118)]
		var inn := [Vector2(360, 126), Vector2(358, 70), Vector2(366 - tw, 0 if fox else 8), Vector2(406, 44), Vector2(432, 80)]
		if s == 1:
			pts = mir(pts)
			inn = mir(inn)
		_poly(smooth(pts, 5), fur, 6.0)
		_poly(smooth(inn, 5), inner, 0.0)
		if fox:
			_poly([pts[2], (pts[2] as Vector2).lerp(pts[1], 0.35), (pts[2] as Vector2).lerp(pts[3], 0.12) + Vector2(0, 26), (pts[2] as Vector2).lerp(pts[3], 0.45)], Color("2a1712"), 0.0)
		var tuft := [Vector2(392, 118), Vector2(396, 66), Vector2(410, 96), Vector2(426, 62), Vector2(430, 104)]
		_poly(mir(tuft) if s == 1 else tuft, BONE if fox else fur.lightened(0.16), 0.0)


func _horns() -> void:
	for s in 2:
		var pts := [Vector2(412, 96), Vector2(372, 40), Vector2(352, -30), Vector2(368, -108), Vector2(396, -40), Vector2(434, 14), Vector2(476, 62), Vector2(450, 92)]
		pts = mir(pts) if s == 1 else pts
		_grad(smooth(pts, 5), Color("ffd98a"), Color("b3160f"), 6.0)
		for k in 3:
			var a := (pts[0] as Vector2).lerp(pts[2], 0.25 + k * 0.24)
			var b := (pts[6] as Vector2).lerp(pts[4], 0.25 + k * 0.24)
			draw_line(a, b, Color(INK, 0.75), 4.5, true)
		var band := [Vector2(404, 104), Vector2(398, 84), Vector2(470, 50), Vector2(486, 70)]
		_poly(mir(band) if s == 1 else band, GOLD)


func _halo() -> void:
	var c := Vector2(527, 250)
	for k in 12:
		var a := time * 0.35 + k * TAU / 12.0
		var col := RED if k % 3 == 0 else BONE
		var r := 372.0
		draw_arc(c, r, a, a + 0.34, 12, Color(col, 0.18), 30.0, true)
		draw_arc(c, r, a, a + 0.34, 12, col, 9.0, true)
	for k in 4:
		var a := -time * 0.5 + k * TAU / 4.0
		draw_arc(c, 410.0, a, a + 0.7, 24, Color(RED, 0.8), 3.0, true)
		var q := c + Vector2.from_angle(a) * 410.0
		draw_circle(q, 9.0, RED)


func _kitsune() -> void:
	draw_set_transform(Vector2(668, 128), 0.42, Vector2(1.0, 1.0))
	draw_line(Vector2(-150, 34), Vector2(-60, 0), RED, 8.0, true)
	for k in [-1, 1]:
		_poly([Vector2(k * 26, -60), Vector2(k * 82, -140), Vector2(k * 86, -34)], BONE, 6.0)
		_poly([Vector2(k * 44, -64), Vector2(k * 74, -112), Vector2(k * 74, -48)], RED, 0.0)
	_poly(smooth([Vector2(0, -78), Vector2(76, -52), Vector2(84, 14), Vector2(30, 66), Vector2(0, 96), Vector2(-30, 66), Vector2(-84, 14), Vector2(-76, -52)]), BONE, 6.0)
	for k in [-1, 1]:
		_poly([Vector2(k * 18, 6), Vector2(k * 62, -18), Vector2(k * 56, 6)], INK, 0.0)
		draw_line(Vector2(k * 16, 12), Vector2(k * 66, 12), RED, 5.0, true)
		draw_line(Vector2(k * 34, 34), Vector2(k * 74, 28), RED, 4.0, true)
		draw_line(Vector2(k * 34, 46), Vector2(k * 66, 46), RED, 4.0, true)
	draw_circle(Vector2(0, -44), 11.0, RED)
	draw_circle(Vector2(0, 80), 7.0, INK)
	draw_set_transform(Vector2.ZERO)


func _crown() -> void:
	for k in 7:
		var u := (k - 3) / 3.0
		var c := Vector2(527 + u * 196.0, -6.0 + absf(u) * absf(u) * 86.0 + sin(time * 1.8 + k) * 6.0)
		var h := 74.0 - absf(u) * 30.0
		var tilt := u * 0.5
		var pts := []
		for q in [Vector2(0, -h), Vector2(17, -8), Vector2(0, h * 0.34), Vector2(-17, -8)]:
			pts.append(c + (q as Vector2).rotated(tilt))
		for r in 3:
			draw_circle(c, 34.0 - r * 9.0, Color(RED, 0.07))
		_grad(pts, Color("ffe0a0"), RED, 5.0)
		_poly([pts[0], pts[1], c], Color(1, 1, 1, 0.45), 0.0)


# --- artifacts (behind her) ----------------------------------------------------

func _sun() -> void:
	var c := Vector2(527, 330)
	for k in 24:
		var a := time * 0.06 + k * TAU / 24.0
		var r1 := 640.0 + 40.0 * sin(time * 1.2 + k * 2.0)
		draw_colored_polygon([c + Vector2.from_angle(a - 0.055) * 400.0, c + Vector2.from_angle(a) * r1, c + Vector2.from_angle(a + 0.055) * 400.0], Color(GOLD if k % 2 else RED, 0.9))
	draw_circle(c, 398.0, GOLD)
	draw_circle(c, 380.0, Color("d81e14"))
	for k in 4:
		draw_arc(c, 340.0 - k * 34.0, time * (0.1 + 0.05 * k), time * (0.1 + 0.05 * k) + 4.6, 64, Color(GOLD, 0.65), 4.0, true)


func _katana() -> void:
	for s in 2:
		var d := Vector2(-0.62, -1.0).normalized() if s == 0 else Vector2(0.62, -1.0).normalized()
		var root := Vector2(300 if s == 0 else 754, 660)
		var n := d.orthogonal()
		var guard := root + d * 180.0
		_poly([root + n * 22, guard + n * 22, guard - n * 22, root - n * 22], Color("7d120d"))
		var tip := guard + d * 250.0
		_poly([guard + n * 17, tip + n * 14, tip - n * 14, guard - n * 17], Color("17110f"), 6.0)
		for k in 6:
			var q := guard + d * (28.0 + k * 38.0)
			_poly([q + d * 15, q + n * 13, q - d * 15, q - n * 13], BONE, 0.0)
		_poly([tip + n * 18, tip + d * 22 + n * 14, tip + d * 22 - n * 14, tip - n * 18], GOLD)
		_poly(smooth([guard + n * 52, guard + d * 12, guard - n * 52, guard - d * 12]), GOLD, 6.0)
		var rib := tip + d * 6
		for r in 2:
			var e := rib + Vector2((-1 if s == 0 else 1) * (50 + r * 24), 80 + r * 46) + Vector2(sin(time * 1.7 + r) * 12.0 + swing * 120.0, 0)
			draw_polyline(_arc(rib, e, 14.0), INK, 15.0, true)
			draw_polyline(_arc(rib, e, 14.0), RED, 9.0, true)


func _talismans() -> void:
	for k in 7:
		var a := time * 0.42 + k * TAU / 7.0
		var depth := sin(a)
		var c := Vector2(527 + cos(a) * 520.0, 420 + depth * 90.0 + sin(time * 1.5 + k) * 14.0)
		var sc := 0.86 + depth * 0.2
		var w := 38.0 * sc * (0.45 + 0.55 * absf(sin(a * 1.0 + 0.6)))
		var h := 88.0 * sc
		draw_rect(Rect2(c - Vector2(w + 12, h + 12), Vector2(w + 12, h + 12) * 2.0), Color(RED, 0.10))
		draw_rect(Rect2(c - Vector2(w + 4, h + 4), Vector2(w + 4, h + 4) * 2.0), INK)
		draw_rect(Rect2(c - Vector2(w, h), Vector2(w, h) * 2.0), BONE)
		draw_rect(Rect2(c - Vector2(w * 0.72, h * 0.86), Vector2(w * 0.72, h * 0.86) * 2.0), RED, false, 4.0)
		draw_circle(c + Vector2(0, -h * 0.5), w * 0.42, RED)
		for r in 3:
			draw_line(c + Vector2(-w * 0.4, -h * 0.02 + r * h * 0.24), c + Vector2(w * 0.4, h * 0.05 + r * h * 0.24), INK, 5.0)


func _wings() -> void:
	for s in 2:
		for k in 6:
			var flap := sin(time * 1.3) * 0.06
			var a := -2.85 + k * 0.25 + flap * (1.0 + k * 0.3)
			var ln := 640.0 - k * 46.0 if k > 0 else 560.0
			var root := Vector2(330, 610)
			var d := Vector2.from_angle(a)
			var n := d.orthogonal()
			var pts := [root + d * 90.0 - n * 12.0, root + d * (ln * 0.62) - n * 46.0, root + d * ln, root + d * (ln * 0.55) + n * 16.0]
			pts = mir(pts) if s == 1 else pts
			var base := RED.lerp(GOLD, k / 6.0)
			draw_colored_polygon(PackedVector2Array(pts), Color(base, 0.55))
			_glow(pts + [pts[0]], base.lightened(0.25), 3.5)


# --- pets ---------------------------------------------------------------------

func _mascot() -> void:
	if _pet == null:
		return
	var beat := time * (5.2 if item_id == "pet-energy" else 3.0)
	var hop := absf(sin(beat))
	var squash := 1.0 - 0.10 * pow(1.0 - hop, 4.0)
	var size := Vector2(250, 250 * _pet.get_height() / float(_pet.get_width()))
	var foot := spot
	draw_set_transform(foot, 0.0, Vector2(1.0 - hop * 0.2, 0.2))
	draw_circle(Vector2.ZERO, 84.0, Color(0, 0, 0, 0.45))
	draw_set_transform(foot + Vector2(0, -hop * 26.0), sin(beat * 0.5) * 0.06, Vector2(2.0 - squash, squash))
	draw_texture_rect(_pet, Rect2(Vector2(-size.x * 0.5, -size.y), size), false)
	draw_set_transform(Vector2.ZERO)
