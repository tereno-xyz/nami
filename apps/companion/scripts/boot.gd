extends Node
## One build, two faces: the full game (--game) or the embedded companion.


func _ready() -> void:
	var game := OS.get_cmdline_user_args().has("--game")
	get_tree().change_scene_to_file.call_deferred("res://scenes/game.tscn" if game else "res://scenes/main.tscn")
