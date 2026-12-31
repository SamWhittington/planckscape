#!/usr/bin/env wolframscript
(* Light very close to the photon ring of a Kerr-Newman hole, for src/light/ring.ts (G = c = M = 1).
   Hamilton's equations in Cartesian Kerr-Schild coordinates with 40 digits. Nothing here knows of
   critical rays, except that the direction of sight is counted from one. Writes ring.json:
   wolframscript -file oracles/ring.wls *)
digits = 40;
(* The nearest 32-bit number, exactly: the card receives the same. *)
single[x_] := If[x == 0, 0, With[{e = 2^(Floor[Log2[Abs[N[x, 30]]]] - 23)}, Round[N[x, 30]/e] e]];

(* The Hamiltonian of light with energy en in the coordinates {x, y, z} and momenta {u, v, w}. *)
radius = Sqrt[(x^2 + y^2 + z^2 - a^2 + Sqrt[(x^2 + y^2 + z^2 - a^2)^2 + 4 a^2 z^2])/2];
hamiltonian = (-en^2 + u^2 + v^2 + w^2 - r^2 (2 r - q2)/(r^4 + a^2 z^2) *
     (en + ((r x + a y) u + (r y - a x) v)/(r^2 + a^2) + z w/r)^2)/2 /. r -> radius;
names = {x, y, z, u, v, w};
functions = {X[t], Y[t], Z[t], U[t], V[t], W[t]};
(* backwards in time *)
rates = Join[-D[hamiltonian, {{u, v, w}}], D[hamiltonian, {{x, y, z}}]];

ray[{ai_, qi_, ri_, thi_, ci_, side_, eps_}] := Module[
  {va = single[ai], vq = single[qi], r0 = single[ri], th0 = single[thi], c = single[ci], th, s, S, D0, A, lapse, drag, unit, L, K, e0,
   east, north, ahead, rim, off, sight, L1, e1, pth, pr, prk, root, hole, twist, turn, pos, zr, zt, p, rules, start, found, pass},
  th = N[th0, digits]; s = Sin[th]; S = r0^2 + va^2 Cos[th]^2; D0 = r0^2 - 2 r0 + va^2 + vq; A = (r0^2 + va^2)^2 - D0 va^2 s^2;
  lapse = Sqrt[S D0/A]; drag = va (2 r0 - vq)/A; unit = Sqrt[A/S] s;
  With[{d = c^2 - 2 c + va^2 + vq}, L = (c^2 + va^2 - 2 c d/(c - 1))/va; K = 4 c^2 d/(c - 1)^2];
  e0 = lapse/(1 - drag L); east = -L e0/unit; north = side e0 Sqrt[K - (va s - L/s)^2]/Sqrt[S];
  ahead = Sqrt[1 - east^2 - north^2]; rim = {east, north}/ahead;
  off = single /@ (eps rim/Norm[rim]); sight = Append[rim + off, 1]; sight = sight/Norm[sight];
  L1 = -unit sight[[1]]; e1 = lapse + drag L1; pth = sight[[2]] Sqrt[S]; pr = sight[[3]] Sqrt[S/D0];
  prk = pr + ((2 r0 - vq) e1 - va L1)/D0; root = Sqrt[1 - va^2 - vq]; hole = 1 + root;
  twist[r_] := va/(2 root) Log[(r - 1 - root)/(r - 1 + root)];
  turn = Exp[I twist[r0]]; pos = (r0 + I va) turn s; zr = turn s; zt = (r0 + I va) turn Cos[th];
  p = LinearSolve[{{Re[zr], Im[zr], Cos[th]}, {Re[zt], Im[zt], -r0 s}, {-Im[pos], Re[pos], 0}}, {prk, pth, L1}];
  rules = Join[Thread[names -> functions], {a -> va, q2 -> vq, en -> e1}];
  start = N[{Re[pos], Im[pos], r0 Cos[th], Sequence @@ p}, digits];
  found = Last[Reap[NDSolve[Join[
      Thread[D[functions, t] == (rates /. rules)], Thread[(functions /. t -> 0) == start],
      {WhenEvent[Z[t] == 0, Sow[{X[t], Y[t]}, "pass"]],
       WhenEvent[X[t]^2 + Y[t]^2 + Z[t]^2 > 10^12, Sow[{X[t], Y[t], Z[t], U[t], V[t], W[t]}, "far"]; "StopIntegration"],
       WhenEvent[Evaluate[(radius /. rules) < hole (1 + 1/10^3)], Sow[0, "dark"]; "StopIntegration"]}],
     {X, Y, Z, U, V, W}, {t, 0, 10^8}, WorkingPrecision -> digits - 4, PrecisionGoal -> 24, AccuracyGoal -> 24, MaxSteps -> 10^6, MaxStepSize -> Infinity],
    {"pass", "far", "dark"}]];
  pass = Function[xy, With[{r = Sqrt[xy.xy - va^2]}, {r, Mod[Arg[(xy[[1]] + I xy[[2]])/(r + I va)] - twist[r], 2 Pi]}]] /@ Join @@ found[[1]];
  <|"a" -> va, "q2" -> vq, "r" -> r0, "th" -> th0, "c" -> c, "side" -> side, "off" -> off, "passages" -> pass,
    "far" -> If[found[[2]] === {}, Null, Normalize[rates[[;; 3]] /. Thread[names -> found[[2, 1, 1]]] /. {a -> va, q2 -> vq, en -> e1}]]|>];

sights = {{0.94, 0, 26, 17 Degree, 2.35}, {0.94, 0, 12, 80 Degree, 3.2}, {0.5, 0, 30, 60 Degree, 2.6}, {0.998, 0, 20, 70 Degree, 1.5}, {0.6, 0.4, 25, 50 Degree, 2.3}};
cases = Join @@ Table[{sights[[i, 1]], sights[[i, 2]], sights[[i, 3]], sights[[i, 4]], sights[[i, 5]], (-1)^k, (-1)^Floor[k/2] 10^(-k)}, {i, 5}, {k, {1, 2, 4, 6, 8, 10, 12, 13}}];
LaunchKernels[8]; DistributeDefinitions["Global`"];
rows = ParallelMap[ray, cases, Method -> "FinestGrained"];
(* JSON knows only machine numbers. *)
plain[x_Association] := Map[plain, x]; plain[x_List] := Map[plain, x]; plain[Null] = Null; plain[x_] := SetPrecision[N[x, 20], MachinePrecision];
Export[FileNameJoin[{DirectoryName[$InputFileName], "ring.json"}], plain[rows], "RawJSON", "Compact" -> True];
Print[Length[rows], " rays, ", Count[rows, r_ /; r["far"] === Null], " dark, up to ", Max[Length[#["passages"]] & /@ rows], " passages"];
