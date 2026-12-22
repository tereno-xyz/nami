class_name NamiRig
extends Node2D
## Godot rig for the NAMI 2D bust (art/nami-bust-v1).
##
## Why it exists: the old canvas rig slid solid layers past each other, so the
## neck split whenever she turned. Here every movement goes through a bone of
## one Skeleton2D, and the head, neck and hair are deforming meshes weighted
## between bones, so the neck bends instead of breaking.
##
## Rules this rig keeps (see the "Godot motion" page of the design canvas):
##   - No free pixel offsets on single layers: only bones move.
##   - One breath source: only Chest breathes; head and hair inherit it.
##   - A turn is split 40 % neck / 60 % head, and is clamped to MAX_TILT_DEG.
##   - Springs, not lerps, so motion has follow-through.
##
## Skinning runs on the CPU (linear blend, two bones per vertex) so it behaves
## the same on Forward+, Compatibility and the web export.

signal mood_changed(mood_name: String)

const ART := "res://art/nami-bust-v1/"

# Rest positions in texture space (the art is a 1024 x 1024 canvas).
const CHEST_REST := Vector2(512, 760)
const NECK_REST := Vector2(513, 560)   # base of the neck: where a head really turns
const HEAD_REST := Vector2(513, 470)   # top of the neck, just above the jaw

const MAX_TILT_DEG := 6.0
const NECK_SHARE := 0.4

# Jawline of head.png, measured on the art. Below it, the head mesh is weighted
# to the chest, so the part of the neck painted on the head layer stays glued
# to the torso while the face turns.
const JAW_POINTS := [
	Vector2(452, 438), Vector2(462, 445), Vector2(480, 462), Vector2(500, 476),
	Vector2(520, 486), Vector2(540, 478), Vector2(560, 466), Vector2(580, 451),
	Vector2(592, 440),
]
const JAW_BAND_ABOVE := 4.0
const JAW_BAND_BELOW := 14.0

enum Mood { CALM, WORKING, ALERT, WAITING, HAPPY, SLEEP }
const MOOD_NAMES := ["calm", "working", "alert", "waiting", "happy", "sleep"]

enum { B_CHEST, B_NECK, B_HEAD, B_HAIR }

## Where she looks, -1..1 on each axis (cursor or page-provided).
var look := Vector2.ZERO
## Base mood set by the app (e.g. "working" while a mission runs).
var base_mood: int = Mood.CALM
## Expression override: neutral, smile, happy, wink, surprised, risk_alert, sleep.
var expression := "neutral"

var _event_mood: int = -1
var _event_until := 0.0
var _talk_until := 0.0
var _gesture := ""
var _gesture_until := 0.0
var _alert_started := -10.0

var _t := 0.0
var _frozen := false
var _next_blink := 3.2
var _blink := 0.0

var _skeleton: Skeleton2D
var _bones: Array[Bone2D] = []
var _rest_inv: Array[Transform2D] = []
var _meshes: Array[Dictionary] = []

var _iris_l: Sprite2D
var _iris_r: Sprite2D
var _iris_l_rest := Vector2.ZERO
var _iris_r_rest := Vector2.ZERO
var _eyes_closed: Sprite2D
var _eyes_happy: Sprite2D
var _eyes_wink: Sprite2D
var _mouth: NamiMouth
var _blush: NamiBlush
var _worn := {}  # slot -> NamiWardrobeItem or NamiGear
var _look: ShaderMaterial
## Where a mascot stands, in art space. The game puts it on the dialogue box.
var pet_spot := Vector2(940, 1010)
var _back: Node2D   # artifacts, behind everything; rides on Chest
var _mid: Node2D    # outfit pieces, over the torso and under the head
var _idle := ""     # small unprompted acts, so she is never a still picture
var _idle_until := 0.0
var _next_idle := 5.0
var _groove := 0.0
var _scan := -1.0
var _pat_until := 0.0

## She was touched: "pat", "headphones", "face" or "barcode".
signal touched(zone: String)

var _tilt := Spring.new(70.0, 13.0)
var _neck_y := Spring.new(60.0, 12.0)
var _sway := Spring.new(40.0, 10.0)
var _bounce := Spring.new(220.0, 18.0)
var _hair := Spring.new(55.0, 5.5)
var _eye_x := Spring.new(120.0, 20.0)
var _eye_y := Spring.new(120.0, 20.0)


class Spring:
	var value := 0.0
	var velocity := 0.0
	var stiffness: float
	var damping: float

	func _init(k: float, c: float) -> void:
		stiffness = k
		damping = c

	func step(target: float, dt: float) -> float:
		var accel := (target - value) * stiffness - velocity * damping
		velocity += accel * dt
		value += velocity * dt
		return value


func _ready() -> void:
	_look = ShaderMaterial.new()
	_look.shader = load("res://shaders/nami_look.gdshader")
	_look.set_shader_parameter("dye_mask", load(ART + "dye_mask.png"))
	_back = Node2D.new()
	_back.name = "GearBack"
	add_child(_back)
	_build_skeleton()
	_build_meshes()
	_build_face()
	_capture_rest()
	_skin_meshes()
	_apply_outfit("fit-signal", "dye-ember")


# --- public API ---------------------------------------------------------------

## Set the app-level mood by name: calm, working, alert, waiting, happy, sleep.
func set_mood(mood_name: String) -> void:
	var i := MOOD_NAMES.find(mood_name)
	if i >= 0:
		base_mood = i
		mood_changed.emit(mood_name)


func current_mood() -> String:
	return MOOD_NAMES[_mood()]


## Put on what NAMI wears: {slot: item_id}. Unknown ids are ignored.
## Slots: outfit, dye (cloth and hair recipes), back, head, face, hair, chest, pet.
func set_wardrobe(equipped: Dictionary) -> void:
	_apply_outfit(str(equipped.get("outfit", "fit-signal")), str(equipped.get("dye", "dye-ember")))
	for slot in ["outfit", "back", "head", "face", "hair", "chest", "pet"]:
		var want := str(equipped.get(slot, ""))
		var gear: bool = NamiGear.SLOT_OF.get(want, "") == slot
		if want != "" and not gear and NamiWardrobeItem.SLOT_OF.get(want, "") != slot:
			want = ""
		var have: Node2D = _worn.get(slot)
		if have and have.item_id == want:
			continue
		if have:
			have.queue_free()
			_worn.erase(slot)
		if want == "":
			continue
		var item: Node2D = NamiGear.new() if gear else NamiWardrobeItem.new()
		item.name = "Wear_" + slot
		item.item_id = want
		var layer: String = NamiGear.layer_for(want) if gear else NamiWardrobeItem.bone_for(slot)
		match layer:
			"back", "back_head":
				_back.add_child(item)
			"mid":
				_mid.add_child(item)
			"chest":
				item.position = -CHEST_REST
				_bones[B_CHEST].add_child(item)
			"root":
				add_child(item)
			_:
				item.position = -HEAD_REST
				_bones[B_HEAD].add_child(item)
		_worn[slot] = item


func _apply_outfit(fit: String, dye: String) -> void:
	var f: Dictionary = NamiGear.FITS.get(fit, NamiGear.FITS["fit-signal"])
	var d: Array = NamiGear.DYES.get(dye, NamiGear.DYES["dye-ember"])
	for pair in [["cloth_a", f["a"]], ["cloth_b", f["b"]], ["accent", f["accent"]], ["motif", f["m"]], ["streak", d[0]], ["ink_tint", d[1]]]:
		var c := Color(str(pair[1]))
		_look.set_shader_parameter(pair[0], Vector3(c.r, c.g, c.b))
	_look.set_shader_parameter("pattern", int(f["p"]))
	_look.set_shader_parameter("layered", float(f["l"]))
	_look.set_shader_parameter("shine", float(f["s"]))


## Touch at a point in art space. Returns the zone, or "" when it missed her.
func touch(p: Vector2) -> String:
	var zone := ""
	if Rect2(398, 772, 254, 134).has_point(p):
		zone = "barcode"
		_scan = 0.0
	elif Rect2(296, 230, 86, 200).has_point(p) or Rect2(674, 230, 80, 200).has_point(p):
		zone = "headphones"
		_groove = _t + 6.0
		expression = "smile"
		_event_until = _t + 6.0
	elif Rect2(290, 10, 470, 260).has_point(p):
		zone = "pat"
		_pat_until = _t + 1.8
	elif Rect2(400, 260, 250, 230).has_point(p):
		zone = "face"
		expression = "wink"
		_gesture = "wave"
		_gesture_until = _t + 1.2
	if zone != "":
		touched.emit(zone)
	return zone


## Back to calm and neutral, with no pending event, talk or gesture.
## blinking: false keeps the eyes open (deterministic captures).
func reset(blinking := true) -> void:
	base_mood = Mood.CALM
	expression = "neutral"
	look = Vector2.ZERO
	_event_mood = -1
	_talk_until = 0.0
	_gesture = ""
	_blink = 0.0
	_next_blink = _t + (2.0 if blinking else 1.0e9)


## Freeze the clock at a given time (for captures and deterministic clips).
func freeze_time(at_seconds: float) -> void:
	_frozen = true
	_t = at_seconds


## Apply a companion event, as sent on /ws/companion by the NAMI server, or a
## "pose" from the console page, which already knows the full state.
func apply_event(ev: Dictionary) -> void:
	if ev.get("type", "") == "pose":
		_apply_pose(ev)
		return
	var details = ev.get("details")
	if typeof(details) == TYPE_DICTIONARY and typeof(details.get("wardrobe")) == TYPE_DICTIONARY:
		set_wardrobe(details["wardrobe"])
		if ev.get("type", "") in ["cosmetic", "hello"] and not ev.has("state"):
			return
	if ev.has("mood"):
		set_mood(str(ev["mood"]))
	if ev.get("type", "") == "look":
		look = Vector2(float(ev.get("x", 0.0)), float(ev.get("y", 0.0))).clamp(Vector2(-1, -1), Vector2(1, 1))
		return
	if ev.get("killSwitchActive", false) == true:
		base_mood = Mood.SLEEP
		_event_mood = -1
		expression = "sleep"
		return

	var state := str(ev.get("state", ""))
	var text := str(ev.get("text", ""))
	match state:
		"risk_detected":
			_flash(Mood.ALERT, 6.0)
			expression = "risk_alert"
			_alert_started = _t
		"needs_approval":
			_flash(Mood.WAITING, 15.0)
			expression = "smile"
		"victory", "quest_completed", "credit_earned", "level_up":
			_flash(Mood.HAPPY, 3.6)
			expression = "happy"
		"thinking", "investigating", "working":
			_flash(Mood.WORKING, 8.0)
			expression = "neutral"
		"sleeping", "offline":
			base_mood = Mood.SLEEP
			_event_mood = -1
			_talk_until = 0.0
			expression = "sleep"
		"idle":
			if base_mood == Mood.SLEEP:
				base_mood = Mood.CALM
			expression = "neutral"
		"greeting":
			expression = "happy"
			_gesture = "wave"
			_gesture_until = _t + 2.4
			if base_mood == Mood.SLEEP:
				base_mood = Mood.CALM
		"speaking":
			expression = "smile"

	if str(ev.get("gesture", "")) == "wave":
		_gesture = "wave"
		_gesture_until = _t + 2.4
		expression = "wink"
	elif ev.has("expression"):
		expression = str(ev["expression"])

	if state == "speaking" or ev.get("type", "") == "chat_reply":
		_talk_until = _t + clampf(text.length() * 0.024, 1.8, 5.0)
	elif text != "":
		_talk_until = _t + 1.6


## The console computes NAMI's mood from the whole app state (approvals, kill
## switch, open jobs), so in the console the rig only renders what it is told.
const CONSOLE_MOODS := {
	"idle": "calm", "found": "calm", "working": "working", "checking": "working",
	"risk": "alert", "approval": "waiting", "earned": "happy", "sleep": "sleep",
}


func _apply_pose(ev: Dictionary) -> void:
	var m := str(ev.get("mood", "idle"))
	var mood_name: String = CONSOLE_MOODS.get(m, m)
	var i := MOOD_NAMES.find(mood_name)
	if i >= 0 and i != base_mood:
		if i == Mood.ALERT:
			_alert_started = _t
		base_mood = i
		mood_changed.emit(mood_name)
	_event_mood = -1
	if typeof(ev.get("wardrobe")) == TYPE_DICTIONARY:
		set_wardrobe(ev["wardrobe"])
	expression = str(ev.get("expression", "neutral"))
	var talk := float(ev.get("talkSeconds", 0.0))
	_talk_until = _t + talk if talk > 0.0 else 0.0
	if str(ev.get("gesture", "")) == "wave":
		if _gesture != "wave":
			_gesture = "wave"
			_gesture_until = _t + 2.4
	elif _gesture == "wave":
		_gesture = ""


# --- frame update -------------------------------------------------------------

func _process(delta: float) -> void:
	var dt := minf(delta, 0.05)
	if not _frozen:
		_t += dt
	if _event_mood >= 0 and _t >= _event_until:
		_event_mood = -1
		if expression in ["risk_alert", "happy", "smile", "wink"]:
			expression = "neutral"
	if _gesture != "" and _t >= _gesture_until:
		_gesture = ""

	var mood := _mood()
	var sleeping := mood == Mood.SLEEP

	# Targets for this mood. Everything below is expressed as bone motion.
	var tilt_deg := look.x * 5.5 + sin(_t * 1.15) * 0.8
	var neck_y := look.y * 2.5
	var eye := Vector2(look.x * 6.0, look.y * 3.0)
	var sway := look.x * 5.0
	var hop := 0.0
	var iris_scale := 1.0  # kept at 1: shrinking shows the painted eye behind
	match mood:
		Mood.WORKING:
			tilt_deg = -3.0 + sin(_t * 4.2) * 0.5
			neck_y = 1.5 + absf(sin(_t * 4.2)) * 1.5
			eye = Vector2(-3.0 + sin(_t * 1.6) * 2.0, 3.0)
		Mood.ALERT:
			var since := _t - _alert_started
			tilt_deg = 2.0 + sin(_t * 26.0) * 2.5 * maxf(0.0, 1.0 - since / 0.9)
			neck_y = -2.5
			eye = Vector2(0.0, -1.0)
		Mood.WAITING:
			tilt_deg = 3.5
			neck_y = 2.5
			eye = Vector2(0.0, 1.0)
		Mood.HAPPY:
			hop = -absf(sin(_t * 7.0)) * 16.0
			tilt_deg = sin(_t * 5.0) * 2.5
		Mood.SLEEP:
			tilt_deg = 4.5 + sin(_t * 0.85) * 0.4
			neck_y = 3.0
			eye = Vector2(0.0, 2.0)
	if mood == Mood.CALM and not _frozen:
		_step_idle()
		match _idle:
			"glance":
				eye.x = 6.0
				tilt_deg += 2.2
			"glance_l":
				eye.x = -6.0
				tilt_deg -= 2.2
			"up":
				eye.y = -4.0
				neck_y -= 2.0
	if _t < _groove:
		tilt_deg = sin(_t * 6.4) * 4.0
		neck_y = absf(sin(_t * 6.4)) * 5.0
	if _t < _pat_until:
		neck_y = 5.0 + sin(_t * 9.0) * 1.5
		tilt_deg = sin(_t * 4.5) * 2.0
	if _scan >= 0.0:
		_scan += dt * 1.6
		if _scan > 1.0:
			_scan = -1.0
		_look.set_shader_parameter("scan", _scan)
	if _gesture == "wave":
		tilt_deg += sin(_t * 5.2) * 3.0
	tilt_deg = clampf(tilt_deg, -MAX_TILT_DEG, MAX_TILT_DEG)

	var tilt := _tilt.step(deg_to_rad(tilt_deg), dt)
	_bones[B_NECK].rotation = tilt * NECK_SHARE
	_bones[B_HEAD].rotation = tilt * (1.0 - NECK_SHARE)
	_bones[B_NECK].position = (NECK_REST - CHEST_REST) + Vector2(0.0, _neck_y.step(neck_y, dt))

	# One breath, on the chest only.
	var breath := sin(_t * (1.05 if sleeping else 1.75))
	var chest_y := breath * (4.5 if sleeping else 3.0) + _bounce.step(hop, dt)
	_bones[B_CHEST].position = CHEST_REST + Vector2(_sway.step(sway, dt), chest_y)
	_bones[B_CHEST].scale = Vector2(1.0, 1.0 + breath * 0.006)

	# Hair lags behind the head's turn, then settles.
	var hair_target := clampf(-_tilt.velocity * 0.09, -0.06, 0.06)
	_bones[B_HAIR].rotation = _hair.step(hair_target, dt)

	_update_eyes(dt, eye, iris_scale, sleeping)
	_mouth.talking = _t < _talk_until
	_mouth.expression = "surprised" if mood == Mood.ALERT and not _mouth.talking else expression
	_mouth.time = _t
	_mouth.queue_redraw()
	_blush.visible = _t < _pat_until or expression in ["happy", "smile", "wink"] or mood == Mood.WAITING
	modulate = Color(0.66, 0.64, 0.7) if sleeping else Color.WHITE

	var chest_xf := _rig_space(_bones[B_CHEST])
	_mid.transform = chest_xf * Transform2D(0.0, -CHEST_REST)
	_back.position = Vector2(_sway.value * 0.5, chest_y * 0.6)
	var momentum := clampf(-_sway.velocity * 0.004 - _tilt.velocity * 0.12, -0.35, 0.35)
	for slot in _worn:
		var g := _worn[slot] as NamiGear
		if g:
			g.time = _t
			g.spot = pet_spot
			g.swing = lerpf(g.swing, momentum, minf(1.0, dt * 7.0))
			g.queue_redraw()

	# Animated looks (pets, holo lenses) redraw every frame; the rest are static.
	for slot in ["pet", "face"]:
		var item := _worn.get(slot) as NamiWardrobeItem
		if item and (slot == "pet" or item.item_id == "glasses-holo"):
			item.time = _t
			item.look = look
			item.queue_redraw()

	_skin_meshes()


## A small nod when her clothes change.
func react_equip() -> void:
	_groove = _t + 1.2


func _step_idle() -> void:
	if _idle != "" and _t >= _idle_until:
		_idle = ""
	if _t < _next_idle:
		return
	_next_idle = _t + 5.0 + randf() * 6.0
	_idle = ["glance", "glance_l", "up", "groove"][randi() % 4]
	_idle_until = _t + 1.4
	if _idle == "groove":
		_groove = _t + 3.4


func _mood() -> int:
	return _event_mood if _event_mood >= 0 else base_mood


func _flash(m: int, seconds: float) -> void:
	_event_mood = m
	_event_until = _t + seconds
	mood_changed.emit(MOOD_NAMES[m])


func _update_eyes(dt: float, eye: Vector2, iris_scale: float, sleeping: bool) -> void:
	if sleeping:
		_blink = 1.0
	elif _t >= _next_blink:
		var el := _t - _next_blink
		if el < 0.075:
			_blink = el / 0.075
		elif el < 0.19:
			_blink = 1.0 - (el - 0.075) / 0.115
		else:
			_blink = 0.0
			_next_blink = _t + 2.6 + randf() * 3.4
	var ex := _eye_x.step(eye.x, dt)
	var ey := _eye_y.step(eye.y, dt)
	_iris_l.position = _iris_l_rest + Vector2(ex, ey)
	_iris_r.position = _iris_r_rest + Vector2(ex, ey)
	_iris_l.scale = Vector2.ONE * iris_scale
	_iris_r.scale = Vector2.ONE * iris_scale

	var happy := (expression == "happy" or _t < _pat_until) and not sleeping
	var wink := expression == "wink" and not sleeping
	_eyes_happy.visible = happy
	_eyes_wink.visible = wink
	_iris_l.get_parent().visible = not happy and not wink and _blink < 0.88
	_iris_r.get_parent().visible = not happy and _blink < 0.88
	_eyes_closed.visible = not happy and not wink and _blink > 0.08
	_eyes_closed.modulate.a = minf(1.0, pow(_blink, 0.65))


# --- building -----------------------------------------------------------------

func _build_skeleton() -> void:
	_skeleton = Skeleton2D.new()
	_skeleton.name = "Skeleton"
	var chest := _bone("Chest", CHEST_REST, _skeleton)
	var neck := _bone("Neck", NECK_REST - CHEST_REST, chest)
	var head := _bone("Head", HEAD_REST - NECK_REST, neck)
	var hair := _bone("HairBack", Vector2.ZERO, head)
	_bones = [chest, neck, head, hair]


func _bone(bone_name: String, local_pos: Vector2, parent: Node) -> Bone2D:
	var b := Bone2D.new()
	b.name = bone_name
	b.position = local_pos
	b.rest = Transform2D(0.0, local_pos)
	b.set_autocalculate_length_and_angle(false)
	b.set_length(40.0)
	parent.add_child(b)
	return b


func _build_meshes() -> void:
	# Draw order, back to front. The skeleton (with the face parts) is added last.
	_add_mesh("HairBackMesh", "hair_back", 28, _weights_hair)
	_add_mesh("NeckUnderlay", "neck_underlay", 24, _weights_underlay)
	_add_mesh("TorsoMesh", "torso", 32, _weights_torso)
	_mid = Node2D.new()
	_mid.name = "GearMid"
	add_child(_mid)
	_add_mesh("HeadMesh", "head", 14, _weights_head)
	add_child(_skeleton)


func _add_mesh(node_name: String, layer: String, step: int, weight_fn: Callable) -> void:
	var tex: Texture2D = load(ART + layer + ".png")
	var img := tex.get_image()
	if img.is_compressed():
		img.decompress()
	var rect := img.get_used_rect()
	var cols := int(ceil(rect.size.x / float(step)))
	var rows := int(ceil(rect.size.y / float(step)))
	var verts := PackedVector2Array()
	for j in rows + 1:
		for i in cols + 1:
			verts.append(Vector2(
				minf(rect.position.x + i * step, rect.end.x),
				minf(rect.position.y + j * step, rect.end.y)))
	var polys: Array = []
	for j in rows:
		for i in cols:
			var a := j * (cols + 1) + i
			if _quad_has_pixels(img, verts[a], verts[a + cols + 2]):
				polys.append(PackedInt32Array([a, a + 1, a + cols + 2, a + cols + 1]))

	var b0 := PackedInt32Array()
	var b1 := PackedInt32Array()
	var w0 := PackedFloat32Array()
	for v in verts:
		var w: Dictionary = weight_fn.call(v)
		var keys := w.keys()
		keys.sort_custom(func(x, y): return w[x] > w[y])
		b0.append(keys[0])
		w0.append(w[keys[0]])
		b1.append(keys[1] if keys.size() > 1 else keys[0])

	var poly := Polygon2D.new()
	poly.name = node_name
	poly.texture = tex
	poly.polygon = verts
	poly.uv = verts
	poly.polygons = polys
	if layer != "neck_underlay":
		poly.material = _look
	add_child(poly)
	_meshes.append({"node": poly, "rest": verts, "b0": b0, "b1": b1, "w0": w0})


func _quad_has_pixels(img: Image, a: Vector2, b: Vector2) -> bool:
	var w := img.get_width()
	var h := img.get_height()
	for sy in 4:
		for sx in 4:
			var px := int(lerpf(a.x, b.x, (sx + 0.5) / 4.0))
			var py := int(lerpf(a.y, b.y, (sy + 0.5) / 4.0))
			if px >= 0 and py >= 0 and px < w and py < h and img.get_pixel(px, py).a > 0.01:
				return true
	return false


func _build_face() -> void:
	var head := _bones[B_HEAD]
	var spec := _load_rig_spec()
	var origin := -HEAD_REST  # head-bone local position of the texture's top-left corner

	for side in ["left", "right"]:
		var e: Dictionary = spec["eyes"][side]
		var mask := Polygon2D.new()
		mask.name = "EyeMask_" + side
		mask.clip_children = CanvasItem.CLIP_CHILDREN_ONLY
		var pts := PackedVector2Array()
		var ang := deg_to_rad(float(e.get("angleDeg", 0.0)))
		for k in 32:
			var a := TAU * k / 32.0
			var p := Vector2(cos(a) * float(e["eyeRx"]), sin(a) * float(e["eyeRy"])).rotated(ang)
			pts.append(p + Vector2(float(e["eyeCx"]), float(e["eyeCy"])) + origin)
		mask.polygon = pts
		head.add_child(mask)
		var iris := Sprite2D.new()
		iris.name = "Iris_" + side
		iris.texture = load(ART + ("iris_l" if side == "left" else "iris_r") + ".png")
		var rest := Vector2(float(e["cx"]), float(e["cy"])) + origin
		iris.position = rest
		mask.add_child(iris)
		if side == "left":
			_iris_l = iris
			_iris_l_rest = rest
		else:
			_iris_r = iris
			_iris_r_rest = rest

	_eyes_closed = _overlay("eyes_closed", origin)
	_eyes_happy = _overlay("eyes_happy", origin)
	_eyes_wink = _overlay("eyes_wink", origin)
	_overlay("bangs_front", origin)

	_blush = NamiBlush.new()
	_blush.name = "Blush"
	_blush.position = origin
	head.add_child(_blush)

	_mouth = NamiMouth.new()
	_mouth.name = "Mouth"
	_mouth.neutral = load(ART + "mouth_neutral.png")
	_mouth.position = Vector2(float(spec["mouth"]["cx"]), float(spec["mouth"]["cy"])) + origin
	head.add_child(_mouth)


func _overlay(layer: String, origin: Vector2) -> Sprite2D:
	var s := Sprite2D.new()
	s.name = layer
	s.texture = load(ART + layer + ".png")
	s.centered = false
	s.position = origin
	if layer == "bangs_front":
		s.material = _look
	_bones[B_HEAD].add_child(s)
	return s


func _load_rig_spec() -> Dictionary:
	var f := FileAccess.open(ART + "rig.json", FileAccess.READ)
	if f == null:
		push_error("NAMI rig: cannot read rig.json")
		return {}
	return JSON.parse_string(f.get_as_text())


# --- skinning -----------------------------------------------------------------

func _capture_rest() -> void:
	_rest_inv.clear()
	for b in _bones:
		_rest_inv.append(_rig_space(b).affine_inverse())


func _rig_space(node: Node2D) -> Transform2D:
	# Transform of a bone in this rig's local space (= texture space).
	var xf := Transform2D.IDENTITY
	var n: Node = node
	while n != null and n != self:
		xf = (n as Node2D).transform * xf
		n = n.get_parent()
	return xf


func _skin_meshes() -> void:
	var mats: Array[Transform2D] = []
	for i in _bones.size():
		mats.append(_rig_space(_bones[i]) * _rest_inv[i])
	for m in _meshes:
		var rest: PackedVector2Array = m["rest"]
		var b0: PackedInt32Array = m["b0"]
		var b1: PackedInt32Array = m["b1"]
		var w0: PackedFloat32Array = m["w0"]
		var out := PackedVector2Array()
		out.resize(rest.size())
		for i in rest.size():
			var v := rest[i]
			var a := w0[i]
			if a >= 0.999:
				out[i] = mats[b0[i]] * v
			else:
				out[i] = (mats[b0[i]] * v) * a + (mats[b1[i]] * v) * (1.0 - a)
		(m["node"] as Polygon2D).polygon = out


# --- weights (texture space) ----------------------------------------------------

func _jaw_y(x: float) -> float:
	if x < JAW_POINTS[0].x or x > JAW_POINTS[-1].x:
		return INF
	for k in JAW_POINTS.size() - 1:
		var p: Vector2 = JAW_POINTS[k]
		var q: Vector2 = JAW_POINTS[k + 1]
		if x >= p.x and x <= q.x:
			return lerpf(p.y, q.y, (x - p.x) / (q.x - p.x))
	return INF


func _weights_head(v: Vector2) -> Dictionary:
	var jy := _jaw_y(v.x)
	if jy == INF:
		return {B_HEAD: 1.0}
	var c := smoothstep(-JAW_BAND_ABOVE, JAW_BAND_BELOW, v.y - jy)
	return {B_CHEST: c, B_HEAD: 1.0 - c}


func _weights_underlay(v: Vector2) -> Dictionary:
	var c := smoothstep(440.0, 505.0, v.y)
	return {B_CHEST: c, B_HEAD: 1.0 - c}


func _weights_torso(_v: Vector2) -> Dictionary:
	return {B_CHEST: 1.0}


func _weights_hair(v: Vector2) -> Dictionary:
	var c := smoothstep(430.0, 660.0, v.y)
	return {B_CHEST: c, B_HAIR: 1.0 - c}


# --- face parts drawn in code -----------------------------------------------------

class NamiBlush:
	extends Node2D

	func _draw() -> void:
		var col := Color(0.957, 0.447, 0.502, 0.16)
		_ellipse(Vector2(438, 378), Vector2(36, 18), 0.08, col)
		_ellipse(Vector2(602, 386), Vector2(36, 18), -0.08, col)

	func _ellipse(c: Vector2, r: Vector2, ang: float, col: Color) -> void:
		var pts := PackedVector2Array()
		for k in 28:
			var a := TAU * k / 28.0
			pts.append(c + Vector2(cos(a) * r.x, sin(a) * r.y).rotated(ang))
		draw_colored_polygon(pts, col)


class NamiMouth:
	extends Node2D

	var neutral: Texture2D
	var talking := false
	var expression := "neutral"
	var time := 0.0

	const LINE := Color(0.231, 0.125, 0.141)

	func _draw() -> void:
		if not talking and expression in ["neutral", "sleep", "thinking"]:
			if neutral:
				draw_texture(neutral, -neutral.get_size() * 0.5)
			return
		if talking:
			var phase := sin(time * 22.0) * 0.5 + 0.5
			var open_h := 3.5 + phase * 14.0
			var open_w := 13.0 + (1.0 - phase * 0.3) * 7.0
			_shape(open_w, open_h, Color(0.812, 0.427, 0.447), 2.4)
		elif expression == "surprised":
			var pts := PackedVector2Array()
			for k in 24:
				var a := TAU * k / 24.0
				pts.append(Vector2(cos(a) * 6.0, 1.5 + sin(a) * 5.5))
			draw_colored_polygon(pts, Color(0.745, 0.373, 0.392))
			pts.append(pts[0])
			draw_polyline(pts, LINE, 2.2, true)
		elif expression in ["happy", "smile", "wink", "confident", "excited"]:
			_shape(17.0, 14.0, Color(0.839, 0.451, 0.471), 2.3)
		elif expression == "risk_alert":
			draw_polyline(_quad(Vector2(-15, 4), Vector2(0, -5), Vector2(15, 4)), LINE, 2.8, true)
		elif neutral:
			draw_texture(neutral, -neutral.get_size() * 0.5)

	func _shape(w: float, h: float, fill: Color, width: float) -> void:
		var top := _quad(Vector2(-w, -3), Vector2(0, -5 if talking else -1), Vector2(w, -3))
		var right := _quad(Vector2(w, -3), Vector2(w * 0.75, h), Vector2(0, h))
		var left := _quad(Vector2(0, h), Vector2(-w * 0.75, h), Vector2(-w, -3))
		var pts := PackedVector2Array()
		pts.append_array(top)
		pts.append_array(right.slice(1))
		pts.append_array(left.slice(1))
		draw_colored_polygon(pts, fill)
		draw_polyline(pts, LINE, width, true)

	func _quad(p0: Vector2, c: Vector2, p1: Vector2) -> PackedVector2Array:
		var pts := PackedVector2Array()
		for k in 13:
			var t := k / 12.0
			pts.append(p0.lerp(c, t).lerp(c.lerp(p1, t), t))
		return pts
