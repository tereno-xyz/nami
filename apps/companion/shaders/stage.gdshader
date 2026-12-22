shader_type canvas_item;
// The room behind NAMI: a low red sun, ink city, halftone. One draw call.
uniform sampler2D city : filter_linear_mipmap, repeat_disable;
uniform vec2 px = vec2(1600.0, 900.0);
uniform vec2 sun = vec2(0.26, 0.42);
uniform float sun_r = 0.40;
uniform vec3 hot = vec3(0.94, 0.157, 0.118);
uniform vec3 deep = vec3(0.21, 0.035, 0.03);
uniform float motion = 1.0;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
void fragment() {
	vec2 a = vec2(px.x / px.y, 1.0);
	vec2 p = UV * a;
	vec2 s = sun * a;
	float t = TIME * motion;
	vec3 ink = vec3(0.050, 0.038, 0.038);
	float d = distance(p, s);
	vec3 col = mix(deep, ink, smoothstep(0.1, 1.15, d));
	float cityv = dot(texture(city, vec2(UV.x + sin(t * 0.03) * 0.012, UV.y * 0.86 + 0.02)).rgb, vec3(0.33));
	col *= 0.55 + cityv * 0.95;
	// Slow slanted rays.
	float ang = atan(p.y - s.y, p.x - s.x);
	float ray = step(0.5, fract(ang * 14.0 / 6.28318 + t * 0.012));
	col += deep * ray * 0.55 * smoothstep(1.3, 0.3, d);
	// The sun, cut by bars near its base.
	float disc = 1.0 - smoothstep(sun_r - 0.002, sun_r + 0.002, d);
	float low = clamp((p.y - s.y) / sun_r, 0.0, 1.0);
	float bars = step(low * 0.62, fract((p.y - s.y) / sun_r * 6.0 - t * 0.07));
	col = mix(col, hot * (0.82 + 0.18 * (1.0 - low)), disc * mix(1.0, bars, step(0.12, low)));
	// Halftone, falling away from the sun.
	vec2 g = mat2(vec2(0.866, 0.5), vec2(-0.5, 0.866)) * UV * px / 11.0;
	float dotv = length(fract(g) - 0.5);
	float shade = smoothstep(sun_r * 0.8, sun_r * 1.9, d);
	col *= 1.0 - 0.42 * step(dotv, 0.34 * shade) * (1.0 - smoothstep(0.7, 1.5, d));
	// Embers.
	for (int i = 0; i < 3; i++) {
		float f = float(i);
		vec2 q = vec2(UV.x * a.x, UV.y + t * (0.025 + 0.012 * f)) * (7.0 + 3.0 * f);
		vec2 id = floor(q);
		vec2 o = vec2(hash(id + f), hash(id * 1.7 + f)) * 0.7 + 0.15;
		float e = 1.0 - smoothstep(0.015, 0.045, distance(fract(q), o));
		col += hot * e * step(0.72, hash(id + 9.0 * f)) * 0.75;
	}
	COLOR = vec4(col, 1.0);
}
