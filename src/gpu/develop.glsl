/* The mean of the samples becomes the picture on the screen. */
#include "../look/tone.glsl"
uniform sampler2D mean, glow;
uniform vec2 used, size;
uniform vec4 partGlow; /* corner and size */
uniform float exposure, halo;
uniform int curve; /* 0: colour that stands for data, untouched; 1: paint; 2: light */
out vec4 colour;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  vec2 most = used - 0.5 / vec2(textureSize(mean, 0));
  vec3 c = mix(texture(mean, min(uv * used, most)).rgb, texture(glow, partGlow.xy + uv * partGlow.zw).rgb, halo) * exposure;
  c = encoded(curve == 2 ? filmic(c) : curve == 1 ? neutral(c) : c);
  /* Noise of one step of the screen's scale hides the steps in dark gradients. */
  float grain = hash(gl_FragCoord.xy) - hash(gl_FragCoord.xy + 71.7);
  colour = vec4(c + grain / 255.0, 1);
}
