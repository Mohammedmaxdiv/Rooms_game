import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createCharacterRigInstance, RigInstance } from '../characters/rigController';
import { buildArenaMap, BuiltMap } from '../maps/mapBuilder';
import { AabbCollider, MAP_DEFS } from '../maps/mapDefs';
import {
  AppSettings,
  CharacterCustomization,
  CharacterId,
  GameMode,
  GlooWallSkinId,
  MapId,
  MatchResultSummary,
  RoomParticipant,
} from '../types/lobby';
import {
  GLOO_WALL_DEPTH,
  GLOO_WALL_HEIGHT,
  GLOO_WALL_MAX_HP,
  GLOO_WALL_SKINS,
  GLOO_WALL_WIDTH,
  WEAPON_CATALOG,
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
  ammoMag: number[];
  reserve: number[];
  reloadTimer: number;
  fireCooldown: number;
  glooCharges: number;
  aiThinkTimer: number;
  aiTargetX: number;
  aiTargetZ: number;
  rig: RigInstance | null;
  hitProxy: THREE.Mesh;
  nameBar?: THREE.Mesh;
}

interface LootItem {
  id: string;
  kind: 'medkit' | 'armor' | 'ammo' | 'gloo';
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
}

interface PlacedGlooWall {
  id: string;
  hp: number;
  collider: AabbCollider;
  mesh: THREE.Mesh;
}

interface TracerBeam {
  line: THREE.Line;
  ttl: number;
}

const _raycaster = new THREE.Raycaster();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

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

export interface MatchEngineConfig {
  roomName: string;
  mapId: MapId;
  mode: GameMode;
  roundsToWin: number;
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
  private killBanner = '';
  private killBannerTimer = 0;
  private spectateIndex = 0;
  private matchFinished = false;

  private simAccum = 0;
  private hudTimer = 0;
  private netTimer = 0;
  private minimapTimer = 0;
  private lastMinimapActors: MinimapActor[] = [];

  private glooSkinId: GlooWallSkinId;
  private sharedHitGeo = new THREE.CapsuleGeometry(0.42, 1.0, 4, 8);
  private sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
  private disposables: { dispose: () => void }[] = [];

  constructor(container: HTMLElement, cfg: MatchEngineConfig) {
    this.container = container;
    this.cfg = cfg;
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

  private spawnParticipants(): void {
    const def = MAP_DEFS[this.cfg.mapId];
    let alphaIdx = 0;
    let bravoIdx = 0;

    const activeList = this.cfg.participants.filter((p) => p.team !== 'spectator');
    for (const p of activeList) {
      const team: 'alpha' | 'bravo' = p.team === 'bravo' ? 'bravo' : 'alpha';
      const spawnArr = team === 'alpha' ? def.alphaSpawns : def.bravoSpawns;
      const idx = team === 'alpha' ? alphaIdx++ : bravoIdx++;
      const spawn = spawnArr[idx % spawnArr.length];
      const isLocal = p.playerId === this.cfg.localPlayerId;

      const hitProxy = new THREE.Mesh(this.sharedHitGeo, this.sharedHitMat);
      hitProxy.position.set(spawn.x, spawn.y + 0.92, spawn.z);
      hitProxy.userData.actorId = p.playerId;
      this.scene.add(hitProxy);
      this.hitMeshes.push(hitProxy);

      // Overhead team bar (strictly White/Gold for allies, Black/White marker for enemies)
      const markerGeo = new THREE.BoxGeometry(0.42, 0.08, 0.08);
      const markerMat = new THREE.MeshBasicMaterial({
        color: team === 'alpha' ? '#d4af37' : '#ffffff',
      });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(spawn.x, spawn.y + 2.15, spawn.z);
      this.disposables.push(markerGeo, markerMat);
      if (!isLocal) this.scene.add(marker);

      const actor: ActorEntity = {
        id: p.playerId,
        name: p.playerName,
        characterId: p.characterId,
        team,
        isLocal,
        isBot: Boolean(p.isBot),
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
        weaponIndex: 0,
        ammoMag: WEAPON_CATALOG.map((w) => w.magSize),
        reserve: WEAPON_CATALOG.map((w) => w.reserveAmmo),
        reloadTimer: 0,
        fireCooldown: 0,
        glooCharges: 2,
        aiThinkTimer: Math.random() * 1.2,
        aiTargetX: 0,
        aiTargetZ: 0,
        rig: null,
        hitProxy,
        nameBar: marker,
      };
      this.actors.push(actor);
      if (isLocal) this.localActor = actor;

      void createCharacterRigInstance(
        p.characterId,
        isLocal ? this.cfg.localCustomization : undefined,
      )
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
    // Clear previous loot
    for (const l of this.lootItems) this.scene.remove(l.mesh);
    this.lootItems = [];

    const def = MAP_DEFS[this.cfg.mapId];
    const kinds: LootItem['kind'][] = ['medkit', 'armor', 'ammo', 'gloo'];

    def.lootSpawns.forEach((sp, idx) => {
      const kind = kinds[idx % kinds.length];
      const group = new THREE.Group();
      const baseGeo = new THREE.BoxGeometry(0.62, 0.38, 0.62);
      const baseMat = new THREE.MeshStandardMaterial({
        color: kind === 'medkit' ? '#e8e8e8' : kind === 'armor' ? '#1c1c21' : kind === 'gloo' ? '#b89122' : '#303036',
        roughness: 0.35,
        metalness: 0.55,
      });
      const bandGeo = new THREE.BoxGeometry(0.66, 0.1, 0.66);
      const bandMat = new THREE.MeshStandardMaterial({
        color: '#d4af37',
        emissive: '#8c6d1f',
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.85,
      });
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.22;
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = 0.26;
      group.add(base, band);
      group.position.set(sp.x, sp.y, sp.z);
      this.scene.add(group);
      this.disposables.push(baseGeo, baseMat, bandGeo, bandMat);

      this.lootItems.push({
        id: `loot-${this.roundNumber}-${idx}`,
        kind,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        collected: false,
        mesh: group,
      });
    });
  }

  private clearGlooWalls(): void {
    for (const gw of this.glooWalls) {
      this.scene.remove(gw.mesh);
      gw.mesh.geometry.dispose();
      (gw.mesh.material as THREE.Material).dispose();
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
      // Skip if actor feet are comfortably above collider top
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

    const skin = GLOO_WALL_SKINS.find((s) => s.id === this.glooSkinId) ?? GLOO_WALL_SKINS[0];
    const dist = 3.1;
    const gx = actor.x + Math.sin(actor.yaw) * dist;
    const gz = actor.z + Math.cos(actor.yaw) * dist;
    const gy = this.groundHeightAt(gx, gz, actor.y);

    // Fixed curved/tactical Gloo Wall geometry (only color/skin varies)
    const geo = new THREE.BoxGeometry(GLOO_WALL_WIDTH, GLOO_WALL_HEIGHT, GLOO_WALL_DEPTH);
    const mat = new THREE.MeshStandardMaterial({
      color: skin.primaryHex,
      emissive: skin.emissiveHex,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.65,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(gx, gy + GLOO_WALL_HEIGHT / 2, gz);
    mesh.rotation.y = actor.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const id = `gloo-${++this.glooCounter}`;
    mesh.userData.glooId = id;
    this.scene.add(mesh);

    const cos = Math.abs(Math.cos(actor.yaw));
    const sin = Math.abs(Math.sin(actor.yaw));
    const halfX = (GLOO_WALL_WIDTH * cos + GLOO_WALL_DEPTH * sin) / 2;
    const halfZ = (GLOO_WALL_WIDTH * sin + GLOO_WALL_DEPTH * cos) / 2;

    this.glooWalls.push({
      id,
      hp: GLOO_WALL_MAX_HP,
      mesh,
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

    const origin = _v1.set(shooter.x, shooter.y + (shooter.crouching ? 1.15 : 1.48), shooter.z);
    const dir = _v2.set(
      Math.sin(shooter.yaw) * Math.cos(shooter.pitch),
      Math.sin(shooter.pitch),
      Math.cos(shooter.yaw) * Math.cos(shooter.pitch),
    );
    const spread = shooter.isLocal && this.input.isAiming ? weapon.adsSpreadRad : weapon.spreadRad;
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    _raycaster.set(origin, dir);
    _raycaster.far = weapon.range;

    const obstacles: THREE.Object3D[] = [
      ...this.builtMap.bulletMeshes,
      ...this.glooWalls.map((g) => g.mesh),
    ];
    const enemyProxies = this.actors
      .filter((a) => a.alive && a.id !== shooter.id && a.team !== shooter.team)
      .map((a) => a.hitProxy);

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
            this.scene.remove(removed.mesh);
            removed.mesh.geometry.dispose();
            (removed.mesh.material as THREE.Material).dispose();
          }
        }
      } else {
        const victimId = first.object.userData.actorId as string | undefined;
        if (victimId) {
          const victim = this.actors.find((a) => a.id === victimId);
          if (victim && victim.alive) {
            this.applyDamage(shooter, victim, weapon.damage);
          }
        }
      }
    }

    this.spawnTracer(origin, endPoint, shooter.isLocal);
  }

  private applyDamage(attacker: ActorEntity, victim: ActorEntity, rawDmg: number): void {
    let remaining = rawDmg;
    if (victim.armor > 0) {
      const absorbed = Math.min(victim.armor, Math.round(rawDmg * 0.45));
      victim.armor -= absorbed;
      remaining -= absorbed;
    }
    victim.hp = Math.max(0, victim.hp - remaining);

    if (attacker.isLocal) {
      this.damageDealt += rawDmg;
    }
    if (victim.isLocal) {
      this.hitFlashTimer = 0.22;
    }

    if (victim.hp <= 0 && victim.alive) {
      victim.alive = false;
      victim.hitProxy.visible = false;
      if (victim.nameBar) victim.nameBar.visible = false;
      victim.rig?.setAnimState('death');

      if (attacker.isLocal) {
        this.eliminations += 1;
        this.killBanner = `${victim.name}`;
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
    this.clearGlooWalls();
    this.spawnLootCrates();

    const def = MAP_DEFS[this.cfg.mapId];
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
      a.glooCharges = 2;
      a.ammoMag = WEAPON_CATALOG.map((w) => w.magSize);
      a.reserve = WEAPON_CATALOG.map((w) => w.reserveAmmo);
      a.reloadTimer = 0;
      a.hitProxy.visible = true;
      a.hitProxy.position.set(a.x, a.y + 0.92, a.z);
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
    // Honest deterministic XP calculation from real match performance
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
      if (dx * dx + dz * dz < 2.2 * 2.2 && Math.abs(actor.y - l.y) < 1.5) {
        return l;
      }
    }
    return null;
  }

  private collectLoot(actor: ActorEntity, item: LootItem): void {
    item.collected = true;
    item.mesh.visible = false;
    if (item.kind === 'medkit') actor.hp = Math.min(actor.maxHp, actor.hp + 45);
    else if (item.kind === 'armor') actor.armor = Math.min(actor.maxArmor, actor.armor + 50);
    else if (item.kind === 'gloo') actor.glooCharges = Math.min(5, actor.glooCharges + 2);
    else {
      actor.reserve[actor.weaponIndex] += WEAPON_CATALOG[actor.weaponIndex].magSize;
    }
  }

  private updateBotAI(bot: ActorEntity, dt: number): void {
    if (!bot.alive) return;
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
      bot.aiThinkTimer = 1.1 + Math.random() * 1.4;
      const angle = Math.atan2(nearest.x - bot.x, nearest.z - bot.z) + (Math.random() - 0.5) * 1.1;
      const step = dist > 11 ? 7 : 3;
      bot.aiTargetX = bot.x + Math.sin(angle) * step;
      bot.aiTargetZ = bot.z + Math.cos(angle) * step;
    }

    const toEnemyYaw = Math.atan2(nearest.x - bot.x, nearest.z - bot.z);
    bot.yaw = THREE.MathUtils.damp(bot.yaw, toEnemyYaw, 6, dt);

    const mx = bot.aiTargetX - bot.x;
    const mz = bot.aiTargetZ - bot.z;
    const mLen = Math.hypot(mx, mz);
    if (mLen > 0.6) {
      const speed = 4.6;
      this.resolveMovementWithCollisions(bot, bot.x + (mx / mLen) * speed * dt, bot.z + (mz / mLen) * speed * dt);
      bot.rig?.setAnimState('run');
    } else {
      bot.rig?.setAnimState('idle');
    }

    // Check loot pickup by bots
    const loot = this.checkNearbyLoot(bot);
    if (loot) this.collectLoot(bot, loot);

    // Shoot with fair tactical cadence & check line of sight
    if (dist < 28 && bot.fireCooldown <= 0 && bot.reloadTimer <= 0) {
      const origin = _v1.set(bot.x, bot.y + 1.45, bot.z);
      const target = _v2.set(nearest.x, nearest.y + 1.25, nearest.z);
      const dir = target.sub(origin).normalize();
      _raycaster.set(origin, dir);
      _raycaster.far = dist;
      const blockers = this.builtMap.bulletMeshes.concat(this.glooWalls.map((g) => g.mesh));
      const blocked = _raycaster.intersectObjects(blockers, false).length > 0;
      if (!blocked) {
        bot.pitch = 0;
        if (Math.random() < 0.08) {
          this.fireActorWeapon(bot);
          bot.fireCooldown = 0.55 + Math.random() * 0.45;
        }
      }
    }
  }

  private stepSimulation(dt: number): void {
    if (this.paused || this.matchFinished) return;

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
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
        const baseSpeed = a.crouching ? 4.0 : this.input.isAiming ? 4.8 : 7.6;

        // Forward relative to yaw (camera looks toward +sin(yaw), +cos(yaw))
        const forwardX = Math.sin(a.yaw);
        const forwardZ = Math.cos(a.yaw);
        const rightX = -Math.cos(a.yaw);
        const rightZ = Math.sin(a.yaw);

        const vx = (forwardX * my + rightX * mx) * baseSpeed;
        const vz = (forwardZ * my + rightZ * mx) * baseSpeed;

        this.resolveMovementWithCollisions(a, a.x + vx * dt, a.z + vz * dt);

        if ((this.input.jumpQueued || this.keysDown.has('Space')) && a.grounded) {
          a.vy = 7.4;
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
          a.weaponIndex = (a.weaponIndex + 1) % WEAPON_CATALOG.length;
          a.reloadTimer = 0;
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

      a.hitProxy.position.set(a.x, a.y + (a.crouching ? 0.72 : 0.92), a.z);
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

      // 30Hz Simulation target
      const FIXED_DT = 1 / 30;
      this.simAccum += dt;
      while (this.simAccum >= FIXED_DT) {
        this.stepSimulation(FIXED_DT);
        this.simAccum -= FIXED_DT;
      }

      // Animate all rigs & loot bobbing
      for (const a of this.actors) {
        a.rig?.update(dt, elapsed);
      }
      for (const l of this.lootItems) {
        if (!l.collected) {
          l.mesh.rotation.y = elapsed * 1.4;
          l.mesh.position.y = l.y + Math.sin(elapsed * 2.4) * 0.08;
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

      // Third-person over-the-shoulder camera (or Spectator camera if eliminated)
      let camTargetActor = this.localActor;
      let isSpectating = false;
      if (!camTargetActor || !camTargetActor.alive) {
        const alive = this.actors.filter((a) => a.alive);
        if (alive.length > 0) {
          camTargetActor = alive[this.spectateIndex % alive.length];
          isSpectating = true;
        }
      }

      if (camTargetActor) {
        const aim = this.input.isAiming && !isSpectating;
        const backDist = aim ? 2.55 : isSpectating ? 5.2 : 4.25;
        const sideOffset = aim ? 0.82 : 0.68;
        const camHeight = aim ? 1.62 : camTargetActor.crouching ? 1.48 : 1.98;
        const targetFov = aim ? 44 : 62;
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
        this.camera.updateProjectionMatrix();

        const cx =
          camTargetActor.x -
          Math.sin(camTargetActor.yaw) * backDist +
          Math.cos(camTargetActor.yaw) * sideOffset;
        const cz =
          camTargetActor.z -
          Math.cos(camTargetActor.yaw) * backDist -
          Math.sin(camTargetActor.yaw) * sideOffset;
        const cy = camTargetActor.y + camHeight - Math.sin(camTargetActor.pitch) * 1.4;

        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, cx, 12, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, cy, 12, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, cz, 12, dt);

        _v1.set(
          camTargetActor.x + Math.sin(camTargetActor.yaw) * 14,
          camTargetActor.y + 1.38 + Math.sin(camTargetActor.pitch) * 10,
          camTargetActor.z + Math.cos(camTargetActor.yaw) * 14,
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

      // Throttled HUD updates (~12Hz) to prevent unnecessary React re-renders
      this.hudTimer += dt;
      if (this.hudTimer >= 0.08 && this.localActor) {
        this.hudTimer = 0;
        const nearby = this.localActor.alive ? this.checkNearbyLoot(this.localActor) : null;
        const lootLabel = nearby
          ? nearby.kind === 'medkit'
            ? this.cfg.settings.language === 'ar' ? 'حقيبة إسعاف' : 'Medkit'
            : nearby.kind === 'armor'
              ? this.cfg.settings.language === 'ar' ? 'درع تكتيكي' : 'Armor Vest'
              : nearby.kind === 'gloo'
                ? 'Gloo Wall'
                : this.cfg.settings.language === 'ar' ? 'ذخيرة' : 'Ammo'
          : null;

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
