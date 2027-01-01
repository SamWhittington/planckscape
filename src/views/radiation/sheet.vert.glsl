/* The sheet of space and time: to the right away from the hole, and towards the eye the future. Its height is the wave. */
in vec2 cell; /* between -1 and 1 */
uniform mat4 projectionMatrix, viewMatrix;
uniform highp sampler2D film;
uniform vec3 size; /* half its width and its depth, and the height of a wave of strength 1 */
out vec2 at; /* between 0 and 1: where, and when */
out vec3 place_;
void main() {
  at = vec2(.5 + .5 * cell.x, .5 - .5 * cell.y);
  /* Without the waves that are too short for its cells: those the light alone shows. */
  float h = texture(film, at).a;
  place_ = vec3(size.xy * cell, size.z * h / sqrt(1. + .09 * h * h));
  gl_Position = projectionMatrix * viewMatrix * vec4(place_, 1);
}
