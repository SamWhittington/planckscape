const posters = import.meta.glob<string>('../views/*/poster.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export default function Poster({ id, thumbnail = false }: { id: string; thumbnail?: boolean }) {
  const src = posters[`../views/${id}/poster.webp`];
  if (!src) return null;
  return <img src={src} alt="" {...(thumbnail && { width: 320, height: 200, loading: 'lazy' })} />;
}
