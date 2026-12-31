in vec3 position, normal;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 at, side;
void main() {
  at = position;
  side = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1);
}
