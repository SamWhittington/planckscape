/* Silk whose threads run as theories of gravity do when one looks at larger and larger scales. */
#include "../../gpu/lens.glsl"
#include "./kernel.ts"

uniform vec4 box;     /* l and g in the middle of the picture, and how much of each one unit of it holds */
uniform float unit;   /* of l and g themselves */
uniform int kind;
uniform vec2 fields;  /* what matter adds */
uniform float way;    /* how far the threads have run */
out vec4 colour;

vec3 rates(vec2 p) { return flow(box.x + box.z * p.x, box.y + box.w * p.y, unit, kind, fields.x, fields.y); }
vec2 along(vec2 p) {
  vec3 f = rates(p);
  vec2 d = -f.xy / box.zw * (f.z < 0. ? -1. : 1.);
  float size = length(d);
  return size > 0. ? d / size : vec2(1, 0);
}
#include "../../look/silk.glsl"

void main() {
  vec2 p = place(), d = along(p);
  vec3 f = rates(p);
  float g = box.y + box.w * p.y, l = unit * (box.x + box.z * p.x);
  /* By which power of the scale the strength of gravity changes: 0 as in classical physics, -2 at the fixed point. */
  float eta = f.y / (f.z * (abs(g) > 1e-9 ? g : 1e-9)) - 2.;
  float runs = smoothstep(.06, 1.7, abs(eta));
  vec2 cloth = silk(p, d, 1., way);
  vec3 dark = mix(vec3(.006, .019, .062), vec3(.050, .027, .008), runs);
  vec3 bright = mix(vec3(.026, .112, .300), vec3(.270, .150, .040), runs);
  vec3 glint = mix(vec3(.62, .78, 1.), vec3(1., .80, .48), runs);
  vec3 c = satin(d, cloth, dark, bright, glint);
  /* Where gravity would push apart, and beyond the line where the flow breaks down. */
  if (g < 0.) c = mix(vec3(dot(c, vec3(.3, .5, .2))), c, .25) * .34;
  if (f.z <= 0. || (kind != 3 && l > .5)) c *= .055;
  colour = vec4(c * (1. - .07 * dot(p, p)), 1);
}
