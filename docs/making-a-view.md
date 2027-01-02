# Making a view

A view is a folder in `src/views/`. Nothing outside knows its name: adding the folder adds the view, deleting it
deletes the view. `src/views/black-hole/` is the example to follow.

| File           | Holds                                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| `card.ts`      | order, wing, name and one line: what the list of views shows. The only part that loads at the start            |
| `view.ts`      | the manifest: controls, scenes, texts, claims, oracles, threads. Panel, address and the general tests follow   |
| `kernel.ts`    | the physics: pure functions, in 64 bits in Node and in 32 on the card. No pictures, no DOM, no three           |
| `picture.ts`   | default export `(stage, store) => ViewPicture`: how it is drawn, and how the hand touches it                   |
| `*.glsl`       | shaders. `#include "../../look/sky.glsl"`, and kernels: `#include "./kernel.ts"` brings the functions it names |
| `worker.ts`    | only if something takes longer than a frame: ends with `serve({ solve })`                                      |
| `poster.webp`  | made by `scripts/posters.mjs`                                                                                  |
| `*.test.ts`    | tests in Node; `*.gpu.test.ts` run in three browsers on a real graphics card                                   |
| `tour.spec.ts` | what a visitor does here, checked against its physics, in the browser                                          |

A view has at most 700 lines without its tests. What two views share moves to `light/`, `maths/`, `look/`, `gpu/` …
at the second use, not before. Delete whatever can be deleted.

## The rules

1. **Exact.** What is drawn is what is computed, from a formula or an algorithm whose error is known. No artist's
   impressions. Where the picture chooses something (a colour, a thickness, a cut), `cheats` says so.
2. **In the hand.** The main thing is moved in the picture itself; sliders come second. Every change answers in the next
   frame. What takes longer goes to the worker and shows a preview at once.
3. **Honest.** `mathematics` and `physics` are the two labels; `standing` says why. A physicist of any school must find
   nothing to object to. Numbers show only digits that are sure (`sure(value, error)` in `app/format.ts`).
4. **Beautiful.** Bodies of one material each, lit by `look/`; a calm composition; no clutter, no legend. Words wear the
   colour of what they name: `{gold|the ring}` in texts, `\gold{r}` in formulas.

## Five links, each with its test

1. _Source to numbers._ A program in `oracles/` (Python, Wolfram), written from the literature and never from our code,
   writes `oracles/<name>.json`. State paper and equation.
2. _Numbers to kernel._ `kernel.test.ts` compares with them, and tests what is conserved, symmetries, limits and the
   order of convergence. No view is tested only against its own code.
3. _Kernel to card._ `kernel.gpu.test.ts`: the same functions through `onCard` (`gpu/compute.ts`) against 64 bits.
4. _Card to picture._ `picture.gpu.test.ts` measures something in the pixels with `stage.settle()` and `stage.read()`.
5. _Picture to sentence._ Every claim has a status and a source that has been opened. The oracles in the manifest are run
   by visitors on their own machine: at least three, better six, each well under a second.

## Kernels

`src/kernel/generate.ts` prints a small part of TypeScript as GLSL: functions over `number`, `boolean`, `Int`, `Vec2`…`Vec4`
and named tuples (`type Step = readonly [Vec4, Vec4, number]`); `const`, `let`, `if`, `for`, `while`, `return`; `Math`; whole
powers `x ** 2`; calls of imported kernels; `table(n)` for a uniform array of `vec4`. It refuses everything else and says
where. A number is a float everywhere, only `Int` is an integer. Between tuples choose with `if`, not `?:`. Names of GLSL
functions are taken (`sin`, `mix`, `step`, `half` …).

On graphics cards: a power of a negative number is undefined, `atan2(0, 0)` too; 32 bits lose differences of nearly equal
numbers, so write differences exactly; double precision by pairs of floats is destroyed by Apple's compiler.

## Pictures

The stage (`gpu/stage.ts`) calls `draw(frame)` for one sample in linear light into `frame.target`; it averages samples while the
picture rests. While it moves each frame is a mean of a few samples of one moment, as many as the card has time for; only if the
card itself is too slow does the resolution fall (`gpu/pace.ts`), and then the picture is enlarged along its edges. So time moves on
in `step`, not in `draw`; what computes in `draw` and has not arrived says so with `stage.invalidate()`. Do not touch the
canvas. A frame may be one tile of a still of 7680 × 4320 pixels: take places from `frame.lens`, the shape of the whole
from `frame.half`, and nothing from the size of the canvas. `step(dt)` moves time on, by nothing up to half
a second at once, and returns whether anything moves; at rest nothing is drawn. Where no card draws (`stage.software`),
what costs much for every frame waits until `stage.resting`. `look` sets exposure,
halo and curve: `light` for glowing things, `paint` for bodies, `data` where colour stands for numbers.

- Rays: `Pass` with a shader that includes `gpu/lens.glsl` (`place()`: the free space is 2 across) or `gpu/eye.glsl`
  (`eyeRay()` for the camera of `gpu/eye.ts`).
- The hand: `grab(at)` returns a function that follows the hand, or nothing, and then the camera of the control `camera`
  turns. It is called with the place in the picture that is nearest to the hand, so that nothing is pulled out of sight, and with
  the place of the hand itself for what only turns under it. `drop()` is called when the hand lets go. `Eye.nearest`, `Eye.project`
  and `Eye.onto` find and move things in space. `tap(at)` is a touch without a move.
- A hand that rests moves nothing: what follows it is computed from where things and the eye were when it took hold, and not
  from where they are now. `app/hand.gpu.test.ts` pulls at everything in every view and checks this.
- The store keeps every number within the limits of its control, whoever sets it, and refuses what is no number.
- State lives in the store. `store.set({…})` from the picture, and `set(state, changed)` comes back. Never keep a second copy.
- Dispose of every texture, pass, geometry and worker in `dispose()`.
- A drawing from `figure()` lies beside the picture where there is room, and else in the panel. With `live` it is asked for
  with every frame and always lies beside it, on a phone small in the corner.
- While a worker computes, `get busy()` is true, and for a file that is on its way there is `stage.wait(promise)`: until then
  the picture does not count as at rest.
- What a button sets going runs also for those who have switched motion off: `get urged()` is true meanwhile.

## Motion

Whoever pulls at something looks at frames, not at pictures at rest. Nothing may leap from one frame to the next, and nothing flicker.

- _Draw the numbers of now._ What a worker found for numbers of a moment ago never replaces what is seen for those of now.
  What can be found within a frame is found in the page itself, exactly: symmetry, one factorisation for many right sides, and
  starting from the last answer often make that possible.
- _Glide._ Answers come in jumps. `maths/spring.ts` holds by how much the picture still differs from the last one, and lets that
  fade without a jump of place or speed; at rest nothing is left of it. Where a hair's breadth of the hand changes all, let
  the numbers themselves glide, as in `k3`: then every frame is still an exact picture of something.
- _Keep the net._ Each new net has small errors of its own, which flicker in every reflection. Take the old one along with what moves.
- _No way back from the picture to the hand._ What the hand picks out is looked up in the picture as it was when it took hold:
  by the one that follows it, it may go to and fro for ever.
- _Motion ends._ `urged` is true while something glides; `draw` while `stage.resting` shows the end. What is at rest depends on
  the state alone, never on the way there.

- _Time need not run evenly._ What is over in an instant by the clock is drawn out, and what takes for ever is passed over:
  `causal/pace.ts` lets no moment of a journey change the diagram or the sky by more than its share, and the reading tells the
  true time.
- _On which side?_ The card's numbers have seven digits. Who stands within a millionth of a border is moved a little away from it,
  or half of the picture changes sides for one frame.
- _Come and go softly._ Images of a thing appear and vanish in pairs. `views/penrose/lanterns.ts` fades them over some frames while
  something moves; at rest there is what there is.

`app/smooth.gpu.test.ts` pulls at views frame by frame and finds the greatest leap: a view whose things are pulled belongs there.

## The door and the tour

Whoever comes without an address stands at the door (`app/tour/`): words over pictures that move, a strip of posters, and a tour
of a minute. `stops.ts` lists its stops: a view and its state as in an address, what drifts, which button is pressed, and the words
under it, which also say how long it lasts.

## Texts

Plain British English, short sentences, active verbs, for a theoretical physicist of another field. Say what is to be
seen and done, then why it matters, then what is open today with arXiv numbers in brackets: `[2407.07962]`. No praise of
the picture, no exclamation marks, no "simply". `about` has three to five short paragraphs. `cheats` is two to four sentences.
Open every source that you cite and check title and authors (`https://export.arxiv.org/api/query?id_list=…`).

A view that shows several things, such as `penrose`, gives each its own `chapter`: name, origin, line, status, text, claims and
what the picture does wrong. They come before what is said of all of them, and the general tests read them too. `minis` are
small drawings of its scenes, where names alone say too little; `penrose.test.ts` makes them from the spaces themselves. Many
scenes are shown in `families` of at most eight, so that all of a family is seen at once.

## Seeing it

```sh
npm run dev                                                      # port 5311; another: npx vite --port 5321 --strictPort
node scripts/shot.mjs out.jpg 'black-hole?spin=0.5' --port 5311  # a picture at rest, with the readings and every complaint
node scripts/measure.mjs 'black-hole' --port 5311                # cost of a sample in three engines
npx vitest run src/views/<view>                                  # its tests, in Node and on the card
PORT=4421 npx playwright test -g <view>                          # the contract and its tour
npm run lint && npx tsc -b && npm run build
```

Look at the picture at rest and moving, at the extremes of every control, at 1440 × 900 and on a phone (`--size 390x844
--touch`), where the panel is a sheet of which only the head is seen until one pulls it up. A sample at 2880 × 1800 should cost less than 12 ms on an Apple M4 Pro; up to 60 is acceptable for a picture that
rests, since the stage lowers the resolution while it moves.

## A view is finished when

1. its oracles pass in Node, in three engines and in its own drawer;
2. every claim has a status and a source that has been opened;
3. the picture has been measured against theory at least once;
4. a second program, written from the literature by somebody who has not seen our code, agrees;
5. contract and tour pass in three engines and at phone size;
6. it holds its budgets;
7. it has been looked at, and is beautiful;
8. nothing in it can be deleted.
