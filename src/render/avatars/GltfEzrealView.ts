import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PlayerState } from '../../core/engine/Types';
import { AvatarView } from './AvatarView';
import { PlaceholderAvatarView } from './PlaceholderAvatarView';

// Si Ezreal regarde à l'envers lors du test, passe cette valeur à Math.PI
const MODEL_YAW_OFFSET = 0;
const TARGET_HEIGHT = 2.1;

export class GltfEzrealView implements AvatarView {
  public readonly root = new THREE.Group();
  private readonly modelPivot = new THREE.Group();
  private fallbackView: PlaceholderAvatarView | null;
  private isLoaded = false;

  constructor(hitboxRadius: number, modelUrl = '/models/ezreal.glb') {
    // Cercle de hitbox au sol (repère de calibrage)
    const ringGeo = new THREE.RingGeometry(hitboxRadius - 0.06, hitboxRadius, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0ac8b9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const hitboxRing = new THREE.Mesh(ringGeo, ringMat);
    hitboxRing.position.y = 0.02;
    this.root.add(hitboxRing);

    // Fallback visible pendant le chargement ou si le .glb est introuvable
    this.fallbackView = new PlaceholderAvatarView(hitboxRadius);
    this.root.add(this.fallbackView.root);

    this.root.add(this.modelPivot);
    this.loadModel(modelUrl);
  }

  private loadModel(url: string): void {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;

        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = false;
            obj.frustumCulled = false; // Évite la disparition des meshes skinnés
          }
        });

        // 1. Calibrage automatique de l'échelle et pose des pieds à y = 0
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);

        if (rawSize.y > 0.0001) {
          const scale = TARGET_HEIGHT / rawSize.y;
          model.scale.setScalar(scale);
        }

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);

        model.position.set(-center.x, -scaledBox.min.y, -center.z);
        this.modelPivot.rotation.y = MODEL_YAW_OFFSET;
        this.modelPivot.add(model);

        // 2. Retrait du placeholder
        if (this.fallbackView) {
          this.root.remove(this.fallbackView.root);
          this.fallbackView.dispose();
          this.fallbackView = null;
        }
        this.isLoaded = true;

        // 3. Log des clips pour préparer l'Étape 4C
        const clipNames = gltf.animations.map((clip) => clip.name);
        console.log(`[Ezreal GLB] Chargé avec succès (${clipNames.length} animations) :`, clipNames);
      },
      undefined,
      (err) => {
        console.error('[Ezreal GLB] Erreur de chargement, fallback placeholder actif :', err);
      }
    );
  }

  public sync(state: PlayerState, dt: number): void {
    this.root.position.set(state.position.x, 0, state.position.z);
    this.root.rotation.y = state.facingAngle;

    if (!this.isLoaded && this.fallbackView) {
      this.fallbackView.sync(state, dt);
      // On neutralise la double transformation car fallbackView.root est enfant de this.root
      this.fallbackView.root.position.set(0, 0, 0);
      this.fallbackView.root.rotation.y = 0;
    }
  }

  public dispose(): void {
    if (this.fallbackView) {
      this.fallbackView.dispose();
      this.fallbackView = null;
    }
    this.modelPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}