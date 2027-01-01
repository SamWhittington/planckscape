/* The mean of the samples becomes the picture on the screen. */
#include "../look/tone.glsl"
#include "./grain.glsl"
uniform sampler2D mean, glow;
uniform vec2 used, size;
uniform vec4 partGlow; /* corner and size */
uniform float exposure, halo;
uniform int curve; /* 0: colour that stands for data, untouched; 1: paint; 2: light */
uniform bool last; /* nothing comes after this */
out vec4 colour;
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  vec2 most = used - 0.5 / vec2(textureSize(mean, 0));
  vec3 c = mix(texture(mean, min(uv * used, most)).rgb, texture(glow, partGlow.xy + uv * partGlow.zw).rgb, halo) * exposure;
  c = encoded(curve == 2 ? filmic(c) : curve == 1 ? neutral(c) : c);
  colour = vec4(last ? c + grain() : c, 1);
}
