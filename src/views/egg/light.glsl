/* A room by night over a dark sea. The lamps stand still while the picture turns before them: x is to
   the right of the eye, y away from it, z upwards; the middle of the egg is their centre. */
uniform vec2 facing; /* the horizontal direction away from the eye */
uniform vec3 centre;

vec3 turned(vec3 v) { return vec3(v.x * facing.y - v.y * facing.x, dot(v.xy, facing), v.z); }

/* Where the ray (x, d) meets the pane that hangs at `at` and faces the middle: in half widths from its
   middle, or far away. */
vec2 pane(vec3 x, vec3 d, vec3 at, vec3 side, vec2 size) {
  vec3 n = normalize(at);
  float c = dot(d, n);
  if (c <= 1e-3) return vec2(1e3);
  vec3 p = x + d * dot(at - x, n) / c - at;
  return vec2(dot(p, side), dot(p, cross(n, side))) / size;
}
float inside(vec2 p, float soft) {
  vec2 q = smoothstep(1.0 + soft, 1.0 - soft, abs(p));
  return q.x * q.y;
}

const vec3 WARM = vec3(1.0, 0.90, 0.76), COOL = vec3(0.55, 0.80, 1.0);
const vec3 KEY = vec3(-2.6, -2.4, 2.5), RIM = vec3(3.4, 1.3, 0.9), HIGH = vec3(-0.3, 2.2, 3.6);

/* What comes from the direction d to the place x; `soft` blurs it, for metal that is not quite smooth. */
vec3 studio(vec3 x, vec3 d, float soft) {
  x = turned(x - centre);
  d = turned(d);
  vec3 c = mix(vec3(0.0035, 0.0065, 0.012), vec3(0.008, 0.017, 0.030), smoothstep(-0.2, 0.9, d.z));
  float back = smoothstep(-0.4, 1.0, d.y);
  c += back * vec3(0.030, 0.095, 0.130) * exp(-max(d.z, 0.0) * 4.0);
  c += back * vec3(0.10, 0.060, 0.035) * exp(-d.z * d.z * 260.0);
  /* A window with bars. */
  vec2 p = pane(x, d, KEY, vec3(0.678, -0.735, 0.0), vec2(0.95, 1.25));
  float blur = 0.03 + soft, bar = 0.028;
  vec2 q = vec2(abs(p.x), abs(abs(p.y) - 0.333));
  c += WARM * 8.0 * inside(p, blur) * smoothstep(bar - blur * 0.7, bar + blur * 0.7, q.x) * smoothstep(bar - blur * 0.7, bar + blur * 0.7, q.y);
  c += COOL * 5.0 * inside(pane(x, d, RIM, vec3(-0.357, 0.934, 0.0), vec2(0.28, 1.6)), 0.12 + soft);
  c += vec3(0.7, 0.9, 1.0) * 3.2 * inside(pane(x, d, HIGH, vec3(0.991, 0.135, 0.0), vec2(2.0, 0.8)), 0.75);
  return c;
}

/* The light that falls on a rough surface with the normal n: the same lamps, spread out. */
vec3 falls(vec3 v) {
  vec3 n = turned(v);
  return vec3(0.018, 0.034, 0.046) * (0.7 + 0.3 * n.z)
    + WARM * 1.25 * pow(max(0.0, 0.66 * dot(n, normalize(KEY)) + 0.34), 1.7)
    + COOL * 0.32 * pow(max(0.0, 0.8 * dot(n, normalize(RIM)) + 0.2), 1.5)
    + vec3(0.8, 0.93, 1.0) * 0.30 * max(0.0, 0.7 * dot(n, normalize(HIGH)) + 0.3);
}

float fresnel(float cosine, float least) { return least + (1.0 - least) * pow(1.0 - clamp(cosine, 0.0, 1.0), 5.0); }
const vec3 GOLD = vec3(1.0, 0.68, 0.27);
