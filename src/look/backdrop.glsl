#include "../gpu/lens.glsl"
#include "studio.glsl"
out vec4 colour;
void main() { colour = vec4(backdrop(place()), 1); }
