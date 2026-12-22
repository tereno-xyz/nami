extends VBoxContainer
## What every screen shares: a heading, a way to clear itself, and waiting text.

var g: Game
var arg = null


func build() -> void:
	pass


func wipe() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()


func head(t: String, sub := "") -> void:
	add_child(UI.title(t, 44 if g.portrait else 60))
	if sub != "":
		add_child(UI.label(sub, 22, UI.MUTE, null, true))


func frame(gap := 12) -> VBoxContainer:
	var f := Bits.Frame.new()
	add_child(f)
	var v := UI.vbox(gap)
	f.add_child(v)
	return v


func row(parent: Control, left: String, right: String, tint := UI.BONE) -> void:
	var h := UI.hbox()
	h.add_child(UI.label(left, 21, UI.MUTE, null, true))
	var r := UI.label(right, 22, tint, UI.num)
	h.add_child(r)
	parent.add_child(h)


## Slides children in one after another.
func enter() -> void:
	if UI.calm:
		return
	var i := 0
	for c in get_children():
		c.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_interval(0.05 + i * 0.045)
		tw.tween_property(c, "modulate:a", 1.0, 0.16)
		i += 1
