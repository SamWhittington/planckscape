/* The table on which the quantum system lives: black glass, with the regions in gold. */
#include "../../gpu/eye.glsl"
#include "../../look/studio.glsl"
#include "./kernel.ts"
uniform vec4 middles;      /* of both regions */
uniform vec4 knots[20];    /* radius, second derivative, and the same of the second region: spoke by spoke */
uniform int regions;
const int COUNT = 10;
const float STEP = .6283185307;
out vec4 colour;
/* How far a place lies outside a region, along the line from its middle, and its radius there. */
vec2 beyond(vec2 p, int which) {
  float x = mod(atan(p.y, p.x) / STEP, float(COUNT)), r = length(p);
  int i = min(int(x), COUNT - 1);
  vec4 a = knots[i + which * COUNT], b = knots[(i + 1) % COUNT + which * COUNT];
  float radius = spoke(a.x, b.x, a.y, b.y, x - float(i), STEP);
  return vec2(r - radius, radius);
}
void main() {
  vec3 d = eyeRay();
  vec3 light = .6 * backdrop(place());
  if (d.z < 0.) {
    float t = -eyePlace.z / d.z;
    vec2 p = eyePlace.xy + t * d.xy;
    float pixel = t * eyePixel() / max(.2, -d.z), far = exp(-.12 * dot(p, p));
    light *= .5 + .5 * far;
    /* Lines, a half apart: here lengths are those of the quantum system. */
    vec2 g = abs(fract(2. * p + .5) - .5) / 2.;
    light += vec3(.03, .06, .13) * far * smoothstep(.003 + pixel, .003, min(g.x, g.y)) * min(1., .012 / pixel);
    float inside = 0., rim = 0.;
    for (int i = 0; i < regions; i++) {
      vec2 e = beyond(p - (i == 0 ? middles.xy : middles.zw), i);
      float in_ = smoothstep(.5 * pixel, -.5 * pixel, e.x);
      /* A ring if the second lies within the first. */
      inside = inside + in_ - 2. * inside * in_;
      rim = max(rim, smoothstep(.009 + pixel, .009, abs(e.x)));
    }
    light = mix(light, light + vec3(.11, .062, .018), inside);
    light += rim * vec3(1.5, .95, .38);
  }
  colour = vec4(light, 1);
}
