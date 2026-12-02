import { Body, DistanceConstraint, Wall } from './Body';
import { Vector2 } from './Vector2';

export interface GravityWell {
  pos: Vector2;
  strength: number;
  radius: number;
}

export class World {
  bodies: Body[] = [];
  constraints: DistanceConstraint[] = [];
  walls: Wall[] = [];
  gravity = new Vector2(0, 980);
  damping = 0.999;

  private cellSize = 64;
  private grid = new Map<number, Body[]>();
  private constraintIterations = 6;

  constructor(public width: number, public height: number) {}

  addBody(body: Body): Body {
    if (body.radius * 2 > this.cellSize) {
      this.cellSize = Math.ceil(body.radius * 2);
    }
    this.bodies.push(body);
    return body;
  }

  addConstraint(
    a: Body,
    b: Body,
    length?: number,
    tearFactor = Infinity
  ): DistanceConstraint {
    const restLength = length ?? b.pos.sub(a.pos).mag();
    const c = new DistanceConstraint(a, b, restLength, tearFactor);
    this.constraints.push(c);
    return c;
  }

  addWall(a: Vector2, b: Vector2, thickness = 8): Wall {
    const wall = new Wall(a, b, thickness);
    this.walls.push(wall);
    return wall;
  }

  findWallAt(point: Vector2, extraPadding = 10): Wall | null {
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const wall = this.walls[i];
      const ab = wall.b.sub(wall.a);
      const abLenSq = ab.magSq();
      if (abLenSq === 0) continue;

      const ap = point.sub(wall.a);
      const t = Math.max(0, Math.min(1, ap.dot(ab) / abLenSq));
      const closest = wall.a.add(ab.scale(t));

      const threshold = wall.thickness * 0.5 + extraPadding;
      if (point.sub(closest).magSq() <= threshold * threshold) {
        return wall;
      }
    }
    return null;
  }

  removeWall(wall: Wall): void {
    const idx = this.walls.indexOf(wall);
    if (idx !== -1) {
      this.walls.splice(idx, 1);
    }
  }

  undoLastWall(): void {
    this.walls.pop();
  }

  cutConstraintsAt(point: Vector2, radius = 14): void {
    const radiusSq = radius * radius;
    for (const c of this.constraints) {
      const a = c.bodyA.pos;
      const b = c.bodyB.pos;
      const ab = b.sub(a);
      const abLenSq = ab.magSq();
      if (abLenSq === 0) continue;

      const t = Math.max(0, Math.min(1, point.sub(a).dot(ab) / abLenSq));
      const closest = a.add(ab.scale(t));

      if (point.sub(closest).magSq() <= radiusSq) {
        c.broken = true;
      }
    }
    this.constraints = this.constraints.filter((c) => !c.broken);
  }

  spawnRope(startX: number, startY: number, links = 14, spacing = 24): void {
    let prev: Body | null = null;
    for (let i = 0; i < links; i++) {
      const body = this.addBody(
        new Body({
          x: startX + i * spacing * 0.4,
          y: startY + i * spacing,
          radius: i === 0 ? 10 : 9,
          isStatic: i === 0,
          restitution: 0.4,
          color: i === 0 ? '#f8fafc' : '#38bdf8',
        })
      );
      if (prev) {
        this.addConstraint(prev, body, spacing);
      }
      prev = body;
    }
  }

  spawnCloth(
    centerX: number,
    startY: number,
    cols = 15,
    rows = 9,
    spacing = 22
  ): void {
    const originX = centerX - ((cols - 1) * spacing) / 2;
    const nodes: Body[][] = [];

    for (let r = 0; r < rows; r++) {
      const row: Body[] = [];
      for (let c = 0; c < cols; c++) {
        const isPinned = r === 0 && (c % 3 === 0 || c === cols - 1);
        const body = this.addBody(
          new Body({
            x: originX + c * spacing,
            y: startY + r * spacing,
            radius: isPinned ? 6 : 4,
            isStatic: isPinned,
            restitution: 0.2,
            color: isPinned ? '#f8fafc' : '#38bdf8',
          })
        );
        row.push(body);

        if (c > 0) {
          this.addConstraint(row[c - 1], body, spacing, 2.5);
        }
        if (r > 0) {
          this.addConstraint(nodes[r - 1][c], body, spacing, 2.5);
        }
      }
      nodes.push(row);
    }
  }

  clear(): void {
    this.bodies = [];
    this.constraints = [];
    this.walls = [];
  }

  step(dt: number, well: GravityWell | null = null): void {
    if (well) {
      this.applyGravityWell(well);
    }

    for (const body of this.bodies) {
      body.integrate(dt, this.gravity, this.damping);
    }

    let anyBroken = false;
    for (let i = 0; i < this.constraintIterations; i++) {
      for (const c of this.constraints) {
        if (!c.broken) {
          c.solve();
          if (c.broken) anyBroken = true;
        }
      }
    }
    if (anyBroken) {
      this.constraints = this.constraints.filter((c) => !c.broken);
    }

    this.resolveCollisionsWithGrid();
    this.resolveWalls();

    for (const body of this.bodies) {
      this.resolveBounds(body);
    }
  }

  private applyGravityWell(well: GravityWell): void {
    const radiusSq = well.radius * well.radius;
    const softening = 900;

    for (const body of this.bodies) {
      if (body.invMass === 0) continue;
      const delta = well.pos.sub(body.pos);
      const distSq = delta.magSq();

      if (distSq > radiusSq || distSq === 0) continue;

      const dist = Math.sqrt(distSq);
      const dir = delta.scale(1 / dist);
      const forceMag = (well.strength * body.mass) / (distSq + softening);
      body.applyForce(dir.scale(forceMag));
    }
  }

  private resolveWalls(): void {
    for (const wall of this.walls) {
      const ab = wall.b.sub(wall.a);
      const abLenSq = ab.magSq();
      if (abLenSq === 0) continue;

      const halfThick = wall.thickness * 0.5;

      for (const b of this.bodies) {
        if (b.invMass === 0) continue;

        const ap = b.pos.sub(wall.a);
        const t = Math.max(0, Math.min(1, ap.dot(ab) / abLenSq));
        const closest = wall.a.add(ab.scale(t));

        const delta = b.pos.sub(closest);
        const minDist = b.radius + halfThick;
        const distSq = delta.magSq();

        if (distSq >= minDist * minDist) continue;

        const dist = Math.sqrt(distSq);
        const normal = dist === 0 ? new Vector2(0, -1) : delta.scale(1 / dist);
        const penetration = minDist - dist;

        b.pos = b.pos.add(normal.scale(penetration));

        const velAlongNormal = b.vel.dot(normal);
        if (velAlongNormal < 0) {
          const e = Math.min(b.restitution, wall.restitution);
          b.vel = b.vel.sub(normal.scale((1 + e) * velAlongNormal));
        }
      }
    }
  }

  private resolveBounds(b: Body): void {
    if (b.invMass === 0) return;

    if (b.pos.x - b.radius < 0) {
      b.pos.x = b.radius;
      b.vel.x = Math.abs(b.vel.x) * b.restitution;
    } else if (b.pos.x + b.radius > this.width) {
      b.pos.x = this.width - b.radius;
      b.vel.x = -Math.abs(b.vel.x) * b.restitution;
    }

    if (b.pos.y - b.radius < 0) {
      b.pos.y = b.radius;
      b.vel.y = Math.abs(b.vel.y) * b.restitution;
    } else if (b.pos.y + b.radius > this.height) {
      b.pos.y = this.height - b.radius;
      b.vel.y = -Math.abs(b.vel.y) * b.restitution;
    }
  }

  private hashCell(cx: number, cy: number): number {
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  private resolveCollisionsWithGrid(): void {
    this.grid.clear();

    for (const body of this.bodies) {
      const cx = Math.floor(body.pos.x / this.cellSize);
      const cy = Math.floor(body.pos.y / this.cellSize);
      const key = this.hashCell(cx, cy);

      let cell = this.grid.get(key);
      if (!cell) {
        cell = [];
        this.grid.set(key, cell);
      }
      cell.push(body);
    }

    const neighborOffsets: [number, number][] = [
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ];

    for (const [key, cell] of this.grid) {
      const cx = (key >> 16) - 32768;
      const cy = (key & 0xffff) - 32768;

      for (let i = 0; i < cell.length; i++) {
        for (let j = i + 1; j < cell.length; j++) {
          this.resolveCirclePair(cell[i], cell[j]);
        }
      }

      for (const [ox, oy] of neighborOffsets) {
        const neighbor = this.grid.get(this.hashCell(cx + ox, cy + oy));
        if (!neighbor) continue;

        for (const a of cell) {
          for (const b of neighbor) {
            this.resolveCirclePair(a, b);
          }
        }
      }
    }
  }

  private resolveCirclePair(a: Body, b: Body): void {
    const totalInvMass = a.invMass + b.invMass;
    if (totalInvMass === 0) return;

    const delta = b.pos.sub(a.pos);
    const minDist = a.radius + b.radius;
    const distSq = delta.magSq();

    if (distSq >= minDist * minDist) return;

    const dist = Math.sqrt(distSq);
    const normal = dist === 0 ? new Vector2(1, 0) : delta.scale(1 / dist);
    const penetration = minDist - dist;

    const percent = 0.8;
    const slop = 0.01;
    const correctionMag =
      (Math.max(penetration - slop, 0) / totalInvMass) * percent;
    const correction = normal.scale(correctionMag);

    a.pos = a.pos.sub(correction.scale(a.invMass));
    b.pos = b.pos.add(correction.scale(b.invMass));

    const relVel = b.vel.sub(a.vel);
    const velAlongNormal = relVel.dot(normal);

    if (velAlongNormal > 0) return;

    const e = Math.min(a.restitution, b.restitution);
    const j = (-(1 + e) * velAlongNormal) / totalInvMass;
    const impulse = normal.scale(j);

    a.vel = a.vel.sub(impulse.scale(a.invMass));
    b.vel = b.vel.add(impulse.scale(b.invMass));
  }

  private velocityToColor(speed: number): string {
    // Normalize speed [0 .. 900 px/s] -> t [0 .. 1]
    const t = Math.min(1, speed / 900);
    // 235° (deep blue) -> 0° (hot red)
    const hue = Math.round(235 * (1 - t));
    const lightness = Math.round(48 + t * 18);
    return `hsl(${hue}, 92%, ${lightness}%)`;
  }

  render(
    ctx: CanvasRenderingContext2D,
    showGrid = false,
    hoveredWall: Wall | null = null,
    heatmap = false
  ): void {
    ctx.clearRect(0, 0, this.width, this.height);

    if (showGrid) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= this.width; x += this.cellSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
        ctx.stroke();
      }
      for (let y = 0; y <= this.height; y += this.cellSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
        ctx.stroke();
      }
    }

    // Draw static walls / ramps
    ctx.lineCap = 'round';
    for (const w of this.walls) {
      const isHovered = w === hoveredWall;
      ctx.strokeStyle = isHovered ? '#f87171' : '#94a3b8';
      ctx.lineWidth = isHovered ? w.thickness + 3 : w.thickness;
      ctx.beginPath();
      ctx.moveTo(w.a.x, w.a.y);
      ctx.lineTo(w.b.x, w.b.y);
      ctx.stroke();
    }

    // Draw constraints (glow red as they approach tearLength)
    ctx.lineWidth = 2;
    for (const c of this.constraints) {
      if (Number.isFinite(c.tearLength)) {
        const strain = Math.max(
          0,
          Math.min(1, (c.lastDist - c.length) / (c.tearLength - c.length))
        );
        const hue = Math.round(200 * (1 - strain));
        ctx.strokeStyle = `hsla(${hue}, 85%, 65%, 0.85)`;
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.8)';
      }
      ctx.beginPath();
      ctx.moveTo(c.bodyA.pos.x, c.bodyA.pos.y);
      ctx.lineTo(c.bodyB.pos.x, c.bodyB.pos.y);
      ctx.stroke();
    }

    // Draw bodies
    for (const b of this.bodies) {
      ctx.beginPath();
      ctx.arc(b.pos.x, b.pos.y, b.radius, 0, Math.PI * 2);

      if (heatmap && b.invMass !== 0) {
        ctx.fillStyle = this.velocityToColor(b.vel.mag());
      } else {
        ctx.fillStyle = b.color;
      }
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}