/* A lens on the globe, in two steps: the wave in its window, and the first half of a Fourier transform. A
   lens turns the direction of a wave into a place: that is all it does, and all that is done here. */
uniform sampler2D wave;  /* the response by the angle from the flash */
uniform sampler2D before; /* the first step */
uniform int first;
uniform vec3 aim;        /* cosine and sine of the angle of the lens from the flash, and its radius */
uniform float pitch;
uniform vec2 size;       /* columns of the image, and samples across the window */
out vec4 colour;
const float PI = 3.14159265;

vec2 response(float cosine) {
  float at = acos(clamp(cosine, -1.0, 1.0)) / PI * float(textureSize(wave, 0).x - 1);
  int i = int(at);
  return mix(texelFetch(wave, ivec2(i, 0), 0).xy, texelFetch(wave, ivec2(i + 1, 0), 0).xy, at - float(i));
}

void main() {
  if (first == 1) {
    /* A place in the window, by its distance and direction from the middle; x points to the flash. */
    vec2 p = (gl_FragCoord.xy / size.y * 2.0 - 1.0) * aim.z;
    float r = max(length(p), 1e-6), share = r / aim.z;
    float open = share < 1.0 ? pow(cos(0.5 * PI * share), 2.0) : 0.0;
    colour = vec4(open * response(cos(r) * aim.x + sin(r) * aim.y * p.x / r), 0, 0);
    return;
  }
  float s = gl_FragCoord.x * 2.0 / size.x - 1.0;
  vec2 sum = vec2(0);
  for (int i = 0; i < int(size.y); i++) {
    float turn = pitch * s * aim.z * ((float(i) + 0.5) * 2.0 / size.y - 1.0);
    vec2 v = texelFetch(before, ivec2(i, int(gl_FragCoord.y)), 0).xy, e = vec2(cos(turn), sin(turn));
    sum += vec2(v.x * e.x - v.y * e.y, v.x * e.y + v.y * e.x);
  }
  colour = vec4(sum / size.y, 0, 0);
}
