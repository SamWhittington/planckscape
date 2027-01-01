/* The half-plane of the vacua, as a disc or upright: tiles of enamel between walls of gold. */
#include "../../gpu/lens.glsl"
#include "../../look/bench.glsl"
#include "./kernel.ts"

uniform vec4 map;     /* the point in the middle, and how the picture is turned (cosine, sine) */
uniform float disc;   /* radius of the disc in the picture, or 0: then the half-plane stands upright, */
uniform float ground; /* with its edge so far below the middle */
uniform vec3 first;   /* the numbers at the cusps 0, 1 and infinity */
uniform float alone;  /* logarithm of the index of the black hole alone */
uniform bool even;    /* whether Q.P is even: then pairs count negative */
uniform bool pairs;   /* whether pairs count at all */
uniform mat3 here;    /* the three walls round the tile in which the visitor stands */
out vec4 colour;

const float WIRE = 0.017;   /* half the thickness of a wall, as a length in the plane */
const float RING = 0.05;    /* from one engraved ring to the next, */
const float WAVES = 6.0;    /* and the waves of a ring between two walls */

/* Blue for a positive index, garnet for a negative one, and darker the larger it is. */
vec3 enamel(float ln, float sign_) {
  float t = log(max(ln / alone, 1.0)) / 3.2;
  vec3 a = vec3(.010, .040, .165), b = vec3(.006, .070, .140), c = vec3(.006, .058, .058), d = vec3(.009, .018, .028);
  if (sign_ < 0.0) { a = vec3(.135, .008, .020); b = vec3(.125, .007, .020); c = vec3(.060, .006, .030); d = vec3(.020, .007, .020); }
  return t < 0.18 ? mix(a, b, t / 0.18) : t < 0.5 ? mix(b, c, (t - 0.18) / 0.32) : mix(c, d, min(1.0, (t - 0.5) / 0.5));
}

vec3 ring(float v, vec2 out_) { return polished(vec3(out_ * v, sqrt(max(0.0, 1.0 - v * v))), GOLD); }

vec2 product(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }

void main() {
  vec2 p = place(), t, back = vec2(1, 0); /* what turns a direction in the plane into one in the picture */
  float fine; /* the size of a pixel, as a length in the plane */
  vec3 night = vec3(.0085, .011, .019) * (1.0 + 1.6 * exp(-1.2 * dot(p, p)));
  if (disc > 0.0) {
    vec2 w = p / disc;
    float r = length(w), rim = (r - 1.013) / 0.013;
    if (r >= 1.0) {
      float edge = clamp((1.0 - abs(rim)) * 0.013 * disc / lens.z + 0.5, 0.0, 1.0);
      float shade = 1.0 - 0.6 * exp(-14.0 * max(0.0, length(w - vec2(.012, -.018)) - 1.022));
      colour = vec4(mix(night * shade, ring(clamp(rim, -.98, .98), w / r), edge), 1);
      return;
    }
    w = vec2(map.z * w.x - map.w * w.y, map.w * w.x + map.z * w.y);
    w = vec2(w.y, -w.x);
    float far = dot(vec2(1.0 - w.x, w.y), vec2(1.0 - w.x, w.y));
    t = vec2(-2.0 * w.y, (1.0 - r) * (1.0 + r)) / far;
    fine = 2.0 * lens.z / (disc * (1.0 - r) * (1.0 + r));
    vec2 z = vec2(1.0 - w.x, -w.y);
    back = product(vec2(map.z, -map.w), product(z, z) / far);
  } else {
    float y = p.y + ground, rim = -y / 0.009 - 1.0;
    if (y <= 0.0) {
      float edge = clamp((1.0 - abs(rim)) * 0.009 / lens.z + 0.5, 0.0, 1.0);
      colour = vec4(mix(night, ring(clamp(rim, -.98, .98), vec2(0, -1)), edge), 1);
      return;
    }
    t = vec2(p.x, y) / ground;
    fine = lens.z / y;
  }
  t = vec2(map.x + map.y * t.x, map.y * t.y);

  Folded f = fold(t.x, t.y, first.x, first.y, first.z);
  vec4 value = pairs ? index(f.m2, alone, even) : vec4(alone, 1, 0, 0);
  vec3 base = enamel(value.x, value.y);

  /* Engraved in the metal below the glass: circles about the nearest cusp, turned into waves by the
     straight lines that run to it. */
  vec2 near = seen(f.m0, f.m1);
  float rise = exp(near.x), u = near.x / RING + 0.55 * cos(WAVES * 6.2831853 * near.y) / (1.0 + 0.25 * rise * rise);
  vec2 up = vec2(dFdx(u), dFdy(u));
  float steep = length(up) + 1e-9, slope = 0.42 * sin(6.2831853 * u) * smoothstep(0.42, 0.14, steep);
  /* Where a ring is no wider than a pixel it cannot be seen, and at the rim pixels lack a neighbour. */
  vec3 n = fine < 0.42 * RING ? normalize(vec3(up / steep * slope, 1)) : vec3(0, 0, 1);
  float metal = bench(vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0));
  vec3 c = base * (0.45 + 1.5 * metal);

  vec3 stands = vec3(dot(t, t), t.x, 1) * here;
  if (min(stands.x, min(stands.y, stands.z)) > 0.0) c *= 1.45;

  /* The glass: it climbs a little up the walls, and mirrors the window. */
  vec3 s = walls(f.m0, f.m1);
  float d = asinh(max(0.0, min(s.x, min(s.y, s.z))));
  vec2 off = product(back, away(f.m0, f.m1, f.m3));
  float climb = exp(-max(0.0, d - WIRE) / 0.035);
  c *= 1.0 - 0.5 * climb;
  vec3 g = normalize(vec3(off * 0.5 * climb + p * 0.22, 1));
  c += 0.05 * bench(vec3(2.0 * g.z * g.xy, 2.0 * g.z * g.z - 1.0));

  float cover = clamp((min(d + 0.5 * fine, WIRE) - max(d - 0.5 * fine, -WIRE)) / fine, 0.0, 1.0);
  float v = min(d / WIRE, 0.97);
  c = mix(c, polished(vec3(off * v, sqrt(1.0 - v * v)), GOLD), cover);
  colour = vec4(c, 1);
}
