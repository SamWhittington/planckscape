/* A triangle of a skin, laid on its bead. */
in vec3 share;         /* of the three corners in this place */
in vec3 a, b, c, bend; /* the corners, and the curvature at each */
uniform mat4 projectionMatrix, viewMatrix;
uniform vec4 bead;
uniform float lift;
out vec3 up;
out float curved;
flat out vec3 sideA, sideB, sideC;
flat out float narrow;
void main() {
  up = normalize(share.x * a + share.y * b + share.z * c);
  sideA = normalize(cross(b, c));
  sideB = normalize(cross(c, a));
  sideC = normalize(cross(a, b));
  /* The radius of the circle within it: small triangles have thin wires. */
  narrow = length(cross(b - a, c - a)) / (distance(a, b) + distance(b, c) + distance(c, a));
  curved = dot(bend, vec3(1)) / 3.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(bead.xyz + bead.w * up, 1);
  gl_Position.z -= lift * gl_Position.w;
}
