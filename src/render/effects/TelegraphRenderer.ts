import * as THREE from 'three';
import { TelegraphState } from '../../core/engine/Types';

interface TelegraphVisual {
  group: THREE.Group;
  fillMesh: THREE.Mesh;
}

export class TelegraphRenderer {
  private readonly map = new Map<number, TelegraphVisual>();

  constructor(private readonly scene: THREE.Scene) {}

  public sync(telegraphs: TelegraphState[]): void {
    const activeIds = new Set<number>();

    for (const t of telegraphs) {
      activeIds.add(t.id);
      let vis = this.map.get(t.id);
      if (!vis) {
        vis = this.createVisual(t);
        this.map.set(t.id, vis);
        this.scene.add(vis.group);
      }

      const progress = THREE.MathUtils.clamp(t.progress, 0.05, 1);

      if (t.shape === 'CIRCLE') {
        vis.group.position.set(t.origin.x, 0.03, t.origin.z);
        vis.fillMesh.scale.setScalar(progress);
      } else {
        vis.group.position.set(t.origin.x, 0.03, t.origin.z);
        vis.group.rotation.y = Math.atan2(t.direction.x, t.direction.z);
        vis.fillMesh.scale.set(1, 1, progress);
        vis.fillMesh.position.z = (t.length * progress) / 2;
      }
    }

    for (const [id, vis] of this.map) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        vis.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            (obj.material as THREE.Material).dispose();
          }
        });
        this.map.delete(id);
      }
    }
  }

  private createVisual(t: TelegraphState): TelegraphVisual {
    const group = new THREE.Group();

    if (t.shape === 'CIRCLE') {
      const borderGeo = new THREE.RingGeometry(t.radius - 0.08, t.radius, 36);
      borderGeo.rotateX(-Math.PI / 2);
      const border = new THREE.Mesh(
        borderGeo,
        new THREE.MeshBasicMaterial({ color: 0xff4d4f, side: THREE.DoubleSide, depthWrite: false })
      );
      group.add(border);

      const fillGeo = new THREE.CircleGeometry(t.radius, 36);
      fillGeo.rotateX(-Math.PI / 2);
      const fillMesh = new THREE.Mesh(
        fillGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff4d4f,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      fillMesh.position.y = 0.005;
      group.add(fillMesh);

      return { group, fillMesh };
    }

    // LINE (skillshot ennemi)
    const bgGeo = new THREE.PlaneGeometry(t.width, t.length);
    bgGeo.rotateX(-Math.PI / 2);
    const bg = new THREE.Mesh(
      bgGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff4d4f,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    bg.position.z = t.length / 2;
    group.add(bg);

    const fillGeo = new THREE.PlaneGeometry(t.width, t.length);
    fillGeo.rotateX(-Math.PI / 2);
    const fillMesh = new THREE.Mesh(
      fillGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff4d4f,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    fillMesh.position.y = 0.005;
    group.add(fillMesh);

    return { group, fillMesh };
  }
}