/* The egg of all shapes, the sea of 6j symbols in its shadow, and the grain at one point of the egg. */
#include "../../gpu/eye.glsl"
#include "../../recoupling/shapes.ts"
#include "../../recoupling/likeness.ts"
#include "../../polytope/tetrahedron.glsl"
#include "light.glsl"

uniform vec4 squares;     /* the four areas as squared chords, their mean being 1 */
uniform vec4 areas;
uniform float bent;       /* the curvature, for shapes.ts */
uniform mat2 floorTo;     /* from the floor to (P, S) */
uniform vec2 middle;      /* (P, S) under the middle of the egg */
uniform vec3 egg;         /* height of its middle, q per unit of height, radius of a ball around it */
uniform float rings[32];  /* heights q with a volume that is allowed */
uniform int ringCount;
uniform float ringWide;
uniform sampler2D sea;    /* the table of 6j symbols, with waves between its places: height, slopes */
uniform vec4 seaAt;       /* the first k and l, and how many units the texture is wide and high */
uniform vec3 swell;       /* height of the waves per unit, units of |A| in the mean area, greatest entry */
uniform int parts;        /* of the quantum states that glow, or 0 */
uniform vec3 tints[2];    /* their colours, over their greatest likeness */
uniform float white;      /* how white the brightest part is */
uniform vec3 point;       /* where the grain is on the egg, in space */
uniform vec4 faces[4];
uniform vec3 grainAt;
uniform vec2 grainSize;   /* its scale, and k of grain.ts; no grain if the scale is 0 */
const float GRAIN = 0.62;  /* the radius of a ball around it */
out vec4 colour;

vec3 toShape(vec3 x) { return vec3(floorTo * x.xy + middle, (x.z - egg.x) * egg.y); }

/* Distance to the egg along the ray, or -1. */
float toEgg(vec3 o, vec3 d) {
  vec3 c = o - vec3(0, 0, egg.x);
  float b = -dot(c, d), h = egg.z * egg.z - dot(c, c) + b * b;
  if (h <= 0.0 || b + sqrt(h) <= 0.0) return -1.0;
  /* From the point nearest to its middle, so that 32 bits suffice. */
  vec3 x = toShape(o + b * d), w = vec3(floorTo * d.xy, d.z * egg.y);
  vec2 t = pierce(x, w, squares, bent, sqrt(h));
  return t.x > t.y || b + t.x < 1e-3 ? -1.0 : b + t.x;
}

/* The arc whose squared chord is X, and how fast it grows with X. */
vec2 unbent(float X) {
  if (bent == 0.0) { float a = sqrt(max(X, 1e-6)); return vec2(a, 0.5 / a); }
  float k = sqrt(bent), a = 2.0 * asin(min(1.0, 0.5 * sqrt(max(X, 1e-6)) * k));
  return vec2(a / k, 0.5 * k / sin(a));
}

/* The spins (k, l) that belong to a place of the floor, and how they change with it. */
vec2 spinsAt(vec2 f, out mat2 way) {
  vec2 X = max(floorTo * f + middle, vec2(1e-6)), p = unbent(X.x), s = unbent(X.y);
  way = mat2(p.y, 0, 0, s.y) * floorTo * swell.y;
  return vec2(p.x, s.x) * swell.y - 0.5;
}

/* The water at a place of the floor: its height and slopes. */
vec3 water(vec2 f) {
  vec2 X = floorTo * f + middle;
  if (min(X.x, X.y) <= 0.0) return vec3(0);
  mat2 way;
  vec2 uv = (spinsAt(f, way) - seaAt.xy) / seaAt.zw;
  if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return vec3(0);
  vec3 w = textureLod(sea, uv, 0.0).xyz;
  return vec3(w.x, w.yz * way) * swell.x;
}

float toSea(vec3 o, vec3 d) {
  if (d.z >= 0.0) return -1.0;
  float top = swell.x * swell.z * 1.02, t = max(0.0, (top - o.z) / d.z), end = (-top - o.z) / d.z;
  vec2 f = (o + t * d).xy;
  /* Outside the shadow the sea is flat. */
  float reach = 1.35 * egg.z;
  if (length(o.xy + d.xy * (-o.z / d.z)) > reach + top * length(d.xy) / -d.z) return -o.z / d.z;
  const int N = 40;
  float h = (end - t) / float(N), was = t, over = top;
  for (int i = 0; i < N; i++) {
    float now = t + h;
    vec3 x = o + now * d;
    float gap = x.z - water(x.xy).x;
    if (gap < 0.0) { t = mix(t, now, over / (over - gap)); break; }
    over = gap;
    t = now;
  }
  return t;
}

/* The grain: a block of clouded glass in a frame of gold, filled with the light of its point on the egg.
   It does not bend the ray, so that its shape stays plain. */
void grain(vec3 o, vec3 d, float end, inout vec3 light, inout vec3 through) {
  if (grainSize.x == 0.0) return;
  float size = grainSize.x, wire = 0.0115 / size;
  vec3 x = (o - grainAt) / size;
  float b = dot(x, d);
  if (dot(x, x) - b * b > GRAIN * GRAIN / (size * size)) return;
  bool within = false;
  /* A hyperbolic grain is hollow: the ray may enter it twice. */
  for (int i = 0; i < 4; i++) {
    Side s = meets(x, d, faces, grainSize.y, within);
    if (s.t * size > end || s.t > 1e8) return;
    if (within) {
      /* What the glass scatters on this way, and what it lets pass. */
      vec3 mid = x + 0.5 * s.t * d;
      float thick = s.t * size, core = 0.0;
      for (int k = 0; k < 6; k++) {
        vec3 y = x + s.t * (float(k) + 0.5) / 6.0 * d;
        core += exp(-dot(y, y) * size * size * 42.0) / 6.0;
      }
      light += through * thick * (vec3(0.004, 0.105, 0.120) * 2.2 + vec3(0.30, 1.9, 1.6) * core + vec3(3.4, 2.5, 1.5) * core * core * core);
      through *= exp(-thick * vec3(5.0, 2.0, 1.8));
    }
    x += s.t * d;
    end -= s.t * size;
    vec3 n = within ? -s.n : s.n, z = grainAt + size * x;
    float px = length(z - eyePlace) * eyePixel() / size, u = clamp(s.edge / wire, 0.0, 1.0);
    float gold = smoothstep(wire + px, wire - px, s.edge);
    vec3 round_ = normalize(n + s.lean * (within ? -1.3 : 1.3) * (1.0 - u));
    float F = fresnel(-dot(n, d), 0.06);
    light += through * gold * GOLD * (studio(z, reflect(d, round_), 0.12) + 0.4 * falls(round_));
    light += through * (1.0 - gold) * F * studio(z, reflect(d, n), 0.0) * (within ? 0.4 : 1.0);
    through *= (1.0 - gold) * (1.0 - F);
    within = !within;
  }
}

/* A thread of light from the point down to the sea. */
float thread(vec3 o, vec3 d, float end) {
  vec2 a = d.xy, b = o.xy - point.xy;
  float t = -dot(a, b) / max(dot(a, a), 1e-9);
  if (t < 0.0 || t > end) return 0.0;
  float z = o.z + t * d.z, r = length(b + t * a);
  if (z > point.z || z < -0.01) return 0.0;
  float w = 0.0016, px = t * eyePixel();
  return exp(-r * r / (w * w + px * px)) * w / sqrt(w * w + px * px);
}

/* What the enamel shows at x: its own colour, the gold inlaid in it, and the light of the quantum state. */
void body(vec3 x, inout vec3 n, vec3 d, out vec3 own, out vec3 mirrored, out float rough) {
  vec3 s = toShape(x);
  vec3 g = square(s.x, s.y, squares, bent);
  n = normalize(vec3(-(g.yz * floorTo), 2.0 * s.z * egg.y));
  float slope = sqrt(max(1.0 - n.z * n.z, 1e-6));
  /* The nearest ring, as a distance along the surface. */
  float least = 1e9, side = 0.0;
  for (int i = 0; i < ringCount; i++) {
    float a = (abs(s.z) - rings[i]) / egg.y;
    if (abs(a) < abs(least)) least = a;
  }
  least *= sign(s.z);
  float away = least / slope;
  float px = length(x - eyePlace) * eyePixel() / max(0.25, -dot(n, d));
  float gold = smoothstep(ringWide + 0.7 * px, ringWide - 0.7 * px, abs(away));
  vec3 up = normalize(vec3(0, 0, 1) - n.z * n);
  float u = clamp(away / ringWide, -1.0, 1.0);
  vec3 bead = normalize(n + up * u * 1.5);
  /* Under the enamel, metal is engraved where |A1 + A2| is whole: each belt between two lines holds one state. */
  float k = unbent(s.x).x * swell.y, kpx = fwidth(k), line = abs(fract(k) - 0.5);
  float cut = smoothstep(0.5 - 0.10 - kpx, 0.5 - 0.02, line) * smoothstep(0.9, 0.25, kpx);
  vec3 below = normalize(n + 0.35 * cut * normalize(cross(n, vec3(0.3, 0.2, 1.0))));
  vec3 enamel = vec3(0.004, 0.105, 0.135) * falls(n) * 0.75 + vec3(0.003, 0.055, 0.070) * studio(x, reflect(d, below), 0.6) * 0.55;
  enamel *= 1.0 - 0.35 * cut;
  own = mix(enamel, GOLD * falls(bead) * 0.22, gold);
  if (parts > 0) {
    vec2 h = likeness(ratio(s.x, s.y, s.z, areas), parts);
    vec3 shine = tints[0] * h.x + tints[1] * h.y;
    float most = max(shine.r, max(shine.g, shine.b));
    own += (1.0 - 0.6 * gold) * (shine * 0.62 + white * vec3(1.0, 0.76, 0.50) * most * most * most);
  }
  n = normalize(mix(n, bead, gold));
  float F = fresnel(-dot(n, d), 0.055);
  mirrored = mix(vec3(F), GOLD + (1.0 - GOLD) * F, gold);
  rough = mix(0.0, 0.10, gold);
}

void main() {
  vec3 o = eyePlace, d = eyeRay(), light = vec3(0), through = vec3(1);
  float rough = 0.0;
  for (int bounce = 0; bounce < 3; bounce++) {
    float e = toEgg(o, d), s = toSea(o, d);
    float end = e > 0.0 && (s < 0.0 || e < s) ? e : s > 0.0 ? s : 1e6;
    light += through * vec3(1.0, 0.95, 0.85) * 0.8 * thread(o, d, end);
    grain(o, d, end, light, through);
    if (end > 1e5) { light += through * studio(o, d, rough); break; }
    vec3 x = o + end * d, n, own, mirrored;
    if (end == e) body(x, n, d, own, mirrored, rough);
    else {
      vec3 w = water(x.xy);
      n = normalize(vec3(-w.yz, 1));
      float F = fresnel(-dot(n, d), 0.02), h = w.x / swell.x;
      h /= swell.z;
      /* Dark water, through whose crests the light from behind shines: the higher, the brighter. */
      float crest = max(h, 0.0), lit = clamp(0.55 + 0.9 * dot(n.xy, facing) * 2.0, 0.15, 1.6);
      own = vec3(0.0009, 0.0042, 0.0085) + crest * crest * vec3(0.010, 0.33, 0.33) * lit + pow(crest, 6.0) * vec3(0.10, 0.30, 0.26);
      own += h * h * step(h, 0.0) * vec3(0.002, 0.018, 0.085);
      /* Sparks where both spins are whole: only there is it a symbol, and the water between joins them smoothly. */
      mat2 way;
      vec2 kl = spinsAt(x.xy, way), to = inverse(way) * (kl - floor(kl + 0.5));
      float px = length(x - eyePlace) * eyePixel(), r = max(0.0021, 0.7 * px), dense = smoothstep(5.0, 11.0, 1.0 / (px * length(way[0])));
      own += dense * exp(-dot(to, to) / (r * r)) * (h > 0.0 ? vec3(0.60, 1.5, 1.4) : vec3(0.36, 0.80, 1.9)) * smoothstep(0.0, 0.5, abs(h));
      mirrored = vec3(F);
      rough = 0.22;
    }
    light += through * own;
    through *= mirrored;
    if (max(through.r, max(through.g, through.b)) < 0.004) break;
    o = x + n * 1e-3;
    d = reflect(d, n);
    if (end != e && d.z < 0.02) d = normalize(vec3(d.xy, 0.02));
    if (bounce == 2) light += through * studio(o, d, rough);
  }
  colour = vec4(light, 1);
}
