#include "light.glsl"
uniform vec4 bead;
uniform int own;
uniform float wire, fade;
in vec3 up;
in float curved;
flat in vec3 sideA, sideB, sideC;
flat in float narrow;
out vec4 colour;
void main() {
  vec3 p = normalize(up), n = p;
  float gold = 0.0, pixel = .5 * max(length(dFdx(p)), length(dFdy(p)));
  vec3 d = asin(clamp(vec3(dot(p, sideA), dot(p, sideB), dot(p, sideC)), 0.0, 1.0));
  float w = min(wire / bead.w, .22 * narrow);
  mat3 sides = mat3(sideA, sideB, sideC);
  vec3 bent = vec3(0);
  for (int i = 0; i < 3; i++) {
    /* A round wire, and enamel that climbs a little towards it. */
    float x = d[i] / w, cover = clamp((min(d[i] + pixel, w) - max(d[i] - pixel, -w)) / (2.0 * pixel), 0.0, 1.0);
    n = mix(n, normalize(p * sqrt(max(.05, 1.0 - x * x)) + sides[i] * min(x, 1.0) * .8), cover * step(gold, cover));
    gold = max(gold, cover);
    bent -= sides[i] * .35 * exp(-max(0.0, x - 1.0) * .7);
  }
  if (gold < 1.0) n = normalize(mix(normalize(p + bent), n, gold));
  vec3 deep = vec3(.006, .045, .19), pale = vec3(.55, .58, .52), dark = vec3(.02, .004, .05);
  vec3 enamel = mix(deep, curved > 0.0 ? pale : dark, clamp(abs(curved) * (curved > 0.0 ? 1.3 : 2.0), 0.0, 1.0));
  Surface s = Surface(mix(enamel, vec3(1, .71, .29), gold), gold, mix(.45, .24, gold), 1.0 - gold, vec3(0));
  colour = vec4(lit(s, bead.xyz + bead.w * p, n, own), fade);
}
