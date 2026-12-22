shader_type canvas_item;
uniform vec2 tilt = vec2(0.0);
uniform float owned = 0.0;
void fragment() {
	vec4 c = texture(TEXTURE, UV + tilt * 0.012 * (UV - 0.5));
	float g = dot(c.rgb, vec3(0.3, 0.59, 0.11));
	c.rgb = mix(mix(vec3(g) * vec3(0.62, 0.5, 0.48), c.rgb, 0.35), c.rgb, owned);
	float band = sin((UV.x * 1.3 + UV.y + tilt.x * 0.7 + tilt.y * 0.4 + TIME * 0.12 * owned) * 9.0);
	vec3 foil = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + UV.x + UV.y * 0.6 + tilt.x));
	c.rgb += foil * smoothstep(0.8, 1.0, band) * (0.10 + 0.24 * owned) * (0.35 + g);
	COLOR = c;
}
