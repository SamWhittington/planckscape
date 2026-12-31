declare module '*.glsl' {
  const shader: string;
  export default shader;
}
declare module '*?glsl' {
  const kernels: string;
  export default kernels;
}
/** Text with formulas, made into HTML when the tool is built: see kernel/prose.ts. */
declare function md(text: TemplateStringsArray): string;
