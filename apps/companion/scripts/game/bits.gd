class_name Bits
extends RefCounted
## Small drawn pieces: the YES/NO tug of war, step rail, meter, burst, wipe,
## price line, frame, and the foil card for NAMI Zero.


class Tug:
	extends Control
	var yes := 0.5
	var _v := 0.5
	var thin := false

	func _init(p := 0.5, small := false) -> void:
		yes = p
		thin = small
		custom_minimum_size.y = 20 if small else 66
		mouse_filter = MOUSE_FILTER_IGNORE

	func _process(dt: float) -> void:
		if thin and is_equal_approx(_v, yes):
			return
		_v = lerpf(_v, yes, 1.0 - exp(-dt * 6.0))
		queue_redraw()

	func _draw() -> void:
		var t := Time.get_ticks_msec() * 0.001
		var x := size.x * clampf(_v, 0.05, 0.95) + (0.0 if thin or UI.calm else sin(t * 5.0) * 3.0)
		var s := size.y * 0.35
		draw_colored_polygon([Vector2(s, 0), Vector2(x + s * 0.5, 0), Vector2(x - s * 0.5, size.y), Vector2(0, size.y)], UI.YES)
		draw_colored_polygon([Vector2(x + s * 0.5 + 4, 0), Vector2(size.x, 0), Vector2(size.x - s, size.y), Vector2(x - s * 0.5 + 4, size.y)], UI.NO)
		if thin:
			return
		draw_line(Vector2(x + s * 0.5 + 2, -8), Vector2(x - s * 0.5 + 2, size.y + 8), UI.BONE, 6.0, true)
		if not UI.calm:
			for k in 6:
				var u := fmod(t * 1.7 + k * 0.17, 1.0)
				var d := Vector2(cos(k * 2.4) * 46.0, -36.0 + k * 13.0) * u
				draw_circle(Vector2(x, size.y * 0.5) + d, 3.5 * (1.0 - u), Color(UI.BONE, 1.0 - u))
		var y := size.y * 0.5 + 13
		draw_string(UI.display, Vector2(26, y), "YES %d¢" % roundi(yes * 100), HORIZONTAL_ALIGNMENT_LEFT, -1, 38, UI.INK)
		var n := "NO %d¢" % roundi((1.0 - yes) * 100)
		draw_string(UI.display, Vector2(size.x - 26 - UI.display.get_string_size(n, HORIZONTAL_ALIGNMENT_LEFT, -1, 38).x, y), n, HORIZONTAL_ALIGNMENT_LEFT, -1, 38, UI.INK)


class Steps:
	extends Control
	var names: Array
	var at := 0 : set = _set_at

	func _init(n: Array, i := 0) -> void:
		names = n
		at = i
		custom_minimum_size.y = 40
		mouse_filter = MOUSE_FILTER_IGNORE

	func _set_at(v: int) -> void:
		at = v
		queue_redraw()

	func _draw() -> void:
		var w := size.x / names.size()
		for i in names.size():
			var r := Rect2(i * w, 0, w - 4, size.y)
			var on := i == at
			draw_colored_polygon(UI.skew(r, 12), UI.RED if on else (UI.WINE if i < at else UI.INK2))
			var t: String = ("%d  " % (i + 1)) + str(names[i])
			var fs := 22 if w > 130 else 17
			var tw := UI.display.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
			draw_string(UI.display, Vector2(r.position.x + (r.size.x - tw) * 0.5, 28), t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, UI.BONE if i <= at else UI.MUTE)


class Meter:
	extends Control
	var value := 0.0
	var tint := UI.RED
	var _v := 0.0

	func _init(v := 0.0, c := UI.RED, h := 14) -> void:
		value = clampf(v, 0.0, 1.0)
		tint = c
		custom_minimum_size = Vector2(80, h)
		size_flags_horizontal = SIZE_EXPAND_FILL
		size_flags_vertical = SIZE_SHRINK_CENTER
		mouse_filter = MOUSE_FILTER_IGNORE

	func _process(dt: float) -> void:
		if not is_equal_approx(_v, value):
			_v = lerpf(_v, value, 1.0 - exp(-dt * 5.0))
			if absf(_v - value) < 0.002:
				_v = value
			queue_redraw()

	func _draw() -> void:
		draw_colored_polygon(UI.skew(Rect2(Vector2.ZERO, size), size.y * 0.5), Color(UI.BONE, 0.14))
		if _v > 0.005:
			draw_colored_polygon(UI.skew(Rect2(0, 0, maxf(size.y * 1.1, size.x * _v), size.y), size.y * 0.5), tint)


## Dark slanted panel behind a block of content.
class Frame:
	extends MarginContainer
	var fill := Color(UI.INK, 0.88)
	var edge := Color(UI.BONE, 0.16)

	func _init(pad := 22, c := Color(UI.INK, 0.88)) -> void:
		fill = c
		size_flags_horizontal = SIZE_EXPAND_FILL
		for m in ["left", "right"]:
			add_theme_constant_override("margin_" + m, pad + 8)
		for m in ["top", "bottom"]:
			add_theme_constant_override("margin_" + m, pad)

	func _draw() -> void:
		var p := UI.skew(Rect2(Vector2.ZERO, size), 12)
		draw_colored_polygon(p, fill)
		p.append(p[0])
		draw_polyline(p, edge, 2.0, true)


class PriceLine:
	extends Control
	var pts: PackedFloat32Array = []

	func _init() -> void:
		custom_minimum_size.y = 120
		mouse_filter = MOUSE_FILTER_IGNORE

	func set_points(p: PackedFloat32Array) -> void:
		pts = p
		queue_redraw()

	func _draw() -> void:
		if pts.size() < 2:
			draw_string(UI.body, Vector2(0, size.y * 0.55), "No price history for this market yet.", HORIZONTAL_ALIGNMENT_LEFT, -1, 19, UI.MUTE)
			return
		var lo := 1.0
		var hi := 0.0
		for v in pts:
			lo = minf(lo, v)
			hi = maxf(hi, v)
		var span := maxf(0.04, hi - lo)
		var line := PackedVector2Array()
		for i in pts.size():
			line.append(Vector2((size.x - 70.0) * i / (pts.size() - 1), size.y - 14 - (size.y - 32) * (pts[i] - lo) / span))
		var area := line.duplicate()
		area.append(Vector2(line[-1].x, size.y))
		area.append(Vector2(0, size.y))
		var cols := PackedColorArray()
		for p in area:
			cols.append(Color(UI.YES, 0.30 * (1.0 - p.y / size.y)))
		draw_polygon(area, cols)
		draw_polyline(line, UI.YES, 4.0, true)
		draw_circle(line[-1], 7.0, UI.BONE)
		draw_string(UI.num, line[-1] + Vector2(14, 7), "%d¢" % roundi(pts[-1] * 100), HORIZONTAL_ALIGNMENT_LEFT, -1, 22, UI.YES)


## Paper shards for a verified win; also the dust of a pat.
class Burst:
	extends Control
	var _p := []
	var _t := 0.0

	func _init(at: Vector2, n := 60, colors := [UI.RED, UI.BONE, UI.GOLD], power := 900.0) -> void:
		mouse_filter = MOUSE_FILTER_IGNORE
		for i in (n / 4 if UI.calm else n):
			_p.append({"p": at, "v": Vector2.from_angle(randf_range(-PI, 0.0)) * randf_range(0.3, 1.0) * power, "c": colors[i % colors.size()], "s": randf_range(7, 22), "r": randf() * TAU, "w": randf_range(-9, 9)})

	func _process(dt: float) -> void:
		_t += dt
		for q in _p:
			q["v"] += Vector2(0, 1500) * dt
			q["v"] *= 1.0 - dt * 0.9
			q["p"] += q["v"] * dt
			q["r"] += q["w"] * dt
		queue_redraw()
		if _t > 2.0:
			queue_free()

	func _draw() -> void:
		var a := clampf(2.0 - _t, 0.0, 1.0)
		for q in _p:
			var u := Vector2.from_angle(q["r"]) * float(q["s"])
			var v := u.orthogonal() * 0.45
			draw_colored_polygon([q["p"] - u, q["p"] + v, q["p"] + u, q["p"] - v], Color(q["c"], a))


## Diagonal shards that cover the screen while it changes.
class Wipe:
	extends Control
	var k := 0.0 : set = _set_k

	func _init() -> void:
		mouse_filter = MOUSE_FILTER_IGNORE
		set_anchors_preset(PRESET_FULL_RECT)

	func _set_k(v: float) -> void:
		k = v
		queue_redraw()

	func _draw() -> void:
		if k <= 0.0 or k >= 2.0:
			return
		var n := 6
		var h := size.y / n
		for i in n:
			var d := i * 0.07
			var lead := clampf((k - d) / 0.65, 0.0, 1.0)
			var tail := clampf((k - 1.0 - d) / 0.65, 0.0, 1.0)
			var w := size.x + 240.0
			var x0 := w * ease(tail, 2.2) - 120.0
			var x1 := w * ease(lead, 0.4) - 120.0
			if x1 - x0 < 2.0:
				continue
			draw_colored_polygon([Vector2(x0 + 60, i * h - 1), Vector2(x1 + 60, i * h - 1), Vector2(x1 - 60, (i + 1) * h + 1), Vector2(x0 - 60, (i + 1) * h + 1)], [UI.RED, UI.INK, UI.BONE][i % 3])


## A NAMI Zero card. It tilts toward the pointer; foil runs only on owned cards.
class Card:
	extends BaseButton
	var tex: Texture2D
	var title := ""
	var note := ""
	var owned := false
	var _mat: ShaderMaterial
	var _tilt := Vector2.ZERO

	func _init(t: Texture2D, name_: String, n: String, has: bool, w := 176.0) -> void:
		tex = t
		title = name_
		note = n
		owned = has
		custom_minimum_size = Vector2(w, w * 1.34 + 56)
		focus_mode = FOCUS_ALL
		mouse_default_cursor_shape = CURSOR_POINTING_HAND
		pressed.connect(func(): Game.sfx("click"))

	func _ready() -> void:
		var r := TextureRect.new()
		r.texture = tex
		r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		r.size = Vector2(custom_minimum_size.x, custom_minimum_size.x * 1.34)
		r.mouse_filter = MOUSE_FILTER_IGNORE
		_mat = ShaderMaterial.new()
		_mat.shader = load("res://shaders/foil.gdshader")
		_mat.set_shader_parameter("owned", 1.0 if owned else 0.0)
		r.material = _mat
		add_child(r)

	func _process(dt: float) -> void:
		var want := Vector2.ZERO
		if is_hovered():
			want = (get_local_mouse_position() / size - Vector2(0.5, 0.5)) * 2.0
		if _tilt.distance_to(want) > 0.003:
			_tilt = _tilt.lerp(want, 1.0 - exp(-dt * 9.0))
			_mat.set_shader_parameter("tilt", _tilt)
			pivot_offset = size * 0.5
			rotation = _tilt.x * 0.035
			scale = Vector2.ONE * (1.0 + 0.05 * minf(1.0, _tilt.length()))
			queue_redraw()

	func _draw() -> void:
		var h := custom_minimum_size.x * 1.34
		draw_rect(Rect2(Vector2(-5, -5), Vector2(custom_minimum_size.x + 10, h + 10)), UI.GOLD if owned else (UI.BONE if is_hovered() or has_focus() else UI.INK3))
		draw_string(UI.display, Vector2(0, h + 32), UI.fit(title, UI.display, 24, custom_minimum_size.x), HORIZONTAL_ALIGNMENT_LEFT, -1, 24, UI.BONE)
		draw_string(UI.strong, Vector2(0, h + 53), UI.fit(note, UI.strong, 17, custom_minimum_size.x), HORIZONTAL_ALIGNMENT_LEFT, -1, 17, UI.GOLD if owned else UI.MUTE)
