#include "../../look/surface.glsl"
uniform vec3 cameraPosition;
uniform float below;
uniform vec3 paints[6];
in vec3 at, middle;
flat in float kind, radius;
out vec4 colour;
void main() {
  vec3 d = normalize(at - cameraPosition), o = cameraPosition - middle;
  float b = dot(o, d), c = dot(o, o) - radius * radius, s = b * b - c;
  if (s < 0.) discard;
  vec3 n = (o + (-b - sqrt(s)) * d) / radius;
  n.z *= below;
  vec3 v = vec3(-d.xy, -below * d.z), p = paints[int(kind)];
  Surface bead = Surface(p, 0., .3, 1., p * .1);
  /* The glass on which it stands takes light from below. */
  float open_ = clamp(.62 + .38 * n.z, 0., 1.);
  vec3 light = shade(bead, n, v, (vec3(.5, .55, .7) + vec3(1.9, 1.75, 1.5) * max(0., dot(n, normalize(vec3(.4, -.5, .75))))) * open_, open_);
  colour = vec4(below < 0. ? light * .13 * smoothstep(2.2, 0., 1. + n.z) : light, 1);
}
