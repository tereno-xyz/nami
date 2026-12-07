class_name NamiWardrobeItem
extends Node2D
## One wardrobe item, drawn in code in texture space (1024 x 1024 art canvas).
## The console's canvas rig draws the same shapes (drawWardrobeItem in ui.ts);
## keep the two in step. Catalog and unlock rules: packages/dashboard/src/wardrobe.ts.

const SLOT_OF := {
	"pin-tereno": "chest",
	"clip-star": "hair",
	"ears-cat": "head",
	"ears-fox": "head",
	"visor-sentinel": "face",
	"pet-byte": "pet",
	"clip-base": "hair",
	"scarf-winter": "chest",
	"glasses-holo": "face",
	"pet-kit": "pet",
}

## Which bone an item rides on.
static func bone_for(slot: String) -> String:
	match slot:
		"chest": return "chest"
		"pet": return "root"
		_: return "head"

var item_id := ""
var time := 0.0
var look := Vector2.ZERO

const INK := Color(0.078, 0.063, 0.071)
const ACCENT := Color(0.91, 0.251, 0.11)
const GOLD := Color(0.949, 0.722, 0.294)
const BLUE := Color(0.431, 0.659, 0.996)


func _draw() -> void:
	match item_id:
		"pin-tereno": _pin()
		"clip-star": _star(Vector2(372, 190), 24.0, 10.0, -0.3, GOLD, Color(0.48, 0.29, 0.0))
		"ears-cat": _ears(INK, ACCENT, Color(0, 0, 0, 0), 0.0)
		"ears-fox": _ears(Color(0.94, 0.54, 0.24), Color(1, 0.86, 0.75), Color(1, 1, 1), 16.0)
		"visor-sentinel": _visor()
		"pet-byte": _byte()
		"clip-base": _base_charm()
		"scarf-winter": _scarf()
		"glasses-holo": _holo()
		"pet-kit": _kit()


func _pin() -> void:
	var c := Vector2(420, 690)
	draw_circle(c, 24.0, Color(1, 1, 1))
	draw_circle(c, 20.0, ACCENT)
	draw_rect(Rect2(c + Vector2(-10, -10), Vector2(20, 5)), Color(1, 1, 1))
	draw_rect(Rect2(c + Vector2(-2.5, -10), Vector2(5, 20)), Color(1, 1, 1))


func _star(c: Vector2, r_out: float, r_in: float, rot: float, fill: Color, line: Color) -> void:
	var pts := PackedVector2Array()
	for k in 10:
		var r := r_out if k % 2 == 0 else r_in
		var a := rot - PI / 2.0 + k * PI / 5.0
		pts.append(c + Vector2(cos(a), sin(a)) * r)
	draw_colored_polygon(pts, fill)
	pts.append(pts[0])
	draw_polyline(pts, line, 2.5, true)


func _ears(outer: Color, inner: Color, tip: Color, extra: float) -> void:
	for side in [-1.0, 1.0]:
		var base_a := Vector2(512 + side * 117, 120)
		var top := Vector2(512 + side * 92, 25 - extra)
		var base_b := Vector2(512 + side * 42, 85)
		var ear := PackedVector2Array([base_a, top, base_b])
		draw_colored_polygon(ear, outer)
		var mid := (base_a + base_b + top) / 3.0
		var inner_pts := PackedVector2Array([base_a.lerp(mid, 0.45), top.lerp(mid, 0.4), base_b.lerp(mid, 0.45)])
		draw_colored_polygon(inner_pts, inner)
		if tip.a > 0.0:
			draw_colored_polygon(PackedVector2Array([top, top.lerp(base_a, 0.28), top.lerp(base_b, 0.28)]), tip)
		var outline := PackedVector2Array([base_a, top, base_b])
		draw_polyline(outline, INK, 3.0, true)


func _visor() -> void:
	var band := PackedVector2Array([Vector2(380, 298), Vector2(650, 310), Vector2(644, 368), Vector2(386, 356)])
	draw_colored_polygon(band, Color(BLUE, 0.32))
	var outline := band.duplicate()
	outline.append(band[0])
	draw_polyline(outline, BLUE, 3.0, true)
	draw_line(Vector2(398, 310), Vector2(520, 315), Color(1, 1, 1, 0.55), 3.0, true)
	draw_circle(Vector2(636, 322), 4.0, ACCENT)


func _byte() -> void:
	var c := Vector2(860, 600) + Vector2(sin(time * 0.9) * 10.0, sin(time * 2.1) * 12.0)
	# soft shadow far below, so she reads as floating
	var sh := PackedVector2Array()
	for k in 20:
		var a := TAU * k / 20.0
		sh.append(Vector2(860, 690) + Vector2(cos(a) * 26.0, sin(a) * 6.0))
	draw_colored_polygon(sh, Color(0, 0, 0, 0.22))
	# antenna
	draw_line(c + Vector2(0, -34), c + Vector2(6, -54), INK, 3.0, true)
	draw_circle(c + Vector2(6, -56), 5.0, ACCENT)
	# body
	draw_circle(c, 35.0, INK)
	draw_circle(c, 32.0, Color(0.91, 0.894, 0.855))
	# face screen
	var screen := Rect2(c + Vector2(-22, -12), Vector2(44, 24))
	draw_rect(screen, INK)
	var eye := c + Vector2(look.x * 8.0, look.y * 4.0)
	draw_circle(eye + Vector2(-8, 0), 4.0, BLUE)
	draw_circle(eye + Vector2(8, 0), 4.0, BLUE)
	# side fins
	draw_line(c + Vector2(-35, 6), c + Vector2(-48, 14), INK, 4.0, true)
	draw_line(c + Vector2(35, 6), c + Vector2(48, 14), INK, 4.0, true)


# ---- Shop looks (Season 1). Same shapes as drawWardrobeItem in ui.ts. ----

func _outline(pts: PackedVector2Array, color: Color, width: float) -> void:
	var closed := pts.duplicate()
	closed.append(pts[0])
	draw_polyline(closed, color, width, true)


func _ellipse(c: Vector2, rx: float, ry: float) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for k in 28:
		var a := TAU * k / 28.0
		pts.append(c + Vector2(cos(a) * rx, sin(a) * ry))
	return pts


func _base_charm() -> void:
	draw_line(Vector2(640, 168), Vector2(652, 186), Color(0.788, 0.769, 0.733), 3.0, true)
	draw_circle(Vector2(652, 204), 22.0, Color(1, 1, 1))
	draw_circle(Vector2(652, 204), 19.0, Color(0.0, 0.322, 1.0))
	draw_rect(Rect2(633, 201, 25, 6), Color(1, 1, 1))


func _scarf() -> void:
	var red := Color(0.784, 0.196, 0.235)
	var dark := Color(0.494, 0.11, 0.141)
	var tail := PackedVector2Array([Vector2(548, 548), Vector2(584, 548), Vector2(598, 650), Vector2(560, 650)])
	draw_colored_polygon(tail, Color(0.659, 0.149, 0.184))
	_outline(tail, dark, 3.0)
	draw_rect(Rect2(554, 600, 38, 5), Color(1, 1, 1, 0.8))
	draw_rect(Rect2(556, 614, 38, 5), Color(1, 1, 1, 0.8))
	for k in 4:
		draw_line(Vector2(564 + k * 10, 650), Vector2(564 + k * 10, 664), dark, 2.0)
	var band := PackedVector2Array([Vector2(452, 498), Vector2(468, 501), Vector2(484, 504), Vector2(501, 505), Vector2(517, 506), Vector2(533, 505), Vector2(550, 504), Vector2(566, 501), Vector2(582, 498), Vector2(604, 552), Vector2(582, 557), Vector2(560, 562), Vector2(538, 565), Vector2(516, 566), Vector2(494, 565), Vector2(472, 562), Vector2(450, 557), Vector2(428, 552)])
	draw_colored_polygon(band, red)
	_outline(band, dark, 3.0)
	var x := 462.0
	while x <= 594.0:
		draw_line(Vector2(x, 504), Vector2(x + (x - 516.0) * 0.12, 556), Color(dark, 0.55), 2.0)
		x += 16.0


func _holo() -> void:
	var cyan := Color(0.494, 0.91, 1.0)
	for c in [Vector2(448, 332), Vector2(580, 336)]:
		var r := Rect2(c - Vector2(46, 26), Vector2(92, 52))
		draw_rect(r, Color(cyan, 0.26))
		draw_rect(r, cyan, false, 3.0)
		var sy := r.position.y + fmod(time * 36.0, 52.0)
		draw_rect(Rect2(r.position.x, sy, 92, 3), Color(1, 1, 1, 0.45))
	var bridge := PackedVector2Array()
	for k in 9:
		var f := k / 8.0
		bridge.append(Vector2(494, 330).lerp(Vector2(534, 332), f) + Vector2(0, -8.0 * sin(PI * f)))
	draw_polyline(bridge, cyan, 3.0, true)


func _kit() -> void:
	var orange := Color(0.941, 0.541, 0.239)
	var c := Vector2(860, 610) + Vector2(sin(time * 0.8) * 8.0, sin(time * 1.9) * 10.0)
	draw_colored_polygon(_ellipse(Vector2(860, 700), 30.0, 6.0), Color(0, 0, 0, 0.22))
	var tail := PackedVector2Array([c + Vector2(26, 18), c + Vector2(72, -6), c + Vector2(60, 30)])
	draw_colored_polygon(tail, orange)
	_outline(tail, INK, 3.0)
	draw_colored_polygon(PackedVector2Array([c + Vector2(72, -6), c + Vector2(62, 6), c + Vector2(66, 16)]), Color(1, 1, 1))
	var body := _ellipse(c + Vector2(0, 22), 30.0, 22.0)
	draw_colored_polygon(body, orange)
	_outline(body, INK, 3.0)
	draw_circle(c + Vector2(0, -12), 30.0, INK)
	draw_circle(c + Vector2(0, -12), 27.0, orange)
	for side in [-1.0, 1.0]:
		var ear := PackedVector2Array([c + Vector2(side * 26, -24), c + Vector2(side * 20, -62), c + Vector2(side * 4, -36)])
		draw_colored_polygon(ear, orange)
		_outline(ear, INK, 3.0)
	draw_colored_polygon(PackedVector2Array([c + Vector2(-18, -4), c + Vector2(18, -4), c + Vector2(0, 14)]), Color(1, 0.957, 0.918))
	draw_circle(c + Vector2(0, 6), 4.0, INK)
	var eye := Vector2(look.x * 4.0, look.y * 3.0)
	draw_circle(c + Vector2(-10, -16) + eye, 4.0, INK)
	draw_circle(c + Vector2(10, -16) + eye, 4.0, INK)
