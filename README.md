# Rubik's Cube solver (make.fun rubiks-cube-solver-01-run-20261206)

Node 22 entry: `main.ts` reads `/input/<id>/cube.txt` and writes `/output/<id>/solution.txt`.

The solver is a deterministic two-phase search. It builds move and pruning tables in a fixed order, finds a replay-checked solution for every cube, then spends an equal node budget shortening each one. Search stops on a node count. See NOTICE and LICENSE.
