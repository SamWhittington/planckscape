/* A ball of radius 1 in the studio. */
#include "../../gpu/eye.glsl"
#include "../../look/surface.glsl"
const vec3 GOLD = vec3(1, .71, .29), SILVER = vec3(.86, .89, .93);

/* Where the ray meets the ball; rays that miss it end here. */
vec3 onBall(vec3 d) {
  float b = dot(eyePlace, d);
  vec3 near = eyePlace - b * d;
  float h = 1.0 - dot(near, near);
  if (h <= 0.0) discard;
  return normalize(near - sqrt(h) * d);
}
/* How wide a pixel is on the ball. */
float pixelAt(vec3 p, vec3 d) { return eyePixel() * distance(p, eyePlace) / sqrt(max(-dot(p, d), .04)); }

/* The light of the lamps on a plane that sees them all: each as if it were small. */
vec3 falls(vec3 n) {
  vec3 light = vec3(.05, .065, .1) * (1.0 + .6 * n.z);
  for (int i = 0; i < LAMPS; i++) {
    vec2 s = LAMP_SIZE[i];
    float solid = 4.0 * atan(s.x * s.y / sqrt(1.0 + s.x * s.x + s.y * s.y));
    float c = dot(n, LAMP_AT[i]);
    /* It sinks behind the edge little by little. */
    light += LAMP_LIGHT[i] * solid * (c > .25 ? c : c > -.25 ? (c + .25) * (c + .25) : 0.0);
  }
  return light;
}
/* The direction in which the voltage grows. */
vec3 tangent(vec3 p, vec3 low, vec3 high) {
  vec3 a = p - low, b = p - high;
  vec3 t = a / dot(a, a) - b / dot(b, b);
  return normalize(t - dot(t, p) * p);
}
