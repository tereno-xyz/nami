class_name Api
extends Node
## The game's only door to NAMI: the same local HTTP API the console uses.
## In a browser the request is same-origin, so the session cookie goes along
## and the server keeps every rule (limits, approvals, consent, kill switch).
## Outside a browser it answers from demo.gd, and the HUD says DEMO.

var origin := ""
var demo := true


func _ready() -> void:
	if OS.has_feature("web"):
		var w := JavaScriptBridge.get_interface("window")
		origin = str(w.location.origin)
		demo = str(w.location.search).contains("demo=1")


## Always returns a Dictionary with "ok" and "status".
func call_api(method: String, path: String, body = null) -> Dictionary:
	if demo:
		await get_tree().create_timer(0.35 if method == "POST" else 0.05).timeout
		return Demo.answer(method, path, body if body is Dictionary else {})
	var h := HTTPRequest.new()
	h.timeout = 100.0
	add_child(h)
	var m := HTTPClient.METHOD_POST if method == "POST" else HTTPClient.METHOD_GET
	var err := h.request(origin + path, ["Content-Type: application/json"] if body != null else [], m, JSON.stringify(body) if body != null else "")
	if err != OK:
		h.queue_free()
		return {"ok": false, "status": 0, "error": "NAMI is not answering. Try again in a moment."}
	var r: Array = await h.request_completed
	h.queue_free()
	var out = JSON.parse_string((r[3] as PackedByteArray).get_string_from_utf8())
	if int(r[1]) in [401, 402] and OS.has_feature("web"):
		JavaScriptBridge.get_interface("window").location.assign(origin + "/")
	if not out is Dictionary:
		return {"ok": false, "status": r[1], "error": "NAMI is not answering. Try again in a moment."}
	out["status"] = r[1]
	if not out.has("ok"):
		out["ok"] = int(r[1]) >= 200 and int(r[1]) < 300
	return out


func fetch(path: String) -> Dictionary:
	return await call_api("GET", path)


func post(path: String, body: Dictionary) -> Dictionary:
	return await call_api("POST", path, body)
