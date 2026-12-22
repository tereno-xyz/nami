extends "res://scripts/game/screens/base.gd"
## Predict: SCOUT a market, CHECK it, make the CALL, SEAL it.
## Only the current step is on screen.

const REGIONS := {"ALL": "", "JAPAN": "japan|tokyo|boj|nikkei|yen", "KOREA": "korea|seoul|samsung|kospi|k-pop", "CHINA": "china|taiwan|hong kong|beijing|yuan", "SEA": "singapore|indonesia|vietnam|thailand|malaysia|philippin|\\bsea\\b", "INDIA": "india|modi|rupee|nifty", "ESPORTS": "esport|valorant|dota|league of legends|\\blck\\b|\\blpl\\b"}

var rows: Array = []
var region := "ALL"
var m := {}
var verdict := ""
var reasons: Array = []
var side := ""
var stake := 0.0  # seal() starts from the smallest size
var confidence := 0.6


func build() -> void:
	add_child(UI.label("Listening for markets…", 26, UI.MUTE))
	g.say("Pick one you can explain in a sentence.")
	var r: Dictionary = await g.api.fetch("/api/markets?venue=predictasiax")
	if not is_inside_tree():
		return
	if not r.get("ok", false):
		r = await g.api.fetch("/api/markets?venue=all")
	rows = r.get("rows", []).filter(func(x): return x.get("kind") == "prediction")
	scout()


func scout() -> void:
	wipe()
	add_child(Bits.Steps.new(["SCOUT", "CHECK", "CALL", "SEAL"], 0))
	head("Pick a market")
	var chips := HFlowContainer.new()
	chips.add_theme_constant_override("h_separation", 4)
	chips.add_theme_constant_override("v_separation", 6)
	for k in REGIONS:
		if k != "ALL" and _in(k).is_empty():
			continue
		var c := SkewButton.make(k, "chip", func(): region = k; scout(), 19)
		c.toggle_mode = true
		c.button_pressed = k == region
		chips.add_child(c)
	add_child(chips)
	var list := _in(region)
	if list.is_empty():
		add_child(UI.label("No open markets here right now. Markets refresh by themselves; try again in a few minutes.", 24, UI.MUTE, null, true))
		add_child(SkewButton.make("TAKE A CONTRACT INSTEAD", "primary", g.go.bind("work")))
	for x in list.slice(0, 8):
		var c := MarketCard.new(x)
		c.pressed.connect(func(): m = x; verdict = ""; side = ""; check())
		add_child(c)
	enter()


func _in(k: String) -> Array:
	if REGIONS[k] == "":
		return rows
	var re := RegEx.create_from_string("(?i)" + REGIONS[k])
	return rows.filter(func(x): return re.search(str(x.get("title", "")) + " " + str(x.get("category", ""))) != null)


func _top(step: int) -> void:
	wipe()
	add_child(Bits.Steps.new(["SCOUT", "CHECK", "CALL", "SEAL"], step))
	add_child(UI.title(str(m.get("title", "")), 36 if g.portrait else 44))
	add_child(Bits.Tug.new(float(m.get("price", 0.5))))


func check() -> void:
	_top(1)
	g.say("The price is noise until I read how this resolves.")
	var line := Bits.PriceLine.new()
	add_child(line)
	var go := SkewButton.make("ASK THE ORACLE", "primary", null, 34)
	go.pressed.connect(func(): _run_check(go))
	add_child(go)
	add_child(UI.label("NAMI asks Tereno for the sources and the resolution rules. If it costs anything, you approve it first.", 20, UI.MUTE, null, true))
	add_child(SkewButton.make("BACK TO THE LIST", "plain", scout, 20))
	enter()
	var ref: Dictionary = m.get("ref", {})
	var q := "/api/markets/history?range=1M&venue=" + str(m.get("venue", ""))
	for k in ref:
		q += "&" + str(k).uri_encode() + "=" + str(ref[k]).uri_encode()
	var h: Dictionary = await g.api.fetch(q)
	if is_instance_valid(line):
		var pts := PackedFloat32Array()
		for c in h.get("candles", []):
			pts.append(float(c.get("c", 0.0)))
		line.set_points(pts)


func _payload() -> Dictionary:
	var p := {"market": m.get("venue", ""), "question": m.get("title", ""), "marketUrl": m.get("url", ""), "rail": "auto"}
	if m.get("venue") == "predictasiax":
		p["marketId"] = m.get("id", "")
	elif m.get("venue") == "kalshi":
		p["ticker"] = m.get("ref", {}).get("ticker", "")
	return p


func _run_check(btn: SkewButton) -> void:
	btn.disabled = true
	btn.text = "READING THE RULES…"
	g.react("investigating")
	var r: Dictionary = await g.api.post("/api/investigate", _payload())
	if r.get("consentRequired", false):
		g.pact()
		return
	if r.get("pending", false):
		r = await g.approve(r.get("approval", {}))
		if r.has("result") and r["result"] is Dictionary:
			r = r["result"]
	if not is_instance_valid(btn) or not is_inside_tree():
		return
	var rep: Dictionary = r.get("report", {}) if r.get("report") is Dictionary else {}
	if rep.is_empty() or r.get("ran", true) == false:
		no_verdict(_why(r, rep))
		return
	verdict = str(rep.get("overallVerdict", "unavailable"))
	reasons = rep.get("reasonCodes", [])
	call_it()


## Why the check did not run, in her words. Never a verdict.
func _why(r: Dictionary, rep: Dictionary) -> Dictionary:
	var err := str(r.get("error", ""))
	for c in rep.get("checks", []):
		if c is Dictionary and c.get("outcome") is Dictionary and c["outcome"].get("error"):
			err = str(c["outcome"]["error"])
	if err.to_lower().contains("trial") or err.to_lower().contains("402"):
		return {"out_of_credit": true, "text": "Today's free checks are used up. One verified contract on Tereno earns credit for more."}
	return {"out_of_credit": false, "text": "Tereno did not answer this one. Unknown is not the same as safe."}


## The check failed: earn credit, retry, or make the practice call openly unchecked.
func no_verdict(why: Dictionary) -> void:
	_top(1)
	g.say(why["text"])
	g.react("speaking")
	var f := frame(4)
	f.add_child(UI.label("NO VERDICT", 40, UI.MUTE, UI.display))
	f.add_child(UI.label(why["text"], 22, UI.BONE, null, true))
	if why["out_of_credit"]:
		add_child(SkewButton.make("EARN CREDIT WITH A CONTRACT", "primary", g.go.bind("work"), 32))
	else:
		add_child(SkewButton.make("ASK AGAIN", "primary", check, 32))
	add_child(SkewButton.make("PRACTICE CALL WITHOUT A CHECK", "plain", func(): verdict = "unavailable"; reasons = []; call_it(), 24))
	add_child(UI.label("An unchecked call is logged as unchecked and earns no check XP.", 20, UI.MUTE, null, true))
	enter()


func call_it() -> void:
	_top(2)
	var words := {"allow": ["CLEAR", UI.GOOD, "Clean read. That is not a promise."], "review": ["WORTH A LOOK", UI.GOLD, "Not clean. Read why before you pick a side."], "block": ["DANGER", UI.RED, "No. I won't seal this one."], "unavailable": ["NO VERDICT", UI.MUTE, "I could not verify this. Treat it as unknown."]}
	var w: Array = words.get(verdict, words["unavailable"])
	g.say(w[2])
	g.react("risk_detected" if verdict == "block" else "speaking")
	Game.sfx("error" if verdict == "block" else "equip")
	var f := frame(4)
	f.add_child(UI.label("TERENO SAYS", 18, UI.MUTE, UI.strong))
	f.add_child(UI.label(w[0], 40, w[1], UI.display))
	for r in reasons.slice(0, 2):
		f.add_child(UI.label(str(r).replace("_", " ").to_lower().capitalize(), 20, UI.BONE, null, true))
	if verdict == "block":
		add_child(SkewButton.make("FIND ANOTHER MARKET", "primary", scout, 30))
		enter()
		return
	add_child(UI.label("What do you think happens?", 26, UI.BONE, UI.strong))
	var h := UI.hbox(12)
	for s in ["yes", "no"]:
		var p := float(m.get("price", 0.5))
		var b := SkewButton.make("%s  %d¢" % [s.to_upper(), roundi((p if s == "yes" else 1.0 - p) * 100)], "primary", func(): side = s; seal(), 46)
		b.tint = Color("0d8fa3") if s == "yes" else Color("c4256a")
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		h.add_child(b)
	add_child(h)
	add_child(SkewButton.make("SKIP THIS ONE", "plain", scout, 20))
	enter()


func seal() -> void:
	_top(3)
	var p := float(m.get("price", 0.5))
	var price := p if side == "yes" else 1.0 - p
	var cap := float(g.state.get("goalProgress", {}).get("suggestedMaxPositionUsd", 1.0))
	if cap <= 0.0:
		cap = 1.0
	stake = minf(stake, cap)
	add_child(UI.label("How sure are you that it is %s?" % side.to_upper(), 24, UI.BONE, UI.strong))
	add_child(_chips([["LEANING 60%", 0.6], ["SURE 75%", 0.75], ["CERTAIN 90%", 0.9]], confidence, func(v): confidence = v; seal()))
	add_child(UI.label("Practice size", 24, UI.BONE, UI.strong))
	var sizes := []
	for k in [0.25, 0.5, 1.0]:
		sizes.append([UI.money(cap * k), snappedf(cap * k, 0.01)])
	if not sizes.any(func(x): return is_equal_approx(x[1], stake)):
		stake = sizes[0][1]
	add_child(_chips(sizes, stake, func(v): stake = v; seal()))
	var f := frame(6)
	row(f, "Most you can lose", UI.money(stake), UI.RED.lightened(0.25))
	row(f, "If you are right", "+" + UI.money(stake / maxf(0.01, price) - stake), UI.GOOD)
	row(f, "Money", "Practice, no real funds")
	var hold := HoldButton.new()
	hold.text = "HOLD TO SEAL %s" % side.to_upper()
	hold.tint = Color("0d8fa3") if side == "yes" else Color("c4256a")
	hold.disabled = g.halted()
	hold.sealed.connect(func(): _send(hold))
	add_child(hold)
	add_child(SkewButton.make("CHANGE SIDE", "plain", call_it, 20))
	g.say("Small and sure beats big and loud.")


func _chips(opts: Array, now: float, cb: Callable) -> Control:
	var h := UI.hbox(6)
	for o in opts:
		var c := SkewButton.make(o[0], "chip", func(): cb.call(o[1]), 21)
		c.toggle_mode = true
		c.button_pressed = is_equal_approx(o[1], now)
		c.size_flags_horizontal = SIZE_EXPAND_FILL
		h.add_child(c)
	return h


func _send(hold: HoldButton) -> void:
	# The order carries the YES price, as the console does; the book derives NO.
	var o := {"venue": m.get("venue"), "marketId": m.get("id"), "title": m.get("title"), "side": side, "sizeUsd": stake, "price": m.get("price"), "checkVerdict": verdict, "confidence": confidence}
	var r: Dictionary = await g.api.post("/api/paper/order", o)
	if r.get("consentRequired", false):
		hold.reset()
		g.pact()
		return
	if r.get("pending", false):
		# The hold above showed this exact order, so it is the owner's approval.
		# If the server parked anything else, ask again in full.
		var a: Dictionary = r.get("approval", {})
		var p: Dictionary = a.get("payload", {})
		if a.get("kind") == "paper_order" and p.get("marketId") == o["marketId"] and p.get("side") == side and is_equal_approx(float(p.get("sizeUsd", -1)), stake) and float(a.get("amountUsd", 1)) == 0.0:
			r = await g.api.post("/api/approvals/" + str(a.get("id")), {"decision": "approve"})
		else:
			r = await g.approve(a)
	if not r.get("ok", false):
		if is_instance_valid(hold):
			hold.reset()
		g.react("confused")
		Game.sfx("error")
		g.say(str(r.get("error", "Not sealed. Nothing changed.")))
		return
	g.banner("SEALED", "%s · %s practice" % [side.to_upper(), UI.money(stake)], UI.YES if side == "yes" else UI.NO)
	g.say("Sealed. Now we wait for the world to answer.")
	await g.refresh()
	await get_tree().create_timer(2.2).timeout
	if is_inside_tree():
		g.go("log")
