/* Space at one moment of the falling dust: flat, with the star in its middle and the horizons round it. */
#include "../../gpu/eye.glsl"
#include "../../look/sky.glsl"
#include "./dust.glsl"
uniform float star;    /* its radius */
uniform vec2 shells;   /* the horizons, inner and outer, or 0 */
uniform float start;
out vec4 colour;

/* A shell of thin glass round the middle. */
vec3 glass(vec3 o, vec3 d, float r, vec3 tint) {
  float b = dot(o, d), h = r * r - dot(o, o) + b * b, wide = eyePixel() * length(o);
  float near = sqrt(max(0.0, dot(o, o) - b * b));
  float off = (near - r) / (1.1 * wide + 0.004 * r), line = exp(-off * off);
  vec3 light = tint * 0.55 * line;
  if (h <= 0.0) return light;
  float c = sqrt(h) / r;
  light += tint * (0.012 + 0.2 * pow(1.0 - c, 3.0));
  return light;
}

void main() {
  vec3 o = eyePlace, d = eyeRay();
  float b = dot(o, d), h = star * star - dot(o, o) + b * b;
  vec3 light = mix(vec3(0.0085, 0.0115, 0.0195), vec3(0.0015, 0.002, 0.004), smoothstep(0.1, 1.9, length(place())));
  if (h > 0.0) {
    float from = max(0.0, -b - sqrt(h)), to = -b + sqrt(h);
    vec4 s = through((o + from * d) / star, d, max(0.0, to - from) / star, flame(heat / star), start);
    light = light * s.a + 0.8 * s.rgb;
  }
  /* Its shine in what lies around, which is the picture's. */
  float past = sqrt(max(0.0, dot(o, o) - b * b)) / star;
  light += 0.05 * glow(heat / star) * exp(-3.5 * max(0.0, past - 1.0)) * (h > 0.0 ? 0.5 : 1.0);
  if (shells.y > star) light += glass(o, d, shells.y, vec3(0.3, 0.55, 1.0));
  if (shells.x > star) light += glass(o, d, shells.x, vec3(0.62, 0.36, 1.0));
  colour = vec4(light, 1);
}
