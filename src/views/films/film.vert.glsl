/* A film, or its image in the table: over each triangle a curved patch that keeps the corners and their normals (Vlachos
   and others 2001). */
precision highp float;
in vec3 share;    /* the place within a triangle */
in vec3 corners;  /* the numbers of its corners */
uniform highp sampler2D points; /* their places, and above these their normals */
uniform mat4 projectionMatrix, viewMatrix;
uniform float side; /* 1, or -1 in the mirror */
out vec3 at, n_;
vec3 get(float k, int upper) {
  ivec2 size = textureSize(points, 0);
  int i = int(k + .5);
  return texelFetch(points, ivec2(i % size.x, i / size.x + upper * size.y / 2), 0).xyz;
}
/* A third of the way from p to q, along the plane across n. */
vec3 third(vec3 p, vec3 q, vec3 n) { return (2. * p + q - dot(q - p, n) * n) / 3.; }
void main() {
  vec3 a = get(corners.x, 0), b = get(corners.y, 0), c = get(corners.z, 0);
  vec3 l = get(corners.x, 1), m = get(corners.y, 1), n = get(corners.z, 1);
  vec3 ab = third(a, b, l), ba = third(b, a, m), bc = third(b, c, m), cb = third(c, b, n), ca = third(c, a, n), ac = third(a, c, l);
  vec3 six = (ab + ba + bc + cb + ca + ac) / 6., middle = six + (six - (a + b + c) / 3.) / 2.;
  float u = share.x, v = share.y, w = share.z;
  vec3 p = a * u * u * u + b * v * v * v + c * w * w * w + 6. * middle * u * v * w
    + 3. * (ab * u * u * v + ba * u * v * v + bc * v * v * w + cb * v * w * w + ca * w * w * u + ac * w * u * u);
  vec3 up = u * l + v * m + w * n;
  at = vec3(p.xy, side * p.z);
  n_ = vec3(up.xy, side * up.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1);
}
