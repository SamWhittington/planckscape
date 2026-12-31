/* The river of space: grains of dust that fall freely, each drawn as long as the way it makes in a moment. */
#include "./kernel.ts"
in vec4 grain; /* the direction from the middle, and when it follows the star */
in vec2 corner;
uniform float a, time, star, reach, moment;
uniform vec3 eyePlace;
uniform mat3 eyeAxes;
uniform float eyeWide;
out vec3 at_;
out vec2 corner_;
out vec4 light_;
vec3 seen(vec3 p) {
  vec3 q = transpose(eyeAxes) * (p - eyePlace);
  return vec3(q.xy / (max(q.z, 1e-3) * eyeWide), q.z);
}
void main() {
  /* So long before it turns, or after it has turned. */
  float t = abs(time) + grain.w * reach, side = 0.5 + 0.5 * corner.x;
  float inner = radius(max(abs(time), t - 0.5 * moment), a), outer = radius(t + 0.5 * moment, a);
  vec3 p = grain.xyz * inner, q = grain.xyz * outer;
  vec3 u = seen(p), v = seen(q);
  vec2 along = v.xy - u.xy;
  float size = length(along), wide = max(1.6 * pixel, 0.0028 * 11.0 / max(u.z, 1.0));
  along = size > 1e-6 ? along / size : vec2(1, 0);
  vec2 place = mix(u.xy, v.xy, side) + along * corner.x * wide + vec2(-along.y, along.x) * corner.y * wide;
  float speed = river(1.0 / max(mix(inner, outer, 0.5), 1e-3), a);
  /* Slower than light, or faster. */
  vec3 tint = mix(vec3(0.42, 0.62, 1.0) * (0.35 + 0.65 * speed), vec3(1.0, 0.6, 0.18) * 1.5, smoothstep(0.985, 1.015, speed));
  float far = smoothstep(reach, 0.45 * reach, t);
  at_ = mix(p, q, side);
  corner_ = corner;
  /* Its light is spread over its length; the head is brighter than the tail. */
  light_ = vec4(tint * far * 0.32 * sqrt(0.04 / (size + 0.01)), time < 0.0 ? 1.0 - side : side);
  gl_Position = u.z < 0.05 || v.z < 0.05 ? vec4(2, 2, 2, 1) : placed(place);
}
