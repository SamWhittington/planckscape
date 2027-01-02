/* A lantern: a small ball of light, and the halo that the eye gives it. */
in vec2 place_; /* in units of its radius */
in vec3 tint_;
in float halo_;
out vec4 colour;
void main() {
  float r = length(place_), ball = smoothstep(1.15, 0.85, r);
  float halo = 0.10 * exp(-1.1 * r) + 0.03 * max(0.0, 1.0 - r / 7.0) / (1.0 + 2.0 * r * r);
  /* It adds to what is behind it, and hides nothing. */
  colour = vec4(tint_ * (ball * (0.75 + 0.5 * max(0.0, 1.0 - r * r)) + halo * halo_), 0);
}
