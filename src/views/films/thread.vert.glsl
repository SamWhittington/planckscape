/* A thread: the geodesic through a place of the film, across it. */
#include "./kernel.ts"
in vec2 corner;              /* the share of the way from the film to the table, to both sides; and which edge */
in vec4 root;                /* where it crosses the film, and |k| there */
in vec4 way;                 /* the normal there, and a number by chance */
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 cameraPosition;
uniform float thick, pixel; /* its radius, and how wide a pixel is at the distance 1 */
out float across, s_, crowd_, share, chance;
void main() {
  /* So far out it is a hundredth above the table. */
  float far = min(14., log(200. * root.z / max(1e-6, 1. - sign(corner.x) * way.z))), s = corner.x * max(far, 1.);
  vec3 p = along(root.xyz, way.xyz, s), q = along(root.xyz, way.xyz, s + .02);
  vec3 eye = cameraPosition - p, side = normalize(cross(q - p, eye) + 1e-9);
  float least = .7 * pixel * length(eye), r = max(thick, least);
  across = corner.y; s_ = s; crowd_ = crowd(root.w, s); share = thick / r; chance = way.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + r * corner.y * side, 1);
}
