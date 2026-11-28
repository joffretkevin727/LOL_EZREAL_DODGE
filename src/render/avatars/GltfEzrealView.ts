import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AnimState, PlayerState } from '../../core/engine/Types';
import { AvatarView } from './AvatarView';
import { PlaceholderAvatarView } from './PlaceholderAvatarView';

// Si Ezreal regarde à l'envers, passe cette valeur à Math.PI
const MODEL_YAW_OFFSET = 0;
const TARGET_HEIGHT = 2.1;

type VisualAnimKey = AnimState | 'DEAD';

export class GltfEzrealView implements AvatarView {
  public readonly root = new THREE.Group();
  private readonly modelPivot = new THREE.Group();
  private fallbackView: PlaceholderAvatarView | null;
  private isLoaded = false;

  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private currentAction: THREE.AnimationAction | null = null;
  private currentKey: VisualAnimKey | null = null;
  private attackToggle = false;
  private readonly hitboxMat: THREE.MeshBasicMaterial;
  private readonly modelMaterials: THREE.MeshStandardMaterial[] = [];

  constructor(hitboxRadius: number, modelUrl = '/models/ezreal.glb') {
    const ringGeo = new THREE.RingGeometry(hitboxRadius - 0.06, hitboxRadius, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.hitboxMat = new THREE.MeshBasicMaterial({
      color: 0x0ac8b9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const hitboxRing = new THREE.Mesh(ringGeo, this.hitboxMat);
    hitboxRing.position.y = 0.02;
    this.root.add(hitboxRing);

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
            obj.frustumCulled = false;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                this.modelMaterials.push(m);
              }
            }
          }
        });

        // Calibrage de l'échelle et pose des pieds au sol (y = 0)
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);

        if (rawSize.y > 0.0001) {
          model.scale.setScalar(TARGET_HEIGHT / rawSize.y);
        }

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);

        model.position.set(-center.x, -scaledBox.min.y, -center.z);
        this.modelPivot.rotation.y = MODEL_YAW_OFFSET;
        this.modelPivot.add(model);

        // Initialisation de l'AnimationMixer et indexation des clips
        this.mixer = new THREE.AnimationMixer(model);
        for (const clip of gltf.animations) {
          this.actions.set(clip.name, this.mixer.clipAction(clip));
        }

        if (this.fallbackView) {
          this.root.remove(this.fallbackView.root);
          this.fallbackView.dispose();
          this.fallbackView = null;
        }
        this.isLoaded = true;

        // Démarre immédiatement en Idle
        this.playState('IDLE', 0);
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

    if (!this.isLoaded) {
      if (this.fallbackView) {
        this.fallbackView.sync(state, dt);
        this.fallbackView.root.position.set(0, 0, 0);
        this.fallbackView.root.rotation.y = 0;
      }
      return;
    }

    const desiredKey: VisualAnimKey = state.hp <= 0 ? 'DEAD' : state.animState;
    if (desiredKey !== this.currentKey) {
      this.playState(desiredKey, state.passiveStacks);
    }
    // Flash rouge subtil sur Ezreal quand il subit des dégâts
    for (const mat of this.modelMaterials) {
      if (state.hitFlashTimer > 0) {
        mat.emissive.setHex(0xff3b30);
        mat.emissiveIntensity = 0.55;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }

    // Couleur du cercle au sol selon les cumuls du Passif (cyan -> doré à 5/5)
    this.hitboxMat.color.setHex(state.passiveStacks >= state.passiveMaxStacks ? 0xffd166 : 0x0ac8b9);
    this.hitboxMat.opacity = 0.55 + state.passiveStacks * 0.08;
    this.mixer?.update(dt);
  }

  private playState(key: VisualAnimKey, passiveStacks: number): void {
    this.currentKey = key;

    let clipName = 'ezreal_idle.anm';
    let loopMode: THREE.AnimationActionLoopStyles = THREE.LoopRepeat;
    let clampWhenFinished = false;
    let fadeDuration = 0.12;
    let timeScale = 1.0;

    switch (key) {
      case 'IDLE':
        clipName = 'ezreal_idle.anm';
        fadeDuration = 0.16;
        break;
      case 'MOVE':
        clipName = 'ezreal_run.anm';
        fadeDuration = 0.12;
        timeScale = 1.15;
        break;
      case 'ATTACK':
        this.attackToggle = !this.attackToggle;
        clipName = this.attackToggle ? 'ezreal_attack1.anm' : 'ezreal_attack2.anm';
        loopMode = THREE.LoopOnce;
        fadeDuration = 0.06;
        timeScale = 1.2 + passiveStacks * 0.12;
        break;
      case 'CAST_Q':
        clipName = 'ezreal_spell1.anm';
        loopMode = THREE.LoopOnce;
        fadeDuration = 0.05;
        timeScale = 1.4;
        break;
      case 'CAST_W':
        clipName = 'ezreal_spell2.anm';
        loopMode = THREE.LoopOnce;
        fadeDuration = 0.05;
        timeScale = 1.4;
        break;
      case 'CAST_E':
        clipName = 'ezreal_spell3_generic.anm';
        loopMode = THREE.LoopOnce;
        fadeDuration = 0.04;
        timeScale = 1.3;
        break;
      case 'CAST_R':
        clipName = 'ezreal_spell4.anm';
        loopMode = THREE.LoopOnce;
        fadeDuration = 0.06;
        timeScale = 1.05;
        break;
      case 'DEAD':
        clipName = 'ezreal_death.anm';
        loopMode = THREE.LoopOnce;
        clampWhenFinished = true;
        fadeDuration = 0.1;
        break;
    }

    const nextAction = this.actions.get(clipName) ?? this.actions.get('ezreal_idle.anm');
    if (!nextAction) return;

    nextAction.reset();
    nextAction.setLoop(loopMode, loopMode === THREE.LoopOnce ? 1 : Infinity);
    nextAction.clampWhenFinished = clampWhenFinished;
    nextAction.timeScale = timeScale;

    if (this.currentAction && this.currentAction !== nextAction) {
      this.currentAction.fadeOut(fadeDuration);
      nextAction.fadeIn(fadeDuration).play();
    } else {
      nextAction.play();
    }

    this.currentAction = nextAction;
  }

  public dispose(): void {
    this.mixer?.stopAllAction();
    this.mixer = null;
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