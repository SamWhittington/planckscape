#include "light.glsl"
in vec3 at, side;
out vec4 colour;
void main() { colour = vec4(lit(Surface(vec3(1, .71, .29), 1.0, .25, 0.0, vec3(0)), at, normalize(side), -1), 1); }
