uniform highp sampler2D s, k1, k2, k3, k4;
uniform float dt;
out vec4 answer;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  answer = texelFetch(s, p, 0) + dt / 6.0 * (texelFetch(k1, p, 0) + 2.0 * (texelFetch(k2, p, 0) + texelFetch(k3, p, 0)) + texelFetch(k4, p, 0));
}
