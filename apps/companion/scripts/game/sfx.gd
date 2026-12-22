class_name Sfx
extends Node
## Every sound is synthesised at boot, so the web build carries no audio files.

var muted := false
var _bank := {}
var _voices: Array[AudioStreamPlayer] = []
var _next := 0
var _charge: AudioStreamPlayer


func _ready() -> void:
	for i in 8:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_voices.append(p)
	_charge = AudioStreamPlayer.new()
	add_child(_charge)
	_bank["hover"] = _make(0.035, func(t, _d): return _sq(t, 1300.0) * exp(-t * 130.0) * 0.16)
	_bank["click"] = _make(0.09, func(t, _d): return (_sq(t, 420.0 - t * 2400.0) * 0.4 + _noise() * 0.3) * exp(-t * 48.0) * 0.5)
	_bank["back"] = _make(0.1, func(t, _d): return _sq(t, 300.0 - t * 1300.0) * exp(-t * 36.0) * 0.3)
	_bank["wipe"] = _make(0.3, func(t, d): return _noise() * sin(PI * t / d) * 0.14)
	_bank["slam"] = _make(0.6, func(t, _d): return sin(TAU * (92.0 - t * 80.0) * t) * exp(-t * 7.0) * 0.9 + _noise() * exp(-t * 26.0) * 0.45)
	_bank["type"] = _make(0.022, func(t, _d): return _sq(t, 620.0) * exp(-t * 150.0) * 0.09)
	_bank["pat"] = _make(0.32, func(t, _d): return sin(TAU * (520.0 + 420.0 * t) * t) * exp(-t * 9.0) * 0.26)
	_bank["scan"] = _make(0.13, func(t, _d): return _sq(t, 2050.0) * (1.0 if t < 0.1 else 0.0) * 0.12)
	_bank["error"] = _make(0.3, func(t, _d): return _sq(t, 150.0 if t < 0.13 else 112.0) * exp(-t * 7.0) * 0.28)
	_bank["equip"] = _make(0.28, func(t, _d): return (sin(TAU * 740.0 * t) + sin(TAU * 1110.0 * t) * 0.6) * exp(-t * 14.0) * 0.22 + _noise() * exp(-t * 60.0) * 0.2)
	_bank["win"] = _make(1.1, func(t, _d):
		var notes := [392.0, 493.9, 587.3, 784.0]
		var v := 0.0
		for i in 4:
			var u: float = t - i * 0.095
			if u > 0.0:
				v += (sin(TAU * notes[i] * u) + 0.35 * _sq(u, notes[i])) * exp(-u * 4.2)
		return v * 0.15)
	_charge.stream = _make(0.9, func(t, d): return _sq(t, 110.0 + 330.0 * (t / d)) * 0.10 * (0.35 + t / d))


func play(id: String, pitch := 1.0) -> void:
	if muted or not _bank.has(id):
		return
	var v := _voices[_next]
	_next = (_next + 1) % _voices.size()
	v.stream = _bank[id]
	v.pitch_scale = pitch
	v.play()


func charge(on: bool) -> void:
	if on and not muted:
		_charge.play()
	else:
		_charge.stop()


func _sq(t: float, f: float) -> float:
	return 1.0 if fmod(t * f, 1.0) < 0.5 else -1.0


func _noise() -> float:
	return randf() * 2.0 - 1.0


func _make(seconds: float, f: Callable) -> AudioStreamWAV:
	var rate := 22050
	var n := int(seconds * rate)
	var data := PackedByteArray()
	data.resize(n * 2)
	for i in n:
		var edge := minf(1.0, (n - i) / 200.0)
		data.encode_s16(i * 2, int(clampf(float(f.call(float(i) / rate, seconds)) * edge, -1.0, 1.0) * 32000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = rate
	w.data = data
	return w
