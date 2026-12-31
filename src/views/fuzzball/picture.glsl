/* The sky, seen through the spacetime of a string, or of the black hole with the same charges. */
#include "../../gpu/eye.glsl"
#include "../../light/bps.ts"
#include "../../look/sky.glsl"
#include "../../light/bps-string.ts"

uniform highp sampler3D in1, in2, in3; /* the field in a box round the curve, without its near part */
uniform highp sampler3D runs;          /* which parts of the curve are near */
uniform highp sampler3D out1, out2, out3; /* and in all the space outside, turned inside out */
uniform float ball;       /* half the side of the box, and where the outside begins */
uniform float size;       /* of the curve, from its middle */
uniform float reach;      /* within it of the curve, the near part is added */
uniform float charge, patience;
uniform bool hole;        /* the black hole instead */
uniform mat3 heaven;
uniform bool thread;      /* whether the string is seen, and stops light */
out vec4 colour;

const float EXPOSURE = 5.0; /* the eye has grown used to the dark */

Sums sums(vec3 x, bool drag) {
  float r2 = dot(x, x), r = sqrt(r2);
  if (hole) return Sums(6.283185307 / r2 * vec4(-2.0 * x / r2, 1), vec4(0, 0, 0, r), vec3(0));
  if (r > ball) {
    vec3 at = 0.5 + 0.5 * ball / r2 * x;
    vec4 b = texture(out2, at) / r2;
    return Sums(texture(out1, at) / r2, vec4(b.xyz, r - size), drag ? texture(out3, at).xyz / r2 : vec3(0));
  }
  vec3 at = 0.5 + 0.5 * x / ball;
  vec4 a = texture(in1, at), b = texture(in2, at);
  Sums s = Sums(vec4(a.xyz, a.w + 0.5 * dot(a.xyz, x)), b, drag ? texture(in3, at).xyz : vec3(0));
  if (b.w > 1.3 * reach) return s;
  s.m1.w = max(b.w, reach);
  vec4 list = texelFetch(runs, ivec3(at * float(textureSize(runs, 0).x) - 0.5), 0);
  for (int i = 0; i < 4 && list[i] >= 0.0; i++) {
    int run = int(list[i]);
    for (int k = run >> 8; k <= (run & 255); k++) s = both(s, part(x, k, reach));
  }
  return s;
}

void main() {
  vec3 look = eyeRay(), x = eyePlace, to = look;
  Sums s = sums(x, true);
  Field f = medium(s, charge);
  vec3 v = look * f.m0.w;
  float shift = sqrt(f.m0.w), late = -length(x), delay = 0.0;
  int end = -1;
  for (int i = 0; i < STEPS; i++) {
    float r = length(x), out_ = dot(x, v);
    if (r > OUT && out_ > 0.0) {
      to = onward(x, v, 0.0, charge);
      delay = late - dot(x, to) + charge / r;
      end = delay > patience ? 0 : 1;
      break;
    }
    /* Inside the ring on which light circles a hole, light that goes inwards never turns. */
    if (late - r > patience || (hole && r * r < charge && out_ < 0.0)) { end = 0; break; }
    if (thread && f.m1.w < THIN) { end = 2; delay = late - r; break; }
    float d = max(f.m1.w, FLOOR), h = PACE * d / f.m0.w;
    vec3 a = bend(v, f);
    vec3 b = bend(v + 0.5 * h * a, medium(sums(second(x, v, h, a), false), charge));
    vec3 c = bend(v + 0.5 * h * b, medium(sums(third(x, v, h, a, b), false), charge));
    vec3 y = last(x, v, h, a, b, c);
    Sums n = sums(y, true);
    Field g = medium(n, charge);
    vec3 u = speed(v, h, a, b, c, bend(v + h * c, g));
    late += 0.5 * h * (lapse(s, v, charge) + lapse(n, u, charge));
    x = y;
    s = n;
    f = g;
    v = u * g.m0.w / length(u); /* light keeps to its speed, whatever the textures round off */
  }
  vec3 light = vec3(0), dx = dFdx(to), dy = dFdy(to);
  if (end == 1) light = EXPOSURE * sky(heaven * to, heaven * dx, heaven * dy, shift);
  /* Light that runs along the string for longer than we follow it: the mean of all the sky. */
  else if (end < 0) light = vec3(0.03);
  else if (end == 2) {
    /* A golden thread, lit from above and from the eye; h grows towards its middle. What is seen later is fainter. */
    vec3 n = -normalize(s.m0.xyz), w = -normalize(v), up = normalize(vec3(0.3, -0.2, 1));
    float face = max(dot(n, w), 0.0), sheen = pow(max(dot(n, normalize(w + up)), 0.0), 40.0);
    vec3 body = vec3(1, .5, .11) * (0.08 + 0.5 * face * face + 0.4 * max(dot(n, up), 0.0)) + vec3(1, .85, .6) * sheen;
    light = body * exp(-0.045 * max(delay, 0.0));
  }
  colour = vec4(light, 1);
}
