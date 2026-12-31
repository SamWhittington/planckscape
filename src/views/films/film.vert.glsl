/* A film, or its image in the table. */
in vec3 position, normal;
in float bend;
uniform mat4 projectionMatrix, viewMatrix;
uniform float side; /* 1, or -1 in the mirror */
out vec3 at, n_;
out float bend_;
void main() {
  at = vec3(position.xy, side * position.z);
  n_ = vec3(normal.xy, side * normal.z);
  bend_ = bend;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1);
}
