/* The light of a black body at T kelvin; see planck.ts, whose table this reads. */
uniform highp sampler2D planck;
vec3 blackBody(float T) {
  float x = clamp(log(T / 400.0) / log(150.0), 0.0, 1.0) * 511.0;
  int i = min(int(x), 510);
  return mix(texelFetch(planck, ivec2(i, 0), 0).rgb, texelFetch(planck, ivec2(i + 1, 0), 0).rgb, x - float(i));
}
