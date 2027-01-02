/* The card on which a small diagram lies over the window. */
uniform vec4 pane;  /* its edges: left, right, bottom, top */
uniform float fine; /* a pixel of the page */
in vec2 spot_;
out vec4 colour;
void main() {
  const float ROUND = 14.0;
  vec2 half_ = (pane.yw - pane.xz) / 2.0, q = abs(spot_ - (pane.xz + pane.yw) / 2.0) - half_ + ROUND * fine;
  float far = (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)) / fine - ROUND;
  float body = clamp(0.5 - far, 0.0, 1.0), rim = body * smoothstep(-1.6, -0.9, far);
  colour = vec4(mix(vec3(.0028, .0040, .0068), vec3(.03), rim), 1) * body;
}
