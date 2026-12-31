/* A horizon in many dimensions: the surface z^2 = n + 2 ln m over the plane, above a dark mirror. */
#include "../../gpu/eye.glsl"
#include "../../look/surface.glsl"
#include "./kernel.ts"
uniform highp sampler2D fluid;
uniform float wide_, n, shown;  /* half the width of the square; the dimension drawn; are the throws shown? */
uniform vec4 throws[4];         /* where each hole starts and where its throw points, in the picture */
uniform int holes;
out vec4 colour;

vec3 linear(vec2 x) {
  float N = float(textureSize(fluid, 0).x);
  vec2 q = clamp((x / wide_ * .5 + .5) * N - .5, vec2(0), vec2(N - 1.001)), f = fract(q);
  ivec2 i = ivec2(q);
  return mix(mix(texelFetch(fluid, i, 0).xyz, texelFetch(fluid, i + ivec2(1, 0), 0).xyz, f.x),
             mix(texelFetch(fluid, i + ivec2(0, 1), 0).xyz, texelFetch(fluid, i + ivec2(1, 1), 0).xyz, f.x), f.y);
}
/* ln m with its slopes, by Catmull and Rom's cubics: smooth enough for reflections. */
vec4 cubic(float f) { return vec4(f * (-.5 + f * (1. - .5 * f)), 1. + f * f * (-2.5 + 1.5 * f), f * (.5 + f * (2. - 1.5 * f)), f * f * (-.5 + .5 * f)); }
vec4 rise(float f) { return vec4(-.5 + f * (2. - 1.5 * f), f * (-5. + 4.5 * f), .5 + f * (4. - 4.5 * f), f * (-1. + 1.5 * f)); }
vec3 smoothed(vec2 x) {
  int N = textureSize(fluid, 0).x;
  vec2 q = (x / wide_ * .5 + .5) * float(N) - .5, f = fract(q);
  ivec2 i = ivec2(floor(q));
  vec4 a = cubic(f.x), b = cubic(f.y), da = rise(f.x), db = rise(f.y);
  vec3 sum = vec3(0);
  for (int y = 0; y < 4; y++) {
    vec4 row;
    for (int z = 0; z < 4; z++) row[z] = texelFetch(fluid, clamp(i + ivec2(z - 1, y - 1), ivec2(0), ivec2(N - 1)), 0).x;
    sum += vec3(dot(row, a) * b[y], dot(row, da) * b[y], dot(row, a) * db[y]);
  }
  return vec3(sum.x, sum.yz * float(N) / (2. * wide_));
}
float inside(vec3 p) { return p.z * p.z - n - 2. * linear(p.xy).x; }

/* Where a ray first enters the horizon, or -1. */
float strike(vec3 p, vec3 v, float most) {
  /* Only in this box is there anything. */
  vec3 box = vec3(wide_, wide_, sqrt(n + 7.)), a = (-box - p) / v, b = (box - p) / v;
  vec3 near = min(a, b), far = max(a, b);
  float t = max(max(near.x, near.y), max(near.z, 0.)), end = min(min(far.x, far.y), min(far.z, most)), h = 0.;
  for (int i = 0; i < 170 && t < end; i++) {
    vec3 x = p + t * v;
    float g = inside(x);
    if (g < 0.) {
      float a = t - h, b = t;
      for (int k = 0; k < 12; k++) { float m = .5 * (a + b); if (inside(p + m * v) < 0.) b = m; else a = m; }
      return b;
    }
    h = clamp(g * .055, .03, .6);
    t += h;
  }
  return -1.;
}
/* Black glass, with a line wherever m has fallen by another factor e: blue at rest, gold in a hurry. */
vec3 glass(vec3 p, vec3 v) {
  vec3 s = smoothed(p.xy);
  vec3 normal = normalize(vec3(-s.yz, p.z));
  float near = fwidth(s.x);
  float line = smoothstep(1.4 * near, .4 * near, abs(fract(s.x + .5) - .5)) * smoothstep(.5, .1, near);
  float speed = length(linear(p.xy).yz - s.yz);
  Surface glassy = Surface(vec3(.004, .005, .009), 0., .1, 0., line * mix(vec3(.05, .16, .42), vec3(1., .5, .12), smoothstep(.15, 1.3, speed)) * (.35 + .5 * min(speed, 1.5)));
  return shade(glassy, normal, -v, vec3(.4), 1.);
}
void main() {
  vec3 v = eyeRay();
  float far = strike(eyePlace, v, 80.);
  vec3 light;
  if (far > 0.) light = glass(eyePlace + far * v, v);
  else {
    light = backdrop(place());
    float ground = -sqrt(n) - 1.6, t = (ground - eyePlace.z) / v.z;
    vec3 p = eyePlace + t * v;
    if (t > 0. && v.z < 0.) {
      vec3 r = vec3(v.xy, -v.z);
      float back = strike(p + .01 * r, r, 30.);
      float fade = exp(-.012 * dot(p.xy, p.xy)) * smoothstep(0., .25, -v.z);
      if (back > 0.) light += fade * .22 * glass(p + (back + .01) * r, r);
    }
  }
  if (shown > 0.) {
    vec2 q = place();
    float w = lens.z;
    for (int i = 0; i < holes; i++) {
      vec2 a = throws[i].xy, b = throws[i].zw, d = b - a;
      float along = clamp(dot(q - a, d) / max(dot(d, d), 1e-6), 0., 1.);
      float line = smoothstep(2.6 * w, 1.2 * w, length(q - a - along * d));
      float ring = smoothstep(2.4 * w, 1. * w, abs(length(q - b) - .018));
      light = mix(light, vec3(1., .72, .3) * 1.4, shown * max(line * .85, ring));
    }
  }
  colour = vec4(light, 1);
}
