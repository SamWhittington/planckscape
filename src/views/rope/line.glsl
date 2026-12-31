/* The rope: gold with a bright bead for each turn of the integrand's phase. Or a river: a plain colour. */
#include "../../look/surface.glsl"
#include "./kernel.ts"
uniform float q, h;
uniform vec2 size;
uniform vec4 plain; /* a colour, and 1 for a river */
in vec2 at;
in vec3 side_, eye_;
in float across;
out vec4 colour;
void main() {
  if (abs(at.x) > size.x || abs(at.y) > size.y) discard;
  float rim = smoothstep(1., .85, abs(at.x) / size.x) * smoothstep(1., .85, abs(at.y) / size.y);
  if (plain.a > 0.) { colour = vec4(plain.rgb * rim * sqrt(max(0., 1. - across * across)), 1); return; }
  vec3 n = normalize(side_) * across + normalize(eye_) * sqrt(max(0., 1. - across * across));
  float turns = exponent(at.x, at.y, q, h).y / 6.2831853, w = fwidth(turns);
  float bead = mix(.5 + .5 * cos(6.2831853 * turns), .5, smoothstep(.15, .5, w));
  Surface gold = Surface(vec3(1, .71, .29) * (.12 + .88 * bead), 1., .24, 0., vec3(1, .6, .2) * .06 * bead);
  colour = vec4(shade(gold, n, normalize(eye_), vec3(.5), 1.) * rim, 1);
}
