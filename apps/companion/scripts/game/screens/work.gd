extends "res://scripts/game/screens/base.gd"
## Work: PICK a Tereno contract, let NAMI READ it, SIGN the proof.

const STEPS := ["PICK", "READ", "SIGN"]


func build() -> void:
	add_child(UI.label("Asking Tereno for open contracts…", 26, UI.MUTE))
	g.say("Honest work. I read the code, you sign the proof.")
	var r: Dictionary = await g.api.fetch("/api/quests")
	if is_inside_tree():
		pick(r)


func pick(r: Dictionary) -> void:
	wipe()
	add_child(Bits.Steps.new(STEPS, 0))
	head("Pick a contract", "Verified work earns Tereno credit, XP for the Worker class, and Trust.")
	var qs: Array = r.get("quests", [])
	if not r.get("ok", true):
		add_child(UI.label("Tereno did not answer. Your contracts are safe there; try again in a moment.", 24, UI.MUTE, null, true))
		add_child(SkewButton.make("TRY AGAIN", "primary", g.go.bind("work"), 30))
		enter()
		return
	if qs.is_empty():
		add_child(UI.label(str(r.get("error", "No open contracts right now. NAMI keeps watching and will tell you when one opens.")), 24, UI.MUTE, null, true))
		add_child(SkewButton.make("CALL A MARKET INSTEAD", "primary", g.go.bind("predict")))
	for q in qs.slice(0, 6):
		var f := frame(8)
		f.add_child(UI.label(str(q.get("title", "Contract")), 28, UI.BONE, UI.strong, true))
		if str(q.get("objective", "")) != "":
			f.add_child(UI.label(str(q["objective"]), 21, UI.MUTE, null, true))
		var h := UI.hbox()
		h.add_child(UI.label(str(q.get("target", "")).left(10) + "…", 20, UI.MUTE, UI.num, true))
		if q.get("type") == "contract_investigation":
			var b := SkewButton.make("READ IT", "primary", null, 24)
			b.pressed.connect(func(): read(q, r))
			h.add_child(b)
		else:
			h.add_child(UI.label("Needs the full console", 20, UI.MUTE))
		f.add_child(h)
	enter()


func read(q: Dictionary, list: Dictionary) -> void:
	wipe()
	add_child(Bits.Steps.new(STEPS, 1))
	head(str(q.get("title", "")))
	add_child(UI.label("NAMI is reading the bytecode…", 24, UI.MUTE))
	g.react("investigating")
	g.say("Reading. A pause is never silent.")
	var r: Dictionary = await g.api.post("/api/quests/solve", {"questId": q.get("questId", ""), "dryRun": true})
	if not is_inside_tree():
		return
	wipe()
	add_child(Bits.Steps.new(STEPS, 2 if r.get("ok", false) else 1))
	head(str(q.get("title", "")))
	if not r.get("ok", false):
		g.react("confused")
		add_child(UI.label(str(r.get("error", "The read failed. Nothing was sent.")), 24, UI.BONE, null, true))
		add_child(SkewButton.make("BACK TO CONTRACTS", "primary", pick.bind(list)))
		return
	var i: Dictionary = r.get("result", {}).get("localInspection", {})
	var v := str(i.get("verdict", "review"))
	var f := frame(6)
	f.add_child(UI.label("WHAT SHE FOUND", 18, UI.MUTE, UI.strong))
	f.add_child(UI.label({"allow": "CLEAR", "review": "WORTH A LOOK", "block": "DANGER"}.get(v, "UNKNOWN"), 40, {"allow": UI.GOOD, "review": UI.GOLD, "block": UI.RED}.get(v, UI.MUTE), UI.display))
	row(f, "Code size", "%d bytes" % int(i.get("bytecodeBytes", 0)))
	row(f, "Paused", {true: "Yes", false: "No"}.get(i.get("paused"), "Not reported"))
	var sel: Array = i.get("detectedRiskSelectors", [])
	row(f, "Owner powers found", str(sel.size()) if sel.size() > 0 else "None")
	for x in sel.slice(0, 3):
		f.add_child(UI.label(str(x), 19, UI.GOLD, UI.num, true))
	add_child(UI.label("Signing sends this proof to Tereno from your work wallet. It costs $0 and needs no gas.", 21, UI.MUTE, null, true))
	var b := SkewButton.make("SIGN AND SEND", "primary", null, 32)
	b.pressed.connect(func(): _sign(q, b))
	add_child(b)
	add_child(SkewButton.make("BACK TO CONTRACTS", "plain", pick.bind(list), 20))
	g.say("I found who holds the switch. Your signature makes it count." if sel.size() > 0 else "Quiet code. Your signature makes it count.")
	enter()


func _sign(q: Dictionary, b: SkewButton) -> void:
	b.disabled = true
	var r: Dictionary = await g.api.post("/api/quests/solve", {"questId": q.get("questId", ""), "dryRun": false})
	if r.get("consentRequired", false):
		b.disabled = false
		g.pact()
		return
	if r.get("pending", false):
		r = await g.approve(r.get("approval", {}))
		if r.is_empty():
			if is_instance_valid(b):
				b.disabled = false
			g.say("Not today, then. Nothing was sent.")
			return
	if not r.get("ok", false):
		if is_instance_valid(b):
			b.disabled = false
		g.say(str(r.get("error", "It did not go through. Nothing was signed.")))
		return
	var res: Dictionary = r.get("result", {}) if r.get("result") is Dictionary else {}
	var credit := float(res.get("creditEarnedUsd", 0.0))
	g.banner("PROOF SENT", "+%s Tereno credit" % UI.money(credit) if credit > 0 else "Waiting for Tereno to verify it")
	g.say("Sent. Verified work is the only kind that counts.")
	await get_tree().create_timer(2.3).timeout
	if is_inside_tree():
		g.go("season")
