import { Vec2, lerpAngle } from '../math/Vec2';
import { GameCommand, GameState } from './Types';

const STOP_EPSILON = 0.05;

export class Simulation {
  public readonly state: GameState;
  private commandQueue: GameCommand[] = [];

  constructor() {
    this.state = {
      tick: 0,
      elapsedTime: 0,
      arena: {
        radius: 18,
      },
      player: {
        position: new Vec2(0, 0),
        targetPosition: null,
        facingAngle: 0,
        radius: 0.65,
        moveSpeed: 5.2,
        turnSpeed: 18,
        animState: 'IDLE',
      },
    };
  }

  public enqueueCommand(command: GameCommand): void {
    this.commandQueue.push(command);
  }

  public step(dt: number): void {
    this.processCommands();
    this.updatePlayerMovement(dt);

    this.state.tick += 1;
    this.state.elapsedTime += dt;
  }

  private processCommands(): void {
    const { player } = this.state;

    for (const cmd of this.commandQueue) {
      if (cmd.type === 'MOVE') {
        const clamped = this.clampToArena(cmd.target.x, cmd.target.z, player.radius);
        if (player.targetPosition) {
          player.targetPosition.set(clamped.x, clamped.z);
        } else {
          (player as { targetPosition: Vec2 | null }).targetPosition = clamped;
        }
      } else if (cmd.type === 'STOP') {
        (player as { targetPosition: Vec2 | null }).targetPosition = null;
        player.animState = 'IDLE';
      }
    }

    this.commandQueue.length = 0;
  }

  private updatePlayerMovement(dt: number): void {
    const { player } = this.state;
    const target = player.targetPosition;

    if (!target) {
      player.animState = 'IDLE';
      return;
    }

    const dx = target.x - player.position.x;
    const dz = target.z - player.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= STOP_EPSILON) {
      player.position.copy(target);
      (player as { targetPosition: Vec2 | null }).targetPosition = null;
      player.animState = 'IDLE';
      return;
    }

    const desiredAngle = Vec2.angleBetween(player.position, target);
    player.facingAngle = lerpAngle(player.facingAngle, desiredAngle, player.turnSpeed * dt);

    const stepDist = Math.min(dist, player.moveSpeed * dt);
    const nx = dx / dist;
    const nz = dz / dist;

    player.position.x += nx * stepDist;
    player.position.z += nz * stepDist;
    player.animState = 'MOVE';
  }

  private clampToArena(x: number, z: number, entityRadius: number): Vec2 {
    const maxR = Math.max(0, this.state.arena.radius - entityRadius);
    const dist = Math.hypot(x, z);
    if (dist <= maxR || dist === 0) {
      return new Vec2(x, z);
    }
    const scale = maxR / dist;
    return new Vec2(x * scale, z * scale);
  }
}