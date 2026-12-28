class_name UI
extends RefCounted
## Colours, type and small builders shared by every game screen.
## Palette comes from NAMI's own art: ink, vermilion, bone. Cyan and pink are
## reserved for YES and NO; gold only marks something earned.

const INK := Color("0d0a0a")
const INK2 := Color("1a1413")
const INK3 := Color("2b211f")
const BONE := Color("f6ede0")
const MUTE := Color("b5a89b")
const RED := Color("f0281e")
const WINE := Color("5c0f0c")
const GOLD := Color("f2b84b")
const YES := Color("1fd3ee")
const NO := Color("ff4d97")
const GOOD := Color("4fd18b")

static var display: Font = load("res://fonts/BarlowCondensed-ExtraBoldItalic.ttf")
static var body: Font = load("res://fonts/Barlow-Medium.ttf")
static var strong: Font = load("res://fonts/Barlow-SemiBold.ttf")
static var num: Font = load("res://fonts/ChakraPetch-Bold.ttf")
static var kana: Font = load("res://fonts/DelaGothicOne-Subset.ttf")

static var calm := false  # reduced motion


static func label(text: String, size := 22, color := BONE, font: Font = null, wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", font if font else body)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l


static func title(text: String, size := 64, color := BONE) -> Label:
	var l := label(text, size, color, display, true)
	l.add_theme_constant_override("line_spacing", -int(size * 0.16))
	return l


static func vbox(gap := 14) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", gap)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return v


static func hbox(gap := 14) -> HBoxContainer:
	var v := HBoxContainer.new()
	v.add_theme_constant_override("separation", gap)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return v


static func gap(h := 10) -> Control:
	var c := Control.new()
	c.custom_minimum_size.y = h
	return c


static func skew(r: Rect2, s := 14.0) -> PackedVector2Array:
	return PackedVector2Array([r.position + Vector2(s, 0), Vector2(r.end.x, r.position.y), r.end - Vector2(s, 0), Vector2(r.position.x, r.end.y)])


static func money(v: float) -> String:
	return ("-$%.2f" if v < 0 else "$%.2f") % absf(v)


static func compact(v: float) -> String:
	if v >= 1.0e6:
		return "$%.1fM" % (v / 1.0e6)
	if v >= 1.0e3:
		return "$%dK" % int(v / 1.0e3)
	return "$%d" % int(v)


static func fit(text: String, font: Font, size: int, width: float) -> String:
	if font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x <= width:
		return text
	while text.length() > 1 and font.get_string_size(text + "…", HORIZONTAL_ALIGNMENT_LEFT, -1, size).x > width:
		text = text.left(-1)
	return text.strip_edges() + "…"
