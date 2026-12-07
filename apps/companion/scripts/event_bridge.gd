extends Node
## Feeds real NAMI agent events into the rig.
##
## Desktop: connects to the local NAMI server on /ws/companion, using the
## discovery file and token the server writes to $NAMI_HOME (default ~/.nami).
## The companion holds no keys and can only send chat, ping and listening frames.
##
## Web export: the console page already holds an authenticated socket, so it
## pushes events in through JavaScriptBridge instead:
##   window.namiCompanion.push(JSON.stringify(event))
##   window.namiCompanion.look(x, y)   // -1..1

@export var rig_path: NodePath
@export var reconnect_seconds := 3.0

var rig: NamiRig
var connected := false

var _ws := WebSocketPeer.new()
var _token := ""
var _retry_at := 0.0
var _authed := false
var _js_push_cb: JavaScriptObject
var _js_look_cb: JavaScriptObject


func _ready() -> void:
	rig = get_node(rig_path)
	if OS.has_feature("web"):
		_setup_web()
	elif not "--offline" in OS.get_cmdline_user_args():
		_try_connect()


func send_chat(message: String) -> void:
	_send({"type": "chat", "message": message})


func _process(_dt: float) -> void:
	if OS.has_feature("web"):
		return
	_ws.poll()
	match _ws.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			if not _authed:
				_send({"type": "auth", "token": _token})
				_authed = true
			while _ws.get_available_packet_count() > 0:
				_handle(_ws.get_packet().get_string_from_utf8())
			connected = true
		WebSocketPeer.STATE_CLOSED:
			if connected or _authed:
				print("NAMI companion: disconnected (%d)" % _ws.get_close_code())
			connected = false
			_authed = false
			var now := Time.get_ticks_msec() / 1000.0
			if _retry_at > 0.0 and now >= _retry_at and not "--offline" in OS.get_cmdline_user_args():
				_try_connect()


func _try_connect() -> void:
	_retry_at = Time.get_ticks_msec() / 1000.0 + reconnect_seconds
	var home := OS.get_environment("NAMI_HOME")
	if home == "":
		home = OS.get_environment("HOME").path_join(".nami")
	elif home.begins_with("~"):
		home = OS.get_environment("HOME") + home.substr(1)
	var disc := FileAccess.open(home.path_join("companion.ws.json"), FileAccess.READ)
	if disc == null:
		return  # NAMI not running yet: stay calm and retry.
	var info = JSON.parse_string(disc.get_as_text())
	if typeof(info) != TYPE_DICTIONARY:
		return
	var tok := FileAccess.open(str(info.get("tokenPath", "")), FileAccess.READ)
	if tok == null:
		return
	_token = tok.get_as_text().strip_edges()
	var url := str(info.get("wsUrl", ""))
	if not url.begins_with("ws://127.0.0.1:"):
		push_warning("NAMI companion: refusing non-local socket " + url)
		return
	_ws = WebSocketPeer.new()
	_authed = false
	_ws.connect_to_url(url)


func _send(obj: Dictionary) -> void:
	if _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify(obj))


func _handle(text: String) -> void:
	var ev = JSON.parse_string(text)
	if typeof(ev) == TYPE_DICTIONARY:
		rig.apply_event(ev)


func _setup_web() -> void:
	_js_push_cb = JavaScriptBridge.create_callback(_on_js_push)
	_js_look_cb = JavaScriptBridge.create_callback(_on_js_look)
	var api: JavaScriptObject = JavaScriptBridge.create_object("Object")
	api["push"] = _js_push_cb
	api["look"] = _js_look_cb
	var window := JavaScriptBridge.get_interface("window")
	window["namiCompanion"] = api
	# No JavaScriptBridge.eval: the page's CSP forbids string evaluation.
	window.dispatchEvent(JavaScriptBridge.create_object("Event", "nami-companion-ready"))
	var msg: JavaScriptObject = JavaScriptBridge.create_object("Object")
	msg["type"] = "nami-companion-ready"
	window.parent.postMessage(msg, window.location.origin)


func _on_js_push(args: Array) -> void:
	if args.size() > 0:
		_handle(str(args[0]))


func _on_js_look(args: Array) -> void:
	if args.size() > 1:
		rig.look = Vector2(float(args[0]), float(args[1])).clamp(Vector2(-1, -1), Vector2(1, 1))
