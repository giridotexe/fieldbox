# Fieldbox

A zero-dependency 2D physics sandbox built from scratch with **TypeScript**, **HTML5 Canvas**, and **Vite**.

Fieldbox runs a deterministic fixed-timestep simulation at 60 FPS with rigid-body collisions, uniform spatial grid partitioning, drawable/erasable ramps, tearable cloth meshes, gravity wells, and a live velocity heatmap.

---

## Features

- **Fixed-Timestep Physics Loop:** Accumulates frame deltas into fixed `1/60s` steps with Semi-Implicit Euler integration to prevent tunneling during lag spikes.
- **Circle-to-Circle Collisions:** Positional overlap correction paired with velocity-based impulse resolution and per-body restitution.
- **Uniform Spatial Grid:** Broad-phase spatial hashing using bit-packed integer cell keys so thousands of bodies collide smoothly without $O(n^2)$ frame drops.
- **Interactive Tools & Previews:**
  - **Slingshot Spawner:** Click and drag to launch balls with a live velocity vector arrow.
  - **Static Ramps & Walls:** Draw custom angled walls and funnels, erase individual walls or slice constraints, and undo the last wall.
  - **Tearable Cloth & Ropes:** Preview-before-placement ghost outlines for 2D cloth meshes and pinned ropes; cloth links shift from cyan to red under strain and snap past their tear threshold.
  - **Gravity Well:** Hold right-click to pull bodies into a vortex, or hold `Shift + Right-Click` to blast them away.
- **Visual Diagnostics:** Toggleable **Velocity Heatmap** (`0` to `900+ px/s`) with a matching legend bar, plus a **Spatial Grid** debug overlay.

---

## Controls

| Input | Action |
| :--- | :--- |
| **Left Click / Drag** | Slingshot ball / Draw wall / Place rope or cloth / Erase & cut |
| **Right Hold** | Gravity well (attract) |
| **Shift + Right Hold** | Repulsion well |
| `W` | Toggle **Wall** drawing tool |
| `E` | Toggle **Erase / Cut** tool (deletes walls & slices cloth/ropes) |
| `Z` | Undo last wall |
| `T` | Toggle **Cloth** placement tool (with live preview) |
| `R` | Toggle **Rope** placement tool (with live preview) |
| `Esc` | Return to **Ball** slingshot tool |
| `B` | Stress-test burst (+200 bodies) |
| `H` | Toggle **Velocity Heatmap** mode |
| `L` | Toggle **Heatmap Legend** bar |
| `G` | Toggle **Spatial Grid** overlay |
| `C` | Clear canvas |

---

## Project Architecture

```text
fieldbox/
├── index.html          # Full-screen canvas, HUD, and heatmap legend
└── src/
    ├── Vector2.ts      # Immutable 2D vector math utilities
    ├── Body.ts         # Circle rigid bodies, distance constraints, and static walls
    ├── World.ts        # Physics stepping, spatial grid, collision solvers, and renderer
    └── main.ts         # Fixed-timestep loop, input handling, and tool previews