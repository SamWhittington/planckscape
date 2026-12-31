/* A chord of the circle as a fine line, whose width is given in units of the picture. */
in vec2 corner;
in vec4 ends;  /* the two places on the circle, how bright, and whether it is counted */
uniform vec3 lens;
uniform vec2 size;
uniform float radius, wide;
out float across, bright;
flat out float counted;
void main() {
  vec2 a = radius * vec2(sin(6.283185307 * ends.x), -cos(6.283185307 * ends.x)), b = radius * vec2(sin(6.283185307 * ends.y), -cos(6.283185307 * ends.y));
  vec2 d = b - a, t = d / max(length(d), 1e-6);
  float w = max(wide, 1.1 * lens.z);
  vec2 p = mix(a, b, .5 + .5 * corner.x) + corner.y * w * vec2(-t.y, t.x);
  across = corner.y;
  counted = ends.w;
  bright = ends.z * wide / w;
  gl_Position = vec4((p / lens.z + lens.xy) / size * 2. - 1., 0, 1);
}
