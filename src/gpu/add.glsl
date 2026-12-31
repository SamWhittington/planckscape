/* One more sample joins the mean. */
uniform sampler2D sampled;
out vec4 colour;
void main() {
  vec3 c = texelFetch(sampled, ivec2(gl_FragCoord.xy), 0).rgb;
  colour = vec4(any(isnan(c)) ? vec3(0) : clamp(c, 0.0, 1e4), 1);
}
