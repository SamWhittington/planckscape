/* Enamel between golden wires. Each pixel finds its place in the square, exactly. */
#include "./light.glsl"
#include "./kernel.ts"
uniform vec3 low, high;
uniform float sewn;
uniform bool far; /* colours tell the distance, not the time */
flat in vec4 corner_, paint_;
flat in float tall_;
out vec4 colour;

/* Enamels in the order of the curve, which closes. */
const vec3 GLAZE[7] = vec3[7](vec3(.006, .022, .16), vec3(.0, .10, .30), vec3(.015, .33, .36), vec3(.66, .58, .42), vec3(.80, .26, .07), vec3(.34, .018, .028), vec3(.075, .008, .10));
vec3 glaze(float t) {
  float x = fract(t) * 7.0;
  int i = int(x);
  return mix(GLAZE[i], GLAZE[(i + 1) % 7], smoothstep(0.0, 1.0, x - float(i)));
}

void main() {
  vec3 d = eyeRay(), p = onBall(d);
  vec4 u = spinor(p), a = spinor(low), b = spinor(high);
  float size = paint_.x;
  vec2 sides = size * vec2(tall_, 1);
  vec2 way = within(u, corner_, a, b);
  if (way.y < .5 * size - 3.14159265) way.y += 6.28318531;
  if (min(way.x, way.y) < 0.0 || any(greaterThanEqual(way, sides))) discard;
  float scale = 2.0 * length(bracket(a, u)) * length(bracket(b, u)) / length(bracket(a, b));
  float side = min(sides.x, sides.y) * scale, px = pixelAt(p, d);
  vec2 q = way / sides, m = min(way, sides - way) * scale;
  float edge = min(m.x, m.y);
  bool there = paint_.y <= sewn;

  /* A wire half as wide as this on each side of the border, and no wider than the square allows. */
  float wide = min(.0024, .09 * side);
  float wire = smoothstep(wide + .5 * px, wide - .5 * px, edge) * min(1.0, 2.0 * side / px + .3);
  /* Up the voltage and along the current, on the sphere: the edges of the square. */
  vec3 up = tangent(p, low, high), along = cross(up, p);
  /* Each piece lies a little askew, and is filled up to its wires. */
  float show = smoothstep(2.0 * px, 12.0 * px, side);
  vec2 lean = (fract(paint_.w * vec2(1.0, 57.31)) - .5) * .11 + (q - .5) * .10;
  vec3 n = normalize(p + show * (lean.x * up + lean.y * along));

  vec3 tint = far ? glaze(.0 + .78 * paint_.z) : glaze(paint_.y + .06);
  tint *= .78 + .44 * fract(paint_.w * 7.77);
  Surface s = Surface(tint, 0.0, .45, 1.0, vec3(0));
  if (!there) s = Surface(vec3(.004, .005, .008), 0.0, .3, .8, vec3(0));
  Surface g = Surface(GOLD * (there ? 1.0 : .16), 1.0, .3, 0.0, (there ? .07 : .01) * GOLD * falls(p));
  vec3 v = -d;
  vec3 light = shade(s, n, v, falls(n), 1.0);
  if (wire > 0.0) {
    vec2 out_ = m.x < m.y ? vec2(sign(q.x - .5), 0) : vec2(0, sign(q.y - .5));
    float t = clamp(1.0 - edge / max(wide, 1e-6), 0.0, 1.0);
    vec3 round_ = normalize(p - show * .8 * (1.0 - t) * (out_.x * up + out_.y * along));
    light = mix(light, shade(g, round_, v, falls(round_), 1.0), wire);
  }
  colour = vec4(light, 1);
}
