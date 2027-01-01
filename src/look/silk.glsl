/* Silk: fine and coarse noise, each a mean along the thread through a point. The shader that draws it says first how
   the threads run: `vec2 along(vec2 p)`, of length 1. */
uniform float grain;  /* the thickness of a fibre, in units of the picture */
uniform float offset; /* another part of a step for every sample */
uniform highp sampler2D noise;
const int STEPS = 21;

/* How far a fibre stands out, from 0 to 1, and the wave of the weave, from -1/2 to 1/2. With `moves` the threads run
   along their direction, and `way` is how far, as a share of a period. */
vec2 silk(vec2 p, vec2 d0, float moves, float way) {
  /* Where in a step the way begins differs from pixel to pixel, or the steps would show as a comb. */
  float start = fract(offset + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 sum = vec2(0);
  float weight = 0.0;
  for (int side = 0; side < 2; side++) {
    vec2 q = p, d = side == 0 ? d0 : -d0;
    float h = 2.1 * grain;
    q += d * h * (side == 0 ? start : 1.0 - start);
    for (int k = 0; k < STEPS; k++) {
      float s = (float(k) + (side == 0 ? start : 1.0 - start)) / float(STEPS + 1);
      float w = (1.0 - s) * (1.0 + moves * cos(6.28318531 * ((side == 0 ? s : -s) + way)));
      sum += w * vec2(texture(noise, q / (grain * 256.0)).r, texture(noise, q / (grain * 1700.0) + 0.37).g);
      weight += w;
      vec2 e = along(q + 0.5 * h * d);
      d = dot(e, d) < 0.0 ? -e : e;
      q += h * d;
    }
  }
  sum /= weight;
  return vec2(smoothstep(0.35, 0.65, sum.x), smoothstep(0.3, 0.7, sum.y) - 0.5);
}

/* Its light. A thread is bright where it lies across the light, as Kajiya and Kay's hair; a line has no sign, so only
   the square of its slope to the light may count. The weave lifts some fibres more than others. */
vec3 satin(vec2 d0, vec2 cloth, vec3 dark, vec3 bright, vec3 glint) {
  float slope = abs(dot(d0, normalize(vec2(-0.42, 0.91)))) + 0.16 * cloth.y;
  float across = max(0.0, 1.0 - slope * slope);
  vec3 c = mix(dark, bright, pow(across, 1.6)) * (0.42 + 1.05 * cloth.x);
  return mix(c, glint * (0.20 + 0.72 * cloth.x) * (1.0 + 0.4 * cloth.y), 0.92 * pow(across, 11.0));
}
