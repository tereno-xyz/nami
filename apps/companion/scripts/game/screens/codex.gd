extends "res://scripts/game/screens/base.gd"
## Codex: the NAMI Zero cards the owner really holds on Base, and the rest of
## the family. Ownership is read from the NamiCards contract by the server.

const SITE := "https://www.tereno.xyz/nami/zero"
const CARDS := [
	[[1, 5], "op_nami", "NAMI", "Trust nothing you cannot understand. She woke inside a contract that paused itself, and listened to the silence it left."],
	[[2, 6], "op_kage", "KAGE", "Everything leaves a trace. He climbed a funding trail ten hops deep, back to the surface."],
	[[3, 7], "op_toki", "TOKI", "Certainty is an illusion. Before the answer, the sources."],
	[[4, 8], "op_moji", "MOJI", "Nothing should be forgotten. Nothing is lost, only misfiled."],
	[[9], "the_core", "THE CORE", "The mechanism beneath the network."],
	[[17], "mp_the-first-awakening", "FIRST AWAKENING", "The moment the first intelligence opened its eyes."],
	[[18], "mp_the-silent-network", "SILENT NETWORK", "What the network sounds like when nobody is asking."],
	[[19], "mp_the-architect", "THE ARCHITECT", "Someone drew the first line."],
	[[20], "mp_protocol-zero", "PROTOCOL ZERO", "Nothing is sealed until it is proven."],
]


func build() -> void:
	g.say("These are the ones who woke with me.")
	if g.zero.is_empty():
		add_child(UI.label("Reading your cards on Base…", 26, UI.MUTE))
		var r: Dictionary = await g.api.fetch("/api/zero")
		if not is_inside_tree():
			return
		g.zero = r.get("zero", {}) if r.get("zero") is Dictionary else {"status": "unreadable"}
	wipe()
	var owned: Array = g.zero.get("owned", [])
	var sub: String = {
		"ok": "%d card%s in wallet %s" % [owned.size(), "" if owned.size() == 1 else "s", str(g.zero.get("wallet", ""))],
		"no_wallet": "Connect a wallet in NAMI Cloud, or set NAMI_OWNER_WALLET, to see the cards you hold.",
	}.get(str(g.zero.get("status", "")), "Base did not answer, so I can't tell which cards you hold right now.")
	head("NAMI Zero", sub)
	var grid := HFlowContainer.new()
	grid.add_theme_constant_override("h_separation", 22)
	grid.add_theme_constant_override("v_separation", 16)
	add_child(grid)
	for c in CARDS:
		var mine := owned.filter(func(o): return int(o.get("editionId", 0)) in c[0])
		var note := "No. %d" % int(mine[0].get("serial", 0)) if mine.size() > 0 else "Not in your wallet"
		var card := Bits.Card.new(load("res://art/nami-zero/%s.webp" % c[1]), c[2], note, mine.size() > 0, 168)
		card.pressed.connect(func(): _open(c, mine))
		grid.add_child(card)
	enter()


func _open(c: Array, mine: Array) -> void:
	var v := g.modal(c[2], 820)
	var h := UI.hbox(26)
	h.add_child(Bits.Card.new(load("res://art/nami-zero/%s.webp" % c[1]), "", "", mine.size() > 0, 270))
	var t := UI.vbox(14)
	h.add_child(t)
	t.add_child(UI.label(c[3], 25, UI.BONE, UI.strong, true))
	if mine.size() > 0:
		t.add_child(UI.label("Token %s, print %d" % [str(mine[0].get("tokenId", "")), int(mine[0].get("serial", 0))], 21, UI.GOLD, UI.num, true))
	t.add_child(UI.label("Holding any NAMI Zero card unlocks the Protocol Zero coat and the Core crown. Looks only, never an advantage.", 20, UI.MUTE, null, true))
	v.add_child(h)
	v.add_child(SkewButton.make("OPEN NAMI ZERO", "primary", func(): OS.shell_open(SITE)))
	v.add_child(SkewButton.make("CLOSE", "plain", g.close_modal, 20))
