declare module '*.glsl' {
  const shader: string;
  export default shader;
}
declare module '*?glsl' {
  const kernels: string;
  export default kernels;
}
