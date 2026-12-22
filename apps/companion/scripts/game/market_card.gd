class_name MarketCard
extends BaseButton
## One market in the list: the question, the pull of YES and NO, two facts.
var row := {}
var _h := 0.0
var _lines: PackedStringArray = []


func _init(r: Dictionary) -> void:
	row = r
	custom_minimum_size = Vector2(300, 136)
	size_flags_horizontal = SIZE_EXPAND_FILL
	focus_mode = FOCUS_ALL
	mouse_default_cursor_shape = CURSOR_POINTING_HAND
	mouse_entered.connect(func(): Game.sfx("hover"))
	pressed.connect(func(): Game.sfx("click"))
	var t := Bits.Tug.new(float(r.get("price", 0.5)), true)
	t.set_anchors_preset(PRESET_BOTTOM_WIDE)
	t.offset_left = 30
	t.offset_right = -30
	t.offset_top = -30
	t.offset_bottom = -16
	add_child(t)


func _process(dt: float) -> void:
	var h := move_toward(_h, 1.0 if is_hovered() or has_focus() else 0.0, dt * 8.0)
	if h != _h:
		_h = h
		queue_redraw()


func _draw() -> void:
	var e := ease(_h, 0.35)
	var r := Rect2(Vector2(e * 6.0, -e * 3.0), size)
	if e > 0.0:
		draw_colored_polygon(UI.skew(Rect2(Vector2(9, 9), size), 12), UI.RED)
	draw_colored_polygon(UI.skew(r, 12), UI.INK2.lerp(UI.BONE, e))
	var col := UI.BONE.lerp(UI.INK, e)
	var w := size.x - 60.0
	var t := str(row.get("title", ""))
	var fs := 24
	draw_multiline_string(UI.strong, r.position + Vector2(30, 36), t, HORIZONTAL_ALIGNMENT_LEFT, w, fs, 2, col)
	var p := float(row.get("price", 0.5))
	var y := size.y - 40.0
	draw_string(UI.num, r.position + Vector2(30, y), "YES %d" % roundi(p * 100), HORIZONTAL_ALIGNMENT_LEFT, -1, 19, UI.YES.lerp(Color("007a8c"), e))
	var n := "NO %d" % roundi((1.0 - p) * 100)
	draw_string(UI.num, r.position + Vector2(size.x - 30 - UI.num.get_string_size(n, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x, y), n, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, UI.NO.lerp(Color("c01460"), e))
	var facts := []
	if row.get("volume24hUsd") != null:
		facts.append(UI.compact(float(row["volume24hUsd"])) + " traded")
	if row.get("endDate") != null and str(row["endDate"]).length() >= 10:
		facts.append("ends " + str(row["endDate"]).left(10))
	draw_string(UI.body, r.position + Vector2(30, y), "   ".join(facts), HORIZONTAL_ALIGNMENT_CENTER, w, 18, UI.MUTE.lerp(UI.INK3, e))
