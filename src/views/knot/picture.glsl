#include "../../gpu/lens.glsl"
#include "./kernel.ts"
uniform float k, wide, tube, veil, straight;
uniform vec4 at, right, up, ahead; /* the eye: a place, and three directions there */

/* What a film of soap, so many nanometres thick, reflects of red, green and blue at an angle with this
   cosine: all of the light that comes back from its two faces in step, none where they cancel. */
vec3 film(float c, float nm) {
  vec3 s = sin(6.2832 * 1.33 * nm * sqrt(1.0 - (1.0 - c * c) / 1.7689) / vec3(612.0, 549.0, 465.0));
  return s * s;
}
out vec4 colour;
const vec3 GOLD = vec3(1.0, .71, .29);
/* Light comes from the particle alone, and from a faint warmth that fills space. */
struct Met { bool particle; vec4 p, d, n; float far; };

vec3 walk(vec4 p, vec4 d, float most, inout float through, out Met met) {
  vec3 light = vec3(0);
  float r = sine(k, tube), far = 0.0, wound = 0.0;
  met.particle = false;
  for (int i = 0; i < 72; i++) {
    Reach wall = leaves(p, d), thing = strikes(k, p, d, r);
    bool hit = thing.m0 < wall.m0;
    float s = reach(k, hit ? thing.m0 : wall.m0);
    /* The glow round the particle, where the ray comes nearest to it. */
    for (int m = 0; m < 2; m++) {
      vec2 u = vec2(along(lines[2 * m], p), along(lines[2 * m + 1], p)), v = vec2(along(lines[2 * m], d), along(lines[2 * m + 1], d));
      float T = clamp(-dot(u, v) / max(dot(v, v), 1e-9), 0.0, hit ? thing.m0 : wall.m0);
      vec2 g = u + T * v;
      float near = dot(g, g) / (1.0 + k * T * T);
      light += through * GOLD * .0028 * exp(-far / 1.3) * r / sqrt(near + r * r) * exp(-near / (30.0 * r * r));
    }
    far += s;
    Ray q = onwards(k, p, d, s);
    if (hit) {
      vec2 u = vec2(along(lines[2 * thing.m1], q.m0), along(lines[2 * thing.m1 + 1], q.m0));
      vec4 n = u.x * lines[2 * thing.m1] + u.y * lines[2 * thing.m1 + 1];
      met = Met(true, q.m0, q.m1, n / sqrt(dot(n.xyz, n.xyz) + k * n.w * n.w), far);
      return light;
    }
    if (wall.m1 < 4 && veil > 0.0) {
      /* The film that the particle spans: each passage winds once round it. */
      wound += wall.m1 == 0 || wall.m1 == 3 ? 1.0 : -1.0;
      float c = min(1.0, abs(along(walls[wall.m1], q.m1))), a = .025 + .6 * pow(1.0 - c, 3.0);
      /* Thicker away from the particle, and each time that it has been gone round. */
      int m = wall.m1 / 2;
      vec2 u = vec2(along(lines[2 * m], q.m0), along(lines[2 * m + 1], q.m0));
      vec3 back = film(c, 235.0 + 210.0 * min(length(u), .8) + 14.0 * mod(wound + 42.0, 6.0));
      light += through * veil * a * exp(-far / 1.5) * back * vec3(.85, .66, 1.05);
      through *= 1.0 - .8 * veil * a;
    }
    q = enters(k, q.m0, q.m1, wall.m1);
    p = q.m0; d = q.m1;
    if (far > most) break;
  }
  return light + through * vec3(.0012, .002, .0055);
}
vec3 metal(float c, float h) { return GOLD * (.012 + .16 * c * c + 2.6 * pow(max(h, 0.0), 14.0)); }

void main() {
  vec2 at2 = place() * wide;
  vec4 d = normalize(vec3(at2, 1.0)).x * right + normalize(vec3(at2, 1.0)).y * up + normalize(vec3(at2, 1.0)).z * ahead;
  Ray eye = tidy(k, at, d);
  float through = 1.0;
  Met met;
  vec3 light = walk(eye.m0, eye.m1, 7.0, through, met);
  if (met.particle) {
    float haze = exp(-met.far / 1.6);
    float c = clamp(-along(met.n, met.d), 0.0, 1.0);
    /* The normal as a direction. */
    vec4 n = tidy(k, met.p, vec4(met.n.xyz, k * met.n.w)).m1;
    vec4 r = met.d + 2.0 * c * n;
    Ray out_ = tidy(k, met.p + .03 * tube * n, r);
    float left = 1.0;
    Met again;
    vec3 seen = walk(out_.m0, out_.m1, 3.0, left, again);
    if (again.particle) seen += left * exp(-again.far / 2.0) * metal(clamp(-along(again.n, again.d), 0.0, 1.0), 0.0);
    vec3 f = mix(GOLD, vec3(1), pow(1.0 - c, 5.0));
    light += through * haze * (metal(c, dot(r.xyz, vec3(.35, .3, .88))) + f * seen * 1.4);
  }
  colour = vec4(light, 1);
}
