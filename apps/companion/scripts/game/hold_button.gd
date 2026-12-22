class_name HoldButton
extends Control
## Hold to seal. Commitment takes a deliberate second, and letting go cancels.
signal sealed

const NEED := 0.9
var text := "HOLD TO SEAL"
var tint := UI.RED
var disabled := false : set = _set_disabled
var _p := 0.0
var _down := false
var _done := false


func _set_disabled(v: bool) -> void:
	disabled = v
	_release()
	queue_redraw()


func _ready() -> void:
	focus_mode = Control.FOCUS_ALL
	custom_minimum_size = Vector2(300, 78)
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	focus_entered.connect(queue_redraw)
	focus_exited.connect(func(): _release(); queue_redraw())


func reset() -> void:
	_done = false
	_release()


func _gui_input(ev: InputEvent) -> void:
	if disabled or _done:
		return
	var press: bool = ev is InputEventMouseButton and ev.button_index == MOUSE_BUTTON_LEFT
	var key: bool = ev.is_action("ui_accept") and not ev.is_echo()
	if press or key:
		if ev.is_pressed():
			_down = true
			Game.charge(true)
		else:
			_release()
		accept_event()


func _release() -> void:
	if _down:
		Game.charge(false)
	_down = false


func _process(dt: float) -> void:
	var was := _p
	if _down and not _done:
		_p = minf(1.0, _p + dt / NEED)
		Game.shake(_p * 2.5)
		if _p >= 1.0:
			_done = true
			_release()
			Game.sfx("slam")
			Game.shake(16.0)
			sealed.emit()
	elif not _done:
		_p = maxf(0.0, _p - dt * 3.0)
	if _p != was or _down:
		queue_redraw()


func _draw() -> void:
	var r := Rect2(Vector2.ZERO, size).grow(-2.0 * _p)
	draw_colored_polygon(UI.skew(Rect2(r.position + Vector2(8, 8), r.size), 18), Color(0, 0, 0, 0.55))
	draw_colored_polygon(UI.skew(r, 18), UI.INK3 if disabled else tint.darkened(0.45))
	if _p > 0.0:
		draw_colored_polygon(UI.skew(Rect2(r.position, Vector2(maxf(40.0, r.size.x * _p), r.size.y)), 18), tint.lerp(UI.BONE, _p * _p * 0.5))
		for k in 7:
			var u := fmod(Time.get_ticks_msec() * 0.003 + k * 0.37, 1.0)
			var at := Vector2(r.size.x * _p + k * 3.0, r.size.y * (1.0 - u))
			draw_colored_polygon([at + Vector2(-4, 0), at + Vector2(0, -9), at + Vector2(4, 0), at + Vector2(0, 9)], Color(UI.BONE, 1.0 - u))
	var line := UI.skew(r, 18)
	line.append(line[0])
	draw_polyline(line, UI.GOLD if has_focus() else Color(UI.BONE, 0.2 if disabled else 0.75), 3.0, true)
	var t := "KEEP HOLDING" if _down else text
	var tw := UI.display.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 34).x
	draw_string(UI.display, Vector2((size.x - tw) * 0.5, size.y * 0.5 + 12), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 34, UI.MUTE if disabled else UI.BONE)
