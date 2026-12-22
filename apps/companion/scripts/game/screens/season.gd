extends "res://scripts/game/screens/base.gd"
## Season: how she grew. XP is effort and never falls; Trust is measured.


func build() -> void:
	var p: Dictionary = g.state.get("progress", {})
	g.say("Every number here is something we did.")
	head("Level %d" % int(p.get("level", 1)), "%d XP to the next level" % maxi(0, int(p.get("nextLevelXp", 100)) - int(p.get("levelXp", 0))))
	add_child(Bits.Meter.new(float(p.get("pct", 0)) / 100.0, UI.GOLD, 26))
	var how := {"sentinel": "Spots traps in new launches", "bodyguard": "Checks before you act", "worker": "Finishes Tereno contracts"}
	var f := frame(14)
	for c in p.get("classes", []):
		var h := UI.hbox()
		h.add_child(UI.label(str(c.get("name", "")).to_upper(), 30, UI.RED if c.get("id") == p.get("mainClass") else UI.BONE, UI.display, true))
		h.add_child(UI.label("LV %d" % int(c.get("level", 1)), 22, UI.BONE, UI.num))
		f.add_child(h)
		f.add_child(Bits.Meter.new(float(c.get("levelXp", 0)) / maxf(1.0, float(c.get("nextLevelXp", 100))), UI.RED, 12))
		f.add_child(UI.label(how.get(c.get("id"), ""), 19, UI.MUTE))
	var t: Dictionary = g.state.get("trust", {})
	var tf := frame(8)
	var th := UI.hbox()
	th.add_child(UI.label("TRUST", 30, UI.BONE, UI.display, true))
	var rated: bool = t.get("status") == "rated"
	th.add_child(UI.label("%d of %d" % [int(t.get("score", 0)), int(t.get("max", 1000))] if rated else "Not rated yet", 24, UI.BONE, UI.num))
	tf.add_child(th)
	if rated:
		tf.add_child(Bits.Meter.new(float(t.get("score", 0)) / maxf(1.0, float(t.get("max", 1000))), UI.GOOD, 12))
	tf.add_child(UI.label(str(t.get("note", "Trust comes from verified weekly work. It cannot be bought.")), 19, UI.MUTE, null, true))
	var lines: Array = p.get("lines", []).filter(func(l): return int(l.get("xp", 0)) > 0)
	lines.sort_custom(func(a, b): return int(a["xp"]) > int(b["xp"]))
	if lines.size() > 0:
		var x := frame(6)
		x.add_child(UI.label("WHERE THE XP CAME FROM", 18, UI.MUTE, UI.strong))
		for l in lines.slice(0, 4):
			row(x, "%s, %d" % [str(l["label"]), int(l["count"])], "+%d" % int(l["xp"]), UI.GOLD)
	enter()
