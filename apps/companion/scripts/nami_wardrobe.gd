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
