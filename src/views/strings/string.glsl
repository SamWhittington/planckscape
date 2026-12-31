/* Gold, white-hot where it nears the speed of light; its past in fading blue. */
#include "../../look/surface.glsl"
uniform float copies;
in vec3 at, side_, eye_;
in float across, speed, age;
out vec4 colour;
void main() {
  float fast = smoothstep(.93, 1., speed);
  if (age > 0.) {
    float left = 1. - age / copies;
    colour = vec4((vec3(.03, .07, .17) + fast * vec3(.5, .4, .25)) * left * left * (.4 + .6 * sqrt(1. - across * across)), 1);
    return;
  }
  vec3 n = normalize(side_) * across + normalize(eye_) * sqrt(max(0., 1. - across * across));
  Surface gold = Surface(vec3(1, .71, .29), 1., .2, 0., vec3(1., .82, .55) * (6. * fast * fast + .03));
  colour = vec4(shade(gold, n, normalize(eye_), vec3(.5), 1.), 1);
}
