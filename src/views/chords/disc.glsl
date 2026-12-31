/* The night, a disc of dark glass, its golden rim, and the two places on it. */
#include "../../gpu/lens.glsl"
#include "../../look/surface.glsl"
uniform float radius;
uniform vec2 marks;
out vec4 colour;
vec2 on(float t) { return radius * vec2(sin(6.283185307 * t), -cos(6.283185307 * t)); }
/* A ball or a ring seen from the front: h is how far across, from -1 to 1. */
vec3 gold(vec2 h, vec3 paint) {
  vec3 n = vec3(h, sqrt(max(0., 1. - dot(h, h))));
  vec3 up = vec3(n.x, -n.z, n.y);
  return shade(Surface(paint, 1., .22, 0., paint * .03), up, vec3(0, -1, 0), vec3(.5), 1.);
}
void main() {
  vec2 p = place();
  float r = length(p), w = lens.z;
  vec3 light = backdrop(p);
  light = mix(vec3(.002, .003, .007), light, smoothstep(radius - w, radius + w, r));
  float ring = (r - radius - .012) / .012;
  float inside = smoothstep(1. + w / .012, 1. - w / .012, abs(ring));
  if (inside > 0.) light = mix(light, gold(p / r * clamp(ring, -1., 1.), vec3(1, .71, .29)), inside);
  for (int i = 0; i < 2; i++) {
    vec2 d = (p - on(marks[i]) * (1. + .012 / radius)) / .034;
    float ball = smoothstep(1. + w / .034, 1. - w / .034, length(d));
    if (ball > 0.) light = mix(light, gold(d, vec3(.55, .75, 1)), ball);
  }
  colour = vec4(light, 1);
}
