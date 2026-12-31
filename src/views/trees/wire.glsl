/* Wires of gold (0) and silver (1) on the enamel, a pearl (2) and a ruby (3); first their shadows. */
#include "./light.glsl"
uniform float shadow;
uniform mat4 projectionMatrix, viewMatrix;
in vec2 at_;
in vec3 place_;
flat in vec3 along_, across_, toward_, end_;
flat in float stuff_;
out vec4 colour;
void main() {
  float t = clamp(at_.x, 0.0, end_.x), r = mix(end_.y, end_.z, end_.x > 0.0 ? t / end_.x : 0.0);
  vec2 q = vec2(at_.x - t, at_.y) / r;
  float s = dot(q, q);
  if (shadow > 0.0) {
    gl_FragDepth = 0.0;
    if (dot(place_, eyePlace) < 1.0) discard;
    colour = vec4(0, 0, 0, .42 * smoothstep(3.0, .6, sqrt(s)));
    return;
  }
  if (s >= 1.0) discard;
  /* A rod goes on in the next one: only a bead is round lengthwise. */
  vec3 n = stuff_ < 1.5 ? q.y * across_ + sqrt(1.0 - q.y * q.y) * toward_ : q.x * along_ + q.y * across_ + sqrt(1.0 - s) * toward_;
  /* Behind the ball, or beneath it. */
  vec3 d = normalize(place_ - eyePlace), at = place_ + r * dot(n, toward_) * toward_;
  float b = dot(eyePlace, d), h = b * b - dot(eyePlace, eyePlace) + 1.0;
  if (h > 0.0 && distance(at, eyePlace) > -b - sqrt(h)) discard;
  vec4 q4 = projectionMatrix * viewMatrix * vec4(at, 1);
  gl_FragDepth = .5 + .5 * q4.z / q4.w;
  vec3 v = -d, metal = stuff_ < .5 ? GOLD : SILVER;
  /* Satin: some of the light is thrown back in all directions. */
  Surface m = Surface(metal, 1.0, .3, 0.0, metal * falls(n) * .1);
  if (stuff_ > 1.5) m = Surface(vec3(.8, .76, .7), 0.0, .35, 1.0, vec3(0));
  if (stuff_ > 2.5) m = Surface(vec3(.42, .004, .012), 0.0, .3, 1.0, vec3(.05, 0, .002));
  colour = vec4(shade(m, n, v, falls(n), 1.0), 1);
}
