/* The eye of gpu/eye.ts: the ray through this pixel starts at eyePlace. */
#include "lens.glsl"
uniform vec3 eyePlace;
uniform mat3 eyeAxes; /* right, up, ahead */
uniform float eyeWide;
vec3 eyeRay() { return normalize(eyeAxes * vec3(place() * eyeWide, 1)); }
/* How wide a pixel is at the distance 1. */
float eyePixel() { return lens.z * eyeWide; }
