import { Vector2 } from './Vector2';

export interface BodyOptions {
  x: number;
  y: number;
  radius?: number;
  vx?: number;
  vy?: number;
  restitution?: number;
  isStatic?: boolean;
  color?: string;
}

export class Body {
  pos: Vector2;
  vel: Vector2;
  acc: Vector2;
  radius: number;
  mass: number;
  invMass: number;
  restitution: number;
  color: string;

  constructor(opts: BodyOptions) {
    this.pos = new Vector2(opts.x, opts.y);
    this.vel = new Vector2(opts.vx ?? 0, opts.vy ?? 0);
    this.acc = new Vector2(0, 0);
    this.radius = opts.radius ?? 14;
    this.restitution = opts.restitution ?? 0.75;

    if (opts.isStatic) {
      this.mass = 0;
      this.invMass = 0;
    } else {
      this.mass = Math.PI * this.radius * this.radius * 0.01;
      this.invMass = 1 / this.mass;
    }

    this.color = opts.color ?? this.randomColor();
  }

  applyForce(force: Vector2): void {
    if (this.invMass === 0) return;
    this.acc = this.acc.add(force.scale(this.invMass));
  }

  integrate(dt: number, gravity: Vector2, damping: number): void {
    if (this.invMass === 0) return;

    this.vel = this.vel.add(gravity.scale(dt));
    this.vel = this.vel.add(this.acc.scale(dt));
    this.vel = this.vel.scale(damping);
    this.pos = this.pos.add(this.vel.scale(dt));

    this.acc = new Vector2(0, 0);
  }

  private randomColor(): string {
    const hue = Math.floor(Math.random() * 360);
    return `hsl(${hue}, 80%, 62%)`;
  }
}

export class DistanceConstraint {
  broken = false;
  lastDist: number;
  tearLength: number;

  constructor(
    public bodyA: Body,
    public bodyB: Body,
    public length: number,
    tearFactor: number = Infinity // e.g., 2.5 = snaps at 2.5x rest length
  ) {
    this.lastDist = length;
    this.tearLength = Number.isFinite(tearFactor) ? length * tearFactor : Infinity;
  }

  solve(): void {
    if (this.broken) return;

    const totalInvMass = this.bodyA.invMass + this.bodyB.invMass;
    if (totalInvMass === 0) return;

    const delta = this.bodyB.pos.sub(this.bodyA.pos);
    const dist = delta.mag();
    if (dist === 0) return;

    this.lastDist = dist;

    // Snap if stretched past the tear threshold
    if (dist > this.tearLength) {
      this.broken = true;
      return;
    }

    const diff = (dist - this.length) / dist;
    const posCorrection = delta.scale(diff / totalInvMass);
    this.bodyA.pos = this.bodyA.pos.add(posCorrection.scale(this.bodyA.invMass));
    this.bodyB.pos = this.bodyB.pos.sub(posCorrection.scale(this.bodyB.invMass));

    const normal = delta.scale(1 / dist);
    const relVel = this.bodyB.vel.sub(this.bodyA.vel);
    const velAlongNormal = relVel.dot(normal);
    const impulseMag = -velAlongNormal / totalInvMass;
    const impulse = normal.scale(impulseMag);

    this.bodyA.vel = this.bodyA.vel.sub(impulse.scale(this.bodyA.invMass));
    this.bodyB.vel = this.bodyB.vel.add(impulse.scale(this.bodyB.invMass));
  }
}

export class Wall {
  constructor(
    public a: Vector2,
    public b: Vector2,
    public thickness: number = 8,
    public restitution: number = 0.7
  ) {}
}