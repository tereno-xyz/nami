shader_type canvas_item;
// Re-dresses the flat bust art without new textures. dye_mask.png says which
// pixels are hair streaks (R) and which are cloth (G); ink lines never change.
uniform sampler2D dye_mask : filter_linear;
uniform vec3 streak = vec3(0.94, 0.09, 0.07);
uniform vec3 ink_tint = vec3(0.0);
uniform vec3 accent = vec3(0.94, 0.09, 0.07);
uniform vec3 cloth_a = vec3(0.137, 0.098, 0.098);
uniform vec3 cloth_b = vec3(0.137, 0.098, 0.098);
uniform vec3 motif = vec3(0.94, 0.09, 0.07);
uniform int pattern = 0;       // 0 none 1 waves 2 circuit 3 stars 4 brocade 5 barcode
uniform float layered = 0.0;   // 1: an open coat over the black hoodie
uniform float shine = 0.0;     // moving sheen on the cloth
uniform float scan = -1.0;     // barcode scan line, 0..1

varying vec4 tint;
void vertex() {
	tint = COLOR;
}

float seigaiha(vec2 p) {
	p /= 46.0;
	float v = 0.0;
	for (int k = 0; k < 3; k++) {
		float row = floor(p.y * 2.0) + float(2 - k);
		vec2 c = vec2(floor(p.x + mod(row, 2.0) * 0.5) + 0.5 - mod(row, 2.0) * 0.5, row * 0.5 + 0.5);
		float d = distance(p, c);
		if (d < 0.5) v = smoothstep(0.05, 0.02, abs(mod(d, 0.17) - 0.085));
	}
	return v;
}
float circuit(vec2 p) {
	vec2 g = fract(p / 64.0) - 0.5;
	vec2 id = floor(p / 64.0);
	float h = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5);
	float l = h > 0.5 ? abs(g.x + (h - 0.75)) : abs(g.x - g.y);
	return smoothstep(0.035, 0.015, l) * step(0.35, h);
}
float stars(vec2 p, float t) {
	vec2 id = floor(p / 38.0);
	vec2 g = fract(p / 38.0) - 0.5;
	float h = fract(sin(dot(id, vec2(41.3, 289.1))) * 9431.7);
	g += (vec2(h, fract(h * 17.0)) - 0.5) * 0.5;
	float s = 0.10 + 0.14 * h;
	float d = pow(abs(g.x), 0.6) + pow(abs(g.y), 0.6);
	return smoothstep(s * 3.2, s * 2.6, d) * step(0.35, h) * (0.55 + 0.45 * sin(t * 2.0 + h * 40.0));
}
float brocade(vec2 p) {
	vec2 q = p / 58.0;
	q.x += floor(q.y) * 0.5;
	vec2 g = fract(q) - 0.5;
	float a = atan(g.y, g.x);
	float r = length(g);
	return smoothstep(0.03, 0.01, abs(r - 0.24 - 0.08 * cos(a * 6.0))) + smoothstep(0.09, 0.07, r);
}
void fragment() {
	vec4 c = texture(TEXTURE, UV);
	vec3 m = texture(dye_mask, UV).rgb;
	vec2 p = UV * 1024.0;
	float redness = clamp((c.r - max(c.g, c.b)) * 1.6, 0.0, 1.0);
	float is_red = step(c.g * 2.0, c.r) * step(c.b * 1.8, c.r) * step(0.22, c.r);
	vec3 target = mix(accent, streak, step(0.45, m.r));
	float hl = clamp((min(c.g, c.b) - 0.07) * 1.4, 0.0, 1.0);
	vec3 painted = mix(target * (0.35 + 0.72 * c.r), vec3(1.0), hl * 0.8);
	// The face and the eyes keep their own reds.
	float face = step(430.0, p.x) * step(p.x, 640.0) * step(285.0, p.y) * step(p.y, 505.0);
	face = max(face, step(396.0, p.x) * step(p.x, 662.0) * step(290.0, p.y) * step(p.y, 400.0) * (1.0 - step(0.45, m.r)));
	vec3 col = mix(c.rgb, painted, is_red * (1.0 - face) * smoothstep(0.0, 0.25, redness));
	// Ink: hair picks up a deep tint.
	float ink = 1.0 - smoothstep(0.05, 0.16, max(c.r, max(c.g, c.b)));
	col += ink_tint * (ink * 0.55 + (1.0 - smoothstep(0.1, 0.3, c.r)) * step(p.y, 470.0) * 0.8) * (1.0 - face);
	// Cloth.
	float cl = smoothstep(0.35, 0.65, m.g) * (1.0 - is_red);
	float inner = 1.0 - smoothstep(0.0, 3.0, abs(p.x - 527.0) - mix(74.0, 176.0, clamp((p.y - 520.0) / 500.0, 0.0, 1.0)));
	cl *= 1.0 - inner * layered;
	vec3 cloth = mix(cloth_a, cloth_b, smoothstep(560.0, 1010.0, p.y + (p.x - 512.0) * 0.18));
	float pt = 0.0;
	if (pattern == 1) pt = seigaiha(p) * smoothstep(650.0, 860.0, p.y);
	else if (pattern == 2) pt = circuit(p) * (0.55 + 0.45 * sin(TIME * 2.2 - p.y * 0.012));
	else if (pattern == 3) pt = stars(p, TIME);
	else if (pattern == 4) pt = brocade(p) * 0.85;
	else if (pattern == 5) pt = step(0.55, fract(sin(floor(p.x / 7.0) * 91.7) * 437.5)) * step(900.0, p.y);
	cloth = mix(cloth, motif, clamp(pt, 0.0, 1.0));
	cloth += shine * 0.35 * smoothstep(0.92, 1.0, sin((p.x + p.y * 0.6) * 0.008 - TIME * 0.9));
	col = mix(col, cloth, cl);
	if (scan >= 0.0 && p.x > 398.0 && p.x < 652.0 && p.y > 772.0 && p.y < 905.0) {
		float sy = mix(772.0, 905.0, scan);
		col += vec3(1.0, 0.12, 0.08) * exp(-abs(p.y - sy) * 0.22) * 1.4;
	}
	COLOR = vec4(col, c.a) * tint;
}
