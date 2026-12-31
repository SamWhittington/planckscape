/* Gold, with light that runs along it; red where the threads would crowd closer than they may. */
uniform float clock, strength;
in float across, s_, crowd_, share, chance;
out vec4 colour;
void main() {
  float body = (1. - across * across) * share;
  float run = fract(chance + .22 * clock - s_ / 5.), pulse = exp(-256. * (run - .5) * (run - .5));
  vec3 gold = mix(vec3(.55, .30, .09), vec3(1.7, .10, .04), smoothstep(1.002, 1.06, crowd_));
  colour = vec4(gold * body * strength * (.55 + 2.2 * pulse), 1);
}
