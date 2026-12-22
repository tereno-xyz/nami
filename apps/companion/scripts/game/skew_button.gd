class_name SkewButton
extends BaseButton
## The one button of the game: a slanted slab. Hover fills it from the left and
## nudges it forward; press squashes it. Works with mouse, touch and keyboard.
## kind: "primary" (red), "plain" (ink), "menu" (big hub entry), "chip" (toggle).

var text := "" : set = _set_text
var sub := ""
var kana := ""
var badge := ""
var kind := "plain"
var tint := UI.RED
var font_size := 24
var pad := 56.0
var _h := 0.0
var _press := 0.0


static func make(t: String, k := "plain", action = null, size := 24) -> SkewButton:
	var b := SkewButton.new()
	b.text = t
	b.kind = k
	b.font_size = size
	if action is Callable:
		b.pressed.connect(action)
	return b


func _set_text(t: String) -> void:
	text = t
	update_minimum_size()
	queue_redraw()


func _ready() -> void:
	focus_mode = Control.FOCUS_ALL
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	mouse_entered.connect(func(): if not disabled: Game.sfx("hover"))
	focus_entered.connect(queue_redraw)
	focus_exited.connect(queue_redraw)
	button_down.connect(func(): _press = 1.0)
	pressed.connect(func(): Game.sfx("click"))


func _get_minimum_size() -> Vector2:
	if kind == "menu":
		return Vector2(300, font_size * 1.32)
	var f := UI.display if kind != "chip" else UI.strong
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	return Vector2(w + pad, maxf(48.0, font_size * 1.9))


func _process(dt: float) -> void:
	var on := (is_hovered() or has_focus() or (toggle_mode and button_pressed)) and not disabled
	var h := move_toward(_h, 1.0 if on else 0.0, dt * (9.0 if on else 6.0))
	var p := move_toward(_press, 0.0, dt * 6.0) if not button_pressed or toggle_mode else 1.0
	if h != _h or p != _press:
		_h = h
		_press = p
		queue_redraw()


func _draw() -> void:
	if kind == "menu":
		_draw_menu()
		return
	var e := ease(_h, 0.3)
	var r := Rect2(Vector2.ZERO, size).grow(-3.0 * _press)
	var a := 0.38 if disabled else 1.0
	var base := {"primary": tint, "plain": UI.INK3, "chip": UI.INK2}.get(kind, UI.INK3) as Color
	if kind == "primary" and not disabled:
		draw_colored_polygon(UI.skew(Rect2(r.position + Vector2(7, 7), r.size)), Color(0, 0, 0, 0.55))
	draw_colored_polygon(UI.skew(r), Color(base, a))
	var fill := UI.BONE if kind != "chip" else tint
	if e > 0.01:
		draw_colored_polygon(UI.skew(Rect2(r.position, Vector2(maxf(30.0, r.size.x * e), r.size.y))), fill)
	var line := UI.skew(r)
	line.append(line[0])
	if kind != "primary":
		draw_polyline(line, Color(tint if kind == "chip" else UI.BONE, 0.45 * a), 2.0, true)
	if has_focus():
		var o := UI.skew(r.grow(5))
		o.append(o[0])
		draw_polyline(o, UI.GOLD, 2.5, true)
	var f := UI.display if kind != "chip" else UI.strong
	var col := UI.BONE.lerp(UI.INK, e) if kind != "chip" or tint != UI.RED else UI.BONE
	var tw := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	draw_string(f, Vector2((size.x - tw) * 0.5, size.y * 0.5 + font_size * 0.34), text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, Color(col, a if a < 1.0 else 1.0))


func _draw_menu() -> void:
	var e := ease(_h, 0.25)
	var x := e * 26.0
	var tw := UI.display.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	var a := 0.4 if disabled else 1.0
	if e > 0.01:
		var r := Rect2(-20, size.y * 0.06, (minf(size.x, tw + 130.0)) * e + 20.0, size.y * 0.88)
		draw_colored_polygon(UI.skew(Rect2(r.position + Vector2(9, 9), r.size), 22), Color(0, 0, 0, 0.5))
		draw_colored_polygon(UI.skew(r, 22), UI.BONE)
	var base := Vector2(x + 6, size.y * 0.5 + font_size * 0.35)
	draw_string(UI.display, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, Color(UI.BONE.lerp(UI.RED, e), a))
	if kana != "":
		draw_string(UI.kana, base + Vector2(tw + 14, -font_size * 0.42), kana, HORIZONTAL_ALIGNMENT_LEFT, -1, int(font_size * 0.24), Color(UI.RED.lerp(UI.INK, e), a))
	if sub != "":
		draw_string(UI.strong, base + Vector2(tw + 14, -2), sub, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Color(UI.MUTE.lerp(UI.INK, e), a))
	if badge != "":
		var bw := UI.num.get_string_size(badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x + 22
		var sw := UI.strong.get_string_size(sub, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x
		var br := Rect2(base + Vector2(tw + 14 + sw + 14, -20), Vector2(bw, 26))
		draw_colored_polygon(UI.skew(br, 6), UI.RED)
		draw_string(UI.num, br.position + Vector2(11, 20), badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, UI.BONE)
