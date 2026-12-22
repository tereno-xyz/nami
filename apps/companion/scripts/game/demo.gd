class_name Demo
extends RefCounted
## Answers for `?demo=1` and desktop previews. The HUD always labels it DEMO.

static var _equipped := {"outfit": "fit-redsun", "back": "art-redsun", "dye": "dye-ember", "pet": "pet-miojo"}
static var _pending: Array = []
static var _positions: Array = []
static var _consent := true


static func answer(method: String, path: String, body: Dictionary) -> Dictionary:
	var p := path.split("?")[0]
	if p == "/api/state":
		return _state()
	if p == "/api/markets":
		return {"ok": true, "rows": _rows()}
	if p == "/api/markets/history":
		var c := []
		var v := 0.48
		for i in 40:
			v = clampf(v + sin(i * 0.9) * 0.012 + 0.004, 0.05, 0.95)
			c.append({"c": v})
		return {"ok": true, "candles": c}
	if p == "/api/quests":
		return {"ok": true, "quests": [
			{"questId": "q-1", "type": "contract_investigation", "status": "open", "target": "0x4c1f0b8e27aa93d1be5503c1a5b2f3399a7de001", "title": "Read a new vault contract", "objective": "Check the bytecode for owner powers and pause switches."},
			{"questId": "q-2", "type": "contract_investigation", "status": "open", "target": "0x91be22c0477de1b6f0a83c55e71d0c4f8a11c702", "title": "Inspect an upgraded proxy", "objective": "Find the implementation behind the proxy and report it."}]}
	if p == "/api/quests/solve":
		if body.get("dryRun", true):
			return {"ok": true, "result": {"solved": true, "dryRun": true, "questId": body.get("questId", ""), "localInspection": {"isContract": true, "bytecodeBytes": 11842, "paused": false, "detectedRiskSelectors": ["mint(address,uint256)"], "verdict": "review"}, "note": "Ready to sign."}}
		return _ask({"kind": "quest_submit", "title": "Submit this contract to Tereno", "detail": "NAMI signs the proof with your work wallet. $0 USDC, no gas.", "amountUsd": 0, "payload": body})
	if p == "/api/investigate":
		return {"ok": true, "ran": true, "report": {"overallVerdict": "review", "reasonCodes": ["RESOLUTION_RULES_AMBIGUOUS", "SOURCE_IS_OFFICIAL"], "totalPaidUsd": 0.0, "limitations": []}}
	if p == "/api/paper/order":
		return _ask({"kind": "paper_order", "title": "Practice call", "detail": "Simulated order at the live price.", "amountUsd": 0, "practiceUsd": body.get("sizeUsd", 1), "payload": body})
	if p.begins_with("/api/approvals/"):
		for a in _pending:
			if p.ends_with(a["id"]):
				_pending.erase(a)
				if body.get("decision") == "approve" and a["kind"] == "paper_order":
					var o: Dictionary = a["payload"]
					_positions.append({"id": a["id"], "venue": o["venue"], "marketId": o["marketId"], "title": o["title"], "side": o["side"], "sizeUsd": o["sizeUsd"], "entryPrice": o["price"], "pnlUsd": 0.12, "openedAt": Time.get_datetime_string_from_system(true) + "Z"})
				return {"ok": true, "approval": a}
	if p == "/api/paper":
		return {"ok": true, "practice": true, "equityUsd": 50.62, "cashUsd": 47.0, "realizedUsd": 0.5, "openPnlUsd": 0.12, "positions": _positions, "history": [{"id": "h1", "title": "Demo: Nikkei above 45,000 in December?", "side": "yes", "realizedUsd": 0.5, "closedAt": "2026-12-20T10:00:00Z", "resolution": {"outcome": "YES", "won": true}}], "calibration": {}}
	if p == "/api/paper/close":
		_positions = _positions.filter(func(x): return x["id"] != body.get("positionId"))
		return {"ok": true, "closed": {"realizedUsd": 0.12}}
	if p == "/api/wardrobe/equip":
		if body.get("itemId") == null:
			_equipped.erase(body["slot"])
		else:
			_equipped[body["slot"]] = body["itemId"]
		return {"ok": true, "wardrobe": _wardrobe()}
	if p == "/api/zero":
		return {"ok": true, "zero": {"status": "ok", "wallet": "0x9e4e…0410", "owned": [{"editionId": 1, "serial": 7, "tokenId": "12"}], "contract": "0x0b5d4799B1d1eF03ee698fAA8e62F83F05bb5E48"}}
	if p == "/api/chat":
		return {"ok": true, "result": {"reply": "Demo voice. In your console I answer with real checks. Read the rules first, then the price."}}
	if p == "/api/consent":
		_consent = true
	return {"ok": true}


static func _ask(a: Dictionary) -> Dictionary:
	a["id"] = "00000000-0000-4000-8000-%012d" % (randi() % 1000000)
	_pending.append(a)
	return {"ok": true, "pending": true, "approval": a}


static func _rows() -> Array:
	var out := []
	var d := [["Will the Bank of Japan raise rates in March?", 0.62, 163000, "Japan"], ["Korea chip exports up 15% in Q1?", 0.54, 92000, "Korea"], ["Tokyo esports final sells out by April?", 0.71, 214000, "Esports"], ["India GDP growth above 7% this quarter?", 0.47, 58000, "India"], ["Singapore eases stablecoin rules before June?", 0.33, 41000, "SEA"], ["Samsung announces a 2nm chip before July?", 0.41, 126000, "Korea"]]
	for i in d.size():
		out.append({"venue": "predictasiax", "id": "demo-%d" % i, "kind": "prediction", "title": d[i][0], "price": d[i][1], "volume24hUsd": d[i][2], "category": d[i][3], "endDate": "2027-03-31T00:00:00Z", "ref": {"marketId": "demo-%d" % i}})
	return out


static func _wardrobe() -> Dictionary:
	var items := []
	for id in Catalog.ITEMS:
		var c: Array = Catalog.ITEMS[id]
		var locked: bool = id in ["fit-oni", "art-wings", "crown-core", "pet-energy", "dye-gold"]
		items.append({"id": id, "name": c[1], "slot": c[0], "rarity": "rare", "blurb": "", "unlocked": not locked, "equipped": _equipped.get(c[0]) == id, "requirement": "Level 8", "progressPct": 62, "source": "earned"})
	return {"items": items, "equipped": _equipped.duplicate()}


static func _state() -> Dictionary:
	return {"ok": true, "consent": {"accepted": _consent, "version": "demo"}, "budget": {"killSwitchActive": false}, "approvals": {"pending": _pending.duplicate(), "recent": []},
		"progress": {"xp": 780, "level": 4, "levelXp": 180, "nextLevelXp": 400, "pct": 45, "streakDays": 3, "daysOnWatch": 9, "mainClass": "bodyguard",
			"classes": [{"id": "sentinel", "name": "Sentinel", "level": 2, "levelXp": 60, "nextLevelXp": 200}, {"id": "bodyguard", "name": "Bodyguard", "level": 3, "levelXp": 120, "nextLevelXp": 300}, {"id": "worker", "name": "Worker", "level": 1, "levelXp": 40, "nextLevelXp": 100}],
			"lines": [{"label": "Checks before acting", "count": 21, "xp": 210}, {"label": "Days on watch", "count": 9, "xp": 225}, {"label": "Launches flagged as traps", "count": 14, "xp": 210}, {"label": "Quests verified on Tereno", "count": 2, "xp": 40}]},
		"trust": {"status": "rated", "score": 412, "max": 1000, "tierName": "Building", "note": "From verified weekly results on Base."},
		"wardrobe": _wardrobe(), "goalProgress": {"suggestedMaxPositionUsd": 5.0, "stopTriggered": false, "maxDailyLossUsd": 2.5}, "goal": {"active": true},
		"discoveries": {"launches": [], "openQuests": [{}, {}]}, "recentLedger": [], "features": {"pax": true}, "hosted": null}
