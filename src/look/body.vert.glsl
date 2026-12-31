in vec3 position, normal, tint;
in vec4 extra;
uniform mat4 projectionMatrix, viewMatrix;
uniform highp sampler2D dome; /* the light on each vertex: below for its front, above for its back */
out vec3 at, out_n, tinted;
out vec4 more, front, back;
void main() {
  int w = textureSize(dome, 0).x, h = textureSize(dome, 0).y / 2;
  ivec2 k = ivec2(gl_VertexID % w, gl_VertexID / w);
  front = texelFetch(dome, k, 0);
  back = texelFetch(dome, k + ivec2(0, h), 0);
  at = position;
  out_n = normal;
  tinted = tint;
  more = extra;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1);
}
