/* The landscape over the plane of N: a grid that is finer towards the abyss at 0. */
#include "./kernel.ts"
in vec2 cell; /* between -1 and 1 */
uniform mat4 projectionMatrix, viewMatrix;
uniform float q, h;
uniform vec2 size;
out vec2 at;
void main() {
  at = size * cell * (.12 + .88 * abs(cell));
  float r = max(length(at), .012);
  at *= r / max(length(at), 1e-6);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, height(exponent(at.x, at.y, q, h).x), 1);
}
