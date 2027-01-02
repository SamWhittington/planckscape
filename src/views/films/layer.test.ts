import { Scene, type DataTexture, type InstancedBufferGeometry, type Mesh, type RawShaderMaterial } from 'three'; // prettier-ignore
import { expect, test } from 'vitest';
import { regionOf, SIZE } from './curve';
import { films } from './film';
import { Layer } from './layer';

const disc = (x: number, y: number, r: number) => [x, y, ...new Array<number>(SIZE - 2).fill(r)];
const lists = [disc(-0.78, 0, 0.7), disc(0.78, 0, 0.7)];
const regions = lists.map((list) => regionOf(list));
const made = () => {
  const scene = new Scene();
  const layer = new Layer(scene, { value: 0 }, {}, 1);
  const [film, , threads] = scene.children as Mesh<InstancedBufferGeometry, RawShaderMaterial>[];
  layer.goal = layer.seen = 1;
  return {
    layer,
    /** Where the corners are seen. */
    places: () => Float32Array.from((film.material.uniforms.points.value as DataTexture).image.data as Float32Array), // prettier-ignore
    /** How closely each thread runs to its neighbours. */
    crowd: () => Array.from({ length: 260 }, (_, t) => threads.geometry.getAttribute('root').getW(t)), // prettier-ignore
  };
};

test('a dome goes with the region over which it stands, also if that is the only one found', () => {
  const { layer, places } = made();
  const { apart } = films(lists[0], lists[1], false);
  layer.lay([apart[1]], regions);
  layer.pose(regions);
  const before = places();
  const moved = (k: number) => regions.map((r, i) => (i === k ? regionOf(disc(i ? 0.9 : -0.9, 0, 0.7)) : r)); // prettier-ignore
  layer.pose(moved(0));
  expect(places()).toEqual(before);
  layer.pose(moved(1));
  const count = apart[1].places.length / 3;
  for (let i = 0; i < count; i++) expect(places()[4 * i] - before[4 * i]).toBeCloseTo(0.12, 5);
});

test('threads have the colours of the film that was found last, also while it glides', () => {
  const { layer, crowd } = made();
  const { apart } = films(lists[0], lists[1], false);
  layer.lay(apart, regions);
  layer.show(1, 1);
  layer.pose(regions);
  expect(Math.max(...crowd())).toBeLessThan(0.1);
  layer.glide(apart.map((f) => ({ ...f, bend: f.bend.map(() => 1.5) })), regions, regions); // prettier-ignore
  layer.pose(regions);
  for (const x of crowd()) expect(x).toBeCloseTo(1.5, 6);
});
