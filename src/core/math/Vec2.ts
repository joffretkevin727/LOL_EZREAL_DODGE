export interface Vec2Like {
  readonly x: number;
  readonly z: number;
}

export class Vec2 {
  constructor(
    public x = 0,
    public z = 0
  ) {}

  clone(): Vec2 {
    return new Vec2(this.x, this.z);
  }

  set(x: number, z: number): this {
    this.x = x;
    this.z = z;
    return this;
  }

  copy(other: Vec2Like): this {
    this.x = other.x;
    this.z = other.z;
    return this;
  }

  length(): number {
    return Math.hypot(this.x, this.z);
  }

  distanceTo(other: Vec2Like): number {
    return Math.hypot(other.x - this.x, other.z - this.z);
  }

  static angleBetween(from: Vec2Like, to: Vec2Like): number {
    // Convention alignée sur Three.js : +Z correspond à angle = 0
    return Math.atan2(to.x - from.x, to.z - from.z);
  }
}

export function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, t);
}