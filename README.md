# Planckscape

![The 31 pictures of the atlas](docs/atlas.jpg)

An atlas of quantum spacetimes: exact, interactive pictures of black holes, strings, spin foams, topology,
holography and quantum geometry, computed in the browser.

**Live version:** https://samwhittington.github.io/planckscape/, with a tour of one minute.

## What it shows

Each view has one thing in the hand: a black hole to fall into, a curve to draw, a mass to change. Its page says
what one sees, how sure it is, and where the picture cheats. Each also carries its tests: published numbers that
are computed again on the visitor's own machine. The address of the page holds the whole state, and the key S saves the
picture with that address, 7680 pixels wide.

_Black holes_

- **The black hole.** A rotating, charged hole with its disc, before the real night sky. Unfold its ring of light, in
  which the whole sky appears again and again.
- **Fly the Penrose diagrams.** Twenty-one spacetimes, each with the sky that one sees there and its map. Fall through a
  charged hole into the next universe, along the axis of a rotating one, through a wormhole, or watch a wave collapse almost to a
  black hole.
- **Hawking’s radiation.** Follow a particle that leaves a hole back in time, to the short waves of empty space from which the
  horizon made it, and count how many there are.
- **Black holes in company.** Any number of charged holes at rest, and the shadows of their shadows.
- **The merger.** Charged holes in a shrinking universe, and a small hole that falls through a large one. Between four
  holes a piece of horizon is born in empty space.
- **Liquid horizons.** Spinning holes in very many dimensions, thrown at each other: they fuse, turn as bars, or tear.
- **Vases in a black hole.** Marginally trapped surfaces that fold, loop and close at exact heights.

_Strings_

- **Two curves, one string.** Draw two closed curves on a sphere: they are the exact motion of a string, and where they
  cross it cracks.
- **The fuzzball.** Draw a closed curve: it is a string, and its exact spacetime has no horizon.
- **Twenty-four branes.** Drag the seven-branes of a string theory, and the sphere between them takes its true shape; brought
  together it is a cube.
- **A Ricci-flat K3.** Pull at a quartic surface: its metric, for which no formula is known, is found while you pull.
- **Counting a black hole.** The exact number of states on every tile of the vacua of the heterotic string.
- **Threads of a Calabi-Yau.** A particle exists where a thread runs from zero to zero.

_Loops and foams_

- **The egg and the ocean.** All shapes of a quantum tetrahedron, its quantised volumes, and its 6j symbols.
- **The restless grain.** A grain of space whose faces keep their areas and which its own volume sets in motion; its twin
  begins a millionth away, and strays.
- **The spin foam.** Soap bubbles that fill a closed universe, and a sum over spins that does not feel them move.
- **Around a hinge.** Atoms of spacetime round one triangle: the sum over its hidden spin cancels as space bends.
- **Collapse and bounce.** Fall with a star that turns instead of ending, and leave through a white hole.

_Topology_

- **The knotted universe.** A closed space whose only matter is one knotted particle, from saddle through flat to
  sphere, with its exact quantum amplitude.
- **Bubbles of an instanton.** Between golden beads hang real spheres of a four-dimensional space. Let two touch, and one
  vanishes.
- **The loom.** Sew surfaces from pairs of pants, and read what four theories count on them, however they are cut.

_Holography_

- **The holographic camera.** A globe carries the ripples of a quantum system. Hold a lens to it, and the ring of light
  round a black hole appears inside.
- **Entanglement films.** Lay regions on a table, and films of least area rise over them into hyperbolic space. Near enough,
  they snap into one; threads of light can prove one the least.
- **Space from chords.** Hundreds of chords thrown into a disc: those between two points are a distance.
- **The carpentry of a wormhole.** A plane cuts a glass hyperboloid, and a kick lets a message through.

_Chance and the beginning_

- **The rope.** The birth of the universe as one integral over a landscape. Its path slides, falls apart and hangs over
  passes, and its value does not change.
- **A sphere sewn from two trees.** Two random trees zipped together are a sphere, tiled exactly by squares.
- **The gem.** A random surface of two-dimensional gravity, seen without distortion as the skin of a cut stone.
- **The necklace.** A universe of tetrahedra fluctuates, and falls apart into loose beads as gravity weakens.
- **The flow of theories.** Every point is a theory of gravity, and threads of silk show how it changes with scale. Sixty
  powers of ten further down our universe turns.
- **Atoms of spacetime.** A lattice of events betrays who is at rest, a random cloud does not; and random orders that
  freeze.

## How it is made

- **Physics is written once.** What the graphics card draws and what the tests check is the same TypeScript, printed as
  GLSL by a small compiler (`src/kernel`).
- **Numbers come from elsewhere.** `oracles/` holds independent programs, written from the literature, whose results
  the code must meet: in Node, on the card, and in the pixels of the picture.
- **Every picture is a mean of dozens of samples,** in linear light, at the resolution that the machine manages.
- It needs a browser with WebGL2: Chrome, Edge, Firefox or Safari of the last few years.

`docs/making-a-view.md` tells how a view is built and what it must satisfy.

## Development

```sh
npm ci
npm run dev        # http://localhost:5311
npm test           # numbers, in Node
npm run test:gpu   # numbers and pictures on the graphics card, in three engines
npm run test:e2e   # everything a visitor can do, in four browsers
npm run test:ci    # what GitHub runs, on a clean checkout
```

## Sources

Every claim in the atlas names its paper. The sky is the Milky Way panorama of ESO/S. Brunier (CC BY 4.0) with the 9096
stars of the Bright Star Catalogue.

A sister of the [Kac-Moody Atlas](https://samwhittington.github.io/Extended-Kac-Moody-Atlas/).

## Licence

Released under the GNU Affero General Public License v3.0. See [LICENSE](LICENSE).
