/* Silk whose threads run along the straight lines of the metric |P| |dz|^2 at one phase. */
#include "../../gpu/lens.glsl"
#include "./kernel.ts"

uniform float scale;  /* of z in the picture */
uniform vec2 phase;   /* its cosine and sine */
uniform int count;    /* the degree of P */
out vec4 colour;

vec2 along(vec2 p) { return thread(p.x * scale, p.y * scale, phase.x, phase.y, count).xy; }
#include "../../look/silk.glsl"

void main() {
  vec2 p = place(), d = along(p);
  vec3 c = satin(d, silk(p, d, 0., 0.), vec3(.006, .017, .058), vec3(.026, .104, .275), vec3(1.0, .835, .60));
  colour = vec4(c * (1.0 - 0.14 * dot(p, p)), 1);
}
