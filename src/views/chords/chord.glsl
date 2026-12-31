in float across, bright;
flat in float counted;
out vec4 colour;
void main() {
  float s = 1. - across * across;
  colour = vec4(mix(vec3(1, .55, .14), vec3(.3, .62, 1.5), counted) * bright * s * s, 1);
}
