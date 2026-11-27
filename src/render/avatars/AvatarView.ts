import * as THREE from 'three';
import { PlayerState } from '../../core/engine/Types';

/**
 * Contrat strict entre la simulation et la représentation 3D d'Ezreal.
 * Permettra de remplacer PlaceholderAvatarView par GltfEzrealView au Jalon 4
 * sans modifier une seule ligne de la logique gameplay.
 */
export interface AvatarView {
  readonly root: THREE.Object3D;
  sync(state: PlayerState, dt: number): void;
  dispose(): void;
}