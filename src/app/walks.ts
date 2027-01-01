/** One thing through several theories: views in the order in which it is met there. */
export interface Walk {
  name: string;
  stops: readonly (readonly [view: string, as: string])[];
}

export const WALKS: readonly Walk[] = [
  {
    name: 'The tetrahedron',
    stops: [
      ['egg', 'a grain of space'],
      ['grain', 'set in motion by its volume'],
      ['foam', 'many, glued into a universe'],
      ['hinge', 'its relative in four dimensions'],
      ['knot', 'two with corners at infinity, round a particle'],
    ],
  },
  {
    name: 'The black hole',
    stops: [
      ['black-hole', 'as it looks'],
      ['penrose', 'with all of its space and time on one map'],
      ['radiation', 'as it shines'],
      ['vases', 'from inside'],
      ['company', 'held by another'],
      ['counting', 'counted'],
      ['fuzzball', 'without a horizon'],
      ['bounce', 'turned back by loops'],
      ['liquid', 'as a liquid'],
      ['globe', 'on a globe'],
    ],
  },
  {
    name: 'The soap film',
    stops: [
      ['foam', 'a sum over spins'],
      ['bubbles', 'spheres of a four-dimensional space'],
      ['films', 'entanglement as an area'],
    ],
  },
  {
    name: 'The curve that is a world',
    stops: [
      ['fuzzball', 'one curve: a space without a horizon'],
      ['strings', 'two curves: a string'],
      ['carpentry', 'a crease: the way through a wormhole'],
    ],
  },
  {
    name: 'The sum over shapes',
    stops: [
      ['loom', 'surfaces from pants'],
      ['chords', 'a disc of chords'],
      ['trees', 'a sphere from two trees'],
      ['gem', 'one as the skin of a stone'],
      ['necklace', 'a universe of tetrahedra'],
      ['flow', 'the fixed point that such universes look for'],
    ],
  },
  {
    name: 'The first moment',
    stops: [
      ['rope', 'one integral'],
      ['bounce', 'a star that turns instead of ending'],
      ['necklace', 'a universe that fluctuates'],
    ],
  },
];
