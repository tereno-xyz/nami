extends Node2D
## NAMI companion window: frames the bust, follows the cursor, and offers
## debug keys. Run with `-- --capture <dir>` to render the QA sheet and quit.
##
## Keys: 1 calm, 2 working, 3 alert, 4 waiting, 5 happy, 6 sleep, W wave, T talk,
## O / P try two outfits, 0 takes them off.

const ART_SIZE := 1024.0
## Part of the 1024 art canvas to frame: the bust, from hair top to chest.
const FRAME := Rect2(110, 0, 820, 940)

@onready var rig: NamiRig = $NamiRig


func _ready() -> void:
	get_viewport().size_changed.connect(_fit)
	_fit()
	var args := OS.get_cmdline_user_args()
	var w := args.find("--lookbook")
	if w >= 0:
		_lookbook(args[w + 1])
		return
	var i := args.find("--capture")
	if i >= 0:
		var dir := args[i + 1] if i + 1 < args.size() else "user://captures"
		_capture(dir)


func _fit() -> void:
	var vp := get_viewport_rect().size
	if OS.has_feature("web"):
		# Same framing as the console's canvas rig, so switching between Full
		# and Light motion does not move her inside the window.
		var cs := maxf(vp.x / ART_SIZE, vp.y / ART_SIZE) * 1.02
		rig.scale = Vector2(cs, cs)
		rig.position = Vector2((vp.x - ART_SIZE * cs) * 0.5, 2.0)
		return
	var s := minf(vp.x / FRAME.size.x, vp.y / FRAME.size.y)
	rig.scale = Vector2(s, s)
	rig.position = (vp - FRAME.size * s) * 0.5 - FRAME.position * s


func _process(_dt: float) -> void:
	if OS.has_feature("web") or DisplayServer.get_name() == "headless":
		return
	var vp := get_viewport_rect().size
	var m := get_viewport().get_mouse_position()
	if Rect2(Vector2.ZERO, vp).has_point(m):
		rig.look = ((m / vp) * 2.0 - Vector2.ONE).clamp(Vector2(-1, -1), Vector2(1, 1))


func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey and event.pressed):
		return
	match event.keycode:
		KEY_1: rig.set_mood("calm")
		KEY_2: rig.set_mood("working")
		KEY_3: rig.apply_event({"state": "risk_detected"})
		KEY_4: rig.apply_event({"state": "needs_approval"})
		KEY_5: rig.apply_event({"state": "victory"})
		KEY_6: rig.set_mood("sleep")
		KEY_W: rig.apply_event({"state": "greeting", "gesture": "wave"})
		KEY_O: rig.set_wardrobe({"head": "ears-cat", "chest": "pin-tereno", "hair": "clip-star", "pet": "pet-byte"})
		KEY_P: rig.set_wardrobe({"head": "ears-fox", "face": "visor-sentinel", "chest": "pin-tereno"})
		KEY_L: rig.set_wardrobe({"hair": "clip-base", "face": "glasses-holo", "chest": "scarf-winter", "pet": "pet-kit"})
		KEY_0: rig.set_wardrobe({})
		KEY_T: rig.apply_event({"type": "chat_reply", "state": "speaking", "text": "Checked it. Looks clean, but the owner can still mint more."})


## Render a fixed set of poses to PNG, for review and regressions.
func _capture(dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	var poses := [
		["rest", {}, Vector2.ZERO],
		["look_left", {}, Vector2(-1, 0)],
		["look_right", {}, Vector2(1, 0)],
		["look_up_right", {}, Vector2(1, -1)],
		["working", {"state": "thinking"}, Vector2.ZERO],
		["alert", {"state": "risk_detected"}, Vector2.ZERO],
		["waiting", {"state": "needs_approval"}, Vector2.ZERO],
		["happy", {"state": "victory"}, Vector2.ZERO],
		["talking", {"type": "chat_reply", "state": "speaking", "text": "Looks clean, but the owner can still mint more tokens."}, Vector2.ZERO],
		["sleep", {"state": "sleeping"}, Vector2.ZERO],
		["wardrobe_cat_byte", {"type": "cosmetic", "details": {"wardrobe": {"head": "ears-cat", "chest": "pin-tereno", "hair": "clip-star", "pet": "pet-byte"}}}, Vector2(0.6, 0)],
		["wardrobe_fox_visor", {"type": "cosmetic", "details": {"wardrobe": {"head": "ears-fox", "face": "visor-sentinel", "chest": "pin-tereno"}}}, Vector2(-0.8, 0)],
		["wardrobe_shop", {"type": "cosmetic", "details": {"wardrobe": {"hair": "clip-base", "face": "glasses-holo", "chest": "scarf-winter", "pet": "pet-kit"}}}, Vector2(0.4, 0.1)],
	]
	for p in poses:
		rig.reset(false)
		rig.set_wardrobe({})
		rig.look = p[2]
		if not (p[1] as Dictionary).is_empty():
			rig.apply_event(p[1])
		# Let springs settle, then grab a frame.
		for f in 75:
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		var img := get_viewport().get_texture().get_image()
		img.save_png(dir.path_join(p[0] + ".png"))
		print("captured ", p[0])
	# Worst case for the neck: a fast turn, caught while the springs still move.
	rig.reset(false)
	rig.look = Vector2(-1, 0.4)
	for f in 75:
		await get_tree().process_frame
	rig.look = Vector2(1, -0.6)
	for k in 4:
		for f in 4:
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(dir.path_join("swing_%d.png" % k))
	get_tree().quit()


## Every outfit, dye, artifact, headpiece and pet, one PNG each.
func _lookbook(dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	var args := OS.get_cmdline_user_args()
	var at := args.find("--shard")  # --shard i n: render every n-th look, so shards can run side by side
	var shard := int(args[at + 1]) if at >= 0 else 0
	var shards := int(args[at + 2]) if at >= 0 else 1
	rig.scale = Vector2.ONE * 0.42
	rig.position = Vector2(38, 200)
	var looks := {
		"1_signal": {}, "2_ronin": {"outfit": "fit-ronin", "dye": "dye-venom", "back": "art-katana"},
		"3_redsun": {"outfit": "fit-redsun", "back": "art-redsun", "head": "mask-kitsune"},
		"4_idol": {"outfit": "fit-idol", "dye": "dye-ultra", "head": "crown-core", "pet": "pet-energy"},
		"5_oni": {"outfit": "fit-oni", "dye": "dye-gold", "head": "horns-oni", "back": "art-talismans"},
		"6_zero": {"outfit": "fit-zero", "head": "halo-signal", "pet": "pet-miojo"},
		"7_cat": {"dye": "dye-sakura", "head": "ears-cat", "back": "art-wings"},
		"8_fox": {"outfit": "fit-redsun", "dye": "dye-glacier", "head": "ears-fox", "pet": "pet-kit"},
	}
	for i in looks.size():
		if i % shards != shard:
			continue
		var k: String = looks.keys()[i]
		rig.reset(false)
		rig.set_wardrobe(looks[k])
		for f in 14:
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(dir.path_join(k + ".png"))
	get_tree().quit()
