class_name SayBox
extends Control
## NAMI's dialogue box: her line, typed out, and one field to answer her.
signal asked(text: String)

var _text: Label
var _in: LineEdit
var _pages: Array = []
var _shown := 0.0
var _more: Label


func _ready() -> void:
	mouse_filter = MOUSE_FILTER_STOP
	_text = UI.label("", 25, UI.INK, UI.strong, true)
	_text.vertical_alignment = VERTICAL_ALIGNMENT_TOP
	_text.clip_text = true
	add_child(_text)
	_more = UI.label("tap for more", 17, UI.RED, UI.strong)
	add_child(_more)
	_in = LineEdit.new()
	_in.placeholder_text = "Talk to NAMI"
	_in.max_length = 500
	for s in ["normal", "focus"]:
		var b := StyleBoxFlat.new()
		b.bg_color = Color(UI.INK, 0.08)
		b.border_color = UI.RED if s == "focus" else Color(UI.INK, 0.4)
		b.border_width_bottom = 3
		b.content_margin_left = 10
		b.content_margin_top = 4
		b.content_margin_bottom = 4
		_in.add_theme_stylebox_override(s, b)
	_in.add_theme_color_override("font_color", UI.INK)
	_in.add_theme_color_override("caret_color", UI.RED)
	_in.add_theme_color_override("font_placeholder_color", Color(UI.INK, 0.6))
	_in.add_theme_font_size_override("font_size", 21)
	_in.text_submitted.connect(func(t):
		if t.strip_edges() != "":
			_in.clear()
			asked.emit(t.strip_edges()))
	add_child(_in)
	resized.connect(_fit)
	_fit()


func _fit() -> void:
	_text.position = Vector2(34, 26)
	_text.size = Vector2(size.x - 68, size.y - 76)
	_in.position = Vector2(30, size.y - 46)
	_in.size = Vector2(size.x - 74, 36)
	_more.position = Vector2(size.x - 134, 4)
	queue_redraw()


func speak(line: String) -> void:
	_pages.clear()
	var page := ""
	for w in line.replace("\n", " ").split(" ", false):
		if page.length() + w.length() > 112:
			_pages.append(page)
			page = ""
		page += ("" if page == "" else " ") + w
	_pages.append(page)
	_next()


func _next() -> void:
	if _pages.is_empty():
		return
	_text.text = _pages.pop_front()
	_text.visible_characters = -1 if UI.calm else 0
	_shown = 0.0
	_more.visible = not _pages.is_empty()


func _gui_input(ev: InputEvent) -> void:
	if ev is InputEventMouseButton and ev.pressed:
		if _text.visible_characters >= 0 and _text.visible_characters < _text.text.length():
			_text.visible_characters = -1
		else:
			_next()


func _process(dt: float) -> void:
	if _text.visible_characters < 0 or _text.visible_characters >= _text.text.length():
		return
	var was := int(_shown)
	_shown += dt * 52.0
	_text.visible_characters = int(_shown)
	if int(_shown) / 3 != was / 3:
		Game.sfx("type", randf_range(0.92, 1.1))


func _draw() -> void:
	var r := Rect2(Vector2.ZERO, size)
	draw_colored_polygon(UI.skew(Rect2(Vector2(10, 10), size), 18), Color(0, 0, 0, 0.55))
	draw_colored_polygon(UI.skew(r, 18), UI.BONE)
	draw_colored_polygon(UI.skew(Rect2(22, -20, 118, 38), 10), UI.RED)
	draw_string(UI.display, Vector2(48, 9), "NAMI", HORIZONTAL_ALIGNMENT_LEFT, -1, 30, UI.BONE)
