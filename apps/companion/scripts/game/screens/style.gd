extends "res://scripts/game/screens/base.gd"
## Style: pick a slot, tap a look, see it on her at once. Locked looks can be
## tried on; they are never sold as power.

var slot := "outfit"


func build() -> void:
	g.say("Clothes don't change the odds. They change the entrance.")
	draw_all()
	enter()


func draw_all() -> void:
	wipe()
	head("Dress for the job")
	var tabs := HFlowContainer.new()
	tabs.add_theme_constant_override("h_separation", 2)
	tabs.add_theme_constant_override("v_separation", 6)
	for s in Catalog.SLOTS:
		var c := SkewButton.make(s[1], "chip", func(): slot = s[0]; g.try_on(null); draw_all(), 16 if g.portrait else 19)
		c.pad = 34
		c.toggle_mode = true
		c.button_pressed = s[0] == slot
		tabs.add_child(c)
	add_child(tabs)
	var w: Dictionary = g.state.get("wardrobe", {})
	var worn: Dictionary = w.get("equipped", {})
	var grid := HFlowContainer.new()
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	add_child(grid)
	var base: String = {"outfit": "fit-signal", "dye": "dye-ember"}.get(slot, "")
	var items: Array = w.get("items", []).filter(func(i): return i.get("slot") == slot)
	for i in items:
		var on: bool = worn.get(slot, base) == i.get("id")
		var t := LookTile.new(i, on)
		t.pressed.connect(func(): _tap(i, on))
		grid.add_child(t)
	add_child(UI.label("Looks come from levels, streaks and NAMI Zero cards. None of them change a check, a limit or your odds.", 19, UI.MUTE, null, true))


func _tap(i: Dictionary, on: bool) -> void:
	var worn: Dictionary = g.state.get("wardrobe", {}).get("equipped", {}).duplicate()
	if not i.get("unlocked", false):
		worn[slot] = i["id"]
		g.try_on(worn)
		Game.sfx("back")
		g.say("Only trying it on. %s: %s." % [str(i.get("name", "")), str(i.get("requirement", "locked"))])
		return
	var target = null if on else i["id"]
	var r: Dictionary = await g.api.post("/api/wardrobe/equip", {"slot": slot, "itemId": target})
	if not r.get("ok", false):
		g.say(str(r.get("error", "It would not fit.")))
		return
	g.state["wardrobe"] = r["wardrobe"]
	g.try_on(null)
	Game.sfx("equip")
	Game.shake(5.0)
	g._over_burst(g.rig.to_global(Vector2(527, 700)), 26, [UI.BONE, UI.RED], 620.0)
	g.react("greeting")
	draw_all()
