/* What somebody sees who rides on the surface of the star: one ray for each pixel. */
#include "../../gpu/lens.glsl"
#include "../../look/sky.glsl"
#include "./dust.glsl"
#include "./kernel.ts"
uniform mat3 gaze;     /* ahead, right and up, each with z outwards */
uniform float wide;    /* tangent of half the field of view */
uniform float a, time, start;
uniform vec3 ends;
uniform bool holes;
uniform mat3 heavens[2]; /* from the axes of the star to those of the galaxy: here, and on the other side */
out vec4 colour;

void main() {
  vec3 d = normalize(gaze * vec3(1, place() * wide));
  float c = d.z, now = radius(time, a), then = time, turn = 0.0, shift = 1.0;
  vec3 light = vec3(0);
  float free = 1.0;
  /* Down there is the star. Light that comes through it left its other side when the star had another size. */
  if (c < 0.0) {
    vec4 s = through(vec3(0, 0, 1), d, -2.0 * c, flame(heat / now), start);
    light = s.rgb;
    free = s.a;
    then = earlier(time, -2.0 * c, a, 8);
    shift = radius(then, a) / now;
    turn = 2.0 * asin(min(1.0, -c));
  }
  vec4 from = source(max(abs(c), 1e-4), then, a, ends, holes, 260);
  float angle = turn + from.x, flat_ = length(d.xy);
  vec2 round_ = flat_ > 1e-6 ? d.xy / flat_ : vec2(1, 0);
  vec3 dir = vec3(sin(angle) * round_, cos(angle));
  int kind = int(from.w + 0.5);
  mat3 to = heavens[kind == 2 ? 1 : 0];
  vec3 v = to * dir, dx = dFdx(v), dy = dFdy(v);
  if (free > 0.004) {
    /* Its own light, seen again: it left when the star had the radius from.z. */
    if (kind == 3) {
      /* As bright as the star below, times this; next to the black disc it is not sure how blue it is. */
      float bright = min(3.0, now / from.z * shift / max(from.y, 1e-3));
      float T = bright * heat / now;
      light += free * burning(flame(T), clouds(0.94 * dir, true)) * min(pow(bright, 3.55), 1.5 * bright);
    }
    else if (kind > 0) {
      /* Light that has lost energy is dimmer than it is drawn, and light that has gained it brighter: the
         eye adapts. Its colour is right. */
      float seen = min(12.0, shift / from.y);
      light += free * 2.2 * pow(max(seen, 0.05), seen < 1.0 ? -2.6 : -1.7) * sky(v, dx, dy, seen);
    }
  }
  colour = vec4(light, 1);
}
