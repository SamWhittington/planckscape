/** What is said of each spacetime. */
import { claim, type Chapter } from '../../app/view';
import type { S } from './spaces';

const unstable = claim(
  md`
The smallest disturbance grows without bound at the inner horizon of a charged or rotating hole, and the tunnel behind it is not expected in nature
  `,
  'established',
  md`
Poisson and Israel 1990, [doi:10.1103/PhysRevD.41.1796](https://doi.org/10.1103/PhysRevD.41.1796); Van de Moortel [1704.05790]; Dafermos and Luk [1710.01722]
  `,
);

const hole: Chapter = {
  name: 'A black hole, for ever',
  by: 'Schwarzschild 1916, Kruskal 1960',
  line: 'A hole that was never born. Its full map holds two universes, and no way from one to the other.',
  mathematics: 'exact',
  physics: 'established',
  standing: md`
An exact solution of Einstein’s equations. Real holes are born from stars, so the lower half of the map and the other universe are not expected in nature.
  `,
  cheats: md`
What the singularity of a white hole would send out is not known: it is shown as a dull red wall.
  `,
  about: md`
    A place is inside the black hole when both of its rays upwards end on the {red|singularity}. That line lies flat because it is a moment and not a place: once inside you can steer, but you cannot miss it.

    Fall in and turn round. A part of your sky is now that of the other universe. Somebody from there can meet you here, and neither of you can tell anyone outside.
  `,
  claims: [
    claim(
      md`
The solution for a mass alone in empty space has a greatest extension, with two universes, a black hole and a white one
      `,
      'theorem',
      md`
Kruskal 1960, [doi:10.1103/PhysRev.119.1743](https://doi.org/10.1103/PhysRev.119.1743)
      `,
    ),
  ],
};

const star: Chapter = {
  name: 'A star collapses',
  by: 'Oppenheimer and Snyder 1939',
  line: 'The same hole, but born. The star covers the white hole and the other universe: they never were.',
  mathematics: 'exact',
  physics: 'established',
  standing: md`
Exact for dust without pressure. That a horizon forms agrees with all holes that are observed; the singularity is a statement of the theory alone.
  `,
  cheats: md`
The surface shines like a star of 5800 K, with a grain drawn by hand. The star stops you: its inside is in the diagram, but there is no view from there.
  `,
  about: md`
    The brown part is the star, a ball of dust that falls freely. The {gold|horizon} begins as a point in its centre, long before the surface gets there, and grows outwards.

    From outside you never see the surface cross it. Its light comes later and later, and redder by the factor $e$ in every $4M$ of time. In the window the middle goes dark first: there the surface runs away from you fastest.
  `,
  claims: [
    claim(
      md`
A ball of dust that collapses leaves a black hole, whose horizon starts in its centre before the surface has crossed it
      `,
      'theorem',
      md`
Oppenheimer and Snyder 1939, [doi:10.1103/PhysRev.56.455](https://doi.org/10.1103/PhysRev.56.455)
      `,
    ),
    claim(
      md`
Once light cannot escape from some closed surface, a fall somewhere must end, however uneven the star
      `,
      'theorem',
      md`
Penrose 1965, [doi:10.1103/PhysRevLett.14.57](https://doi.org/10.1103/PhysRevLett.14.57)
      `,
    ),
  ],
};

const charged: Chapter = {
  name: 'A charged hole',
  by: 'Reissner 1916, Nordström 1918',
  line: 'Two horizons, a singularity that you can avoid, and a door to the next universe.',
  mathematics: 'exact',
  physics: 'toy',
  standing: md`
Exact, and not to be trusted beyond the inner horizon, where the smallest disturbance grows without bound. Real holes lose almost all their charge.
  `,
  cheats: md`
The black band in the view is not empty: its light winds through world after world without end. The blue light that piles up at the inner horizon is left out.
  `,
  about: md`
    Here the {red|singularity} stands upright: it is a place, and it pushes you away. A free fall turns round before it and comes out of a white hole, in a universe that is not ours.

    The inner {gold|horizon} is the edge of prediction. Behind it light arrives from the singularity, and nothing in our universe decides what that light brings. Slide the charge up to the mass, and beyond it.
  `,
  claims: [
    claim(
      md`
The charged hole goes on for ever through white holes into other universes, as an endless tower
      `,
      'theorem',
      md`
Graves and Brill 1960, [doi:10.1103/PhysRev.120.1507](https://doi.org/10.1103/PhysRev.120.1507)
      `,
    ),
    unstable,
  ],
};

const extremal: Chapter = {
  ...charged,
  name: 'As much charge as mass',
  by: 'the extremal hole of Reissner and Nordström',
  line: 'The two horizons are one, and the black region between them is gone.',
  standing: md`
Exact. That matter can really reach this state in a finite time was long denied, and has been shown for special matter.
  `,
  about: md`
    Here radius never becomes time. The {gold|horizon} is cold: its temperature is zero, and from outside it lies infinitely deep.

    These are the holes whose quantum states string theory can count exactly. See _Counting a black hole_ for their number.
  `,
  claims: [
    claim(
      md`
At this charge the greatest extension is a single column of universes
      `,
      'theorem',
      md`
Carter 1966, [doi:10.1016/0031-9163(66)90515-4](https://doi.org/10.1016/0031-9163%2866%2990515-4)
      `,
    ),
    claim(
      md`
Charged matter can collapse to an extremal hole in a finite time
      `,
      'theorem',
      md`
Kehle and Unger [2211.15742]
      `,
    ),
  ],
};

const bare: Chapter = {
  ...charged,
  name: 'More charge than mass',
  by: 'the same solution, overcharged',
  line: 'No horizon at all. The singularity is bare, and the sky shines past it.',
  standing: md`
Exact as a formula. No process is known that makes it, and Penrose’s cosmic censorship says that there is none.
  `,
  cheats: md`
Nothing beyond what holds for all of them.
  `,
  about: md`
    There is no dark disc. Near the centre gravity pushes, so that light is turned back, and you see the whole sky once more in a small bright disc, mirrored.

    Lower the charge towards the mass and watch it shrink. At the same charge a {gold|horizon} closes over it.
  `,
  claims: [
    claim(
      md`
Nature hides every singularity behind a horizon
      `,
      'conjecture',
      md`
Penrose 1969, [Riv. Nuovo Cimento 1, 252](https://ui.adsabs.harvard.edu/abs/1969NCimR...1..252P); Landsman [2205.01680]
      `,
    ),
  ],
};

const kerr: Chapter = {
  name: 'A rotating hole, along its axis',
  by: 'Kerr 1963, Carter 1966',
  line: 'The singularity is a ring. Along the axis you can fly through it, to where the radius is negative.',
  mathematics: 'exact',
  physics: 'established',
  standing: md`
Outside, this is the geometry of the holes that we observe. Within the inner horizon it is unstable, as with charge.
  `,
  cheats: md`
You can move along the axis only. The ring is drawn with a thickness that it does not have.
  `,
  about: md`
    A flat diagram can be exact only where nothing turns, and round a rotating hole that is the axis. So you fly along it; but all the light in your window is followed through the whole space.

    Behind the ring gravity pushes outwards, and there are ways that lead back in time. If you are too slow the hole throws you back before the ring. Once through, turn round and look at it.
  `,
  claims: [
    claim(
      md`
On the axis the diagram of the rotating hole is a lattice without singularities, in which one can pass through the ring
      `,
      'theorem',
      md`
Carter 1966, [doi:10.1103/PhysRev.141.1242](https://doi.org/10.1103/PhysRev.141.1242), and 1968, [doi:10.1103/PhysRev.174.1559](https://doi.org/10.1103/PhysRev.174.1559)
      `,
    ),
    unstable,
  ],
};

const flat: Chapter = {
  name: 'Flat space',
  by: 'Minkowski 1908, Penrose 1963',
  line: 'All of space and time on one page. Learn to read the map here.',
  mathematics: 'exact',
  physics: 'observed',
  standing: md`
The space of special relativity, which every experiment without gravity has confirmed.
  `,
  cheats: md`
Nothing beyond what holds for all of them.
  `,
  about: md`
    The dashed edge is the centre. Light ends on the {blue|upper edge}; whoever is slower, however little, ends in the corner at the top.

    Push ahead a few times. The stars gather before you and turn blue, and your path leans towards 45 degrees without ever reaching it.
  `,
  claims: [
    claim(
      md`
All of flat space and time fits into a finite piece, in which light keeps its direction
      `,
      'theorem',
      md`
Penrose 1963, [doi:10.1103/PhysRevLett.10.66](https://doi.org/10.1103/PhysRevLett.10.66)
      `,
    ),
  ],
};

const growing: Chapter = {
  name: 'de Sitter space',
  by: 'de Sitter 1917',
  line: 'Space that grows for ever. Every traveller is alone within a horizon of their own.',
  mathematics: 'exact',
  physics: 'established',
  standing: md`
Exact for empty space with a cosmological constant. Our own universe is on its way to this.
  `,
  cheats: md`
The stars are painted on the infinite past, in the colours in which somebody at rest in the middle sees them. Lanterns, if they are switched on, go with space as it grows, and new ones are lit all the time.
  `,
  about: md`
    The {blue|upper and lower edges} are the distant future and past: moments, and all of space at each. Two travellers who drift apart end in different places of the upper edge, and can never meet again.

    Push outwards and cross the {gold|horizon}, at the radius 10. Nothing marks the place. It has a temperature all the same, as the horizon of a hole has.
  `,
  claims: [
    claim(
      md`
The horizon of an observer in de Sitter space has a temperature and an entropy, as that of a black hole
      `,
      'established',
      md`
Gibbons and Hawking 1977, [doi:10.1103/PhysRevD.15.2738](https://doi.org/10.1103/PhysRevD.15.2738)
      `,
    ),
  ],
};

const walled: Chapter = {
  name: 'Anti-de Sitter space',
  by: 'the home of holography',
  line: 'Infinite, but with a wall. Light reaches it and returns in a finite time.',
  mathematics: 'exact',
  physics: 'toy',
  standing: md`
Exact, with a cosmological constant of the sign that our universe does not have.
  `,
  cheats: md`
The stars are painted on the wall.
  `,
  about: md`
    The {blue|edge} stands upright: here infinity is a place, at which something has to be decided. In holography a whole quantum theory without gravity lives there.

    Let go and count: every free fall comes back through the centre after the same time, π times the radius of curvature, however far out it began. Switch on the lanterns, which are all let go together, and watch them meet.
  `,
  claims: [
    claim(
      md`
Quantum gravity in this space is the same theory as one without gravity on its wall
      `,
      'conjecture',
      md`
Maldacena [hep-th/9711200]
      `,
    ),
  ],
};

const island: Chapter = {
  name: 'A hole in a growing universe',
  by: 'Kottler 1918',
  line: 'A black hole within and a cosmic horizon without, in a chain that has no end.',
  mathematics: 'exact',
  physics: 'established',
  standing: md`
Exact. Every hole of our universe will look like this from afar, once the galaxies have gone.
  `,
  cheats: md`
The stars are painted on the infinite past.
  `,
  about: md`
    At one radius the pull of the hole and the growth of space cancel. You begin a little outside of it, and go inwards. Push yourself out in time, and instead of the {red|singularity} the endless {blue|future} awaits you.

    The diagram repeats to both sides. Its pieces may all be different, or the same again and again: the equations do not say. At $\Lambda=1/(9M^2)$ the two horizons would meet.
  `,
  claims: [
    claim(
      md`
Between the two horizons somebody at rest exists only at one radius
      `,
      'theorem',
      md`
Gibbons and Hawking 1977, [doi:10.1103/PhysRevD.15.2738](https://doi.org/10.1103/PhysRevD.15.2738)
      `,
    ),
  ],
};

const twins: Chapter = {
  name: 'Two walls, one hole',
  by: 'the eternal hole of anti-de Sitter space',
  line: 'Two quantum theories, and a hole between them that may be nothing but their entanglement.',
  mathematics: 'exact',
  physics: 'proposal',
  standing: md`
The geometry is exact. That entanglement makes it is a conjecture, with strong support for this space and little for ours.
  `,
  cheats: md`
The stars are painted on the walls.
  `,
  about: md`
    In holography each {blue|wall} carries a quantum theory. The pair of them, entangled, is this hole. Its two sides touch within, though no signal can cross from one to the other.

    The {red|singularities} and the walls cannot both be straight. That is real: light that is sent inwards from both walls at the middle moment meets the singularity before it meets itself.
  `,
  claims: [
    claim(
      md`
Two entangled copies of a quantum theory are the eternal hole of anti-de Sitter space
      `,
      'conjecture',
      md`
Maldacena [hep-th/0106112]; Maldacena and Susskind [1306.0533]
      `,
    ),
    claim(
      md`
In more than three dimensions its diagram is not a square
      `,
      'theorem',
      md`
Fidkowski, Hubeny, Kleban and Shenker [hep-th/0306170]
      `,
    ),
  ],
};

const cosmos: Chapter = {
  name: 'Our own universe',
  by: 'with the numbers of Planck 2018',
  line: 'From the first light to the distant future, with the edge of what we see and of what we can ever reach.',
  mathematics: 'numerical',
  error: 'times and distances to five digits',
  physics: 'observed',
  standing: md`
The standard model of cosmology, fitted to the background light. What was before the first instants is open.
  `,
  cheats: md`
The galaxies stand where chance has put them, far too large and too few, and do not age. The glow is shown brighter as it fades. The unevenness of the glow is shown ten thousand times too strong. Time runs the faster the older space is.
  `,
  about: md`
    The {red|lower edge} is the beginning: a moment, everywhere at once. Your light cone cuts a finite piece out of it, and of what lies beyond you see nothing yet. Just above it space became clear; its glow is the end of every line of sight, and fades as space grows.

    The {blue|upper edge} lies at a finite height, for space will grow ever faster. So there are galaxies in your window whose light of today will never arrive.
  `,
  claims: [
    claim(
      md`
Light reaches us from places that are now 46 billion light years away, and what happens today beyond 17 billion will never be seen
      `,
      'observed',
      md`
Planck [1807.06209]; Davis and Lineweaver [astro-ph/0310808]
      `,
    ),
  ],
};

const evaporation: Chapter = {
  name: 'A hole that evaporates',
  by: 'after Hawking 1975',
  line: 'The diagram of the information paradox: the hole ends, and its singularity is no part of what follows.',
  mathematics: 'numerical',
  error: 'the last ray that escapes is known to five digits',
  physics: 'contested',
  standing: md`
Evaporation follows from quantum fields on a fixed space; nobody has seen it. What happens at the last moment is not known, and there the diagram is a guess.
  `,
  cheats: md`
The hole loses its mass far too fast, so that you can see the end. The radiation that goes out is left out, with the mass that it carries. The light that falls in has a faint gold glow, which it would not show.
  `,
  about: md`
    {gold|Light} falls in and makes a hole; the hole loses its mass and is gone. What lies above is flat again, with a centre of its own.

    Whoever crossed the {gold|horizon} has met the {red|singularity}. If nothing of them comes out with the radiation, the future does not know the past. Newer calculations of the entropy of that radiation suggest that all of it does come out [2006.06872]. The dashed line is the edge of prediction.
  `,
  claims: [
    claim(
      md`
A black hole radiates as if it were hot, and loses its mass
      `,
      'established',
      md`
Hawking 1975, [doi:10.1007/BF02345020](https://doi.org/10.1007/BF02345020)
      `,
    ),
    claim(
      md`
This is the diagram of a hole that forms and is gone
      `,
      'contested',
      md`
computed as by Schindler, Aguirre and Kuttner [1907.04879]
      `,
    ),
  ],
};

const wave: Chapter = {
  name: 'On the edge of collapse',
  by: 'Choptuik 1993',
  line: 'One wave, and one dial. Just below the threshold its curvature climbs in echoes, and lets go.',
  mathematics: 'numerical',
  error: 'the curvature to 2 %, of 1100 cells along each line of light',
  physics: 'toy',
  standing: md`
Einstein’s equations for a massless field in perfect spheres, solved here and now. The dial has to be set exactly: nature does not do that by itself.
  `,
  cheats: md`
The wave is drawn in gold, and fades with its redshift; in truth it would be dark. The grid resolves about one echo and a half.
  `,
  about: md`
    Above the threshold a hole forms; below it the wave goes through itself and leaves. In between the field repeats itself on scales 31 times smaller, again and again.

    That a singularity can be bare, if the dial is set exactly, made Hawking pay a bet in 1997. Bring the distance down and watch the knot in the diagram tighten.
  `,
  claims: [
    claim(
      md`
Close to the threshold the curvature grows as a power of the distance from it, with a wiggle that is the same for every shape of the wave
      `,
      'numerical',
      md`
Choptuik 1993, [doi:10.1103/PhysRevLett.70.9](https://doi.org/10.1103/PhysRevLett.70.9); Gundlach and Martín-García [0711.4620]
      `,
    ),
  ],
};

const sight: Chapter = {
  ...wave,
  name: 'In plain sight, or hidden?',
  by: 'a simplified simulation, inspired by Horowitz and Santos, and by OpenAI',
  line: 'A wave collapses, and we see the peak of it. A second wave, of strength b, may make a black hole, and may hide that peak.',
  standing: md`
What you see is a simplification, and no evidence for the two works that inspired it. Gary Horowitz and Jorge Santos report strong numerical evidence, in a paper that is to appear on arXiv. OpenAI presents a proof, written by an AI model: it says that Lean has checked the main theorems, and its catalogue of formal proofs gives the review as “unchecked”. On 2 January 2027 we knew of no independent confirmation of either.
  `,
  cheats: md`
Ours is one field in a perfect sphere, and its strength is set by hand; both works report that no such tuning is needed, and OpenAI’s has no matter at all. All the curvature that one can see here is finite; only inside the black hole, if there is one, does it grow without end. In both works the time of those far away comes to an end; here it goes on, and so their diagrams differ from this one. The wave is drawn in gold; in truth it would be dark.
  `,
  about: md`
    Penrose guessed in 1969 that every singularity of a collapse is hidden in a black hole. Exceptions have been known since the 1990s, but they need a dial that is set exactly. What is new is that no dial seems to be needed.

    Two works report this. Gary Horowitz and Jorge Santos find it in gravity with two scalar fields, by computation; OpenAI claims a proof for gravitational waves alone. In both, a singularity forms and no black hole with it. Far away the last light arrives after a finite time, and what comes then nobody can predict.

    Here you can watch something simpler, inspired by their work. One field falls in on itself, just too weak for a black hole: Choptuik found in 1993 how to tune it. Its curvature climbs to a peak, and lets go. The {gold|peak} is finite, so this is no naked singularity, and Penrose’s guess is safe here. Wait in the window for the flash.

    Then move b. A second wave, which comes too late to change the peak, is an idea from OpenAI’s sixth paper. Below 0.04 it makes no black hole. Up to 0.10 it makes one, and the light of the peak, the dashed line, still gets away. Above that the peak is hidden.
  `,
  claims: [
    claim(
      md`
Strong numerical evidence: in gravity with two scalar fields, a nonlinear sigma model, a naked singularity forms from smooth data, also from data nearby, and no black hole hides it
      `,
      'numerical',
      md`
Gary T. Horowitz and Jorge E. Santos, “Evidence for a violation of weak cosmic censorship in four dimensions”, to appear on arXiv in January 2027
      `,
    ),
    claim(
      md`
A claimed proof: an open set of gravitational waves collapses without a black hole, and light from unbounded curvature reaches the whole sky
      `,
      'contested',
      md`
OpenAI, [Vacuum gravitational collapse I](https://github.com/openai/math/tree/main/preprints/Vacuum-gravitational-collapse-I-Failure-of-weak-and-strong-cosmic-censorship-in-vacuum-December-30-2026), theorem A, 2026; not confirmed by others when we looked on 2 January 2027
      `,
    ),
    claim(
      md`
A claimed proof: a late gravitational wave makes a black hole at one strength, and hides the singularity only at a greater one
      `,
      'contested',
      md`
OpenAI, [Vacuum gravitational collapse VI](https://github.com/openai/math/tree/main/preprints/Vacuum-gravitational-collapse-VI-Black-hole-formation-and-the-concealment-of-vacuum-singularities-December-30-2026), theorem A, 2026; not confirmed by others when we looked on 2 January 2027
      `,
    ),
    claim(
      md`
With exact tuning a scalar field forms a naked singularity, and the smallest disturbance can undo it
      `,
      'theorem',
      md`
Christodoulou 1994, [doi:10.2307/2118619](https://doi.org/10.2307/2118619), and 1999, [doi:10.2307/121023](https://doi.org/10.2307/121023); found on a computer by Choptuik 1993, [doi:10.1103/PhysRevLett.70.9](https://doi.org/10.1103/PhysRevLett.70.9)
      `,
    ),
    claim(
      md`
Here too there are strengths b at which a black hole forms and does not hide the peak. This only looks like the sixth paper. Here the peak is finite and long over when the second wave closes the hole; there the last light arrives in each direction at a time of its own, and the hole begins along an arc of the sky
      `,
      'numerical',
      md`
this program; its collapse agrees with Garfinkle’s scheme [gr-qc/9412008] in oracles/penrose.py. For theirs: OpenAI, paper VI, section 1.2
      `,
    ),
  ],
};

const pour: Chapter = {
  name: 'Light that falls too slowly',
  by: 'Papapetrou 1985, in the space of Vaidya',
  line: 'Pour light into one point at less than a sixteenth, and the point is seen.',
  mathematics: 'numerical',
  error: 'the first ray from the singularity to 1 %',
  physics: 'toy',
  standing: md`
Exact for light without waves that falls in perfect spheres: a known exception to censorship, but not what happens in general.
  `,
  cheats: md`
What the bare moment would send out is not known: the red where its rays arrive is a mark. The light that falls in has a faint gold glow, which it would not show.
  `,
  about: md`
    The {red|singularity} begins at one moment. If the light comes slowly, rays leave that moment for ever after, and in the diagram the one point opens into a line.

    The dashed line is the first such ray, and the edge of prediction. Move the dial across $1/16$: the {gold|horizon} closes over it.
  `,
  claims: [
    claim(
      md`
Light whose mass grows as $\mu v$ leaves a singularity bare if $\mu$ is at most $1/16$
      `,
      'theorem',
      md`
Papapetrou 1985, in A Random Walk in Relativity and Cosmology; Singh and Vaz [gr-qc/0002018]
      `,
    ),
  ],
};

const tiled: Chapter = {
  name: 'Where prediction fails',
  by: 'a charged hole in a growing universe',
  line: 'Three horizons, and a diagram that tiles the plane. Here strong censorship is truly in doubt.',
  mathematics: 'exact',
  physics: 'contested',
  standing: md`
Found for weak waves round holes of nearly the greatest charge. It does not touch the holes that we observe, which have hardly any.
  `,
  cheats: md`
The disturbance at the inner horizon is left out.
  `,
  about: md`
    Near the inner {gold|horizon} blue light piles up and should destroy the tunnel. But a growing universe thins every disturbance out, and close to the greatest charge the thinning wins.

    Then a traveller could cross, and beyond it the equations no longer say what happens. Fall through to a later universe.
  `,
  claims: [
    claim(
      md`
For holes of nearly the greatest charge in a growing universe, disturbances die out so fast that the inner horizon can be crossed
      `,
      'contested',
      md`
Cardoso, Costa, Destounis, Hintz and Jansen [1711.10502]
      `,
    ),
  ],
};

const throat: Chapter = {
  name: 'A wormhole',
  by: 'Ellis 1973',
  line: 'Two skies joined by a throat. No horizon, no singularity, and matter that nobody has seen.',
  mathematics: 'exact',
  physics: 'toy',
  standing: md`
Exact, but it needs matter of negative energy, of which quantum fields allow only a little and for a short time.
  `,
  cheats: md`
Nothing beyond what holds for all of them.
  `,
  about: md`
    The whole of it is one diamond, with an infinity on the left and one on the right. Fly through, and light from both reaches you.

    The ball ahead of you is no ball. It is the other sky, all of it, seen through a round window. _The carpentry of a wormhole_ shows how a little negative energy may open one.
  `,
  claims: [
    claim(
      md`
A wormhole that stays open needs matter that bends light outwards
      `,
      'theorem',
      md`
Morris and Thorne 1988, [doi:10.1119/1.15620](https://doi.org/10.1119/1.15620); Ellis 1973, [doi:10.1063/1.1666161](https://doi.org/10.1063/1.1666161)
      `,
    ),
  ],
};

const bounce: Chapter = {
  name: 'A hole that opens elsewhere',
  by: 'Simpson and Visser 2018',
  line: 'One dial from a black hole to a wormhole. In between, the centre is a moment through which you pass.',
  mathematics: 'exact',
  physics: 'proposal',
  standing: md`
Made by hand to study a question. No known matter makes this space.
  `,
  cheats: md`
Nothing beyond what holds for all of them.
  `,
  about: md`
    The sphere around you shrinks, as in any black hole, but it stops at a least size and grows again. There is no singularity: you come out in a new universe.

    At $2M$ the two {gold|horizons} meet. Beyond that the way is open in both directions, and the hole is a wormhole. Move the dial across it while you fall.
  `,
  claims: [
    claim(
      md`
One family of spaces leads from Schwarzschild’s hole over holes without singularity to a wormhole
      `,
      'exact',
      md`
Simpson and Visser [1812.07114]
      `,
    ),
  ],
};

const core: Chapter = {
  name: 'A hole with nothing wrong inside',
  by: 'Hayward 2005',
  line: 'It forms, traps light, and dissolves. Its diagram is that of flat space.',
  mathematics: 'numerical',
  error: 'the boundary of the trapped region to 1 %',
  physics: 'proposal',
  standing: md`
Made by hand: the core stands for an unknown quantum theory. Such a core has an inner horizon, and that may make it unstable.
  `,
  cheats: md`
The hole loses its mass far too fast, and the radiation is left out. The light that falls in has a faint gold glow, which it would not show.
  `,
  about: md`
    In the {red|shaded part} light cannot move outwards. But it closes again. Nothing is trapped for ever, and no information is lost: a horizon in the strict sense never exists here.

    That is one way out of the paradox, if quantum gravity makes the core. Fall to the centre and wait.
  `,
  claims: [
    claim(
      md`
A hole with a smooth core can form and vanish without a singularity and without an event horizon
      `,
      'proposal',
      md`
Hayward [gr-qc/0506126]
      `,
    ),
  ],
};

const loops: Chapter = {
  name: 'The quantum hole of loops',
  by: 'Lewandowski, Ma, Yang and Zhang 2022',
  line: 'If space has a least volume, the star bounces, and the hole opens into a white one.',
  mathematics: 'exact',
  physics: 'proposal',
  standing: md`
It follows from a model of a dust ball in loop quantum cosmology, not from the full theory. For a real hole the effect is smaller than here by dozens of powers of ten.
  `,
  cheats: md`
The dust is left out, and with it the edge at which it covers the innermost part. The inner horizon may be unstable, as with charge.
  `,
  about: md`
    The correction to gravity grows as $1/r^4$, and pushes. So there is an inner {gold|horizon}, as with charge, and a way through.

    In the full solution a ball of dust fills the core: it falls, turns at a greatest density, and comes out in a later universe. _Collapse and bounce_ shows that ball.
  `,
  claims: [
    claim(
      md`
Outside of a ball of dust that bounces, $f=1-2M/r+\alpha M^2/r^4$
      `,
      'exact',
      md`
Lewandowski, Ma, Yang and Zhang [2210.02253]
      `,
    ),
  ],
};

const ALL = { hole, star, kerr, flat, growing, walled, island, twins, cosmos, evaporation, pour, tiled, throat, core, loops }; // prettier-ignore

/** What is told of the spacetime of a state. */
export const chapter = (s: S): Chapter => {
  if (s.space === 'charged') return s.charge < 1 ? charged : s.charge === 1 ? extremal : bare;
  if (s.space === 'wave') return s.late > 0 ? sight : wave;
  if (s.space === 'bounce') return bounce;
  return ALL[s.space];
};
