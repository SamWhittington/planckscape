/* One square of the tiling on the sphere: a sheet a little larger than it, which the fragments cut; with no pieces, the whole picture. */
precision highp float;
#include "./kernel.ts"
in vec2 grid;
in vec4 corner; /* and its height by its width */
in vec4 paint; /* its width, when it is sewn, how far it lies from the pearl, and a number by chance */
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 low, high;
uniform float pixel, pieces;
flat out vec4 corner_, paint_;
flat out float tall_;
void main() {
  vec4 c = spinor(corner.xyz), p = spinor(low), q = spinor(high);
  float scale = 2.0 * length(bracket(p, c)) * length(bracket(q, c)) / length(bracket(p, q));
  float more = .15 / max(pieces, 1.0) + 1.5 * pixel / max(scale * paint.x, 1e-9);
  vec2 way = paint.x * vec2(corner.w, 1) * (grid * (1.0 + 2.0 * more) - more);
  vec3 at = point(reached(way, c, p, q));
  /* Above the ball, as flat pieces must be to hide it. */
  float bend = paint.x / max(pieces, 1.0) * (pieces > 1.0 ? 1.0 : scale);
  corner_ = c;
  paint_ = paint;
  tall_ = corner.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(at * (1.0 + .15 * bend * bend), 1);
  if (pieces < 1.0) gl_Position = vec4(2.0 * grid - 1.0, 0, 1);
}
