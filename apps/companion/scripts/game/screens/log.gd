extends "res://scripts/game/screens/base.gd"
## Log: what waits for a yes, the calls still open, and how the last ones ended.


func build() -> void:
	add_child(UI.label("Opening the book…", 26, UI.MUTE))
	var r: Dictionary = await g.api.fetch("/api/paper")
	if not is_inside_tree():
		return
	g.paper = r
	wipe()
	var pend := g.pending()
	head("Log")
	for a in pend:
		var f := frame(8)
		f.add_child(UI.label("WAITING FOR YOU", 18, UI.GOLD, UI.strong))
		f.add_child(UI.label(str(a.get("title", "")), 25, UI.BONE, UI.strong, true))
		f.add_child(SkewButton.make("REVIEW", "primary", func(): _review(a), 22))
	var b := frame(6)
	row(b, "Practice balance", UI.money(float(r.get("equityUsd", 0))))
	row(b, "Result so far", UI.money(float(r.get("realizedUsd", 0))), UI.GOOD if float(r.get("realizedUsd", 0)) >= 0 else UI.NO)
	var pos: Array = r.get("positions", [])
	add_child(UI.label("Open calls", 30, UI.BONE, UI.display))
	if pos.is_empty():
		add_child(UI.label("None yet. Seal a call and it shows up here until the market resolves.", 22, UI.MUTE, null, true))
		add_child(SkewButton.make("CALL A MARKET", "primary", g.go.bind("predict"), 26))
	for p in pos.slice(0, 8):
		var f := frame(6)
		f.add_child(UI.label(str(p.get("title", "")), 23, UI.BONE, UI.strong, true))
		var h := UI.hbox()
		var s := str(p.get("side", ""))
		h.add_child(UI.label("%s  %s" % [s.to_upper(), UI.money(float(p.get("sizeUsd", 0)))], 22, UI.YES if s == "yes" else (UI.NO if s == "no" else UI.BONE), UI.num, true))
		h.add_child(SkewButton.make("CLOSE NOW", "plain", func(): _close(p), 18))
		f.add_child(h)
	var hist: Array = r.get("history", [])
	if hist.size() > 0:
		add_child(UI.label("Finished", 30, UI.BONE, UI.display))
		var f := frame(8)
		for x in hist.slice(0, 5):
			var v := float(x.get("realizedUsd", 0))
			row(f, str(x.get("title", "")).left(70), ("+" if v >= 0 else "") + UI.money(v), UI.GOOD if v >= 0 else UI.NO)
	g.say("I don't move without a yes." if pend.size() > 0 else "This is what we said, and what happened.")
	enter()


func _review(a: Dictionary) -> void:
	var r: Dictionary = await g.approve(a)
	if r.get("ok", false):
		g.banner("DONE", str(a.get("title", "")).left(60))
	elif r.has("error"):
		g.say(str(r["error"]))
	await g.refresh()
	g.go("log")


func _close(p: Dictionary) -> void:
	var r: Dictionary = await g.api.post("/api/paper/close", {"positionId": p.get("id", "")})
	g.say("Closed at the live price." if r.get("ok", false) else str(r.get("error", "Not closed.")))
	g.go("log")
