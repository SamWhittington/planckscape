/* A round rod from a to b, or a bead where they coincide: a sheet that faces the eye. */
precision highp float;
in vec2 grid;
in vec4 a, b; /* places and radii */
in float stuff;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 eyePlace;
uniform float shadow;
out vec2 at_;
out vec3 place_;
flat out vec3 along_, across_, toward_, end_; /* end_: the length seen, and both radii */
flat out float stuff_;
void main() {
  vec3 toward = normalize(eyePlace - .5 * (a.xyz + b.xyz)), way = b.xyz - a.xyz;
  way -= dot(way, toward) * toward;
  float size = length(way);
  vec3 along = size > 1e-6 ? way / size : normalize(cross(toward, vec3(.3, .4, .87)));
  vec3 across = cross(toward, along);
  float wide = max(a.w, b.w) * (1.0 + 2.0 * shadow);
  vec3 p = mix(a.xyz - along * wide, b.xyz + along * wide, grid.x) + across * wide * (2.0 * grid.y - 1.0);
  at_ = vec2(mix(-wide, size + wide, grid.x), wide * (2.0 * grid.y - 1.0));
  place_ = p;
  along_ = along; across_ = across; toward_ = toward;
  end_ = vec3(size, a.w, b.w);
  stuff_ = stuff;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1);
}
