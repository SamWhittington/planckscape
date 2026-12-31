/* A line that lies on the landscape, as a tube: each place comes twice, once for either side. */
#include "./kernel.ts"
in vec4 place_; /* N, and that of the next place */
in float side;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 cameraPosition;
uniform float q, h, thick;
out vec2 at;
out vec3 side_, eye_;
out float across;
vec3 on(vec2 N) {
  float re = exponent(N.x, N.y, q, h).x, k = steep(re);
  vec2 d = slope(N.x, N.y, q, h);
  return vec3(N, height(re)) + .8 * thick * normalize(vec3(-k * d.x, k * d.y, 1));
}
void main() {
  at = place_.xy;
  vec3 p = on(place_.xy), t = on(place_.zw) - p;
  eye_ = normalize(cameraPosition - p);
  side_ = normalize(cross(t, eye_) + 1e-9);
  across = side;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + thick * side * side_, 1);
}
