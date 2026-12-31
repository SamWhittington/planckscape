/* The response of every angular momentum (rows) at every frequency (columns). */
#include "./kernel.ts"
uniform float hole, pitch;
uniform vec3 waves; /* the first frequency less the pitch, the step, and how far above the real line */
out vec4 colour;
void main() {
  float l = floor(gl_FragCoord.y);
  vec2 w = vec2(pitch + waves.x + waves.y * floor(gl_FragCoord.x), waves.z);
  colour = vec4(hole > 0.0 ? response(l, w, hole) : empty(int(l), w), 0, 0);
}
