/* A film of soap: only what it reflects, added to what is behind it. */
uniform vec3 cameraPosition;
uniform float strength, clock, side;
in vec3 at, n_;
out vec4 colour;
#include "../../look/soap.glsl"
void main() {
  vec3 d = normalize(at - cameraPosition), n = normalize(n_);
  if (dot(n, d) > 0.) n = -n;
  float cosine = max(-dot(n, d), 1e-3), z = abs(at.z);
  /* It drains: thin at the top. */
  vec4 v = textureLod(swirl, .13 * at + .05 * textureLod(swirl, .08 * at + vec3(.003, 0, -.002) * clock, 0.).xyz + vec3(0, .003, .002) * clock, 0.);
  float thick = (260. + 420. * exp(-1.3 * z)) * (1. + .55 * (v.w - .5));
  vec3 light = filmed(thick, cosine) * room(reflect(d, n));
  /* It stands upright on its rim; there it gives way to the gold. */
  light *= mix(.45, 1., smoothstep(0., .05, z));
  if (side < 0.) light *= .22 * exp(-1.2 * z);
  colour = vec4(light * strength, 1);
}
