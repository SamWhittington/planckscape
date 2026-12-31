/* What a body is made of, and how it looks in the light of the studio. */
#include "studio.glsl"
struct Surface {
  vec3 colour;
  float metal; /* 0 paint, 1 metal */
  float rough;
  float coat;  /* a layer of clear glaze */
  vec3 glow;   /* its own light */
};

/* n: outwards; v: to the eye; both of length 1. `arrives`: the light that falls on this place, as the
   card has gathered it; `open`: how much of the room it sees (dome.ts). */
vec3 shade(Surface s, vec3 n, vec3 v, vec3 arrives, float open) {
  float c = clamp(dot(n, v), 0.0, 1.0), graze = pow(1.0 - c, 5.0);
  vec3 r = reflect(-v, n);
  vec3 f0 = mix(vec3(.04), s.colour, s.metal);
  vec3 f = f0 + (max(vec3(1.0 - s.rough), f0) - f0) * graze;
  /* Where little of the room is seen, little of it is reflected (Lagarde and de Rousiers 2014). */
  float seen = clamp(pow(c + open, exp2(-16.0 * s.rough - 1.0)) - 1.0 + open, 0.0, 1.0);
  /* Light that is thrown to and fro in a hollow takes the colour of its walls. */
  vec3 echo = 1.0 / (1.0 - s.colour * (1.0 - open) * .8);
  vec3 paint = s.colour * (1.0 - s.metal) * (1.0 - f) * arrives * echo / 3.14159265;
  vec3 light = paint + studio(r, s.rough) * f * seen;
  float glaze = s.coat * (.04 + .96 * graze);
  return light * (1.0 - glaze) + glaze * studio(r, .02) * seen + s.glow;
}
