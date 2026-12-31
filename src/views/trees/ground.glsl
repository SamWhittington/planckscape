/* The night, and under the enamel the ball itself: gold, where the poles leave it bare. */
#include "./light.glsl"
out vec4 colour;
void main() {
  colour = vec4(backdrop(place()), 1);
  vec3 d = eyeRay();
  float b = dot(eyePlace, d);
  vec3 near = eyePlace - b * d;
  if (dot(near, near) >= 1.0) return;
  vec3 p = onBall(d);
  colour.rgb = shade(Surface(GOLD * .5, 1.0, .4, 0.0, vec3(0)), p, -d, falls(p), 1.0);
}
