/* Silk whose threads run along the straight lines of the metric |P| |dz|^2 at one phase. */
#include "../../gpu/lens.glsl"
#include "./kernel.ts"

uniform float scale;  /* of z in the picture */
uniform vec2 phase;   /* its cosine and sine */
uniform int count;    /* the degree of P */
uniform float grain;  /* the thickness of a fibre, in units of the picture */
uniform float offset; /* another part of a step for every sample */
uniform highp sampler2D noise;
out vec4 colour;

const int STEPS = 21;

vec2 along(vec2 p) { return thread(p.x * scale, p.y * scale, phase.x, phase.y, count).xy; }

void main() {
  vec2 p = place(), d0 = along(p);
  /* Where in a step the way begins differs from pixel to pixel, or the steps would show as a comb. */
  float start = fract(offset + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  /* The mean of fine and of coarse noise along the thread through this point. */
  vec2 sum = vec2(0);
  float weight = 0.0;
  for (int side = 0; side < 2; side++) {
    vec2 q = p, d = side == 0 ? d0 : -d0;
    float h = 2.1 * grain;
    q += d * h * (side == 0 ? start : 1.0 - start);
    for (int k = 0; k < STEPS; k++) {
      float w = 1.0 - (float(k) + (side == 0 ? start : 1.0 - start)) / float(STEPS + 1);
      sum += w * vec2(texture(noise, q / (grain * 256.0)).r, texture(noise, q / (grain * 1700.0) + 0.37).g);
      weight += w;
      vec2 e = along(q + 0.5 * h * d);
      d = dot(e, d) < 0.0 ? -e : e;
      q += h * d;
    }
  }
  sum /= weight;
  float fibre = smoothstep(0.35, 0.65, sum.x), wave = smoothstep(0.3, 0.7, sum.y) - 0.5;

  /* A thread is bright where it lies across the light, as Kajiya and Kay's hair; a line has no sign, so
     only the square of its slope to the light may count. The weave lifts some fibres more than others. */
  float slope = abs(dot(d0, normalize(vec2(-0.42, 0.91)))) + 0.16 * wave;
  float across = max(0.0, 1.0 - slope * slope);
  float satin = pow(across, 1.6), sheen = pow(across, 11.0);
  vec3 c = mix(vec3(.006, .017, .058), vec3(.026, .104, .275), satin) * (0.42 + 1.05 * fibre);
  c = mix(c, vec3(1.0, .835, .60) * (0.20 + 0.72 * fibre) * (1.0 + 0.4 * wave), 0.92 * sheen);
  c *= 1.0 - 0.14 * dot(p, p);
  colour = vec4(c, 1);
}
