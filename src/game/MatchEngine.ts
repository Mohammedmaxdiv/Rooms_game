import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createCharacterRigInstance, RigInstance } from '../characters/rigController';
import { buildArenaMap, BuiltMap } from '../maps/mapBuilder';
import { AabbCollider, MAP_DEFS } from '../maps/mapDefs';
import {
  AppSettings,
  BotDifficulty,
  CharacterCustomization,
  CharacterId,
  GameMode,
  GlooWallSkinId,
  MapId,
  MatchResultSummary,
  RoomParticipant,
  WeaponSlotId,
} from '../types/lobby';
import {
  GLOO_WALL_HEIGHT,
  GLOO_WALL_MAX_HP,
  GLOO_WALL_SKINS,
  WEAPON_CATALOG,
  WeaponDef,
} from '../weapons/weaponCatalog';

export interface MinimapActor {
  id: string;
  x: number;
  z: number;
  yaw: number;
  team: 'alpha' | 'bravo';
  isSelf: boolean;
  alive: boolean;
}

export interface DamageNumberSnapshot {
  id: number;
  amount: number;
  isHeadshot: boolean;
  xPct: number;
  yPct: number;
  opacity: number;
  scale: number;
}

export interface MatchHudSnapshot {
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  weaponIndex: number;
  ammoInMag: number;
  reserveAmmo: number;
  isReloading: boolean;
  isAiming: boolean;
  scopeFov: number;
  isCrouching: boolean;
  glooCharges: number;
  roundNumber: number;
  roundsToWin: number;
  alphaScore: number;
  bravoScore: number;
  alphaAlive: number;
  bravoAlive: number;
  eliminations: number;
  deaths: number;
  damageDealt: number;
  nearLootLabel: string | null;
  isSpectating: boolean;
  spectateTargetName: string;
  yawDeg: number;
  hitFlash: boolean;
  hitConfirmKind: 'none' | 'body' | 'head';
  damageNumbers: DamageNumberSnapshot[];
  killBanner: string;
  minimapActors: MinimapActor[];
  arenaHalfSize: number;
  roundTransitionText: string;
}

export interface MatchInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  isFiring: boolean;
  isAiming: boolean;
  isCrouching: boolean;
  jumpQueued: boolean;
  reloadQueued: boolean;
  glooQueued: boolean;
  lootQueued: boolean;
  switchWeaponQueued: boolean;
}

interface BotDifficultyParams {
  speed: number;
  fireChance: number;
  cooldownMin: number;
  cooldownMax: number;
  spreadRad: number;
  headshotChance: number;
  glooProb: number;
  glooCharges: number;
}

const BOT_DIFFICULTY_CONFIG: Record<BotDifficulty, BotDifficultyParams> = {
  easy: {
    speed: 5.1,
    fireChance: 0.06,
    cooldownMin: 0.85,
    cooldownMax: 1.3,
    spreadRad: 0.095,
    headshotChance: 0.06,
    glooProb: 0.18,
    glooCharges: 2,
  },
  medium: {
    speed: 6.5,
    fireChance: 0.12,
    cooldownMin: 0.5,
    cooldownMax: 0.85,
    spreadRad: 0.055,
    headshotChance: 0.15,
    glooProb: 0.42,
    glooCharges: 2,
  },
  hard: {
    speed: 7.9,
    fireChance: 0.2,
    cooldownMin: 0.34,
    cooldownMax: 0.58,
    spreadRad: 0.032,
    headshotChance: 0.27,
    glooProb: 0.68,
    glooCharges: 3,
  },
  pro: {
    speed: 9.2,
    fireChance: 0.3,
    cooldownMin: 0.22,
    cooldownMax: 0.42,
    spreadRad: 0.018,
    headshotChance: 0.42,
    glooProb: 0.86,
    glooCharges: 4,
  },
};

const WEAPON_TO_SLOT_ID: Record<WeaponDef['id'], WeaponSlotId> = {
  assault_rifle: 'ak',
  ar_heavy: 'ar_heavy',
  tactical_smg: 'smg',
  uzi_gold: 'uzi_gold',
  shotgun: 'shotgun',
  sniper: 'sniper',
  pistol: 'pistol',
};

interface ActorEntity {
  id: string;
  name: string;
  characterId: CharacterId;
  team: 'alpha' | 'bravo';
  isLocal: boolean;
  isBot: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  grounded: boolean;
  crouching: boolean;
  weaponIndex: number;
  unlockedWeapons: number[];
  customization: CharacterCustomization;
  ammoMag: number[];
  reserve: number[];
  reloadTimer: number;
  fireCooldown: number;
  glooCharges: number;
  glooCooldown: number;
  lastDamagedTimer: number;
  aiThinkTimer: number;
  aiTargetX: number;
  aiTargetZ: number;
  rig: RigInstance | null;
  hitProxy: THREE.Mesh;
  nameBar?: THREE.Mesh;
}

interface LootItem {
  id: string;
  weaponIndex: number;
  bonusKind: 'medkit' | 'armor' | 'gloo';
  ammoBonus: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  openProgress: number;
  mesh: THREE.Group;
  lidPivot: THREE.Object3D;
  beacon: THREE.Mesh;
}

interface PlacedGlooWall {
  id: string;
  hp: number;
  collider: AabbCollider;
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
}

interface FloatingDamageEntry {
  id: number;
  amount: number;
  isHeadshot: boolean;
  worldX: number;
  worldY: number;
  worldZ: number;
  age: number;
  ttl: number;
  jitterX: number;
}

interface TracerBeam {
  line: THREE.Line;
  ttl: number;
}

const _raycaster = new THREE.Raycaster();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _centerNdc = new THREE.Vector2(0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildCurvedGlooShape(
  outerR: number,
  thickness: number,
  halfAngleRad: number,
): THREE.Shape {
  const innerR = outerR - thickness;
  const midR = (outerR + innerR) / 2;
  const capR = thickness / 2;
  const a0 = -Math.PI / 2 - halfAngleRad;
  const a1 = -Math.PI / 2 + halfAngleRad;
  const arcSteps = 24;
  const capSteps = 10;

  const shape = new THREE.Shape();

  // Outer curved arc (CCW)
  for (let i = 0; i <= arcSteps; i++) {
    const a = a0 + ((a1 - a0) * i) / arcSteps;
    const px = Math.cos(a) * outerR;
    const py = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }

  // Smooth semicircular right endcap
  const rcx = Math.cos(a1) * midR;
  const rcy = Math.sin(a1) * midR;
  for (let j = 1; j <= capSteps; j++) {
    const ca = a1 + (Math.PI * j) / capSteps;
    shape.lineTo(rcx + Math.cos(ca) * capR, rcy + Math.sin(ca) * capR);
  }

  // Inner curved arc (back to start)
  for (let i = arcSteps - 1; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / arcSteps;
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }

  // Smooth semicircular left endcap
  const lcx = Math.cos(a0) * midR;
  const lcy = Math.sin(a0) * midR;
  for (let j = 1; j < capSteps; j++) {
    const ca = a0 + Math.PI + (Math.PI * j) / capSteps;
    shape.lineTo(lcx + Math.cos(ca) * capR, lcy + Math.sin(ca) * capR);
  }

  shape.closePath();
  return shape;
}

export interface MatchEngineConfig {
  roomName: string;
  mapId: MapId;
  mode: GameMode;
  roundsToWin: number;
  botDifficulty?: BotDifficulty;
  participants: RoomParticipant[];
  localPlayerId: string;
  localCustomization: CharacterCustomization;
  settings: AppSettings;
  isLocalPractice: boolean;
  onHudUpdate: (snap: MatchHudSnapshot) => void;
  onMatchEnd: (summary: MatchResultSummary) => void;
  onSendTransform?: (state: { x: number; y: number; z: number; yaw: number; hp: number; alive: boolean }) => void;
}

export class MatchEngine {
  private container: HTMLElement;
  private cfg: MatchEngineConfig;
  private botDifficulty: BotDifficulty;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private builtMap: BuiltMap;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private paused = false;

  private actors: ActorEntity[] = [];
  private localActor: ActorEntity | null = null;
  private lootItems: LootItem[] = [];
  private glooWalls: PlacedGlooWall[] = [];
  private tracers: TracerBeam[] = [];
  private damagePopups: FloatingDamageEntry[] = [];
  private damageCounter = 0;
  private glooCounter = 0;
  private hitMeshes: THREE.Object3D[] = [];

  private input: MatchInputState = {
    moveX: 0,
    moveY: 0,
    isFiring: false,
    isAiming: false,
    isCrouching: false,
    jumpQueued: false,
    reloadQueued: false,
    glooQueued: false,
    lootQueued: false,
    switchWeaponQueued: false,
  };
  private keysDown = new Set<string>();

  private roundNumber = 1;
  private alphaScore = 0;
  private bravoScore = 0;
  private eliminations = 0;
  private deaths = 0;
  private damageDealt = 0;
  private roundResetTimer = 0;
  private roundTransitionText = '';
  private hitFlashTimer = 0;
  private hitConfirmTimer = 0;
  private hitConfirmKind: 'none' | 'body' | 'head' = 'none';
  private killBanner = '';
  private killBannerTimer = 0;
  private spectateIndex = 0;
  private matchFinished = false;

  private simAccum = 0;
  private hudTimer = 1;
  private netTimer = 0;
  private minimapTimer = 0;
  private lastMinimapActors: MinimapActor[] = [];

  private glooSkinId: GlooWallSkinId;
  // Accurate standing human capsule (~1.84m tall, radius 0.42m)
  private sharedHitGeo = new THREE.CapsuleGeometry(0.42, 1.08, 4, 8);
  private sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
  private disposables: { dispose: () => void }[] = [];

  constructor(container: HTMLElement, cfg: MatchEngineConfig) {
    this.container = container;
    this.cfg = cfg;
    this.botDifficulty = cfg.botDifficulty ?? 'medium';
    this.glooSkinId = cfg.localCustomization.glooSkinId ?? 'gloo_obsidian';
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && cfg.settings.graphicsTier !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && cfg.settings.graphicsTier !== 'low' && cfg.settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, cfg.settings.graphicsTier === 'high' ? 2 : 1.5),
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const mapDef = MAP_DEFS[cfg.mapId];
    this.builtMap = buildArenaMap(cfg.mapId, this.renderer);
    this.scene.background = this.builtMap.group.userData.skyTexture ?? new THREE.Color(mapDef.skyHorizonHex);
    this.scene.fog = new THREE.FogExp2(mapDef.fogHex, mapDef.fogDensity);
    this.scene.add(this.builtMap.group);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 220);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#ffffff', '#3a3a2f', 1.15);
    const sun = new THREE.DirectionalLight('#fff5de', 2.25);
    sun.position.set(22, 36, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.left = -35;
    sun.shadow.camera.right = 35;
    sun.shadow.camera.top = 35;
    sun.shadow.camera.bottom = -35;
    sun.shadow.bias = -0.0006;
    this.scene.add(hemi, sun);

    this.spawnParticipants();
    this.spawnLootCrates();
    this.attachKeyboardListeners();
    this.startLoop();
  }

  private getPreferredStartingWeaponIndex(): number {
    const slot = this.cfg.localCustomization.weaponId;
    if (!slot || slot === 'none') return 0;
    const found = WEAPON_CATALOG.findIndex((w) => WEAPON_TO_SLOT_ID[w.id] === slot);
    return found >= 0 ? found : 0;
  }

  private syncActorWeaponModel(actor: ActorEntity): void {
    if (!actor.rig) return;
    const w = WEAPON_CATALOG[actor.weaponIndex] ?? WEAPON_CATALOG[0];
    const slotId = WEAPON_TO_SLOT_ID[w.id];
    actor.customization = {
      ...actor.customization,
      equipRifle: true,
      weaponId: slotId,
    };
    actor.rig.applyCustomization(actor.customization);
  }

  private spawnParticipants(): void {
    const def = MAP_DEFS[this.cfg.mapId];
    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    let alphaIdx = 0;
    let bravoIdx = 0;

    const startWeaponIdx = this.getPreferredStartingWeaponIndex();
    const activeList = this.cfg.participants.filter((p) => p.team !== 'spectator');

    for (const p of activeList) {
      const team: 'alpha' | 'bravo' = p.team === 'bravo' ? 'bravo' : 'alpha';
      const spawnArr = team === 'alpha' ? def.alphaSpawns : def.bravoSpawns;
      const idx = team === 'alpha' ? alphaIdx++ : bravoIdx++;
      const spawn = spawnArr[idx % spawnArr.length];
      const isLocal = p.playerId === this.cfg.localPlayerId;
      const isBot = Boolean(p.isBot);

      const hitProxy = new THREE.Mesh(this.sharedHitGeo, this.sharedHitMat);
      hitProxy.position.set(spawn.x, spawn.y + 0.96, spawn.z);
      hitProxy.userData.actorId = p.playerId;
      this.scene.add(hitProxy);
      this.hitMeshes.push(hitProxy);

      // Overhead team marker (strictly Gold for allies, White for enemies)
      const markerGeo = new THREE.BoxGeometry(0.42, 0.08, 0.08);
      const markerMat = new THREE.MeshBasicMaterial({
        color: team === 'alpha' ? '#d4af37' : '#ffffff',
      });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(spawn.x, spawn.y + 2.15, spawn.z);
      this.disposables.push(markerGeo, markerMat);
      if (!isLocal) this.scene.add(marker);

      const actorWeaponIdx = isLocal
        ? startWeaponIdx
        : isBot
          ? idx % WEAPON_CATALOG.length
          : 0;
      const baseUnlocked = Array.from(new Set([actorWeaponIdx, 0, 2, 6]));
      const actorCustom: CharacterCustomization = isLocal
        ? {
            ...this.cfg.localCustomization,
            equipRifle: true,
            weaponId: WEAPON_TO_SLOT_ID[WEAPON_CATALOG[actorWeaponIdx].id],
          }
        : {
            outfitId: 'outfit_default',
            outfitTintHex: '#ffffff',
            hairStyleId: 'hair_default',
            hairColorHex: '#ffffff',
            visorHex: '#d4af37',
            equipRifle: true,
            weaponId: WEAPON_TO_SLOT_ID[WEAPON_CATALOG[actorWeaponIdx].id],
          };

      const actor: ActorEntity = {
        id: p.playerId,
        name: p.playerName,
        characterId: p.characterId,
        team,
        isLocal,
        isBot,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        vy: 0,
        yaw: team === 'alpha' ? Math.PI * 0.5 : -Math.PI * 0.5,
        pitch: 0,
        hp: 100,
        maxHp: 100,
        armor: 50,
        maxArmor: 100,
        alive: true,
        grounded: true,
        crouching: false,
        weaponIndex: actorWeaponIdx,
        unlockedWeapons: baseUnlocked,
        customization: actorCustom,
        ammoMag: WEAPON_CATALOG.map((w) => w.magSize),
        reserve: WEAPON_CATALOG.map((w) => w.reserveAmmo),
        reloadTimer: 0,
        fireCooldown: 0,
        glooCharges: isBot ? diffCfg.glooCharges : 3,
        glooCooldown: 0,
        lastDamagedTimer: 0,
        aiThinkTimer: Math.random() * 1.1,
        aiTargetX: 0,
        aiTargetZ: 0,
        rig: null,
        hitProxy,
        nameBar: marker,
      };
      this.actors.push(actor);
      if (isLocal) this.localActor = actor;

      void createCharacterRigInstance(p.characterId, actorCustom)
        .then((rig) => {
          if (this.disposed) {
            rig.dispose();
            return;
          }
          actor.rig = rig;
          rig.root.position.set(actor.x, actor.y, actor.z);
          rig.root.rotation.y = actor.yaw;
          this.scene.add(rig.root);
        })
        .catch(() => {
          // Graceful guard if individual rig fails to load
        });
    }
  }

  private spawnLootCrates(): void {
    // Clear previous loot crates
    for (const l of this.lootItems) this.scene.remove(l.mesh);
    this.lootItems = [];

    const def = MAP_DEFS[this.cfg.mapId];
    // Guaranteed rich variety of weapons inside crates (heavy AR, sniper, shotgun, gold UZI, etc.)
    const crateWeapons = [1, 5, 4, 3, 0, 2, 6];
    const bonusKinds: LootItem['bonusKind'][] = ['medkit', 'armor', 'gloo'];

    const crateMat = new THREE.MeshStandardMaterial({
      color: '#1b1b20',
      roughness: 0.42,
      metalness: 0.52,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      emissive: '#6e5415',
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.85,
    });
    const insideMat = new THREE.MeshStandardMaterial({
      color: '#0e0e12',
      roughness: 0.65,
      metalness: 0.3,
    });
    const handleMat = new THREE.MeshStandardMaterial({
      color: '#e5e5e5',
      roughness: 0.35,
      metalness: 0.75,
    });
    this.disposables.push(crateMat, trimMat, insideMat, handleMat);

    def.lootSpawns.forEach((sp, idx) => {
      const weaponIndex = crateWeapons[idx % crateWeapons.length];
      const wDef = WEAPON_CATALOG[weaponIndex];
      const bonusKind = bonusKinds[idx % bonusKinds.length];
      const ammoBonus = wDef.magSize * 2;

      const group = new THREE.Group();

      // Solid armored chest base (grounded flush on sp.y)
      const baseGeo = new THREE.BoxGeometry(1.18, 0.52, 0.74);
      const base = new THREE.Mesh(baseGeo, crateMat);
      base.position.y = 0.26;
      base.castShadow = true;
      base.receiveShadow = true;

      // Dark recessed interior tray (visible when lid flips open!)
      const trayGeo = new THREE.BoxGeometry(1.04, 0.08, 0.6);
      const tray = new THREE.Mesh(trayGeo, insideMat);
      tray.position.y = 0.5;

      // Subtle glowing ammo pack & weapon silhouette inside crate
      const ammoPackGeo = new THREE.BoxGeometry(0.28, 0.12, 0.22);
      const ammoPack = new THREE.Mesh(ammoPackGeo, trimMat);
      ammoPack.position.set(0.26, 0.55, 0.04);

      const gunSilhouetteGeo = new THREE.BoxGeometry(0.56, 0.08, 0.1);
      const gunSilhouette = new THREE.Mesh(gunSilhouetteGeo, handleMat);
      gunSilhouette.position.set(-0.14, 0.54, -0.06);

      // Base gold rim reinforcement & front latches
      const rimGeo = new THREE.BoxGeometry(1.22, 0.07, 0.78);
      const rim = new THREE.Mesh(rimGeo, trimMat);
      rim.position.y = 0.49;

      const latchGeo = new THREE.BoxGeometry(0.14, 0.16, 0.06);
      const latchL = new THREE.Mesh(latchGeo, trimMat);
      latchL.position.set(-0.32, 0.48, 0.38);
      const latchR = new THREE.Mesh(latchGeo, trimMat);
      latchR.position.set(0.32, 0.48, 0.38);

      // Side carrying handles
      const sideHandleGeo = new THREE.BoxGeometry(0.06, 0.1, 0.28);
      const handleL = new THREE.Mesh(sideHandleGeo, handleMat);
      handleL.position.set(-0.62, 0.32, 0);
      const handleR = new THREE.Mesh(sideHandleGeo, handleMat);
      handleR.position.set(0.62, 0.32, 0);

      // Corner armored brackets
      const cornerGeo = new THREE.BoxGeometry(0.1, 0.54, 0.1);
      const corners = [
        [-0.56, 0.27, -0.34],
        [0.56, 0.27, -0.34],
        [-0.56, 0.27, 0.34],
        [0.56, 0.27, 0.34],
      ].map(([cx, cy, cz]) => {
        const cm = new THREE.Mesh(cornerGeo, trimMat);
        cm.position.set(cx, cy, cz);
        return cm;
      });

      // Hinged lid pivoted at the back edge (-Z)
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.52, -0.37);
      const lidGeo = new THREE.BoxGeometry(1.2, 0.16, 0.76);
      const lidMesh = new THREE.Mesh(lidGeo, crateMat);
      lidMesh.position.set(0, 0.08, 0.37);
      lidMesh.castShadow = true;
      const lidStripeGeo = new THREE.BoxGeometry(0.92, 0.04, 0.14);
      const lidStripe = new THREE.Mesh(lidStripeGeo, trimMat);
      lidStripe.position.set(0, 0.17, 0.37);
      lidPivot.add(lidMesh, lidStripe);

      // Subtle floating gold diamond beacon above closed crate
      const beaconGeo = new THREE.OctahedronGeometry(0.16, 0);
      const beacon = new THREE.Mesh(beaconGeo, trimMat);
      beacon.position.y = 1.18;

      group.add(base, tray, ammoPack, gunSilhouette, rim, latchL, latchR, handleL, handleR, ...corners, lidPivot, beacon);
      group.position.set(sp.x, sp.y, sp.z);
      group.rotation.y = (idx % 2 === 0 ? 0 : Math.PI / 2) + (idx % 3 === 1 ? 0.3 : 0);
      this.scene.add(group);

      this.disposables.push(
        baseGeo,
        trayGeo,
        ammoPackGeo,
        gunSilhouetteGeo,
        rimGeo,
        latchGeo,
        sideHandleGeo,
        cornerGeo,
        lidGeo,
        lidStripeGeo,
        beaconGeo,
      );

      this.lootItems.push({
        id: `loot-${this.roundNumber}-${idx}`,
        weaponIndex,
        bonusKind,
        ammoBonus,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        collected: false,
        openProgress: 0,
        mesh: group,
        lidPivot,
        beacon,
      });
    });
  }

  private disposeGlooWall(gw: PlacedGlooWall): void {
    this.scene.remove(gw.group);
    const disposed = new Set<THREE.BufferGeometry | THREE.Material>();
    for (const m of gw.hitMeshes) {
      if (!disposed.has(m.geometry)) {
        m.geometry.dispose();
        disposed.add(m.geometry);
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!disposed.has(mat)) {
          mat.dispose();
          disposed.add(mat);
        }
      }
    }
  }

  private clearGlooWalls(): void {
    for (const gw of this.glooWalls) {
      this.disposeGlooWall(gw);
    }
    this.glooWalls = [];
  }

  private getAllColliders(): AabbCollider[] {
    return [...this.builtMap.colliders, ...this.glooWalls.map((g) => g.collider)];
  }

  private resolveMovementWithCollisions(actor: ActorEntity, nx: number, nz: number): void {
    const r = 0.45;
    const halfArena = this.builtMap.def.arenaHalfSize - 1;
    let fx = Math.max(-halfArena, Math.min(halfArena, nx));
    let fz = Math.max(-halfArena, Math.min(halfArena, nz));

    const colliders = this.getAllColliders();
    for (const c of colliders) {
      if (actor.y >= c.maxY - 0.18) continue;
      if (actor.y + 1.6 <= c.minY) continue;

      if (fx + r > c.minX && fx - r < c.maxX && actor.z + r > c.minZ && actor.z - r < c.maxZ) {
        if (actor.x <= c.minX) fx = c.minX - r;
        else if (actor.x >= c.maxX) fx = c.maxX + r;
      }
      if (fx + r > c.minX && fx - r < c.maxX && fz + r > c.minZ && fz - r < c.maxZ) {
        if (actor.z <= c.minZ) fz = c.minZ - r;
        else if (actor.z >= c.maxZ) fz = c.maxZ + r;
      }
    }

    actor.x = fx;
    actor.z = fz;
  }

  private groundHeightAt(x: number, z: number, currentY: number): number {
    let h = 0;
    for (const c of this.builtMap.colliders) {
      if (!c.isWalkableTop) continue;
      if (x >= c.minX - 0.3 && x <= c.maxX + 0.3 && z >= c.minZ - 0.3 && z <= c.maxZ + 0.3) {
        if (c.maxY <= currentY + 0.72 && c.maxY > h) {
          h = c.maxY;
        }
      }
    }
    return h;
  }

  private placeGlooWall(actor: ActorEntity): void {
    if (actor.glooCharges <= 0 || !actor.alive) return;
    actor.glooCharges -= 1;

    const chosenSkinId: GlooWallSkinId = actor.isLocal
      ? this.glooSkinId
      : actor.team === 'alpha'
        ? 'gloo_obsidian'
        : 'gloo_ivory';
    const skin = GLOO_WALL_SKINS.find((s) => s.id === chosenSkinId) ?? GLOO_WALL_SKINS[0];

    const dist = 3.05;
    const gx = actor.x + Math.sin(actor.yaw) * dist;
    const gz = actor.z + Math.cos(actor.yaw) * dist;
    const gy = this.groundHeightAt(gx, gz, actor.y);

    // Smoothly curved tactical Gloo Shield with rounded bevels & semicircular wing ends (ZERO sharp edges)
    const outerR = 2.72;
    const thickness = 0.34;
    const halfAngle = 0.64; // ~73° wraparound curve protecting actor flanks
    const midR = outerR - thickness / 2;
    const coreHeight = Math.max(1.2, GLOO_WALL_HEIGHT - 0.34);

    const bodyShape = buildCurvedGlooShape(outerR, thickness, halfAngle);
    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: coreHeight,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.1,
      bevelSegments: 6,
      curveSegments: 28,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.translate(0, 0.16, -midR + 0.08);
    bodyGeo.computeVertexNormals();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: skin.primaryHex,
      emissive: skin.emissiveHex,
      emissiveIntensity: chosenSkinId === 'gloo_obsidian' ? 0.05 : 0.18,
      roughness: 0.28,
      metalness: 0.38,
    });

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;

    // Sleek curved top gold crest trim sitting proudly along the rounded top edge
    const crestShape = buildCurvedGlooShape(outerR + 0.025, thickness + 0.06, halfAngle * 0.94);
    const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.04,
      bevelSegments: 4,
      curveSegments: 24,
    });
    crestGeo.rotateX(-Math.PI / 2);
    crestGeo.translate(0, GLOO_WALL_HEIGHT - 0.11, -midR + 0.08);
    crestGeo.computeVertexNormals();

    const crestMat = new THREE.MeshStandardMaterial({
      color: skin.trimHex,
      emissive: skin.trimHex,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.85,
    });
    const crestMesh = new THREE.Mesh(crestGeo, crestMat);

    // Subtle mid waist accent stripe wrapping the curved front
    const bandGeo = new THREE.ExtrudeGeometry(
      buildCurvedGlooShape(outerR + 0.035, thickness + 0.08, halfAngle * 0.92),
      {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.028,
        bevelSize: 0.03,
        bevelSegments: 3,
        curveSegments: 24,
      },
    );
    bandGeo.rotateX(-Math.PI / 2);
    bandGeo.translate(0, GLOO_WALL_HEIGHT * 0.46, -midR + 0.08);
    bandGeo.computeVertexNormals();
    const bandMesh = new THREE.Mesh(bandGeo, crestMat);

    const id = `gloo-${++this.glooCounter}`;
    bodyMesh.userData.glooId = id;
    crestMesh.userData.glooId = id;
    bandMesh.userData.glooId = id;

    const group = new THREE.Group();
    group.add(bodyMesh, crestMesh, bandMesh);
    group.position.set(gx, gy, gz);
    group.rotation.y = actor.yaw;
    this.scene.add(group);

    // Bounding AABB aligned to curved wall footprint
    const wallWidth = 3.25;
    const wallDepth = 0.72;
    const cos = Math.abs(Math.cos(actor.yaw));
    const sin = Math.abs(Math.sin(actor.yaw));
    const halfX = (wallWidth * cos + wallDepth * sin) / 2;
    const halfZ = (wallWidth * sin + wallDepth * cos) / 2;

    this.glooWalls.push({
      id,
      hp: GLOO_WALL_MAX_HP,
      group,
      hitMeshes: [bodyMesh, crestMesh, bandMesh],
      collider: {
        id,
        minX: gx - halfX,
        maxX: gx + halfX,
        minY: gy,
        maxY: gy + GLOO_WALL_HEIGHT,
        minZ: gz - halfZ,
        maxZ: gz + halfZ,
        blocksBullets: true,
      },
    });
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, isGold: boolean): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: isGold ? '#f2cf66' : '#ffffff', transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, ttl: 0.08 });
  }

  private pushDamageNumber(victim: ActorEntity, amount: number, isHeadshot: boolean): void {
    this.damagePopups.push({
      id: ++this.damageCounter,
      amount,
      isHeadshot,
      worldX: victim.x,
      worldY: victim.y + (victim.crouching ? 1.72 : 2.12),
      worldZ: victim.z,
      age: 0,
      ttl: 0.9,
      jitterX: (Math.random() - 0.5) * 28,
    });
    if (this.damagePopups.length > 24) {
      this.damagePopups.shift();
    }
  }

  private fireActorWeapon(shooter: ActorEntity): void {
    const weapon = WEAPON_CATALOG[shooter.weaponIndex];
    if (shooter.reloadTimer > 0 || shooter.fireCooldown > 0) return;
    if (shooter.ammoMag[shooter.weaponIndex] <= 0) {
      this.startReload(shooter);
      return;
    }

    shooter.ammoMag[shooter.weaponIndex] -= 1;
    shooter.fireCooldown = weapon.fireRateSec;
    shooter.rig?.setAnimState('fire');

    const origin = _v1.set(shooter.x, shooter.y + (shooter.crouching ? 1.12 : 1.48), shooter.z);
    const dir = _v2.set(
      Math.sin(shooter.yaw) * Math.cos(shooter.pitch),
      Math.sin(shooter.pitch),
      Math.cos(shooter.yaw) * Math.cos(shooter.pitch),
    );

    const obstacles: THREE.Object3D[] = [
      ...this.builtMap.bulletMeshes,
      ...this.glooWalls.flatMap((g) => g.hitMeshes),
    ];
    const enemyProxies = this.actors
      .filter((a) => a.alive && a.id !== shooter.id && a.team !== shooter.team)
      .map((a) => a.hitProxy);

    // Align local player shots precisely with center crosshair / telescopic reticle
    if (shooter.isLocal) {
      _raycaster.setFromCamera(_centerNdc, this.camera);
      _raycaster.far = weapon.range;
      const aimHits = _raycaster.intersectObjects([...obstacles, ...enemyProxies], false);
      let targetPt = _v3.copy(this.camera.position).addScaledVector(_raycaster.ray.direction, weapon.range);
      if (aimHits.length > 0 && aimHits[0].distance > 2.2) {
        targetPt = aimHits[0].point;
      }
      dir.copy(targetPt).sub(origin).normalize();
    }

    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    const spread = shooter.isLocal
      ? this.input.isAiming
        ? weapon.adsSpreadRad
        : weapon.spreadRad
      : diffCfg.spreadRad;
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    _raycaster.set(origin, dir);
    _raycaster.far = weapon.range;

    const hits = _raycaster.intersectObjects([...obstacles, ...enemyProxies], false);
    const endPoint = _v3.copy(origin).addScaledVector(dir, weapon.range);

    if (hits.length > 0) {
      const first = hits[0];
      endPoint.copy(first.point);

      const glooId = first.object.userData.glooId as string | undefined;
      if (glooId) {
        const gwIdx = this.glooWalls.findIndex((g) => g.id === glooId);
        if (gwIdx >= 0) {
          this.glooWalls[gwIdx].hp -= weapon.damage;
          if (this.glooWalls[gwIdx].hp <= 0) {
            const removed = this.glooWalls.splice(gwIdx, 1)[0];
            this.disposeGlooWall(removed);
          }
        }
      } else {
        const victimId = first.object.userData.actorId as string | undefined;
        if (victimId) {
          const victim = this.actors.find((a) => a.id === victimId);
          if (victim && victim.alive) {
            const relY = first.point.y - victim.y;
            const headThreshold = victim.crouching ? 1.02 : 1.36;
            const isHeadshot = shooter.isBot
              ? Math.random() < diffCfg.headshotChance
              : relY >= headThreshold;
            const rawDmg = isHeadshot ? weapon.headshotDamage : weapon.damage;
            this.applyDamage(shooter, victim, rawDmg, isHeadshot);
          }
        }
      }
    }

    this.spawnTracer(origin, endPoint, shooter.isLocal);
  }

  private applyDamage(
    attacker: ActorEntity,
    victim: ActorEntity,
    rawDmg: number,
    isHeadshot: boolean,
  ): void {
    let remaining = rawDmg;
    if (victim.armor > 0) {
      const absorbed = Math.min(victim.armor, Math.round(rawDmg * 0.4));
      victim.armor -= absorbed;
      remaining -= absorbed;
    }
    victim.hp = Math.max(0, victim.hp - remaining);
    victim.lastDamagedTimer = 2.0;

    // Show floating damage numbers above enemy head (Red = Headshot, Yellow = Body)
    if (!victim.isLocal) {
      this.pushDamageNumber(victim, rawDmg, isHeadshot);
    }

    if (attacker.isLocal) {
      this.damageDealt += rawDmg;
      this.hitConfirmKind = isHeadshot ? 'head' : 'body';
      this.hitConfirmTimer = 0.22;
    }
    if (victim.isLocal) {
      this.hitFlashTimer = 0.22;
    }

    // Reactive Bot Gloo Wall defense when shot!
    if (victim.isBot && victim.alive && victim.glooCharges > 0 && victim.glooCooldown <= 0) {
      const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
      if (Math.random() < diffCfg.glooProb) {
        victim.yaw = Math.atan2(attacker.x - victim.x, attacker.z - victim.z);
        this.placeGlooWall(victim);
        victim.glooCooldown = 5.5;
      } else {
        victim.glooCooldown = 2.2;
      }
    }

    if (victim.hp <= 0 && victim.alive) {
      victim.alive = false;
      victim.hitProxy.visible = false;
      if (victim.nameBar) victim.nameBar.visible = false;
      victim.rig?.setAnimState('death');

      if (attacker.isLocal) {
        this.eliminations += 1;
        this.killBanner = victim.name;
        this.killBannerTimer = 2.4;
      }
      if (victim.isLocal) {
        this.deaths += 1;
      }

      this.checkRoundEnd();
    }
  }

  private checkRoundEnd(): void {
    if (this.roundResetTimer > 0 || this.matchFinished) return;
    const alphaAlive = this.actors.filter((a) => a.team === 'alpha' && a.alive).length;
    const bravoAlive = this.actors.filter((a) => a.team === 'bravo' && a.alive).length;

    if (alphaAlive === 0 || bravoAlive === 0) {
      const winner: 'alpha' | 'bravo' = alphaAlive > 0 ? 'alpha' : 'bravo';
      if (winner === 'alpha') this.alphaScore += 1;
      else this.bravoScore += 1;

      if (this.alphaScore >= this.cfg.roundsToWin || this.bravoScore >= this.cfg.roundsToWin) {
        this.finishMatch(winner);
      } else {
        this.roundResetTimer = 2.5;
        this.roundTransitionText =
          winner === 'alpha'
            ? this.cfg.settings.language === 'ar'
              ? `فاز الفريق ألفا بالجولة ${this.roundNumber}`
              : `Team Alpha wins Round ${this.roundNumber}`
            : this.cfg.settings.language === 'ar'
              ? `فاز الفريق برافو بالجولة ${this.roundNumber}`
              : `Team Bravo wins Round ${this.roundNumber}`;
      }
    }
  }

  private startNextRound(): void {
    this.roundNumber += 1;
    this.roundTransitionText = '';
    this.damagePopups = [];
    this.clearGlooWalls();
    this.spawnLootCrates();

    const def = MAP_DEFS[this.cfg.mapId];
    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    let alphaIdx = 0;
    let bravoIdx = 0;
    for (const a of this.actors) {
      const arr = a.team === 'alpha' ? def.alphaSpawns : def.bravoSpawns;
      const sp = arr[(a.team === 'alpha' ? alphaIdx++ : bravoIdx++) % arr.length];
      a.x = sp.x;
      a.y = sp.y;
      a.z = sp.z;
      a.vy = 0;
      a.yaw = a.team === 'alpha' ? Math.PI * 0.5 : -Math.PI * 0.5;
      a.hp = 100;
      a.armor = 50;
      a.alive = true;
      a.glooCharges = a.isBot ? diffCfg.glooCharges : 3;
      a.glooCooldown = 0;
      a.lastDamagedTimer = 0;
      a.ammoMag = WEAPON_CATALOG.map((w) => w.magSize);
      a.reserve = WEAPON_CATALOG.map((w) => w.reserveAmmo);
      a.reloadTimer = 0;
      a.hitProxy.visible = true;
      a.hitProxy.position.set(a.x, a.y + 0.96, a.z);
      if (a.nameBar && !a.isLocal) {
        a.nameBar.visible = true;
      }
      a.rig?.setAnimState('idle');
    }
  }

  private finishMatch(winningTeam: 'alpha' | 'bravo'): void {
    if (this.matchFinished) return;
    this.matchFinished = true;
    const playerTeam = this.localActor?.team ?? 'alpha';
    const won = winningTeam === playerTeam;
    const xpEarned = (won ? 80 : 35) + this.eliminations * 25 + Math.floor(this.damageDealt * 0.1);

    this.cfg.onMatchEnd({
      roomName: this.cfg.roomName,
      mapId: this.cfg.mapId,
      mode: this.cfg.mode,
      playerTeam,
      winningTeam,
      alphaScore: this.alphaScore,
      bravoScore: this.bravoScore,
      eliminations: this.eliminations,
      deaths: this.deaths,
      damageDealt: this.damageDealt,
      roundsPlayed: this.roundNumber,
      xpEarned,
      isLocalPractice: this.cfg.isLocalPractice,
    });
  }

  private startReload(actor: ActorEntity): void {
    const w = WEAPON_CATALOG[actor.weaponIndex];
    if (actor.reloadTimer > 0) return;
    if (actor.ammoMag[actor.weaponIndex] >= w.magSize) return;
    if (actor.reserve[actor.weaponIndex] <= 0) return;
    actor.reloadTimer = w.reloadSec;
    actor.rig?.setAnimState('reload');
  }

  private checkNearbyLoot(actor: ActorEntity): LootItem | null {
    for (const l of this.lootItems) {
      if (l.collected) continue;
      const dx = actor.x - l.x;
      const dz = actor.z - l.z;
      if (dx * dx + dz * dz < 2.6 * 2.6 && Math.abs(actor.y - l.y) < 1.6) {
        return l;
      }
    }
    return null;
  }

  private collectLoot(actor: ActorEntity, item: LootItem): void {
    item.collected = true;
    item.beacon.visible = false;

    // Grant weapon + ammo from the loot crate
    const prevWeapon = actor.weaponIndex;
    if (!actor.unlockedWeapons.includes(item.weaponIndex)) {
      actor.unlockedWeapons.push(item.weaponIndex);
    }
    actor.reserve[item.weaponIndex] += item.ammoBonus;
    actor.ammoMag[item.weaponIndex] = WEAPON_CATALOG[item.weaponIndex].magSize;

    // Also top up current weapon reserve slightly
    actor.reserve[actor.weaponIndex] += Math.round(WEAPON_CATALOG[actor.weaponIndex].magSize * 0.5);

    // Bonus tactical utility inside crate
    if (item.bonusKind === 'medkit') actor.hp = Math.min(actor.maxHp, actor.hp + 40);
    else if (item.bonusKind === 'armor') actor.armor = Math.min(actor.maxArmor, actor.armor + 45);
    else actor.glooCharges = Math.min(6, actor.glooCharges + 2);

    // Equip newly picked weapon for local player immediately so crate feels rewarding
    if (actor.isLocal && item.weaponIndex !== prevWeapon) {
      actor.weaponIndex = item.weaponIndex;
      actor.reloadTimer = 0;
      this.syncActorWeaponModel(actor);
    }
  }

  private updateBotAI(bot: ActorEntity, dt: number): void {
    if (!bot.alive) return;
    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    const enemies = this.actors.filter((a) => a.alive && a.team !== bot.team);
    if (enemies.length === 0) {
      bot.rig?.setAnimState('idle');
      return;
    }

    let nearest = enemies[0];
    let bestDistSq = Infinity;
    for (const e of enemies) {
      const d = (e.x - bot.x) ** 2 + (e.z - bot.z) ** 2;
      if (d < bestDistSq) {
        bestDistSq = d;
        nearest = e;
      }
    }
    const dist = Math.sqrt(bestDistSq);

    bot.aiThinkTimer -= dt;
    if (bot.aiThinkTimer <= 0) {
      bot.aiThinkTimer = 0.95 + Math.random() * 1.15;
      const angle = Math.atan2(nearest.x - bot.x, nearest.z - bot.z) + (Math.random() - 0.5) * 1.25;
      const step = dist > 11 ? 7.5 : 3.5;
      bot.aiTargetX = bot.x + Math.sin(angle) * step;
      bot.aiTargetZ = bot.z + Math.cos(angle) * step;
    }

    const toEnemyYaw = Math.atan2(nearest.x - bot.x, nearest.z - bot.z);
    bot.yaw = THREE.MathUtils.damp(bot.yaw, toEnemyYaw, this.botDifficulty === 'pro' ? 9 : 6, dt);

    const mx = bot.aiTargetX - bot.x;
    const mz = bot.aiTargetZ - bot.z;
    const mLen = Math.hypot(mx, mz);
    if (mLen > 0.6) {
      this.resolveMovementWithCollisions(
        bot,
        bot.x + (mx / mLen) * diffCfg.speed * dt,
        bot.z + (mz / mLen) * diffCfg.speed * dt,
      );
      bot.rig?.setAnimState('run');
    } else {
      bot.rig?.setAnimState('idle');
    }

    // Loot crates pickup by bots
    const loot = this.checkNearbyLoot(bot);
    if (loot) this.collectLoot(bot, loot);

    // Tactical Gloo Wall placement if low HP or recently damaged in line-of-sight
    if (
      bot.hp < 65 &&
      bot.glooCharges > 0 &&
      bot.glooCooldown <= 0 &&
      dist < 24 &&
      Math.random() < diffCfg.glooProb * dt * 0.8
    ) {
      bot.yaw = toEnemyYaw;
      this.placeGlooWall(bot);
      bot.glooCooldown = 6.0;
    }

    // Shoot with difficulty-scaled cadence & line-of-sight check
    if (dist < 32 && bot.fireCooldown <= 0 && bot.reloadTimer <= 0) {
      const origin = _v1.set(bot.x, bot.y + 1.45, bot.z);
      const target = _v2.set(nearest.x, nearest.y + 1.25, nearest.z);
      const dir = target.sub(origin).normalize();
      _raycaster.set(origin, dir);
      _raycaster.far = dist;
      const blockers = this.builtMap.bulletMeshes.concat(
        this.glooWalls.flatMap((g) => g.hitMeshes),
      );
      const blocked = _raycaster.intersectObjects(blockers, false).length > 0;
      if (!blocked) {
        bot.pitch = 0;
        if (Math.random() < diffCfg.fireChance) {
          this.fireActorWeapon(bot);
          bot.fireCooldown =
            diffCfg.cooldownMin + Math.random() * (diffCfg.cooldownMax - diffCfg.cooldownMin);
        }
      }
    }
  }

  private stepSimulation(dt: number): void {
    if (this.paused || this.matchFinished) return;

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.hitConfirmTimer > 0) {
      this.hitConfirmTimer = Math.max(0, this.hitConfirmTimer - dt);
      if (this.hitConfirmTimer === 0) this.hitConfirmKind = 'none';
    }
    if (this.killBannerTimer > 0) {
      this.killBannerTimer = Math.max(0, this.killBannerTimer - dt);
      if (this.killBannerTimer === 0) this.killBanner = '';
    }

    if (this.roundResetTimer > 0) {
      this.roundResetTimer -= dt;
      if (this.roundResetTimer <= 0) {
        this.startNextRound();
      }
      return;
    }

    for (const a of this.actors) {
      if (a.fireCooldown > 0) a.fireCooldown = Math.max(0, a.fireCooldown - dt);
      if (a.glooCooldown > 0) a.glooCooldown = Math.max(0, a.glooCooldown - dt);
      if (a.lastDamagedTimer > 0) a.lastDamagedTimer = Math.max(0, a.lastDamagedTimer - dt);
      if (a.reloadTimer > 0) {
        a.reloadTimer -= dt;
        if (a.reloadTimer <= 0) {
          const w = WEAPON_CATALOG[a.weaponIndex];
          const needed = w.magSize - a.ammoMag[a.weaponIndex];
          const take = Math.min(needed, a.reserve[a.weaponIndex]);
          a.ammoMag[a.weaponIndex] += take;
          a.reserve[a.weaponIndex] -= take;
        }
      }

      if (!a.alive) continue;

      if (a.isLocal) {
        // Combine touch joystick + keyboard WASD
        let mx = this.input.moveX;
        let my = this.input.moveY;
        if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) my += 1;
        if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) my -= 1;
        if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) mx -= 1;
        if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) mx += 1;

        const len = Math.hypot(mx, my);
        if (len > 1) {
          mx /= len;
          my /= len;
        }

        a.crouching = this.input.isCrouching || this.keysDown.has('KeyC');
        // Faster, snappier tactical movement speeds
        const baseSpeed = a.crouching ? 5.6 : this.input.isAiming ? 6.4 : 10.2;

        const forwardX = Math.sin(a.yaw);
        const forwardZ = Math.cos(a.yaw);
        const rightX = -Math.cos(a.yaw);
        const rightZ = Math.sin(a.yaw);

        const vx = (forwardX * my + rightX * mx) * baseSpeed;
        const vz = (forwardZ * my + rightZ * mx) * baseSpeed;

        this.resolveMovementWithCollisions(a, a.x + vx * dt, a.z + vz * dt);

        if ((this.input.jumpQueued || this.keysDown.has('Space')) && a.grounded) {
          a.vy = 7.8;
          a.grounded = false;
          this.input.jumpQueued = false;
        }

        if (this.input.reloadQueued || this.keysDown.has('KeyR')) {
          this.startReload(a);
          this.input.reloadQueued = false;
        }

        if (this.input.glooQueued || this.keysDown.has('KeyG')) {
          this.placeGlooWall(a);
          this.input.glooQueued = false;
        }

        if (this.input.switchWeaponQueued) {
          const list = a.unlockedWeapons.length > 0 ? a.unlockedWeapons : [0];
          const curIdx = list.indexOf(a.weaponIndex);
          a.weaponIndex = list[(curIdx + 1) % list.length];
          a.reloadTimer = 0;
          this.syncActorWeaponModel(a);
          this.input.switchWeaponQueued = false;
        }

        if (this.input.lootQueued || this.keysDown.has('KeyE')) {
          const nearby = this.checkNearbyLoot(a);
          if (nearby) this.collectLoot(a, nearby);
          this.input.lootQueued = false;
        }

        if (this.input.isFiring) {
          this.fireActorWeapon(a);
        } else if (a.reloadTimer > 0) {
          a.rig?.setAnimState('reload');
        } else if (!a.grounded) {
          a.rig?.setAnimState('jump');
        } else if (a.crouching) {
          a.rig?.setAnimState('crouch');
        } else if (len > 0.12) {
          a.rig?.setAnimState(this.input.isAiming ? 'walk' : 'run');
        } else {
          a.rig?.setAnimState(this.input.isAiming ? 'aim' : 'idle');
        }
      } else if (a.isBot) {
        this.updateBotAI(a, dt);
      }

      // Gravity & grounded check
      const groundY = this.groundHeightAt(a.x, a.z, a.y);
      a.vy -= 19.5 * dt;
      a.y += a.vy * dt;
      if (a.y <= groundY) {
        a.y = groundY;
        a.vy = 0;
        a.grounded = true;
      }

      a.hitProxy.position.set(a.x, a.y + (a.crouching ? 0.74 : 0.96), a.z);
      if (a.nameBar) {
        a.nameBar.position.set(a.x, a.y + 2.15, a.z);
        a.nameBar.lookAt(this.camera.position);
      }
      if (a.rig) {
        a.rig.root.position.set(a.x, a.y, a.z);
        a.rig.root.rotation.y = a.yaw;
      }
    }
  }

  public setInputState(patch: Partial<MatchInputState>): void {
    Object.assign(this.input, patch);
  }

  public addLookDelta(dx: number, dy: number): void {
    if (!this.localActor || !this.localActor.alive) return;
    const sens = (this.input.isAiming ? this.cfg.settings.aimSensitivity : this.cfg.settings.sensitivity) * 0.0046;
    this.localActor.yaw -= dx * sens;
    this.localActor.pitch = Math.max(-0.52, Math.min(0.45, this.localActor.pitch - dy * sens));
  }

  public cycleSpectatorTarget(): void {
    const alive = this.actors.filter((a) => a.alive);
    if (alive.length > 0) {
      this.spectateIndex = (this.spectateIndex + 1) % alive.length;
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public updateSize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public applyRemotePlayerState(playerId: string, state: { x: number; y: number; z: number; yaw: number; hp: number; alive: boolean }): void {
    const actor = this.actors.find((a) => a.id === playerId && !a.isLocal);
    if (!actor) return;
    actor.x = state.x;
    actor.y = state.y;
    actor.z = state.z;
    actor.yaw = state.yaw;
    actor.hp = state.hp;
    if (!state.alive && actor.alive) {
      actor.alive = false;
      actor.hitProxy.visible = false;
      actor.rig?.setAnimState('death');
    }
  }

  private attachKeyboardListeners(): void {
    const onDown = (e: KeyboardEvent) => this.keysDown.add(e.code);
    const onUp = (e: KeyboardEvent) => this.keysDown.delete(e.code);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    this.disposables.push({
      dispose: () => {
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
      },
    });
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.06);
      const elapsed = this.clock.getElapsedTime();

      const FIXED_DT = 1 / 30;
      this.simAccum += dt;
      while (this.simAccum >= FIXED_DT) {
        this.stepSimulation(FIXED_DT);
        this.simAccum -= FIXED_DT;
      }

      // Animate all rigs & grounded loot crates (lid hinges open when looted!)
      for (const a of this.actors) {
        a.rig?.update(dt, elapsed);
      }
      for (const l of this.lootItems) {
        if (!l.collected) {
          l.beacon.rotation.y = elapsed * 2.2;
          l.beacon.position.y = 1.18 + Math.sin(elapsed * 3.0) * 0.09;
        } else if (l.openProgress < 1) {
          l.openProgress = Math.min(1, l.openProgress + dt * 4.5);
          l.lidPivot.rotation.x = -l.openProgress * 1.65;
        }
      }

      // Age floating damage numbers
      for (let i = this.damagePopups.length - 1; i >= 0; i--) {
        this.damagePopups[i].age += dt;
        if (this.damagePopups[i].age >= this.damagePopups[i].ttl) {
          this.damagePopups.splice(i, 1);
        }
      }

      // Fade tracers
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        const tr = this.tracers[i];
        tr.ttl -= dt;
        if (tr.ttl <= 0) {
          this.scene.remove(tr.line);
          tr.line.geometry.dispose();
          (tr.line.material as THREE.Material).dispose();
          this.tracers.splice(i, 1);
        }
      }

      // Third-person camera / Telescopic Scope camera / Spectator camera
      let camTargetActor = this.localActor;
      let isSpectating = false;
      if (!camTargetActor || !camTargetActor.alive) {
        const alive = this.actors.filter((a) => a.alive);
        if (alive.length > 0) {
          camTargetActor = alive[this.spectateIndex % alive.length];
          isSpectating = true;
        }
      }

      const activeWeapon = WEAPON_CATALOG[this.localActor?.weaponIndex ?? 0] ?? WEAPON_CATALOG[0];
      if (camTargetActor) {
        const aim = this.input.isAiming && !isSpectating;
        const backDist = aim ? 0.12 : isSpectating ? 5.2 : 4.15;
        const sideOffset = aim ? 0.0 : 0.68;
        const camHeight = aim
          ? camTargetActor.crouching
            ? 1.18
            : 1.54
          : camTargetActor.crouching
            ? 1.48
            : 1.98;
        const targetFov = aim ? activeWeapon.scopeFov : 62;
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 15, dt);
        this.camera.updateProjectionMatrix();

        // Hide local rig whenever telescopic scope is active so helmet/shoulders never clip the lens
        if (this.localActor?.rig) {
          this.localActor.rig.root.visible = !aim;
        }

        const cx =
          camTargetActor.x -
          Math.sin(camTargetActor.yaw) * backDist +
          Math.cos(camTargetActor.yaw) * sideOffset;
        const cz =
          camTargetActor.z -
          Math.cos(camTargetActor.yaw) * backDist -
          Math.sin(camTargetActor.yaw) * sideOffset;
        const cy = camTargetActor.y + camHeight - Math.sin(camTargetActor.pitch) * (aim ? 0.0 : 1.4);

        this.camera.position.x = aim ? cx : THREE.MathUtils.damp(this.camera.position.x, cx, 14, dt);
        this.camera.position.y = aim ? cy : THREE.MathUtils.damp(this.camera.position.y, cy, 14, dt);
        this.camera.position.z = aim ? cz : THREE.MathUtils.damp(this.camera.position.z, cz, 14, dt);

        _v1.set(
          camTargetActor.x + Math.sin(camTargetActor.yaw) * 18,
          camTargetActor.y + 1.44 + Math.sin(camTargetActor.pitch) * 14,
          camTargetActor.z + Math.cos(camTargetActor.yaw) * 18,
        );
        this.camera.lookAt(_v1);
      }

      // 20Hz network transform sync
      this.netTimer += dt;
      if (this.netTimer >= 0.05 && this.localActor && this.cfg.onSendTransform) {
        this.netTimer = 0;
        this.cfg.onSendTransform({
          x: this.localActor.x,
          y: this.localActor.y,
          z: this.localActor.z,
          yaw: this.localActor.yaw,
          hp: this.localActor.hp,
          alive: this.localActor.alive,
        });
      }

      // 10Hz minimap data snapshot
      this.minimapTimer += dt;
      if (this.minimapTimer >= 0.1) {
        this.minimapTimer = 0;
        this.lastMinimapActors = this.actors.map((a) => ({
          id: a.id,
          x: a.x,
          z: a.z,
          yaw: a.yaw,
          team: a.team,
          isSelf: a.isLocal,
          alive: a.alive,
        }));
      }

      // Throttled HUD updates (~15Hz for crisp damage number rise)
      this.hudTimer += dt;
      if (this.hudTimer >= 0.065 && this.localActor) {
        this.hudTimer = 0;
        const nearby = this.localActor.alive ? this.checkNearbyLoot(this.localActor) : null;
        const lootLabel = nearby
          ? this.cfg.settings.language === 'ar'
            ? `فتح الصندوق: ${WEAPON_CATALOG[nearby.weaponIndex].nameAr} + ذخيرة`
            : `Open Crate: ${WEAPON_CATALOG[nearby.weaponIndex].nameEn} + Ammo`
          : null;

        // Project active floating damage numbers into screen coordinates
        const width = Math.max(1, this.container.clientWidth);
        const projectedDamages: DamageNumberSnapshot[] = [];
        for (const d of this.damagePopups) {
          _proj.set(d.worldX, d.worldY + d.age * 1.15, d.worldZ).project(this.camera);
          if (_proj.z >= -1 && _proj.z <= 1) {
            const xPct = (_proj.x * 0.5 + 0.5) * 100 + (d.jitterX / width) * 100;
            const yPct = (-_proj.y * 0.5 + 0.5) * 100;
            if (xPct >= 2 && xPct <= 98 && yPct >= 2 && yPct <= 96) {
              const t = d.age / d.ttl;
              projectedDamages.push({
                id: d.id,
                amount: d.amount,
                isHeadshot: d.isHeadshot,
                xPct,
                yPct,
                opacity: t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 1,
                scale: d.isHeadshot ? 1.25 - t * 0.2 : 1.0 - t * 0.12,
              });
            }
          }
        }

        this.cfg.onHudUpdate({
          hp: Math.round(this.localActor.hp),
          maxHp: this.localActor.maxHp,
          armor: Math.round(this.localActor.armor),
          maxArmor: this.localActor.maxArmor,
          weaponIndex: this.localActor.weaponIndex,
          ammoInMag: this.localActor.ammoMag[this.localActor.weaponIndex],
          reserveAmmo: this.localActor.reserve[this.localActor.weaponIndex],
          isReloading: this.localActor.reloadTimer > 0,
          isAiming: this.input.isAiming,
          scopeFov: activeWeapon.scopeFov,
          isCrouching: this.localActor.crouching,
          glooCharges: this.localActor.glooCharges,
          roundNumber: this.roundNumber,
          roundsToWin: this.cfg.roundsToWin,
          alphaScore: this.alphaScore,
          bravoScore: this.bravoScore,
          alphaAlive: this.actors.filter((a) => a.team === 'alpha' && a.alive).length,
          bravoAlive: this.actors.filter((a) => a.team === 'bravo' && a.alive).length,
          eliminations: this.eliminations,
          deaths: this.deaths,
          damageDealt: this.damageDealt,
          nearLootLabel: lootLabel,
          isSpectating,
          spectateTargetName: isSpectating && camTargetActor ? camTargetActor.name : '',
          yawDeg: ((this.localActor.yaw * 180) / Math.PI + 360) % 360,
          hitFlash: this.hitFlashTimer > 0,
          hitConfirmKind: this.hitConfirmKind,
          damageNumbers: projectedDamages,
          killBanner: this.killBanner,
          minimapActors: this.lastMinimapActors,
          arenaHalfSize: this.builtMap.def.arenaHalfSize,
          roundTransitionText: this.roundTransitionText,
        });
      }

      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
    };

    if (this.isSoftwareGl) this.frameId = window.setTimeout(tick, 16);
    else this.frameId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    for (const a of this.actors) {
      a.rig?.dispose();
    }
    this.clearGlooWalls();
    this.builtMap.dispose();
    this.sharedHitGeo.dispose();
    this.sharedHitMat.dispose();
    for (const d of this.disposables) d.dispose();
    this.envTarget?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
