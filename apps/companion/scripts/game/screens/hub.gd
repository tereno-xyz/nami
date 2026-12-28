extends "res://scripts/game/screens/base.gd"
## Base. One next step, chosen from what is really waiting, and the doors.


func build() -> void:
	var n := next_step()
	add_child(UI.gap(0 if g.portrait else 10))
	add_child(UI.label("NEXT STEP", 20, UI.GOLD, UI.strong))
	add_child(UI.title(n["title"], 46 if g.portrait else 66))
	var go := SkewButton.make(n["cta"], "primary", n["do"], 32)
	go.size_flags_horizontal = SIZE_SHRINK_BEGIN
	add_child(go)
	add_child(UI.gap(2))
	var quests: int = g.state.get("discoveries", {}).get("openQuests", []).size()
	var fs := 44 if g.portrait else 50
	for d in [["predict", "PREDICT", "予測", "read a market, make the call", ""], ["work", "WORK", "仕事", "contracts for Tereno", str(quests) if quests > 0 else ""], ["style", "STYLE", "衣装", "outfits, artifacts, partners", ""], ["codex", "CODEX", "記録", "your NAMI Zero cards", ""], ["season", "SEASON", "旅", "levels, classes, trust", ""], ["log", "LOG", "", "open calls and requests", str(g.pending().size()) if g.pending().size() > 0 else ""]]:
		var b := SkewButton.make(d[1], "menu", g.go.bind(d[0]), fs)
		b.kana = d[2]
		b.sub = d[3]
		b.badge = d[4]
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		add_child(b)
	enter()
	g.say(n["line"])


func next_step() -> Dictionary:
	if g.halted():
		return {"title": "She is stopped", "cta": "WAKE HER UP", "do": g._toggle_halt, "line": "Everything is on hold. Your call."}
	if g.pending().size() > 0:
		return {"title": "NAMI needs your seal", "cta": "REVIEW IT", "do": g.go.bind("log"), "line": "Something is waiting for you. I don't move without a yes."}
	if g.state.get("goalProgress", {}).get("stopTriggered", false):
		return {"title": "Daily stop reached. Do some paid-in-credit work", "cta": "TAKE A CONTRACT", "do": g.go.bind("work"), "line": "We stop here today. That is discipline, not defeat."}
	var pax: bool = g.state.get("features", {}).get("pax", false) or g.state.get("features", {}).get("predictionMarkets", false)
	if not pax:
		return {"title": "Take one contract for Tereno", "cta": "SEE CONTRACTS", "do": g.go.bind("work"), "line": "Read the code, not the announcement."}
	return {"title": "Call one market today", "cta": "FIND A MARKET", "do": g.go.bind("predict"), "line": "New signals came in. I check the rules first, then you decide."}
