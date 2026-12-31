/* One grain of the river, hidden where the star is in front of it. */
uniform vec3 eyePlace;
uniform float star;
in vec3 at_;
in vec2 corner_;
in vec4 light_;
out vec4 colour;
void main() {
  vec3 d = at_ - eyePlace;
  float far = length(d);
  d /= far;
  float b = dot(eyePlace, d), h = star * star - dot(eyePlace, eyePlace) + b * b;
  float hidden = h > 0.0 && -b - sqrt(h) < far ? smoothstep(0.0, 0.1 * star * star, h) : 0.0;
  float across = exp(-3.0 * corner_.y * corner_.y);
  colour = vec4(light_.rgb * across * (0.12 + 0.88 * light_.a * light_.a) * (1.0 - hidden), 0);
}
