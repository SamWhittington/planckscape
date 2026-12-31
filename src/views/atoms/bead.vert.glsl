/* A ball for each atom: a square that faces the eye, and the same once more as its mirror image below. */
in vec2 corner;
in vec4 atom;   /* place on the glass, radius, and which kind */
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 cameraPosition;
uniform float below; /* -1 for the mirror image */
out vec3 at, middle;
flat out float kind, radius;
void main() {
  middle = vec3(atom.xy, below * atom.z);
  radius = atom.z;
  kind = atom.w;
  vec3 e = normalize(cameraPosition - middle), r = normalize(cross(vec3(0, 0, 1), e)), u = cross(e, r);
  /* A little larger, for the rim of a ball seen from nearby. */
  at = middle + 1.12 * radius * (corner.x * r + corner.y * u) + radius * e;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1);
}
