/* Where a pixel lies in the picture. The space that the panel leaves free is 2 units across at its
   narrower side, and (0, 0) is its middle. */
uniform vec3 lens;
vec2 place() { return (gl_FragCoord.xy - lens.xy) * lens.z; }
