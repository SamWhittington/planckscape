/* Wires (0 gold, 1 ivory, 2 a veil, 3 coral, 4 lapis) and beads (8 gold, 9 pearl, 10 night): see jewels.ts. */
#include "bench.glsl"
uniform float pixel;
in vec2 across_; /* place across a wire, or in a bead, in units of its radius */
in vec2 along_;  /* the direction across the wire in the picture */
in float radius_;
flat in int stuff_;
in float light_;
out vec4 colour;

vec4 wire() {
  float v = across_.x, far = (1.0 - abs(v)) * radius_ / pixel + 0.5;
  float cover = clamp(far, 0.0, 1.0) * min(1.0, 2.0 * radius_ / pixel);
  float s = clamp(v, -0.98, 0.98);
  vec3 n = vec3(normalize(along_) * s, sqrt(1.0 - s * s));
  if (stuff_ == 2) { /* a veil: thin silk, seen edge-on at its rim */
    float rim = pow(1.0 - n.z, 1.6);
    return vec4(GOLD * (0.35 + bench(n)) * (0.1 + 0.9 * rim), 1) * cover * light_ * (0.17 + 0.5 * rim);
  }
  vec3 c = stuff_ == 0 ? polished(n, GOLD) * 1.15 : (stuff_ == 1 ? IVORY : stuff_ == 3 ? vec3(1, .23, .15) : vec3(.12, .36, 1)) * (0.35 + 0.75 * bench(n));
  return vec4(c * max(1.0, light_), 1) * cover * min(1.0, light_);
}

vec4 bead() {
  float r = length(across_), far = (1.0 - r) * radius_ / pixel + 0.5;
  /* The shadow it casts, down and to the right. */
  float shade = 0.55 * smoothstep(1.55, 0.7, length(across_ - vec2(0.22, -0.3)));
  if (far <= 0.0) return vec4(0, 0, 0, shade * light_);
  vec2 q = across_ * min(1.0, 0.995 / max(r, 1e-4));
  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q)))), c;
  float edge = pow(1.0 - n.z, 4.0);
  if (stuff_ == 8) c = polished(n, GOLD);
  else if (stuff_ == 9) c = IVORY * (0.12 + 0.55 * pow(max(0.0, 0.5 + 0.5 * dot(n, vec3(-0.42, 0.58, 0.698))), 1.5)) + 0.35 * edge + 0.5 * pow(bench(vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0)) / 1.7, 6.0);
  else { /* night: a black stone in a gold setting */
    float ring = smoothstep(0.74, 0.78, r);
    vec2 u = normalize(across_ + 1e-6);
    float s = clamp((r - 0.88) / 0.12, -0.97, 0.97);
    vec3 stone = vec3(0.25, 0.4, 0.9) * 0.05 * edge + 0.045 * bench(vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0));
    c = mix(stone, polished(vec3(u * s, sqrt(1.0 - s * s)), GOLD), ring);
  }
  float cover = min(1.0, far);
  return vec4(c, 1) * cover * light_ + vec4(0, 0, 0, shade * (1.0 - cover) * light_);
}

void main() { colour = stuff_ < 8 ? wire() : bead(); }
