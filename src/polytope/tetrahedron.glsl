/* Rays and a tetrahedron in curved space, in the picture that keeps angles: its faces are those of
   recoupling/grain.ts, spheres n . y + h (1 - k |y|^2) = 0, negative inside. */
/* Where a ray inside or outside the grain meets its faces next: the distance, the face, and for the
   place there the distance to the nearest edge and the direction towards it. No face: -1. */
struct Side { float t; vec3 n; float edge; vec3 lean; };
Side meets(vec3 x, vec3 d, vec4 faces[4], float k, bool within) {
  Side s = Side(1e9, vec3(0), 0.0, vec3(0));
  for (int i = 0; i < 4; i++) {
    vec4 f = faces[i];
    float a = -f.w * k, b = 0.5 * dot(f.xyz, d) + a * dot(x, d), c = dot(f.xyz, x) + f.w * (1.0 - k * dot(x, x));
    float D = b * b - a * c;
    if (D < 0.0) continue;
    float r = b < 0.0 ? sqrt(D) - b : -sqrt(D) - b;
    for (int j = 0; j < 2; j++) {
      float t = j == 0 ? c / r : abs(a) > 1e-7 ? r / a : -1.0;
      if (t < 1e-3 || t >= s.t) continue;
      vec3 y = x + t * d, n = normalize(f.xyz + 2.0 * a * y), lean = n;
      if (dot(n, d) > 0.0 != within) continue;
      float edge = 1e9;
      for (int m = 0; m < 4; m++) {
        if (m == i) continue;
        vec3 g = faces[m].xyz - 2.0 * faces[m].w * k * y, along = g - dot(g, n) * n;
        float size = max(length(along), 1e-4), far = -(dot(faces[m].xyz, y) + faces[m].w * (1.0 - k * dot(y, y))) / size;
        if (far < edge) { edge = far; lean = along / size; }
      }
      if (edge > -1e-3) s = Side(t, n, edge, lean);
    }
  }
  return s;
}
