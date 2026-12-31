/* Numerals in leaf gold, from the atlas of letters.ts. */
uniform sampler2D glyphs;
in vec2 at_;
in float light_;
out vec4 colour;
void main() {
  float ink = texture(glyphs, at_).r;
  /* Light falls from above on leaf gold that is laid a little proud of the glass; around it, shade. */
  float soft = texture(glyphs, at_, 2.0).r;
  vec2 rise = vec2(dFdx(soft), dFdy(soft));
  float lit = clamp(1.0 + 1.6 * dot(rise, vec2(0.5, -0.85)), 0.55, 1.5);
  float shade = 0.75 * smoothstep(0.0, 0.75, texture(glyphs, at_, 4.2).r);
  vec3 leaf = vec3(1.0, 0.86, 0.6) * 0.95 * lit;
  float a = ink * min(1.0, light_), b = shade * (1.0 - ink) * min(1.0, light_);
  colour = vec4(leaf * max(1.0, light_) * a, a + b);
}
