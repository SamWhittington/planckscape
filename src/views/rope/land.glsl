/* Dark stone, with a line for each factor e in the size of the integrand. */
#include "../../look/surface.glsl"
#include "./kernel.ts"
uniform vec3 cameraPosition;
uniform float q, h;
uniform vec2 size;
uniform vec4 passes; /* two of the four: the others are their mirror images */
in vec2 at;
out vec4 colour;
void main() {
  vec2 I = exponent(at.x, at.y, q, h), d = slope(at.x, at.y, q, h);
  /* The gradient of Re I is the complex conjugate of dI/dN. */
  float k = steep(I.x);
  vec3 n = normalize(vec3(-k * d.x, k * d.y, 1)), v = normalize(cameraPosition - vec3(at, height(I.x)));
  n = normalize(n + v * max(0., .02 - dot(n, v)));
  float w = fwidth(I.x), line = smoothstep(1.5 * w, .4 * w, abs(fract(I.x + .5) - .5)) * smoothstep(.6, .15, w);
  float veins = .5 + .5 * sin(3. * at.x + 2. * sin(2.3 * at.y + 1.7 * at.x));
  Surface stone = Surface(mix(vec3(.018, .021, .03), vec3(.032, .036, .046), veins), 0., .55, 0., line * vec3(.012, .03, .07));
  /* A hollow sees less of the room. */
  float open_ = clamp(.62 + .3 * height(I.x), .12, 1.);
  vec3 light = shade(stone, n, v, vec3(1.6) * open_, open_);
  float seen = 1e3;
  for (int i = 0; i < 4; i++) { vec2 p = i < 2 ? passes.xy : passes.zw; seen = min(seen, length(at - (i % 2 == 0 ? p : -p))); }
  light += vec3(.75, .8, .95) * smoothstep(.075, .045, seen);
  light *= smoothstep(1., .8, abs(at.x) / size.x) * smoothstep(1., .8, abs(at.y) / size.y);
  colour = vec4(light, 1);
}
