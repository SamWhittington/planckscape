/* The parts of a diagram, each in its colour, with the wedges of what can have reached an event and of what it can reach. */
uniform vec2 here;              /* U and V of the event */
uniform mediump sampler2D reach; /* cell by cell: what is in its past, and in its future */
uniform vec3 reachAt;           /* the corner of these cells in U and V, and their size there */
uniform mediump sampler2D stir; /* how strongly a wave changes */
uniform vec4 stirAt;            /* its corner and its size; none has no size */
in vec2 spot_;
in vec3 tone_;
out vec4 colour;
void main() {
  vec2 uv = vec2(spot_.y - spot_.x, spot_.y + spot_.x) / 2.0, d = (uv - here) / (fwidth(uv) + 1e-7);
  vec2 cell = texture(reach, (uv - reachAt.xy) / reachAt.z).rg;
  vec2 part = smoothstep(0.1, 0.4, cell) * clamp(0.5 + vec2(-max(d.x, d.y), min(d.x, d.y)), 0.0, 1.0);
  vec3 c = tone_ + part.x * vec3(.010, .034, .085) + part.y * vec3(.030, .020, .005);
  if (stirAt.z > 0.0) c += vec3(1, .33, .07) * 0.42 * texture(stir, (uv - stirAt.xy) / stirAt.zw).r;
  colour = vec4(c, 1);
}
