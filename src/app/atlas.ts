import type { Card, View } from './view';

const cards = import.meta.glob<Card>('../views/*/card.ts', { eager: true, import: 'default' });
const views = import.meta.glob<View>('../views/*/view.ts', { import: 'default' });
const posters = import.meta.glob<string>('../views/*/poster.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export interface Entry extends Card {
  /** The name of the view's folder, and of the view in addresses. */
  id: string;
  load: () => Promise<View>;
  poster?: string;
}

/** All views, in the order of the atlas. A folder in views/ is all that a view needs to be here. */
export const ATLAS: Entry[] = Object.entries(cards)
  .map(([path, card]) => {
    const folder = path.replace('/card.ts', '');
    return {
      ...card,
      id: folder.split('/').at(-1)!,
      load: views[`${folder}/view.ts`],
      poster: posters[`${folder}/poster.webp`],
    };
  })
  .sort((a, b) => a.order - b.order);

export const entry = (id: string): Entry | undefined => ATLAS.find((e) => e.id === id);
