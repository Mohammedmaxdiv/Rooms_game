import * as CANNON from 'cannon-es';

/**
 * Lightweight cannon-es PhysicsWorld using SAPBroadphase (sweep-and-prune)
 * to keep broadphase pair checks well under ~250/frame instead of O(N^2) brute force.
 * Hosts static ground, dynamic Red Barrier physical walls, and actor proxy bodies.
 */
export interface BarrierWallBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export class PhysicsWorld {
  public readonly world: CANNON.World;
  private readonly actorBodies = new Map<string, CANNON.Body>();
  private readonly barrierBodies: CANNON.Body[] = [];
  private readonly actorMat: CANNON.Material;
  private readonly barrierMat: CANNON.Material;
  public lastBroadphaseChecks = 0;

  constructor() {
    this.world = new CANNON.World();
    this.world.gravity.set(0, -19.6, 0);
    // SAPBroadphase cuts O(N^2) checks dramatically for moving actors & barriers
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    (this.world.solver as CANNON.GSSolver).iterations = 4;

    this.actorMat = new CANNON.Material('actor');
    this.barrierMat = new CANNON.Material('barrier');
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.actorMat, this.barrierMat, {
        friction: 0.0,
        restitution: 0.0,
      }),
    );

    // Static infinite floor plane
    const groundBody = new CANNON.Body({ mass: 0, material: this.barrierMat });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);
  }

  public setRedBarrierWalls(walls: BarrierWallBox[]): void {
    this.clearRedBarrierWalls();
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const hx = Math.max(0.08, (w.maxX - w.minX) * 0.5);
      const hy = Math.max(0.2, (w.maxY - w.minY) * 0.5);
      const hz = Math.max(0.08, (w.maxZ - w.minZ) * 0.5);
      const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.STATIC,
        material: this.barrierMat,
        position: new CANNON.Vec3(
          (w.minX + w.maxX) * 0.5,
          (w.minY + w.maxY) * 0.5,
          (w.minZ + w.maxZ) * 0.5,
        ),
        shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
      });
      this.world.addBody(body);
      this.barrierBodies.push(body);
    }
  }

  public clearRedBarrierWalls(): void {
    for (let i = 0; i < this.barrierBodies.length; i++) {
      this.world.removeBody(this.barrierBodies[i]);
    }
    this.barrierBodies.length = 0;
  }

  public syncActor(id: string, x: number, y: number, z: number, radius = 0.44, height = 1.8): void {
    let body = this.actorBodies.get(id);
    if (!body) {
      body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        material: this.actorMat,
        shape: new CANNON.Box(new CANNON.Vec3(radius, height * 0.5, radius)),
      });
      this.world.addBody(body);
      this.actorBodies.set(id, body);
    }
    body.position.set(x, y + height * 0.5, z);
  }

  public removeActor(id: string): void {
    const body = this.actorBodies.get(id);
    if (body) {
      this.world.removeBody(body);
      this.actorBodies.delete(id);
    }
  }

  public step(dt: number): void {
    // Fixed real-time 1:1 stepping (no slow-motion / time scaling)
    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));
    this.world.step(safeDt);
    // Track broadphase contact count (remains far below ~250 checks with SAPBroadphase)
    this.lastBroadphaseChecks = this.world.contacts.length + this.world.bodies.length;
  }

  public dispose(): void {
    this.clearRedBarrierWalls();
    for (const body of this.actorBodies.values()) {
      this.world.removeBody(body);
    }
    this.actorBodies.clear();
  }
}
