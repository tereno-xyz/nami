class_name LookTile
extends BaseButton
## One look: a live crop of the real gear, its name, and its state.
var item := {}
var on := false
var _h := 0.0


func _init(it: Dictionary, wearing: bool) -> void:
	item = it
	on = wearing
	custom_minimum_size = Vector2(186, 196)
	focus_mode = FOCUS_ALL
	mouse_default_cursor_shape = CURSOR_POINTING_HAND
	mouse_entered.connect(func(): Game.sfx("hover"))


func _ready() -> void:
	var box := Control.new()
	box.clip_contents = true
	box.position = Vector2(6, 6)
	box.size = Vector2(custom_minimum_size.x - 12, 136)
	box.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(box)
	var id := str(item.get("id", ""))
	var slot := str(item.get("slot", ""))
	var focus: Rect2 = Catalog.FOCUS.get(slot, Rect2(0, 0, 1024, 1024))
	var s := minf(box.size.x / focus.size.x, box.size.y / focus.size.y)
	var hold := Node2D.new()
	hold.scale = Vector2(s, s)
	hold.position = box.size * 0.5 - focus.get_center() * s
	if not item.get("unlocked", false):
		hold.modulate = Color(0.42, 0.38, 0.38)
	box.add_child(hold)
	if slot == "outfit" or slot == "dye":
		var bust := Swatch.new()
		bust.id = id
		hold.add_child(bust)
	if slot != "dye" and slot != "pet" and slot != "outfit" and slot != "back":
		var face := Swatch.new()
		hold.add_child(face)
	if slot != "dye":
		var n: Node2D = NamiGear.new() if NamiGear.SLOT_OF.has(id) else NamiWardrobeItem.new()
		n.item_id = id
		n.time = 0.7
		hold.add_child(n)
		if slot == "back":
			var over := Swatch.new()
			hold.add_child(over)


func _process(dt: float) -> void:
	var h := move_toward(_h, 1.0 if is_hovered() or has_focus() else 0.0, dt * 8.0)
	if h != _h:
		_h = h
		queue_redraw()


func _draw() -> void:
	var un: bool = item.get("unlocked", false)
	var r := Rect2(Vector2.ZERO, size)
	draw_rect(r, UI.RED if on else UI.INK2.lerp(UI.INK3, _h))
	draw_rect(Rect2(6, 6, size.x - 12, 136), Color("40322e") if un else UI.INK)
	if _h > 0.0:
		draw_rect(r, Color(UI.BONE, _h), false, 4.0)
	draw_string(UI.display, Vector2(12, 166), UI.fit(str(item.get("name", "")), UI.display, 23, size.x - 20), HORIZONTAL_ALIGNMENT_LEFT, -1, 23, UI.BONE)
	var st := "Wearing" if on else ("Tap to wear" if un else str(item.get("requirement", "Locked")))
	draw_string(UI.strong, Vector2(12, 187), UI.fit(st, UI.strong, 16, size.x - 20), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, UI.BONE if on else (UI.MUTE if un else UI.GOLD))
	if not un and item.get("source") != "shop":
		draw_rect(Rect2(6, 138, (size.x - 12) * float(item.get("progressPct", 0)) / 100.0, 4), UI.GOLD)


## The bust itself, dressed by the same shader as the live rig.
class Swatch:
	extends Node2D
	var id := ""

	func _ready() -> void:
		var f: Dictionary = NamiGear.FITS.get(id, NamiGear.FITS["fit-signal"])
		var d: Array = NamiGear.DYES.get(id, NamiGear.DYES["dye-ember"])
		var mt := ShaderMaterial.new()
		mt.shader = load("res://shaders/nami_look.gdshader")
		mt.set_shader_parameter("dye_mask", load(NamiRig.ART + "dye_mask.png"))
		for pair in [["cloth_a", f["a"]], ["cloth_b", f["b"]], ["accent", f["accent"]], ["motif", f["m"]], ["streak", d[0]], ["ink_tint", d[1]]]:
			var c := Color(str(pair[1]))
			mt.set_shader_parameter(pair[0], Vector3(c.r, c.g, c.b))
		mt.set_shader_parameter("pattern", int(f["p"]))
		mt.set_shader_parameter("layered", float(f["l"]))
		for layer in (["hair_back", "torso"] if NamiGear.FITS.has(id) else ["hair_back", "torso", "head", "bangs_front"]):
			var s := Sprite2D.new()
			s.centered = false
			s.texture = load(NamiRig.ART + layer + ".png")
			s.material = mt
			add_child(s)
