class_name Game
extends Control
## NAMI: Protocol Zero, the game shell. It owns the stage, the living companion,
## the HUD, the dialogue box and the current screen. Every screen answers one
## question ("what do I do here?") and has one red button at a time.

static var inst: Game

const SCREENS := {
	"hub": preload("res://scripts/game/screens/hub.gd"),
	"predict": preload("res://scripts/game/screens/predict.gd"),
	"work": preload("res://scripts/game/screens/work.gd"),
	"style": preload("res://scripts/game/screens/style.gd"),
	"codex": preload("res://scripts/game/screens/codex.gd"),
	"season": preload("res://scripts/game/screens/season.gd"),
	"log": preload("res://scripts/game/screens/log.gd"),
}
const NAV := [["hub", "BASE"], ["predict", "PREDICT"], ["work", "WORK"], ["style", "STYLE"], ["codex", "CODEX"], ["season", "SEASON"], ["log", "LOG"]]
## Where she stands and where the sun sits, per screen: [x of 1, scale].
const POSE := {"title": [0.30, 0.84], "hub": [0.235, 0.84], "style": [0.225, 0.80], "predict": [0.215, 0.80], "work": [0.215, 0.80], "codex": [0.2, 0.78], "season": [0.215, 0.80], "log": [0.2, 0.78]}

var api: Api
var snd: Sfx
var rig: NamiRig
var state := {}
var zero := {}
var paper := {}
var portrait := false
var current := ""

var _world: Control
var _stage: ColorRect
var _slab: Slab
var _content: ScrollContainer
var _screen: Control
var _bar: HudBack
var _hud: HBoxContainer
var _nav: HBoxContainer
var _say_box: SayBox
var _over: Control
var _wipe: Bits.Wipe
var _shake := 0.0
var _busy := false
var _level_seen := 0
var _touch_from := Vector2.ZERO


static func sfx(id: String, pitch := 1.0) -> void:
	if inst:
		inst.snd.play(id, pitch)


static func charge(on: bool) -> void:
	if inst:
		inst.snd.charge(on)


static func shake(amount: float) -> void:
	if inst and not UI.calm:
		inst._shake = maxf(inst._shake, amount)


func _ready() -> void:
	inst = self
	set_anchors_preset(PRESET_FULL_RECT)
	_load_prefs()
	var th := Theme.new()
	th.default_font = UI.body
	th.default_font_size = 22
	for on in [false, true]:
		var im := Image.create(30, 30, false, Image.FORMAT_RGBA8)
		im.fill(UI.BONE)
		im.fill_rect(Rect2i(3, 3, 24, 24), UI.INK)
		if on:
			im.fill_rect(Rect2i(7, 7, 16, 16), UI.RED)
		th.set_icon("checked" if on else "unchecked", "CheckBox", ImageTexture.create_from_image(im))
	theme = th
	api = Api.new()
	add_child(api)
	snd = Sfx.new()
	snd.muted = _muted
	add_child(snd)

	_world = Control.new()
	_world.set_anchors_preset(PRESET_FULL_RECT)
	_world.mouse_filter = MOUSE_FILTER_PASS
	add_child(_world)
	_stage = ColorRect.new()
	_stage.set_anchors_preset(PRESET_FULL_RECT)
	_stage.offset_left = -24
	_stage.offset_top = -24
	_stage.offset_right = 24
	_stage.offset_bottom = 24
	_stage.mouse_filter = MOUSE_FILTER_IGNORE
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/stage.gdshader")
	m.set_shader_parameter("city", load("res://art/nami-zero/bg_city.webp"))
	m.set_shader_parameter("motion", 0.0 if UI.calm else 1.0)
	_stage.material = m
	_world.add_child(_stage)
	rig = NamiRig.new()
	_world.add_child(rig)
	rig.touched.connect(_on_touched)

	_slab = Slab.new()
	_world.add_child(_slab)
	_content = ScrollContainer.new()
	_content.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_content.follow_focus = true
	_world.add_child(_content)
	_say_box = SayBox.new()
	_world.add_child(_say_box)
	_say_box.asked.connect(_ask_nami)
	_bar = HudBack.new()
	_world.add_child(_bar)
	_hud = UI.hbox(12)
	_world.add_child(_hud)
	_nav = UI.hbox(2)
	_world.add_child(_nav)
	_over = Control.new()
	_over.set_anchors_preset(PRESET_FULL_RECT)
	_over.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(_over)
	_wipe = Bits.Wipe.new()
	add_child(_wipe)

	get_viewport().size_changed.connect(_layout)
	_layout()
	if OS.get_cmdline_user_args().has("--title"):
		_title()
		return
	await refresh()
	_level_seen = int(state.get("progress", {}).get("level", 1))
	var args := OS.get_cmdline_user_args()
	var i := args.find("--screen")
	await go(args[i + 1] if i >= 0 else "hub")
	if not state.get("consent", {}).get("accepted", true):
		pact()
	elif i < 0:
		_show_loot()
	var shot := args.find("--shot")  # QA: render one screen to a PNG and quit
	if shot >= 0:
		await _shot(args[shot + 1], args[args.find("--do") + 1] if args.has("--do") else "")
		return
	var t := Timer.new()
	t.wait_time = 25.0
	t.timeout.connect(refresh)
	add_child(t)
	t.start()


# --- layout -------------------------------------------------------------------

func _layout() -> void:
	var win := get_window()
	var real := Vector2(win.size)
	portrait = real.x < real.y * 0.95
	win.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	win.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	var want := Vector2i(760, 1350) if portrait else Vector2i(1600, 900)
	if win.content_scale_size != want:
		win.content_scale_size = want
	_place(false)


func _place(animate: bool) -> void:
	var v := get_viewport_rect().size
	var pose: Array = POSE.get(current, POSE["hub"])
	var s: float = (0.56 if current in ["hub", "style", ""] else 0.42) if portrait else float(pose[1])
	var cx: float = v.x * (0.5 if portrait else float(pose[0]))
	var roomy := current in ["hub", "style", ""]  # on a phone, task screens give her less height
	var py := 520.0 if roomy else 330.0
	var bottom: float = py + 112.0 if portrait else v.y + 6.0
	var target := Vector2(cx - 527.0 * s, bottom - 1010.0 * s)
	var mat := _stage.material as ShaderMaterial
	mat.set_shader_parameter("px", v)
	mat.set_shader_parameter("sun", Vector2(cx / v.x, 0.25 if portrait else 0.43))
	mat.set_shader_parameter("sun_r", 0.20 if portrait else 0.40)
	if animate and not UI.calm:
		var tw := create_tween().set_parallel().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.tween_property(rig, "position", target, 0.55)
		tw.tween_property(rig, "scale", Vector2(s, s), 0.55)
	else:
		rig.position = target
		rig.scale = Vector2(s, s)
	var bar_h := 64.0
	_hud.position = Vector2(28, 16)
	_hud.size = Vector2(v.x - 56, 48)
	if portrait:
		_nav.position = Vector2(8, v.y - 74)
		_nav.size = Vector2(v.x - 16, 60)
		_slab.position = Vector2(-30, py + 80)
		_slab.size = Vector2(v.x + 60, v.y)
		_say_box.position = Vector2(20, py)
		_say_box.size = Vector2(v.x - 40, 150)
		_content.position = Vector2(24, py + 170)
		_content.size = Vector2(v.x - 48, v.y - py - 170 - 84)
	else:
		var x0 := v.x * 0.475
		_slab.position = Vector2(x0 - 52, -30)
		_slab.size = Vector2(v.x - x0 + 90, v.y + 60)
		_nav.position = Vector2(x0, 16)
		_nav.size = Vector2(0, 48)
		_say_box.position = Vector2(36, v.y - 186)
		_say_box.size = Vector2(v.x * 0.39, 156)
		_content.position = Vector2(x0 + 14, bar_h + 34)
		_content.size = Vector2(v.x - x0 - 50, v.y - bar_h - 54)
	if _screen:
		_screen.custom_minimum_size.x = _content.size.x - 16
	_slab.queue_redraw()
	rig.pet_spot = (_say_box.position + Vector2(_say_box.size.x - 96, 8) - target) / s
	_nav.visible = portrait or current != "hub"


func _process(dt: float) -> void:
	if _shake > 0.1:
		_world.position = Vector2(randf_range(-_shake, _shake), randf_range(-_shake, _shake))
		_shake = lerpf(_shake, 0.0, 1.0 - exp(-dt * 11.0))
	elif _world.position != Vector2.ZERO:
		_world.position = Vector2.ZERO
		_shake = 0.0
	var head := rig.to_global(Vector2(527, 340))
	var to := (get_global_mouse_position() - head) / Vector2(620, 420)
	rig.look = to.clamp(Vector2(-1, -1), Vector2(1, 1))


func _input(ev: InputEvent) -> void:
	# Touching her: only where no control sits on top.
	if ev is InputEventMouseButton and ev.button_index == MOUSE_BUTTON_LEFT:
		if ev.pressed:
			_touch_from = ev.position
		elif _touch_from.distance_to(ev.position) < 14.0 and _over.get_child_count() == 0:
			var hov := get_viewport().gui_get_hovered_control()
			if hov == null or hov == self or hov == _world:
				rig.touch(rig.to_local(ev.position))


func _on_touched(zone: String) -> void:
	match zone:
		"pat":
			sfx("pat")
			_over_burst(rig.to_global(Vector2(527, 60)), 14, [UI.RED, Color("ff8fb3")], 420.0)
			say(["Careful. I bite.", "Fine. Once more.", "This stays between us."].pick_random())
		"headphones":
			sfx("equip")
			say(["Listen. The network has a rhythm tonight.", "Good song. Bad contract."].pick_random())
		"barcode":
			sfx("scan")
			var p: Dictionary = state.get("progress", {})
			say("Scan complete. Level %d, %d XP. All of it earned." % [int(p.get("level", 1)), int(p.get("xp", 0))])
		"face":
			say(["Eyes on the market.", "Something on my face?"].pick_random())


## Behind the login form: only her, the sun, and a change of clothes now and then.
func _title() -> void:
	current = "title"
	for c in [_bar, _hud, _nav, _content, _say_box, _slab]:
		c.visible = false
	_place(false)
	var looks := [{}, {"outfit": "fit-redsun", "back": "art-redsun", "head": "mask-kitsune"}, {"outfit": "fit-ronin", "dye": "dye-venom", "back": "art-katana"}, {"outfit": "fit-idol", "dye": "dye-ultra", "head": "crown-core"}, {"outfit": "fit-oni", "dye": "dye-gold", "head": "horns-oni", "back": "art-talismans"}]
	var i := 1
	while true:
		rig.set_wardrobe(looks[i % looks.size()])
		rig.react_equip()
		if UI.calm:
			return
		await get_tree().create_timer(9.0).timeout
		i += 1


# --- data ---------------------------------------------------------------------

func refresh() -> void:
	var r: Dictionary = await api.fetch("/api/state")
	if not r.get("ok", false):
		if state.is_empty():
			say("I can't reach my console. Give me a moment and reload.")
		return
	state = r
	var w: Dictionary = r.get("wardrobe", {})
	if not _trying:
		rig.set_wardrobe(w.get("equipped", {}))
	rig.set_mood("sleep" if halted() else ("waiting" if pending().size() > 0 else "calm"))
	_draw_hud()
	var lv := int(r.get("progress", {}).get("level", 1))
	if _level_seen > 0 and lv > _level_seen:
		_level_seen = lv
		banner("LEVEL %d" % lv, "She grew from work that really happened.", UI.GOLD)


var _trying := false


## Wear something on screen only. Nothing is saved until the owner equips it.
func try_on(look) -> void:
	_trying = look != null
	rig.set_wardrobe(look if look != null else state.get("wardrobe", {}).get("equipped", {}))


func halted() -> bool:
	return bool(state.get("budget", {}).get("killSwitchActive", false))


func pending() -> Array:
	return state.get("approvals", {}).get("pending", [])


func _draw_hud() -> void:
	for c in _hud.get_children():
		c.queue_free()
	var logo := UI.hbox(8)
	logo.size_flags_horizontal = SIZE_SHRINK_BEGIN
	logo.add_child(UI.label("ナミ", 22, UI.BONE, UI.kana))
	logo.add_child(UI.label("NAMI", 40, UI.BONE, UI.display))
	if api.demo:
		logo.add_child(UI.label("DEMO DATA", 17, UI.BONE, UI.strong))
	_hud.add_child(logo)
	_hud.add_child(UI.gap(0))
	var p: Dictionary = state.get("progress", {})
	var lv := UI.vbox(3)
	lv.size_flags_horizontal = SIZE_SHRINK_END
	lv.add_child(UI.label("LV %d" % int(p.get("level", 1)), 22, UI.BONE, UI.num))
	var mt := Bits.Meter.new(float(p.get("pct", 0)) / 100.0, UI.BONE, 9)
	mt.custom_minimum_size.x = 96
	lv.add_child(mt)
	_hud.add_child(lv)
	var days := int(p.get("streakDays", 0))
	if days > 1 and not portrait:
		var st := UI.label("%d-day streak" % days, 20, UI.BONE, UI.strong)
		st.size_flags_vertical = SIZE_SHRINK_CENTER
		_hud.add_child(st)
	var sp := Control.new()
	sp.size_flags_horizontal = SIZE_EXPAND_FILL
	sp.mouse_filter = MOUSE_FILTER_IGNORE
	_hud.add_child(sp)
	_hud.add_child(SkewButton.make("MENU", "plain", settings, 20))
	var halt := SkewButton.make("WAKE" if halted() else "STOP", "primary" if halted() else "plain", _toggle_halt, 20)
	halt.tooltip_text = "Stops all spending and signing at once"
	_hud.add_child(halt)
	if _nav.get_child_count() == 0 or _nav.get_meta("p", portrait) != portrait:
		for c in _nav.get_children():
			c.queue_free()
		_nav.set_meta("p", portrait)
		for n in NAV:
			if portrait and n[0] in ["codex", "log"]:
				continue
			var b := SkewButton.make(n[1], "plain", go.bind(n[0]), 19)
			b.pad = 36
			b.set_meta("id", n[0])
			b.size_flags_horizontal = SIZE_EXPAND_FILL
			_nav.add_child(b)
	for b in _nav.get_children():
		if b.has_meta("id"):
			b.kind = "primary" if b.get_meta("id") == current else "plain"
			b.queue_redraw()


func _toggle_halt() -> void:
	var on := not halted()
	var r := await api.post("/api/kill-switch", {"active": on, "reason": "owner_game_stop"})
	if r.get("ok", false):
		say("Everything is stopped. Nothing spends, nothing signs." if on else "Awake. Where were we.")
		shake(8.0)
	else:
		say(str(r.get("error", "That did not work.")))
	await refresh()


# --- navigation ---------------------------------------------------------------

func go(id: String, arg = null) -> void:
	if _busy or not SCREENS.has(id):
		return
	_busy = true
	var first := current == ""
	if not first:
		sfx("wipe")
		if not UI.calm:
			_wipe.k = 0.0
			var tw := create_tween()
			tw.tween_property(_wipe, "k", 1.0, 0.22)
			await tw.finished
	if _screen:
		_screen.queue_free()
	try_on(null)
	current = id
	_screen = SCREENS[id].new()
	_screen.g = self
	_screen.arg = arg
	_screen.add_theme_constant_override("separation", 16)
	_screen.size_flags_horizontal = SIZE_EXPAND_FILL
	_content.add_child(_screen)
	_content.scroll_vertical = 0
	_place(not first)
	_draw_hud()
	_screen.build()
	if not first and not UI.calm:
		var tw := create_tween()
		tw.tween_property(_wipe, "k", 2.0, 0.26)
	_busy = false


# --- voice --------------------------------------------------------------------

func say(line: String) -> void:
	_say_box.speak(line)
	rig.apply_event({"type": "chat_reply", "state": "speaking", "text": line})


func react(st: String) -> void:
	rig.apply_event({"state": st})


func _ask_nami(q: String) -> void:
	react("thinking")
	_say_box.speak("…")
	var r := await api.post("/api/chat", {"message": q})
	if r.get("consentRequired", false):
		pact()
		return
	say(str(r.get("result", {}).get("reply", r.get("error", "I lost the line. Ask me again."))))


# --- overlays -----------------------------------------------------------------

func _over_burst(at: Vector2, n: int, colors: Array, power: float) -> void:
	add_child(Bits.Burst.new(at, n, colors, power))


## Full-width stamp for the moments that matter.
func banner(big: String, small: String, tint := UI.RED) -> void:
	var v := get_viewport_rect().size
	sfx("win")
	shake(12.0)
	react("victory")
	_over_burst(Vector2(v.x * 0.5, v.y * 0.5), 80, [tint, UI.BONE, UI.GOLD], 1100.0)
	var s := Stamp.new()
	s.big = big
	s.small = small
	s.tint = tint
	s.set_anchors_preset(PRESET_FULL_RECT)
	add_child(s)


func modal(title: String, width := 760.0) -> VBoxContainer:
	for c in _over.get_children():
		c.queue_free()
	var shade := ColorRect.new()
	shade.color = Color(0.03, 0.01, 0.01, 0.78)
	shade.set_anchors_preset(PRESET_FULL_RECT)
	_over.add_child(shade)
	var mid := CenterContainer.new()
	mid.set_anchors_preset(PRESET_FULL_RECT)
	shade.add_child(mid)
	var fr := Bits.Frame.new(30, UI.INK2)
	fr.edge = UI.RED
	fr.custom_minimum_size.x = minf(width, get_viewport_rect().size.x - 40.0)
	mid.add_child(fr)
	var v := UI.vbox(16)
	fr.add_child(v)
	v.add_child(UI.title(title, 50))
	return v


func close_modal() -> void:
	for c in _over.get_children():
		c.queue_free()


## The owner notice. Every item is ticked by hand; the server checks them again.
func pact() -> void:
	var items := [["not_advice", "No advice", "Nothing I show is investment, financial, legal or tax advice."], ["may_be_wrong", "Checks can be wrong", "A \"no red flags\" result is not a guarantee."], ["own_decisions", "You decide", "I open practice trades by myself. Paid checks need your approval, real trades need your own wallet. Losses are yours."], ["jurisdiction", "Your country's rules", "You will only use NAMI where it is legal for you."], ["adult", "Adults only", "You are at least 18, or of legal age where you live."]]
	var v := modal("BEFORE WE START, FIVE RULES")
	var boxes := []
	var ok := SkewButton.make("ACCEPT AND PLAY", "primary")
	ok.disabled = true
	for it in items:
		var c := CheckBox.new()
		c.text = it[1]
		c.add_theme_font_override("font", UI.strong)
		c.add_theme_font_size_override("font_size", 24)
		c.set_meta("id", it[0])
		c.toggled.connect(func(_on):
			sfx("hover")
			ok.disabled = boxes.any(func(b): return not b.button_pressed)
			ok.queue_redraw())
		boxes.append(c)
		v.add_child(c)
		v.add_child(UI.label(it[2], 20, UI.MUTE, null, true))
	v.add_child(ok)
	ok.pressed.connect(func():
		var r := await api.post("/api/consent", {"version": state.get("consent", {}).get("version", ""), "acks": boxes.map(func(b): return b.get_meta("id"))})
		if r.get("ok", false):
			close_modal()
			say("Good. Nothing is sealed until it is proven.")
			await refresh()
			go("hub")
		else:
			say(str(r.get("error", "That did not save."))))


## Shows exactly what NAMI wants to do, then a hold to allow it.
## Returns the server's answer, or {} when the owner declined.
func approve(a: Dictionary) -> Dictionary:
	var v := modal("NAMI NEEDS YOUR SEAL", 700)
	v.add_child(UI.label(str(a.get("title", "")), 26, UI.BONE, UI.strong, true))
	v.add_child(UI.label(str(a.get("detail", "")), 21, UI.MUTE, null, true))
	var cost := float(a.get("amountUsd", 0.0))
	v.add_child(UI.label("Costs up to %s USDC" % UI.money(cost) if cost > 0 else "Costs $0", 28, UI.GOLD if cost > 0 else UI.GOOD, UI.num))
	var h := HoldButton.new()
	h.text = "HOLD TO ALLOW"
	v.add_child(h)
	var no := SkewButton.make("NOT NOW", "plain")
	v.add_child(no)
	var box := [""]
	h.sealed.connect(func(): box[0] = "approve")
	no.pressed.connect(func(): box[0] = "reject")
	while box[0] == "":
		await get_tree().process_frame
	close_modal()
	var r := await api.post("/api/approvals/" + str(a.get("id", "")), {"decision": box[0]})
	refresh()
	return r if box[0] == "approve" else {}


func settings() -> void:
	var v := modal("MENU", 560)
	if portrait:
		for n in [["codex", "CODEX"], ["log", "LOG"]]:
			v.add_child(SkewButton.make(n[1], "plain", func(): close_modal(); go(n[0])))
	var s := CheckBox.new()
	s.text = "Sound"
	s.button_pressed = not snd.muted
	s.toggled.connect(func(on): snd.muted = not on; _save_prefs())
	v.add_child(s)
	var c := CheckBox.new()
	c.text = "Reduce motion"
	c.button_pressed = UI.calm
	c.toggled.connect(func(on):
		UI.calm = on
		(_stage.material as ShaderMaterial).set_shader_parameter("motion", 0.0 if on else 1.0)
		_save_prefs())
	v.add_child(c)
	v.add_child(SkewButton.make("OPEN THE FULL CONSOLE", "plain", func(): leave("/console")))
	if state.get("hosted") is Dictionary:
		v.add_child(SkewButton.make("NAMI CLOUD WORKSPACE", "plain", func(): leave("/_cloud/agents")))
	v.add_child(SkewButton.make("BACK TO THE GAME", "primary", close_modal))


func leave(path: String) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.get_interface("window").location.assign(api.origin + path)


## A market that resolved since last time gets its moment, win or lose.
func _show_loot() -> void:
	paper = await api.fetch("/api/paper")
	for h in paper.get("history", []):
		var res = h.get("resolution")
		if res is Dictionary and h.get("lootSeenAt") == null and not api.demo:
			var won := bool(res.get("won", false))
			api.post("/api/paper/loot-seen", {"tradeId": h.get("id", "")})
			if won:
				banner("YOU CALLED IT", "%s practice" % UI.money(float(h.get("realizedUsd", 0))), UI.GOLD)
			say(("Resolved %s. You were right. " if won else "Resolved %s. We missed. Read the rules again with me. ") % str(res.get("outcome", "")) + str(h.get("title", "")).left(80))
			return


var _muted := false


func _shot(file: String, act: String) -> void:
	for f in 14:
		await get_tree().process_frame
	match act:
		"check", "call", "seal":
			_screen.m = _screen.rows[0]
			_screen.verdict = "review"
			_screen.reasons = ["RESOLUTION_RULES_AMBIGUOUS", "SOURCE_IS_OFFICIAL"]
			_screen.side = "yes"
			{"check": _screen.check, "call": _screen.call_it, "seal": _screen.seal}[act].call()
		"banner":
			banner("SEALED", "YES, $1.00 practice", UI.YES)
		"pact":
			pact()
		"card":
			_screen._open(_screen.CARDS[0], [{"serial": 7, "tokenId": "12"}])
		"head":
			_screen.slot = "head"
			_screen.draw_all()
		"back":
			_screen.slot = "back"
			_screen.draw_all()
	for f in 16:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(file)
	get_tree().quit()


func _load_prefs() -> void:
	var f := ConfigFile.new()
	if f.load("user://nami_game.cfg") == OK:
		UI.calm = bool(f.get_value("ui", "calm", false))
		_muted = bool(f.get_value("ui", "muted", false))


func _save_prefs() -> void:
	var f := ConfigFile.new()
	f.set_value("ui", "calm", UI.calm)
	f.set_value("ui", "muted", snd.muted)
	f.save("user://nami_game.cfg")


## The ink slab the content sits on, so nothing competes with the text.
class Slab:
	extends Control

	func _init() -> void:
		mouse_filter = MOUSE_FILTER_IGNORE

	func _draw() -> void:
		if Game.inst.portrait:
			draw_colored_polygon([Vector2(0, 40), Vector2(size.x, 0), size, Vector2(0, size.y)], Color(UI.INK, 0.93))
			draw_line(Vector2(0, 40), Vector2(size.x, 0), UI.RED, 6.0, true)
			return
		draw_colored_polygon([Vector2(70, 0), Vector2(size.x, 0), size, Vector2(0, size.y)], Color(UI.INK, 0.90))
		draw_line(Vector2(70, 0), Vector2(0, size.y), UI.RED, 6.0, true)


## Dark tab under the logo and level, so they read over the sun.
class HudBack:
	extends Control

	func _init() -> void:
		mouse_filter = MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var w := 400.0 if Game.inst.portrait else 520.0
		draw_colored_polygon([Vector2(0, 0), Vector2(w, 0), Vector2(w - 34, 74), Vector2(0, 74)], Color(UI.INK, 0.9))


class Stamp:
	extends Control
	var big := ""
	var small := ""
	var tint := UI.RED
	var _t := 0.0

	func _ready() -> void:
		mouse_filter = MOUSE_FILTER_IGNORE

	func _process(dt: float) -> void:
		_t += dt
		queue_redraw()
		if _t > 2.3:
			queue_free()

	func _draw() -> void:
		var inn := 1.0 if UI.calm else ease(clampf(_t / 0.16, 0, 1), 0.3)
		var out := clampf((_t - 2.0) / 0.3, 0, 1)
		var h := 210.0 * inn * (1.0 - out)
		var c := size * 0.5
		var tilt := size.x * 0.045
		draw_colored_polygon([Vector2(0, c.y - h * 0.5 + tilt), Vector2(size.x, c.y - h * 0.5 - tilt), Vector2(size.x, c.y + h * 0.5 - tilt + 1), Vector2(0, c.y + h * 0.5 + tilt + 1)], tint)
		if inn < 1.0 or out > 0.0:
			return
		draw_set_transform(c, -atan2(tilt * 2.0, size.x))
		var fs := 120 if size.x > 1000 else 84
		var w := UI.display.get_string_size(big, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		draw_string(UI.display, Vector2(-w * 0.5, 18), big, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, UI.INK)
		var w2 := UI.strong.get_string_size(small, HORIZONTAL_ALIGNMENT_LEFT, -1, 28).x
		draw_string(UI.strong, Vector2(-w2 * 0.5, 66), small, HORIZONTAL_ALIGNMENT_LEFT, -1, 28, UI.INK)
		draw_set_transform(Vector2.ZERO)
