/* The string at the time of this copy: its place is the mean of the two waves. */
in vec2 corner; /* where along the string (0 to 1), and which side */
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 cameraPosition;
uniform highp sampler2D first, second; /* a and b, from one end to the same again */
uniform float clock, gap, thick;       /* time by the length; between two copies; radius */
out vec3 at, side_, eye_;
out float across, speed, age;
vec3 wave(highp sampler2D t, float u) {
  int n = textureSize(t, 0).x - 1;
  float x = fract(u) * float(n);
  int i = min(int(x), n - 1);
  return mix(texelFetch(t, ivec2(i, 0), 0).xyz, texelFetch(t, ivec2(i + 1, 0), 0).xyz, x - float(i));
}
void main() {
  age = float(gl_InstanceID);
  float t = clock - gap * age, h = 1. / float(textureSize(first, 0).x - 1);
  float u = corner.x - t, v = corner.x + t;
  vec3 da = (wave(first, u + h) - wave(first, u - h)) / (4. * h * 3.14159265), db = (wave(second, v + h) - wave(second, v - h)) / (4. * h * 3.14159265);
  at = .5 * (wave(first, u) + wave(second, v));
  speed = .5 * length(db - da);
  eye_ = normalize(cameraPosition - at);
  vec3 s = cross(da + db, eye_);
  side_ = s / max(length(s), 1e-5);
  across = corner.y;
  float r = thick * (age > 0. ? .32 : 1.);
  gl_Position = projectionMatrix * viewMatrix * vec4(at + r * across * side_, 1);
}
