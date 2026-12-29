import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createCharacterRigInstance, loadGltfCached, RigInstance } from '../player/rigController';
import { buildArenaMap, BuiltMap } from '../maps/mapBuilder';
import { AabbCollider, InteractiveDoorDef, MAP_DEFS, WindowOpening } from '../maps/mapDefs';
import { getTerrainHeight, getTerrainSlopeInfo, TerrainSlopeInfo } from '../maps/terrainHeightMap';
import { getGpuProfile, getTargetPixelRatio, isMobileDevice } from '../../shared/utils/webglUtils';
import { prepareWeaponHierarchy } from '../weapons/weaponMaterials';
import { buildLuxuryWeaponPrepared, isProceduralWeaponUrl } from '../weapons/luxuryWeaponBuilder';
import { buildGlooWallGroup } from '../weapons/glooWallBuilder';
import { CombatCollisionSystem } from './CombatCollisionSystem';
import { PhysicsWorld } from './PhysicsWorld';
import { buildSceneEnvironment, SceneEnvironmentHandle } from './SceneEnvironment';
import { PostFXPipeline } from './PostFXPipeline';
import {
  AppSettings,
  BotDifficulty,
  CharacterCustomization,
  CharacterId,
  CharacterSkillId,
  EmoteId,
  GameMode,
  GlooWallSkinId,
  MapId,
  MatchResultSummary,
  MatchScoreboardEntry,
  MeleeId,
  RoomParticipant,
  WeaponSlotId,
} from '../../shared/types/lobby';
import { CHARACTER_MAP } from '../../data/characters/characters';
import { intersectRayAabbDistance, ThirdPersonCameraController } from './ThirdPersonCameraController';
import { NavGrid, NavPoint } from './NavGrid';
import { VfxSystem } from './VfxSystem';
import { ZoneSystem } from './ZoneSystem';
import {
  playAmbientTickSfx,
  playBooyahSfx,
  playBotCalloutSfx,
  playExplosionSfx,
  playFootstepSfx,
  playGlooBreakSfx,
  playGlooDeploySfx,
  playGrenadeBounceSfx,
  playGrenadePinSfx,
  playGunshotSfx,
  playHitConfirmSfx,
  playKillStreakSfx,
  playKnockdownSfx,
  playLootOpenSfx,
  playMeleeSwingSfx,
  playRecoilClickSfx,
  playReloadDoneSfx,
  playReloadSfx,
  playRoundEndSfx,
  playTeamPingSfx,
} from '../audio/matchAudio';
import {
  GLOO_WALL_HEIGHT,
  GLOO_WALL_MAX_HP,
  GLOO_WALL_SKINS,
  WEAPON_CATALOG,
  WeaponDef,
  WeaponScopeType,
} from '../weapons/weaponCatalog';
import {
  DEFAULT_ROOM_SETTINGS,
  RoomCustomSettings,
  RoomTheme,
} from '../../shared/types/roomSettings';
import {
  ArmorSpec,
  ROUND_SHOP_WEAPONS,
  RoundShopWeapon,
  SHOP_TIMING,
  getHelmetMitigationPct,
  getRangeDropOffMultiplier,
} from '../../data/shop/roundShopCatalog';

const MAX_GLOO_WALLS_PER_ACTOR = 4;
const ROUND_DURATION_SEC = 90;
const PRE_JUMP_CROUCH_SEC = 0.0;
const JUMP_GRAVITY = 21.0;
const JUMP_LAUNCH_VY = Math.sqrt(2 * JUMP_GRAVITY * 1.38); // Crisp realistic 1.38m apex (~7.61 m/s, ~0.725s airtime)
const VAULT_DURATION_SEC = 0.42;
const COYOTE_TIME_SEC = 0.14;
const JUMP_BUFFER_SEC = 0.14;

export interface MinimapActor {
  id: string;
  x: number;
  z: number;
  yaw: number;
  team: 'alpha' | 'bravo';
  isSelf: boolean;
  alive: boolean;
}

export interface SquadMemberSnapshot {
  id: string;
  name: string;
  slotNumber: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isDowned: boolean;
  isSelf: boolean;
  kills: number;
}

export interface DamageNumberSnapshot {
  id: number;
  amount: number;
  isHeadshot: boolean;
  colorKind?: 'head' | 'body' | 'crit' | 'vehicle';
  xPct: number;
  yPct: number;
  opacity: number;
  scale: number;
}

export interface DamageArrowSnapshot {
  id: number;
  angleDeg: number;
  opacity: number;
}

export interface HeadshotMarkerSnapshot {
  id: number;
  xPct: number;
  yPct: number;
  opacity: number;
  scale: number;
}

export interface KillFeedEntry {
  id: number;
  attackerName: string;
  attackerTeam: 'alpha' | 'bravo';
  victimName: string;
  victimTeam: 'alpha' | 'bravo';
  weaponId: string;
  isHeadshot: boolean;
  isKnockdown: boolean;
  age: number;
}

/** Distance-scaled smart hit & aim-assist radius (meters) */
function getSmartAimRadiusForDistance(distM: number): number {
  if (distM >= 80) return 2.8;
  if (distM >= 50) return 2.35;
  if (distM >= 30) return 2.0; // 30-50m -> 2.0m
  if (distM >= 20) return 1.5; // 20-30m -> 1.5m
  if (distM >= 15) return 1.0; // 15-20m -> 1.0m
  if (distM >= 10) return 0.55; // 10-15m -> 0.55m
  if (distM >= 5) return 0.35;  // 5-10m  -> 0.35m
  return 0.22;                  // < 5m   -> 0.22m
}

export interface WeaponSlotSnapshot {
  index: number;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
}

export type ConsumableType = 'bandage' | 'medkit' | 'energy';
export type BotRole = 'aggressive' | 'defensive' | 'sniper' | 'patrol';
export type ActorMoveState = 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'crouch' | 'prone';
export type ReviveState = 'alive' | 'downed' | 'reviving' | 'dead';

export interface LootNearbyItem {
  crateId: string;
  kind: 'weapon' | 'ammo' | 'utility';
  weaponIndex?: number;
  bonusKind?: 'bandage' | 'medkit' | 'energy' | 'armor' | 'gloo';
  labelAr: string;
  labelEn: string;
  countText?: string;
}

export interface MatchHudSnapshot {
  hp: number;
  pendingHeal: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  weaponIndex: number;
  ammoInMag: number;
  reserveAmmo: number;
  weaponSlots: WeaponSlotSnapshot[];
  isReloading: boolean;
  isFiring: boolean;
  isAiming: boolean;
  scopeType: WeaponScopeType;
  scopeLabel: string;
  scopeFov: number;
  crosshairSpreadPx: number;
  isCrouching: boolean;
  isProne?: boolean;
  isRunningHold: boolean;
  isSprintLocked: boolean;
  isHealing: boolean;
  healProgress01: number;
  healCooldownSec: number;
  healBlockedReason: string;
  bandages: number;
  medkits: number;
  energyDrinks: number;
  activeConsumable: ConsumableType;
  energyBuffSec: number;
  legSlowActive: boolean;
  zoneStage: number;
  zoneRadius: number;
  zoneTargetRadius: number;
  zoneCenterX: number;
  zoneCenterZ: number;
  zoneTimeLeftSec: number;
  zoneIsShrinking: boolean;
  isOutsideZone: boolean;
  zoneDistOutside: number;
  zoneDamagePerSec: number;
  activeEmoteId: EmoteId | null;
  isEnemyTargetLocked: boolean;
  glooCharges: number;
  grenades: number;
  unlimitedGloo: boolean;
  nearDownedTeammateId: string | null;
  nearDownedTeammateName: string;
  isLocalDowned: boolean;
  reviveProgress01: number;
  isRevivingTeammate: boolean;
  teamPingText: string;
  teamPingSender: string;
  activeGlooCount: number;
  isGlooPreviewing: boolean;
  roundNumber: number;
  roundTimeLeftSec: number;
  roundsToWin: number;
  alphaScore: number;
  bravoScore: number;
  alphaAlive: number;
  bravoAlive: number;
  eliminations: number;
  deaths: number;
  damageDealt: number;
  nearLootLabel: string | null;
  hasNearbyLoot: boolean;
  nearbyDoorOpen: boolean | null;
  playerSlopeDeg: number;
  terrainZone: string;
  lootNearbyItems: LootNearbyItem[];
  isSpectating: boolean;
  spectateTargetName: string;
  yawDeg: number;
  hitFlash: boolean;
  hitConfirmKind: 'none' | 'body' | 'head';
  damageNumbers: DamageNumberSnapshot[];
  headshotMarkers: HeadshotMarkerSnapshot[];
  damageArrows: DamageArrowSnapshot[];
  bloodIntensity01: number;
  bloodSideRad: number;
  isLocalDead: boolean;
  isUnarmed: boolean;
  equippedMeleeId?: MeleeId;
  killBanner: string;
  minimapActors: MinimapActor[];
  squadMembers?: SquadMemberSnapshot[];
  minimapWalls?: { x: number; z: number; w: number; d: number; walkable: boolean }[];
  minimapCrates?: { x: number; z: number; opened: boolean }[];
  minimapGlooWalls?: { x: number; z: number; yaw: number; team: 'alpha' | 'bravo' }[];
  arenaHalfSize: number;
  arenaHalfX?: number;
  arenaHalfZ?: number;
  roundTransitionText: string;
  perfStats?: PerformanceSnapshot;
  // Round Shop + Red Cube + Room Settings HUD state
  roomTheme: RoomTheme;
  roundElapsedSec: number;
  roundShopWindowActive: boolean;
  roundShopOpen: boolean;
  roundShopTimeLeftSec: number;
  redCubeActive: boolean;
  redCubeTimeLeftSec: number;
  roundCoins: number;
  helmetLevel: number;
  vestLevel: number;
  backpackLevel: number;
  ep: number;
  maxEp: number;
  ownedShopWeaponIds: string[];
  selectedLoadoutIds: string[];
  equippedShopWeaponId: string | null;
  ownedLobbyWeapons: string[];
  killFeed: KillFeedEntry[];
  streakLabel: string;
  streakCount: number;
  isBooyah: boolean;
  reloadProgress01: number;
  grenadeDangerDistM: number | null;
  fastGlooEnabled: boolean;
  skillId: CharacterSkillId;
  skillNameAr: string;
  skillNameEn: string;
  skillAccentHex: string;
  skillCooldownLeftSec: number;
  skillCooldownMaxSec: number;
  skillActiveLeftSec: number;
  reconActive: boolean;
  selectedPerk: 'bleed' | 'field_rec' | 'fast_rev';
  winStreak: number;
  lossStreak: number;
  nextRoundWinCoins: number;
  nextRoundLossCoins: number;
}

export interface PerformanceSnapshot {
  fps: number;
  avgFps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  objects: number;
  activeCharacters: number;
  memoryMb?: number;
  cameraLatencyMs: number;
  physicsTimeMs: number;
}

export interface MatchInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  isFiring: boolean;
  isAiming: boolean;
  isCrouching: boolean;
  isProne?: boolean;
  isRunningHold?: boolean;
  jumpQueued: boolean;
  reloadQueued: boolean;
  healQueued?: boolean;
  selectConsumable?: ConsumableType;
  reviveQueued?: boolean;
  isRevivingHold?: boolean;
  grenadeQueued?: boolean;
  teamPingMsg?: string;
  sprintToggleQueued?: boolean;
  doorInteractQueued?: boolean;
  emoteId?: EmoteId;
  glooQueued: boolean;
  glooCancelQueued?: boolean;
  toggleFastGlooQueued?: boolean;
  lootQueued: boolean;
  lootItemKind?: 'weapon' | 'ammo' | 'utility' | 'all';
  switchWeaponQueued: boolean;
  selectWeaponIndex?: number;
  selectUnarmed?: boolean;
  skillQueued?: boolean;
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
    speed: 3.1,
    fireChance: 0.06,
    cooldownMin: 0.85,
    cooldownMax: 1.3,
    spreadRad: 0.095,
    headshotChance: 0.06,
    glooProb: 0.18,
    glooCharges: 2,
  },
  medium: {
    speed: 3.9,
    fireChance: 0.12,
    cooldownMin: 0.5,
    cooldownMax: 0.85,
    spreadRad: 0.055,
    headshotChance: 0.15,
    glooProb: 0.42,
    glooCharges: 2,
  },
  hard: {
    speed: 4.4,
    fireChance: 0.15,
    cooldownMin: 0.44,
    cooldownMax: 0.72,
    spreadRad: 0.046,
    headshotChance: 0.15,
    glooProb: 0.52,
    glooCharges: 3,
  },
  pro: {
    speed: 4.9,
    fireChance: 0.22,
    cooldownMin: 0.32,
    cooldownMax: 0.54,
    spreadRad: 0.032,
    headshotChance: 0.22,
    glooProb: 0.68,
    glooCharges: 4,
  },
};

const WEAPON_TO_SLOT_ID: Record<WeaponDef['id'], WeaponSlotId> = {
  assault_rifle: 'ak',
  ar_heavy: 'ar_heavy',
  m4a1: 'm4a1',
  scarl: 'scarl',
  m249: 'm249',
  tactical_smg: 'smg',
  mp5a5: 'mp5a5',
  shotgun: 'shotgun',
  sniper: 'sniper',
  awm: 'awm',
  m24: 'm24',
  pistol: 'pistol',
  m1911: 'm1911',
  ak_dragon_gold: 'ak_dragon_gold',
  scar_titanium_royal: 'scar_titanium_royal',
  mp5_cyber_ruby: 'mp5_cyber_ruby',
  awm_obsidian_crown: 'awm_obsidian_crown',
  shotgun_inferno_damascus: 'shotgun_inferno_damascus',
  deagle_imperial_gold: 'deagle_imperial_gold',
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
  prevX: number;
  prevY: number;
  prevZ: number;
  renderX: number;
  renderY: number;
  renderZ: number;
  vx: number;
  vz: number;
  vy: number;
  yaw: number;
  visualYaw: number;
  pitch: number;
  hp: number;
  pendingHeal: number;
  healTickTimer: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  grounded: boolean;
  crouching: boolean;
  prone?: boolean;
  kills?: number;
  deaths?: number;
  damageDealt?: number;
  headshots?: number;
  revives?: number;
  downedBleedTimer: number;
  downedByLocalBleed: boolean;
  activeSkillId: CharacterSkillId;
  skillCooldown: number;
  skillActiveTimer: number;
  weaponIndex: number;
  unarmed: boolean;
  unlockedWeapons: number[];
  footstepTimer: number;
  customization: CharacterCustomization;
  ammoMag: number[];
  reserve: number[];
  reloadTimer: number;
  fireCooldown: number;
  bloomRad: number;
  lastShotAtMs: number;
  glooCharges: number;
  glooCooldown: number;
  healActive: boolean;
  healChannelTimer: number;
  healCooldown: number;
  activeEmoteId: EmoteId | null;
  emoteTimer: number;
  lastDamagedTimer: number;
  aiThinkTimer: number;
  aiTargetX: number;
  aiTargetZ: number;
  botRole: BotRole;
  aiAction: 'attack' | 'retreat' | 'loot' | 'climb' | 'snipe' | 'patrol';
  navPath: NavPoint[];
  navPathTimer: number;
  botLosTimer?: number;
  botHasLos?: boolean;
  hearingX: number;
  hearingZ: number;
  hearingTimer: number;
  legSlowTimer: number;
  bandages: number;
  medkits: number;
  energyDrinks: number;
  energyBuffTimer: number;
  activeConsumable: ConsumableType;
  reviveState: ReviveState;
  reviveProgress01: number;
  zoneDamageAccum: number;
  fallStartY: number;
  wasGroundedPrev: boolean;
  grenades: number;
  prevSpeed: number;
  hurtCalloutCooldown: number;
  alertedOnce: boolean;
  slotIndex?: number;
  corpseTimer: number;
  preJumpTimer: number;
  landingImpact01: number;
  vaultTimer: number;
  vaultStartX: number;
  vaultStartY: number;
  vaultStartZ: number;
  vaultEndX: number;
  vaultEndY: number;
  vaultEndZ: number;
  vaultSillY: number;
  hasRemoteState: boolean;
  remoteTargetX: number;
  remoteTargetY: number;
  remoteTargetZ: number;
  remoteTargetYaw: number;
  remoteTargetVisualYaw: number;
  remoteTargetPitch: number;
  remoteVx: number;
  remoteVy: number;
  remoteVz: number;
  remoteGrounded: boolean;
  remoteIsAiming: boolean;
  remoteIsFiring: boolean;
  remoteMoveState: ActorMoveState;
  remoteReviveState: ReviveState;
  remoteReviveProgress01: number;
  remoteLastPacketAtMs: number;
  rig: RigInstance | null;
  hitProxy: THREE.Mesh;
  nameBar?: THREE.Mesh;
  proxyVisual?: THREE.Group;
}

interface LootItem {
  id: string;
  weaponIndex: number;
  bonusKind: 'bandage' | 'medkit' | 'energy' | 'armor' | 'gloo';
  ammoBonus: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  weaponPicked: boolean;
  ammoPicked: boolean;
  utilityPicked: boolean;
  mesh: THREE.Group;
  weaponGroup: THREE.Group;
  ammoGroup: THREE.Group;
  utilityGroup: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
}

interface PlacedGlooWall {
  id: string;
  ownerId: string;
  team: 'alpha' | 'bravo';
  x: number;
  z: number;
  yaw: number;
  hp: number;
  spawnAge: number;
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

interface BulletProjectileSlot {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  trailMesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  dir: THREE.Vector3;
  totalDist: number;
  traveled: number;
  speed: number;
  active: boolean;
  isGold: boolean;
  spawnedImpact: boolean;
  firstFramePending?: boolean;
}

interface ImpactSparkSlot {
  mesh: THREE.Mesh;
  age: number;
  ttl: number;
  active: boolean;
}

const BULLET_POOL_SIZE = 28;
const IMPACT_POOL_SIZE = 16;
const HEAL_CHANNEL_SEC = 1.5;
const HEAL_COOLDOWN_SEC = 5.0;
const _raycaster = new THREE.Raycaster();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _centerNdc = new THREE.Vector2(0, 0);
const _upAxis = new THREE.Vector3(0, 1, 0);
const _targetQuat = new THREE.Quaternion();
const _bulletForward = new THREE.Vector3(0, 0, 1);
const _tracerStartScratch = new THREE.Vector3();

function dampAngle(from: number, to: number, lambda: number, dt: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  const factor = 1 - Math.exp(-lambda * dt);
  return from + diff * factor;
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
  const arcSteps = 14;
  const capSteps = 6;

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
  onSendTransform?: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    hp: number;
    alive: boolean;
    vx?: number;
    vy?: number;
    vz?: number;
    visualYaw?: number;
    pitch?: number;
    grounded?: boolean;
    crouching?: boolean;
    prone?: boolean;
    weaponIndex?: number;
    unarmed?: boolean;
    isAiming?: boolean;
    isFiring?: boolean;
    healActive?: boolean;
    moveState?: ActorMoveState;
    reviveState?: ReviveState;
    reviveProgress01?: number;
    emoteId?: string | null;
    ts?: number;
  }) => void;
  onSendMatchEvent?: (event: Record<string, unknown>) => void;
  roomSettings?: RoomCustomSettings;
  ownedLobbyWeapons?: string[];
}

export class MatchEngine {
  private container: HTMLElement;
  private cfg: MatchEngineConfig;
  private botDifficulty: BotDifficulty;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private baseFogDensity = 0;
  private builtMap: BuiltMap;
  private navGrid: NavGrid;
  private zoneSystem: ZoneSystem;
  private vfxSystem: VfxSystem;
  private lastRecoilKick = 0;
  private zoneTickTimer = 0;
  private ambientTimer = 3.2;
  private teamPingText = '';
  private teamPingSender = '';
  private teamPingTimer = 0;
  private lastFallDamage = 0;
  private lastExplosionDmg = 0;
  private activeReviveTargetId: string | null = null;
  private isLocalReviving = false;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private lastFrameMs = performance.now();
  private elapsedSec = 0;
  private frameId = 0;
  private disposed = false;
  private paused = false;

  private actors: ActorEntity[] = [];
  private localActor: ActorEntity | null = null;
  private lootItems: LootItem[] = [];
  private glooWalls: PlacedGlooWall[] = [];
  private bulletPool: BulletProjectileSlot[] = [];
  private bulletCursor = 0;
  private impactPool: ImpactSparkSlot[] = [];
  private impactCursor = 0;
  private muzzleBurstMesh: THREE.Group;
  private muzzleBurstTimer = 0;
  private bulletGoldMat: THREE.MeshBasicMaterial;
  private bulletWhiteMat: THREE.MeshBasicMaterial;
  private bulletTrailGoldMat: THREE.MeshBasicMaterial;
  private bulletTrailWhiteMat: THREE.MeshBasicMaterial;
  private impactSparkMat: THREE.MeshBasicMaterial;
  private damagePopups: FloatingDamageEntry[] = [];
  private headshotPopups: { id: number; worldX: number; worldY: number; worldZ: number; age: number; ttl: number }[] = [];
  private damageArrows: { id: number; worldX: number; worldZ: number; age: number; ttl: number }[] = [];
  private bloodIntensity = 0;
  private bloodDecayTimer = 0;
  private bloodSideRad = 0;
  private damageCounter = 0;
  private glooCounter = 0;
  private hitMeshes: THREE.Object3D[] = [];

  private input: MatchInputState = {
    moveX: 0,
    moveY: 0,
    isFiring: false,
    isAiming: false,
    isCrouching: false,
    isProne: false,
    isRunningHold: false,
    jumpQueued: false,
    reloadQueued: false,
    healQueued: false,
    sprintToggleQueued: false,
    doorInteractQueued: false,
    glooQueued: false,
    glooCancelQueued: false,
    lootQueued: false,
    switchWeaponQueued: false,
  };
  private sprintLocked = false;
  private strideBobPhase = 0;
  private strideBobAmp = 0;
  private localSlopeDeg = 0;
  private localTerrainZone = 'city';
  private localJumpStartY = 0;
  private lastJumpApexRel = 0;
  private slopeScratch: TerrainSlopeInfo = {
    height: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    gradX: 0,
    gradZ: 0,
    slopeDeg: 0,
    zone: 'city',
    surface: 'dirt',
  };
  private healBlockedReason = '';
  private healBlockedTimer = 0;
  private keysDown = new Set<string>();
  private firePanX = 0;
  private firePanY = 0;

  private roundNumber = 1;
  private roundTimeLeftSec = ROUND_DURATION_SEC;
  private roundElapsedSec = 0;
  private roomSettings: RoomCustomSettings;
  private roomTheme: RoomTheme = 'white';
  private roundShopOpen = false;
  private roundShopDismissedByUser = false;
  private roundCoins = 800;
  private ep = 0;
  private maxEp = 200;
  private helmetLevel = 0;
  private vestLevel = 0;
  private backpackLevel = 1;
  private ownedShopWeaponIds = new Set<string>();
  private selectedLoadoutIds: string[] = [];
  private equippedShopWeaponId: string | null = null;
  private ownedLobbyWeapons: string[] = [];
  private redCubeMeshes: { alpha: THREE.Mesh; bravo: THREE.Mesh } | null = null;
  private redCubeMaterials: THREE.ShaderMaterial[] = [];
  private redCubeBounds: {
    alpha: { minX: number; maxX: number; minZ: number; maxZ: number };
    bravo: { minX: number; maxX: number; minZ: number; maxZ: number };
  } | null = null;
  private alphaScore = 0;
  private bravoScore = 0;
  private eliminations = 0;
  private deaths = 0;
  private damageDealt = 0;
  private lootOpenedCount = 0;
  private sniperBotsDefeatedCount = 0;
  private headshotsCount = 0;
  private matchStartedAtMs = Date.now();
  private roundResetTimer = 0;
  private roundTransitionText = '';
  private hitFlashTimer = 0;
  private hitConfirmTimer = 0;
  private hitConfirmKind: 'none' | 'body' | 'head' = 'none';
  private killBanner = '';
  private killBannerTimer = 0;
  private killFeed: KillFeedEntry[] = [];
  private killFeedCounter = 0;
  private firstBloodDone = false;
  private localKillStreak = 0;
  private localStreakTimer = 0;
  private streakLabel = '';
  private streakCount = 0;
  private streakBannerTimer = 0;
  private isBooyahActive = false;
  private pendingMatchWinner: 'alpha' | 'bravo' | null = null;
  private matchEndDelayTimer = 0;
  private fastGlooEnabled = false;
  private selectedPerk: 'bleed' | 'field_rec' | 'fast_rev' = 'bleed';
  private localWinStreak = 0;
  private localLossStreak = 0;
  private lastRoundWinner: 'alpha' | 'bravo' = 'alpha';
  private roundElimsLocalTeam = 0;
  private reconActiveTimer = 0;
  private activeGrenades: {
    id: number;
    owner: ActorEntity;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    fuseTimer: number;
    bounceCount: number;
    group: THREE.Group;
    ledMat: THREE.MeshBasicMaterial;
  }[] = [];
  private grenadeCounter = 0;
  private sharedGrenadeBodyGeo = new THREE.SphereGeometry(0.11, 10, 8);
  private sharedGrenadePinGeo = new THREE.BoxGeometry(0.055, 0.045, 0.055);
  private sharedGrenadeLedGeo = new THREE.SphereGeometry(0.045, 8, 6);
  private sharedGrenadeBodyMat = new THREE.MeshStandardMaterial({
    color: '#1f2937',
    roughness: 0.45,
    metalness: 0.65,
  });
  private spectateIndex = 0;
  private matchFinished = false;

  private simAccum = 0;
  private hudTimer = 1;
  private netTimer = 0;
  private minimapTimer = 0;
  private footstepTimer = 0;
  private localCoyoteTimer = 0;
  private localJumpBufferTimer = 0;
  private lastMinimapActors: MinimapActor[] = [];
  private lastMinimapCrates: { x: number; z: number; opened: boolean }[] = [];
  private lastMinimapGloo: { x: number; z: number; yaw: number; team: 'alpha' | 'bravo' }[] = [];
  private staticMinimapWalls: { x: number; z: number; w: number; d: number; walkable: boolean }[] = [];
  private colliderScratch: AabbCollider[] = [];
  private obstacleScratch: THREE.Object3D[] = [];
  private rayTargetScratch: THREE.Object3D[] = [];
  private lastLookFastMs = 0;
  private cachedOwnedShopWeaponIds: string[] = [];
  private cachedOwnedShopWeaponKey = '';
  private lastHudSignature = '';
  private readonly timeScale = 1.0; // Strictly locked 1:1 real wall-clock speed
  private roundStartWallMs = performance.now();
  private pauseStartedWallMs = 0;
  private pausedAccumMs = 0;
  private combatCollision: CombatCollisionSystem;
  private physicsWorld: PhysicsWorld;
  private sceneEnv: SceneEnvironmentHandle;
  private postFx: PostFXPipeline;
  private cameraController = new ThirdPersonCameraController();
  private perfFrames = 0;
  private perfTimeAccum = 0;
  private perfAvgFrameMs = 16.6;

  private glooSkinId: GlooWallSkinId;
  private glooPreviewActive = false;
  private glooFireBlockTimer = 0;
  private glooPreviewTransform = { x: 0, y: 0, z: 0, yaw: 0, clamped: false };
  private glooPreviewGroup: THREE.Group;
  private glooPreviewBodyMat: THREE.MeshStandardMaterial;
  private glooPreviewTrimMat: THREE.MeshStandardMaterial;
  private sharedGlooBodyGeo: THREE.ExtrudeGeometry;
  private sharedGlooCrestGeo: THREE.ExtrudeGeometry;
  private sharedGlooBandGeo: THREE.ExtrudeGeometry;

  private muzzleFlashLight: THREE.PointLight;
  private sunLight: THREE.DirectionalLight;
  private muzzleFlashTimer = 0;
  private recoilKick = 0;
  private lastLookUpwardMs = 0;
  private lastPreviewKey = '';
  private lastCamTargetActor: ActorEntity | null = null;
  private lastIsSpectating = false;
  private isEnemyTargetLockedNow = false;

  // Accurate standing human capsule (~1.84m tall, radius 0.42m)
  private sharedHitGeo = new THREE.CapsuleGeometry(0.42, 1.08, 4, 8);
  private sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });
  private disposables: { dispose: () => void }[] = [];

  constructor(container: HTMLElement, cfg: MatchEngineConfig) {
    this.container = container;
    this.cfg = cfg;
    this.botDifficulty = cfg.botDifficulty ?? 'medium';
    this.roomSettings = cfg.roomSettings ?? {
      ...DEFAULT_ROOM_SETTINGS,
      roomTheme: cfg.mapId === 'white_room' ? 'white' : DEFAULT_ROOM_SETTINGS.roomTheme,
    };
    // White Room MUST NEVER have a Red Cube barrier
    this.roomTheme = cfg.mapId === 'white_room' ? 'white' : this.roomSettings.roomTheme;
    const isStandardCs =
      cfg.mapId !== 'battle_island' &&
      !this.roomSettings.unlimitedAmmo &&
      (this.roomSettings.startingCoins ?? 800) <= 900;
    this.roundCoins = isStandardCs ? 500 : (this.roomSettings.startingCoins ?? 800);
    this.ep = this.roomSettings.initialEp ?? 0;
    this.maxEp = this.roomSettings.maxEp ?? 200;
    this.ownedLobbyWeapons = cfg.ownedLobbyWeapons ? [...cfg.ownedLobbyWeapons] : [];
    this.glooSkinId = cfg.localCustomization.glooSkinId ?? 'gloo_obsidian';
    const gpu = getGpuProfile();
    this.isSoftwareGl = gpu.isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && cfg.settings.graphicsTier !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure =
      this.roomSettings.timeOfDay === 'night'
        ? 0.78
        : cfg.mapId === 'white_room'
          ? 1.04
          : 1.12;
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && cfg.settings.graphicsTier !== 'low' && cfg.settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Static baked shadows: render shadow map once per scene load/change for maximum FPS & sharpness
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setPixelRatio(getTargetPixelRatio(cfg.settings.graphicsTier));
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const mapDef = MAP_DEFS[cfg.mapId];
    this.builtMap = buildArenaMap(cfg.mapId, this.renderer);
    // Use solid horizon color as clear fallback so the rotating skyDome mesh and 3D volumetric cloudDeck remain visible!
    this.scene.background = new THREE.Color(mapDef.skyHorizonHex);
    this.baseFogDensity = mapDef.fogDensity;
    this.scene.fog =
      cfg.settings.fogEnabled === false
        ? null
        : new THREE.FogExp2(mapDef.fogHex, mapDef.fogDensity);
    this.scene.add(this.builtMap.group);
    const navHalfX = mapDef.arenaHalfX ?? mapDef.arenaHalfSize;
    const navHalfZ = mapDef.arenaHalfZ ?? mapDef.arenaHalfSize;
    this.navGrid = new NavGrid(cfg.mapId, navHalfX, navHalfZ, this.builtMap.colliders);
    this.zoneSystem = new ZoneSystem(this.scene, cfg.mapId, mapDef.arenaHalfSize);
    this.vfxSystem = new VfxSystem(this.scene);

    // Precompute static architectural minimap wall rects once on map load (zero per-frame GC!)
    this.staticMinimapWalls = this.builtMap.colliders
      .filter((c) => c.maxY - c.minY >= 0.4)
      .map((c) => ({
        x: (c.minX + c.maxX) * 0.5,
        z: (c.minZ + c.maxZ) * 0.5,
        w: Math.max(0.25, c.maxX - c.minX),
        d: Math.max(0.25, c.maxZ - c.minZ),
        walkable: Boolean(c.isWalkableTop),
      }));

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.1, 2000);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        if (w > 0 && h > 0) this.updateSize(w, h);
      });
      ro.observe(this.container);
      this.disposables.push({ dispose: () => ro.disconnect() });
    }

    const isNight = this.roomSettings.timeOfDay === 'night';
    const isMob = isMobileDevice();
    this.combatCollision = new CombatCollisionSystem(this.scene);
    this.physicsWorld = new PhysicsWorld();
    this.sceneEnv = buildSceneEnvironment({
      scene: this.scene,
      renderer: this.renderer,
      camera: this.camera,
      isSoftwareGl: this.isSoftwareGl,
      isMobile: isMob,
      isNight,
      useSky: cfg.mapId !== 'white_room',
      useCsm: cfg.settings.graphicsTier === 'high' && cfg.settings.shadowsEnabled,
      useReflections: cfg.settings.graphicsTier !== 'low' && cfg.settings.reflectionsEnabled !== false,
    });
    this.envTarget = this.sceneEnv.envTarget;
    // Apply baked PMREM reflections ONLY to metallic parts & weapons (zero on ground/cloth)
    this.sceneEnv.applyEnvToMetallicOnly(this.builtMap.group);

    this.postFx = new PostFXPipeline(
      this.renderer,
      this.scene,
      this.camera,
      !this.isSoftwareGl && cfg.settings.graphicsTier === 'high',
    );

    // Safe Ambient + Hemisphere + Sun directional lighting so PBR weapons/buildings never go dark on mobile GPUs without float PMREM
    const amb = new THREE.AmbientLight(isNight ? '#8aa4d6' : '#ffffff', this.envTarget ? (isNight ? 0.28 : 0.42) : isNight ? 0.48 : 0.88);
    const hemi = new THREE.HemisphereLight(isNight ? '#6082b8' : '#e8f1ff', isNight ? '#1c2432' : '#4b5563', this.envTarget ? (isNight ? 0.52 : 0.92) : isNight ? 0.68 : 1.08);
    const sun = new THREE.DirectionalLight(isNight ? '#a6c1ee' : '#fff2d6', isNight ? 1.05 : 2.05);
    this.sunLight = sun;
    sun.position.set(36, 62, 28);
    sun.castShadow = this.renderer.shadowMap.enabled;
    const shadowSize = cfg.settings.graphicsTier === 'low' ? 512 : 1024;
    // Single tight shadow frustum for crisp near shadows (far shadows culled for mobile 60 FPS)
    const shadowExtent =
      cfg.mapId === 'battle_island'
        ? 44
        : cfg.mapId === 'white_room' || cfg.mapId === 'small_island'
          ? 36
          : 32;
    sun.shadow.mapSize.width = shadowSize;
    sun.shadow.mapSize.height = shadowSize;
    sun.shadow.camera.left = -shadowExtent;
    sun.shadow.camera.right = shadowExtent;
    sun.shadow.camera.top = shadowExtent;
    sun.shadow.camera.bottom = -shadowExtent;
    sun.shadow.camera.far = 120;
    sun.shadow.bias = -0.0005;
    this.scene.add(amb, hemi, sun, sun.target);
    this.renderer.shadowMap.needsUpdate = true;

    // Muzzle flash point light for crisp gunshot feedback
    this.muzzleFlashLight = new THREE.PointLight('#f2cf66', 0, 12, 2);
    this.scene.add(this.muzzleFlashLight);

    // Shared sleek curved tactical Gloo Shield geometries (optimized low-vertex round bevels for silky FPS)
    const outerR = 2.72;
    const thickness = 0.34;
    const halfAngle = 0.64;
    const midR = outerR - thickness / 2;
    const coreHeight = Math.max(1.2, GLOO_WALL_HEIGHT - 0.34);

    this.sharedGlooBodyGeo = new THREE.ExtrudeGeometry(buildCurvedGlooShape(outerR, thickness, halfAngle), {
      depth: coreHeight,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.09,
      bevelSegments: 3,
      curveSegments: 12,
    });
    this.sharedGlooBodyGeo.rotateX(-Math.PI / 2);
    this.sharedGlooBodyGeo.translate(0, 0.14, -midR + 0.08);
    this.sharedGlooBodyGeo.computeVertexNormals();

    this.sharedGlooCrestGeo = new THREE.ExtrudeGeometry(
      buildCurvedGlooShape(outerR + 0.025, thickness + 0.06, halfAngle * 0.94),
      {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.035,
        bevelSegments: 2,
        curveSegments: 10,
      },
    );
    this.sharedGlooCrestGeo.rotateX(-Math.PI / 2);
    this.sharedGlooCrestGeo.translate(0, GLOO_WALL_HEIGHT - 0.11, -midR + 0.08);
    this.sharedGlooCrestGeo.computeVertexNormals();

    this.sharedGlooBandGeo = new THREE.ExtrudeGeometry(
      buildCurvedGlooShape(outerR + 0.035, thickness + 0.08, halfAngle * 0.92),
      {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.03,
        bevelSegments: 2,
        curveSegments: 10,
      },
    );
    this.sharedGlooBandGeo.rotateX(-Math.PI / 2);
    this.sharedGlooBandGeo.translate(0, GLOO_WALL_HEIGHT * 0.46, -midR + 0.08);
    this.sharedGlooBandGeo.computeVertexNormals();

    // Transparent holographic Gloo Wall placement preview (high-contrast obsidian + glowing gold trim on white & dark maps!)
    this.glooPreviewBodyMat = new THREE.MeshStandardMaterial({
      color: '#1b160a',
      emissive: '#8c6d1f',
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.45,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.glooPreviewTrimMat = new THREE.MeshStandardMaterial({
      color: '#f2cf66',
      emissive: '#f2cf66',
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.85,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const prevBody = new THREE.Mesh(this.sharedGlooBodyGeo, this.glooPreviewBodyMat);
    const prevCrest = new THREE.Mesh(this.sharedGlooCrestGeo, this.glooPreviewTrimMat);
    const prevBand = new THREE.Mesh(this.sharedGlooBandGeo, this.glooPreviewTrimMat);
    this.glooPreviewGroup = new THREE.Group();
    this.glooPreviewGroup.add(prevBody, prevCrest, prevBand);
    this.glooPreviewGroup.visible = false;
    this.scene.add(this.glooPreviewGroup);

    this.bulletGoldMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    this.bulletWhiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.bulletTrailGoldMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bulletTrailWhiteMat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.impactSparkMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const coreGeo = new THREE.CapsuleGeometry(0.038, 0.38, 4, 6);
    coreGeo.rotateX(Math.PI * 0.5);
    const trailGeo = new THREE.ConeGeometry(0.06, 1.05, 6);
    trailGeo.rotateX(-Math.PI * 0.5);
    trailGeo.translate(0, 0, -0.56);
    const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.disposables.push(coreGeo, trailGeo, sparkGeo);

    for (let i = 0; i < BULLET_POOL_SIZE; i++) {
      const group = new THREE.Group();
      const coreMesh = new THREE.Mesh(coreGeo, this.bulletGoldMat);
      const trailMesh = new THREE.Mesh(trailGeo, this.bulletTrailGoldMat);
      group.add(coreMesh, trailMesh);
      group.visible = false;
      this.scene.add(group);
      this.bulletPool.push({
        group,
        coreMesh,
        trailMesh,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        dir: new THREE.Vector3(0, 0, 1),
        totalDist: 0,
        traveled: 0,
        speed: 195,
        active: false,
        isGold: true,
        spawnedImpact: false,
      });
    }

    for (let i = 0; i < IMPACT_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(sparkGeo, this.impactSparkMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.impactPool.push({ mesh, age: 0, ttl: 0.14, active: false });
    }

    // Muzzle flash star planes at real barrel muzzle socket
    const flashPlaneGeo = new THREE.PlaneGeometry(0.42, 0.14);
    const flashPlaneMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(flashPlaneGeo, flashPlaneMat);
    this.muzzleBurstMesh = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(flashPlaneGeo, flashPlaneMat);
      p.rotation.z = (i * Math.PI) / 3;
      this.muzzleBurstMesh.add(p);
    }
    this.muzzleBurstMesh.visible = false;
    this.scene.add(this.muzzleBurstMesh);

    this.spawnParticipants();
    this.initRedRoomBarrierCubes();
    this.spawnFloorLoot();
    this.attachKeyboardListeners();
    this.startLoop();
  }

  private initRedRoomBarrierCubes(): void {
    // Strictly Red Room ONLY; NEVER spawn cubes on White Room
    if (this.roomTheme !== 'red' || this.cfg.mapId === 'white_room') {
      this.redCubeMeshes = null;
      this.redCubeBounds = null;
      return;
    }
    const def = MAP_DEFS[this.cfg.mapId];
    const computeTeamBox = (spawns: { x: number; y: number; z: number }[]) => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let minY = Infinity;
      for (const s of spawns) {
        const sy = Math.max(s.y, getTerrainHeight(this.cfg.mapId, s.x, s.z));
        minX = Math.min(minX, s.x);
        maxX = Math.max(maxX, s.x);
        minZ = Math.min(minZ, s.z);
        maxZ = Math.max(maxZ, s.z);
        minY = Math.min(minY, sy);
      }
      const pad = 4.5;
      return {
        minX: minX - pad,
        maxX: maxX + pad,
        minZ: minZ - pad,
        maxZ: maxZ + pad,
        baseY: Number.isFinite(minY) ? minY : 0,
      };
    };

    const aBox = computeTeamBox(def.alphaSpawns);
    const bBox = computeTeamBox(def.bravoSpawns);
    this.redCubeBounds = {
      alpha: { minX: aBox.minX, maxX: aBox.maxX, minZ: aBox.minZ, maxZ: aBox.maxZ },
      bravo: { minX: bBox.minX, maxX: bBox.maxX, minZ: bBox.minZ, maxZ: bBox.maxZ },
    };

    const cubeH = 7.5;
    const makeCubeMesh = (box: ReturnType<typeof computeTeamBox>) => {
      const w = Math.max(10, box.maxX - box.minX);
      const d = Math.max(10, box.maxZ - box.minZ);
      const geo = new THREE.BoxGeometry(w, cubeH, d);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 1.0 },
          uColorBottom: { value: new THREE.Color('#ff1414') },
          uColorTop: { value: new THREE.Color('#ff4040') },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vLocalPos;
          void main() {
            vUv = uv;
            vLocalPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          uniform vec3 uColorBottom;
          uniform vec3 uColorTop;
          varying vec2 vUv;
          varying vec3 vLocalPos;
          void main() {
            // Vivid vertical gradient: strong saturated energy at bottom fading smoothly to transparent at top
            float h01 = clamp((vLocalPos.y + ${(cubeH / 2).toFixed(2)}) / ${cubeH.toFixed(2)}, 0.0, 1.0);
            float verticalGrad = pow(1.0 - h01, 1.55);
            float pulse = 0.90 + 0.10 * sin(uTime * 3.0 + h01 * 6.0);
            // Electric shimmer & subtle vertical energy streaks inspired by Clash Squad pre-round shield
            float streak = pow(max(0.0, sin(vLocalPos.x * 2.4 + sin(vLocalPos.y * 1.8 - uTime * 2.6))), 12.0) * 0.42
                         + pow(max(0.0, sin(vLocalPos.z * 2.4 + sin(vLocalPos.y * 1.8 - uTime * 2.2))), 12.0) * 0.42;
            float grid = smoothstep(0.95, 1.0, abs(sin(vLocalPos.x * 1.35))) * 0.12
                       + smoothstep(0.95, 1.0, abs(sin(vLocalPos.z * 1.35))) * 0.12
                       + smoothstep(0.96, 1.0, abs(sin(vLocalPos.y * 2.1 - uTime * 1.4))) * 0.15;
            float baseGlow = smoothstep(0.18, 0.0, h01) * 0.45;
            vec3 col = mix(uColorBottom, uColorTop, h01) + vec3(1.0, 0.55, 0.55) * (grid + baseGlow) + vec3(1.0, 0.85, 0.85) * streak * (1.0 - h01 * 0.65);
            float alpha = clamp((verticalGrad * 0.72 + grid * (1.0 - h01) * 0.5 + baseGlow + streak * (1.0 - h01 * 0.45) * 0.5) * pulse * uOpacity, 0.0, 0.9);
            if (alpha < 0.008) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      this.redCubeMaterials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((box.minX + box.maxX) / 2, box.baseY + cubeH / 2 - 0.1, (box.minZ + box.maxZ) / 2);
      mesh.renderOrder = 10;
      this.scene.add(mesh);
      return mesh;
    };

    const alphaMesh = makeCubeMesh(aBox);
    const bravoMesh = makeCubeMesh(bBox);
    this.redCubeMeshes = { alpha: alphaMesh, bravo: bravoMesh };

    // Build real BVH-accelerated solid physical walls (4 sides + roof) for BOTH teams
    // so bullets & skills STOP solidly at the red barrier from inside->outside AND outside->inside.
    this.combatCollision.buildRedBarrierCube('alpha', aBox, cubeH);
    this.combatCollision.buildRedBarrierCube('bravo', bBox, cubeH);
    this.physicsWorld.setRedBarrierWalls([...this.combatCollision.wallBoxes]);
  }

  private isRedCubeActive(): boolean {
    return (
      this.roomTheme === 'red' &&
      this.cfg.mapId !== 'white_room' &&
      this.redCubeBounds !== null &&
      this.roundElapsedSec < SHOP_TIMING.redCubeReleaseSec
    );
  }

  public isRoundShopWindowActive(): boolean {
    return (
      this.roundElapsedSec >= SHOP_TIMING.openAtSec &&
      this.roundElapsedSec < SHOP_TIMING.openAtSec + SHOP_TIMING.durationSec
    );
  }

  public toggleRoundShop(): void {
    if (!this.isRoundShopWindowActive()) {
      this.roundShopOpen = false;
      return;
    }
    this.roundShopOpen = !this.roundShopOpen;
    this.roundShopDismissedByUser = !this.roundShopOpen;
    this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
  }

  public setRoundShopOpen(open: boolean): void {
    this.roundShopOpen = open && this.isRoundShopWindowActive();
    this.roundShopDismissedByUser = !this.roundShopOpen;
    this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
  }

  public buyShopWeapon(weapon: RoundShopWeapon): boolean {
    if (!this.localActor || !this.isRoundShopWindowActive()) return false;
    if (weapon.isRareLobbyWeapon && !this.ownedLobbyWeapons.includes(weapon.catalogId)) return false;
    const alreadyOwned = this.ownedShopWeaponIds.has(weapon.id);
    if (!alreadyOwned && this.roundCoins < weapon.price) return false;
    if (!alreadyOwned) {
      this.roundCoins -= weapon.price;
      this.ownedShopWeaponIds.add(weapon.id);
    }
    const catIdx = Math.max(0, WEAPON_CATALOG.findIndex((w) => w.id === weapon.catalogId));
    if (!this.localActor.unlockedWeapons.includes(catIdx)) {
      if (this.localActor.unlockedWeapons.length >= 2) {
        this.localActor.unlockedWeapons[1] = catIdx;
      } else {
        this.localActor.unlockedWeapons.push(catIdx);
      }
    }
    this.localActor.weaponIndex = catIdx;
    this.localActor.unarmed = false;
    this.localActor.ammoMag[catIdx] = weapon.magSize;
    this.localActor.reserve[catIdx] = this.roomSettings.unlimitedAmmo
      ? 999
      : Math.max(this.localActor.reserve[catIdx] ?? 0, weapon.magSize * 4);
    this.equippedShopWeaponId = weapon.id;
    this.syncActorWeaponModel(this.localActor, true);
    playLootOpenSfx(this.cfg.settings.sfxEnabled);
    this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
    return true;
  }

  public buyShopTool(toolId: string, price: number): boolean {
    if (!this.localActor || !this.isRoundShopWindowActive()) return false;
    if (toolId === 'gloo_wall' && !this.roomSettings.unlimitedAmmo && this.localActor.glooCharges >= 4) {
      return false;
    }
    if (this.roundCoins < price) return false;
    this.roundCoins -= price;
    switch (toolId) {
      case 'gloo_wall':
        this.localActor.glooCharges = this.roomSettings.unlimitedAmmo
          ? 99
          : Math.min(4, this.localActor.glooCharges + 2);
        break;
      case 'medkit':
        this.localActor.medkits += 1;
        break;
      case 'inhaler':
        this.localActor.energyDrinks += 1;
        this.ep = Math.min(this.maxEp, this.ep + 50);
        break;
      case 'repair_kit':
        this.localActor.armor = Math.min(this.localActor.maxArmor, this.localActor.armor + 100);
        break;
      case 'frag_grenade':
      case 'smoke_grenade':
      case 'flashbang':
      case 'flame_grenade':
      case 'landmine':
      case 'decoy_grenade':
        this.localActor.grenades += 1;
        break;
      default:
        break;
    }
    playLootOpenSfx(this.cfg.settings.sfxEnabled);
    this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
    return true;
  }

  public buyShopArmor(item: ArmorSpec): boolean {
    if (!this.localActor || !this.isRoundShopWindowActive()) return false;
    if (this.roundCoins < item.price) return false;
    this.roundCoins -= item.price;
    if (item.kind === 'helmet') {
      this.helmetLevel = Math.max(this.helmetLevel, item.level);
    } else if (item.kind === 'vest') {
      this.vestLevel = Math.max(this.vestLevel, item.level);
      const dur = item.durability ?? 190;
      this.localActor.maxArmor = Math.max(this.localActor.maxArmor, dur);
      this.localActor.armor = dur;
    } else {
      this.backpackLevel = Math.max(this.backpackLevel, item.level);
    }
    playLootOpenSfx(this.cfg.settings.sfxEnabled);
    this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
    return true;
  }

  public selectLoadout(ids: string[]): void {
    this.selectedLoadoutIds = ids.slice(0, 2);
    this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
  }

  public setSelectedPerk(perk: 'bleed' | 'field_rec' | 'fast_rev'): void {
    this.selectedPerk = perk;
    this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
  }

  private getPreferredStartingWeaponIndex(): number {
    const slot = this.cfg.localCustomization.weaponId;
    if (!slot || slot === 'none') return 0;
    const found = WEAPON_CATALOG.findIndex((w) => WEAPON_TO_SLOT_ID[w.id] === slot);
    return found >= 0 ? found : 0;
  }

  private syncActorWeaponModel(actor: ActorEntity, skipSwapAnim = false): void {
    if (!actor.rig) return;
    const w = WEAPON_CATALOG[actor.weaponIndex] ?? WEAPON_CATALOG[0];
    const slotId = WEAPON_TO_SLOT_ID[w.id];
    actor.customization = {
      ...actor.customization,
      equipRifle: !actor.unarmed,
      weaponId: actor.unarmed ? 'none' : slotId,
    };
    actor.rig.setUnarmedMode?.(actor.unarmed, actor.customization.meleeId);
    if (!actor.unarmed) {
      actor.rig.applyCustomization(actor.customization);
    }
    if (!skipSwapAnim) {
      actor.rig.triggerWeaponSwap?.();
    }
    if (actor.isLocal) {
      this.sendLocalTransformSnapshot();
    }
  }

  private async loadActorRigWithFallback(
    preferredId: CharacterId,
    customization: CharacterCustomization,
    isHero = false,
  ): Promise<RigInstance | null> {
    const fallbacks: CharacterId[] = ['swat_ops', 'alex_hunter', 'swat_guy', 'david_striker'];
    const queue = Array.from(new Set<CharacterId>([preferredId, ...fallbacks]));
    for (const candidateId of queue) {
      if (this.disposed) return null;
      try {
        return await createCharacterRigInstance(candidateId, customization, {
          isHero,
          maxBotTexDim: 1024,
        });
      } catch (err) {
        console.warn('[MatchEngine] Rig load failed, trying fallback:', candidateId, err);
      }
    }
    return null;
  }

  private spawnParticipants(): void {
    const def = MAP_DEFS[this.cfg.mapId];
    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    let alphaIdx = 0;
    let bravoIdx = 0;

    const startWeaponIdx = this.getPreferredStartingWeaponIndex();
    const activeList = this.cfg.participants
      .filter((p) => p.team !== 'spectator')
      .slice()
      .sort((a, b) => {
        if (a.team !== b.team) return a.team === 'alpha' ? -1 : 1;
        const sa = Number.isFinite(a.slotIndex) ? a.slotIndex : 99;
        const sb = Number.isFinite(b.slotIndex) ? b.slotIndex : 99;
        if (sa !== sb) return sa - sb;
        return a.playerId.localeCompare(b.playerId);
      });
    const placedSpawns: { x: number; y: number; z: number }[] = [];

    for (const p of activeList) {
      const team: 'alpha' | 'bravo' = p.team === 'bravo' ? 'bravo' : 'alpha';
      const spawnArr = team === 'alpha' ? def.alphaSpawns : def.bravoSpawns;
      const idx = team === 'alpha' ? alphaIdx++ : bravoIdx++;
      const baseSpawn = spawnArr[idx % spawnArr.length];
      let sx = baseSpawn.x;
      let sz = baseSpawn.z;
      const sy = Math.max(baseSpawn.y, getTerrainHeight(this.cfg.mapId, sx, sz));
      for (let attempt = 0; attempt < 6; attempt++) {
        const collides = placedSpawns.some(
          (ps) => Math.abs(ps.y - sy) < 1.5 && Math.hypot(ps.x - sx, ps.z - sz) < 1.8,
        );
        if (!collides) break;
        sz += (attempt % 2 === 0 ? 1 : -1) * (2.1 + attempt * 0.4);
      }
      const spawn = { x: sx, y: sy, z: sz };
      placedSpawns.push(spawn);
      const isLocal = p.playerId === this.cfg.localPlayerId;
      const isBot = Boolean(p.isBot);

      const hitProxy = new THREE.Mesh(this.sharedHitGeo, this.sharedHitMat);
      hitProxy.position.set(spawn.x, spawn.y + 0.96, spawn.z);
      hitProxy.userData.actorId = p.playerId;
      this.scene.add(hitProxy);
      this.hitMeshes.push(hitProxy);

      // High-contrast overhead team diamond marker (Gold for allies, crisp Red for enemies, visible to 400m)
      const markerGeo = new THREE.OctahedronGeometry(0.24, 0);
      const markerMat = new THREE.MeshBasicMaterial({
        color: team === 'alpha' ? '#fbbf24' : '#ff2e2e',
        fog: false,
        depthTest: true,
      });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(spawn.x, spawn.y + 2.15, spawn.z);
      marker.scale.set(1.0, 1.35, 0.45);
      this.disposables.push(markerGeo, markerMat);
      if (!isLocal) this.scene.add(marker);

      const botRolesCycle: BotRole[] = ['aggressive', 'defensive', 'sniper', 'patrol'];
      const botRole: BotRole = isBot ? botRolesCycle[idx % botRolesCycle.length] : 'aggressive';
      const botWeaponByRole: Record<BotRole, number[]> = {
        aggressive: [0, 1, 5, 7],
        defensive: [1, 2, 3, 5],
        sniper: [8, 9, 10],
        patrol: [5, 6, 11, 12],
      };
      const pistolIdx = Math.max(0, WEAPON_CATALOG.findIndex((w) => w.id === 'm1911'));
      const isStandardCs =
        this.cfg.mapId !== 'battle_island' &&
        !this.roomSettings.unlimitedAmmo &&
        (this.roomSettings.startingCoins ?? 800) <= 900;
      const actorWeaponIdx = isStandardCs
        ? pistolIdx
        : isLocal
          ? startWeaponIdx
          : isBot
            ? botWeaponByRole[botRole][idx % botWeaponByRole[botRole].length]
            : 0;
      const baseUnlocked = isStandardCs
        ? [pistolIdx]
        : Array.from(new Set([actorWeaponIdx, 0, 2, 6]));
      const actorCustom: CharacterCustomization = isLocal
        ? {
            ...this.cfg.localCustomization,
            equipRifle: true,
            weaponId: WEAPON_TO_SLOT_ID[WEAPON_CATALOG[actorWeaponIdx].id],
          }
        : {
            outfitId: p.customization?.outfitId ?? 'outfit_default',
            outfitTintHex: p.customization?.outfitTintHex ?? '#ffffff',
            hairStyleId: p.customization?.hairStyleId ?? 'head_none',
            hairColorHex: p.customization?.hairColorHex ?? '#ffffff',
            visorHex: p.customization?.visorHex ?? '#d4af37',
            backpackId: p.customization?.backpackId,
            meleeId: p.customization?.meleeId,
            glooSkinId: p.customization?.glooSkinId,
            equipRifle: true,
            weaponId: WEAPON_TO_SLOT_ID[WEAPON_CATALOG[actorWeaponIdx].id],
          };
      const charSkillId = CHARACTER_MAP[p.characterId]?.skill.id ?? 'heal_aura';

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
        prevX: spawn.x,
        prevY: spawn.y,
        prevZ: spawn.z,
        renderX: spawn.x,
        renderY: spawn.y,
        renderZ: spawn.z,
        vx: 0,
        vz: 0,
        vy: 0,
        yaw: team === 'alpha' ? Math.PI * 0.5 : -Math.PI * 0.5,
        visualYaw: team === 'alpha' ? Math.PI * 0.5 : -Math.PI * 0.5,
        pitch: 0,
        hp: this.roomSettings.maxHp || 200,
        pendingHeal: 0,
        healTickTimer: 0,
        maxHp: this.roomSettings.maxHp || 200,
        armor: 50,
        maxArmor: 100,
        alive: true,
        grounded: true,
        crouching: false,
        kills: 0,
        deaths: 0,
        damageDealt: 0,
        headshots: 0,
        revives: 0,
        downedBleedTimer: 0,
        downedByLocalBleed: false,
        activeSkillId: charSkillId,
        skillCooldown: 0,
        skillActiveTimer: 0,
        weaponIndex: actorWeaponIdx,
        unarmed: false,
        unlockedWeapons: baseUnlocked,
        footstepTimer: 0.1 + Math.random() * 0.15,
        customization: actorCustom,
        ammoMag: WEAPON_CATALOG.map((w) => w.magSize),
        reserve: WEAPON_CATALOG.map((w) => w.reserveAmmo),
        reloadTimer: 0,
        fireCooldown: 0,
        bloomRad: 0,
        lastShotAtMs: 0,
        glooCharges: isBot ? diffCfg.glooCharges : this.roomSettings.unlimitedAmmo ? 99 : 2,
        glooCooldown: 0,
        healActive: false,
        healChannelTimer: 0,
        healCooldown: 0,
        activeEmoteId: null,
        emoteTimer: 0,
        lastDamagedTimer: 0,
        aiThinkTimer: Math.random() * 1.1,
        aiTargetX: 0,
        aiTargetZ: 0,
        botRole,
        aiAction: botRole === 'sniper' ? 'climb' : botRole === 'patrol' ? 'patrol' : 'attack',
        navPath: [],
        navPathTimer: Math.random() * 0.6,
        hearingX: 0,
        hearingZ: 0,
        hearingTimer: 0,
        legSlowTimer: 0,
        bandages: 2,
        medkits: 1,
        energyDrinks: 1,
        energyBuffTimer: 0,
        activeConsumable: 'medkit',
        reviveState: 'alive',
        reviveProgress01: 0,
        zoneDamageAccum: 0,
        fallStartY: spawn.y,
        wasGroundedPrev: true,
        grenades: 2,
        prevSpeed: 0,
        hurtCalloutCooldown: 0,
        alertedOnce: false,
        slotIndex: p.slotIndex,
        corpseTimer: 0,
        preJumpTimer: 0,
        landingImpact01: 0,
        vaultTimer: 0,
        vaultStartX: 0,
        vaultStartY: 0,
        vaultStartZ: 0,
        vaultEndX: 0,
        vaultEndY: 0,
        vaultEndZ: 0,
        vaultSillY: 0,
        hasRemoteState: false,
        remoteTargetX: spawn.x,
        remoteTargetY: spawn.y,
        remoteTargetZ: spawn.z,
        remoteTargetYaw: team === 'alpha' ? Math.PI * 0.5 : -Math.PI * 0.5,
        remoteTargetVisualYaw: team === 'alpha' ? Math.PI * 0.5 : -Math.PI * 0.5,
        remoteTargetPitch: 0,
        remoteVx: 0,
        remoteVy: 0,
        remoteVz: 0,
        remoteGrounded: true,
        remoteIsAiming: false,
        remoteIsFiring: false,
        remoteMoveState: 'idle',
        remoteReviveState: 'alive',
        remoteReviveProgress01: 0,
        remoteLastPacketAtMs: 0,
        rig: null,
        hitProxy,
        nameBar: marker,
      };
      this.actors.push(actor);
      if (isLocal) this.localActor = actor;

      void this.loadActorRigWithFallback(p.characterId, actorCustom, isLocal).then((rig) => {
        if (!rig) return;
        if (this.disposed) {
          rig.dispose();
          return;
        }
        actor.rig = rig;
        rig.root.visible = actor.alive || actor.corpseTimer < 1.0;
        rig.root.position.set(actor.x, actor.y, actor.z);
        rig.root.quaternion.setFromAxisAngle(_upAxis, actor.visualYaw);
        this.scene.add(rig.root);
        this.syncActorWeaponModel(actor, true);
      });
    }
  }

  private spawnFloorLoot(): void {
    for (const l of this.lootItems) {
      this.scene.remove(l.mesh);
      l.ringMat.dispose();
    }
    this.lootItems = [];
    // On Death Island (`battle_island`), always spawn simple minimal building loot; other maps honor roomSettings
    if (!this.roomSettings.lootAvailability && this.cfg.mapId !== 'battle_island') {
      return;
    }

    const def = MAP_DEFS[this.cfg.mapId];
    const dropWeapons = [1, 5, 4, 3, 0, 2, 6, 8, 9, 10, 7, 11];
    const bonusKinds: LootItem['bonusKind'][] = ['bandage', 'medkit', 'energy', 'armor', 'gloo'];

    const cabinetSteelMat = new THREE.MeshStandardMaterial({
      color: '#202630',
      roughness: 0.45,
      metalness: 0.58,
    });
    const cabinetOliveMat = new THREE.MeshStandardMaterial({
      color: '#3f5233',
      roughness: 0.62,
      metalness: 0.25,
    });
    const brassAmmoMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      emissive: '#59420e',
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.85,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#171b22',
      roughness: 0.38,
      metalness: 0.72,
    });
    const placeholderGunMat = new THREE.MeshStandardMaterial({
      color: '#465060',
      roughness: 0.38,
      metalness: 0.65,
    });
    const medWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.45,
      metalness: 0.1,
    });
    const medCrossMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#064e3b',
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.12,
    });
    const vestSlateMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.68,
      metalness: 0.2,
    });
    const vestTrimMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.55,
      metalness: 0.3,
    });
    const glooObsidianMat = new THREE.MeshStandardMaterial({
      color: '#18181b',
      emissive: '#422006',
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.55,
    });

    const bakePart = (
      geo: THREE.BufferGeometry,
      px: number,
      py: number,
      pz: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          g.deleteAttribute(attr);
        }
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(px, py, pz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      );
      g.applyMatrix4(m);
      return g;
    };

    const mergeBakedParts = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
      const merged = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
    };

    const ringGeo = new THREE.RingGeometry(0.42, 0.54, 18);
    const placeholderBodyGeo = new THREE.BoxGeometry(0.76, 0.08, 0.06);
    const placeholderMagGeo = new THREE.BoxGeometry(0.08, 0.14, 0.045);

    const cabBackGeo = new THREE.BoxGeometry(0.56, 0.92, 0.05);
    const cabSideGeo = new THREE.BoxGeometry(0.05, 0.92, 0.34);
    const cabShelfGeo = new THREE.BoxGeometry(0.52, 0.04, 0.32);
    const ammoCrateGeo = new THREE.BoxGeometry(0.32, 0.2, 0.22);
    const ammoStripGeo = new THREE.BoxGeometry(0.33, 0.04, 0.23);
    const magClipGeo = new THREE.BoxGeometry(0.07, 0.16, 0.05);

    // Pre-merge cabinet frame + brass trim/mags once across all floor loot spawns
    const cabSteelMergedGeo = mergeBakedParts([
      bakePart(cabBackGeo, 0, 0.46, -0.15),
      bakePart(cabSideGeo, -0.26, 0.46, 0),
      bakePart(cabSideGeo, 0.26, 0.46, 0),
      bakePart(cabShelfGeo, 0, 0.04, 0),
      bakePart(cabShelfGeo, 0, 0.44, 0),
      bakePart(cabShelfGeo, 0, 0.9, 0),
    ]);
    const cabBrassMergedGeo = mergeBakedParts([
      bakePart(ammoStripGeo, 0, 0.18, 0.02),
      bakePart(magClipGeo, -0.14, 0.54, 0.03, 0, 0, -0.12),
      bakePart(magClipGeo, 0.14, 0.54, 0.03, 0, 0, 0.12),
    ]);
    cabBackGeo.dispose();
    cabSideGeo.dispose();
    cabShelfGeo.dispose();
    ammoStripGeo.dispose();

    const medCaseGeo = new THREE.BoxGeometry(0.4, 0.14, 0.3);
    const medCrossHGeo = new THREE.BoxGeometry(0.18, 0.025, 0.055);
    const medCrossVGeo = new THREE.BoxGeometry(0.055, 0.025, 0.18);
    const medHandleGeo = new THREE.BoxGeometry(0.14, 0.04, 0.04);
    const medCrossMergedGeo = mergeBakedParts([
      bakePart(medCrossHGeo, 0, 0.165, 0),
      bakePart(medCrossVGeo, 0, 0.165, 0),
      bakePart(medHandleGeo, 0, 0.09, 0.16),
    ]);
    medCrossHGeo.dispose();
    medCrossVGeo.dispose();
    medHandleGeo.dispose();

    const vestChestGeo = new THREE.BoxGeometry(0.4, 0.38, 0.22);
    const vestStrapGeo = new THREE.BoxGeometry(0.09, 0.14, 0.24);
    const vestBuckleGeo = new THREE.BoxGeometry(0.14, 0.06, 0.24);
    const vestStrapsMergedGeo = mergeBakedParts([
      bakePart(vestStrapGeo, -0.12, 0.36, -0.06, -0.35),
      bakePart(vestStrapGeo, 0.12, 0.36, -0.06, -0.35),
    ]);
    vestStrapGeo.dispose();

    const glooCoreGeo = new THREE.OctahedronGeometry(0.22, 0);
    const glooBeltGeo = new THREE.TorusGeometry(0.24, 0.032, 6, 12);

    this.disposables.push(
      cabinetSteelMat,
      cabinetOliveMat,
      brassAmmoMat,
      darkMetalMat,
      placeholderGunMat,
      medWhiteMat,
      medCrossMat,
      vestSlateMat,
      vestTrimMat,
      glooObsidianMat,
      ringGeo,
      placeholderBodyGeo,
      placeholderMagGeo,
      cabSteelMergedGeo,
      cabBrassMergedGeo,
      ammoCrateGeo,
      magClipGeo,
      medCaseGeo,
      medCrossMergedGeo,
      vestChestGeo,
      vestStrapsMergedGeo,
      vestBuckleGeo,
      glooCoreGeo,
      glooBeltGeo,
    );

    def.lootSpawns.forEach((sp, idx) => {
      // On battle_island: simple minimal indoor loot inside buildings only
      let weaponIndex = dropWeapons[idx % dropWeapons.length];
      if (this.cfg.mapId === 'battle_island') {
        const simpleBuildingPool = [11, 5, 6, 0, 7, 12];
        weaponIndex = simpleBuildingPool[idx % simpleBuildingPool.length];
      }
      const wDef = WEAPON_CATALOG[weaponIndex];
      const bonusKind = bonusKinds[idx % bonusKinds.length];
      const ammoBonus = wDef.magSize * 2;
      const terrainH = getTerrainHeight(this.cfg.mapId, sp.x, sp.z);
      const groundY = this.groundHeightAt(sp.x, sp.z, Math.max(sp.y, terrainH) + 0.65);

      const group = new THREE.Group();
      group.position.set(sp.x, groundY, sp.z);
      const yaw = (idx * 0.72) % (Math.PI * 2);
      group.rotation.y = yaw;

      // Ground highlight ring beneath dropped weapon
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#f2cf66',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.025;
      ringMesh.castShadow = false;
      ringMesh.receiveShadow = false;
      group.add(ringMesh);

      // 1. Real 3D Weapon lying directly on the ground (visible without chest)
      const weaponGroup = new THREE.Group();
      const phBody = new THREE.Mesh(placeholderBodyGeo, placeholderGunMat);
      phBody.position.set(0, 0.09, 0);
      phBody.rotation.z = Math.PI * 0.5;
      phBody.rotation.x = Math.PI * 0.44;
      const phMag = new THREE.Mesh(placeholderMagGeo, brassAmmoMat);
      phMag.position.set(0.02, 0.06, 0.06);
      phMag.rotation.x = Math.PI * 0.44;
      weaponGroup.add(phBody, phMag);
      group.add(weaponGroup);

      const lootItem: LootItem = {
        id: `loot-${this.roundNumber}-${idx}`,
        weaponIndex,
        bonusKind,
        ammoBonus,
        x: sp.x,
        y: groundY,
        z: sp.z,
        collected: false,
        weaponPicked: false,
        ammoPicked: false,
        utilityPicked: false,
        mesh: group,
        weaponGroup,
        ammoGroup: new THREE.Group(),
        utilityGroup: new THREE.Group(),
        ringMat,
      };

      const slotKey = WEAPON_TO_SLOT_ID[wDef.id];
      const prepPromise = isProceduralWeaponUrl(wDef.modelUrl)
        ? Promise.resolve(buildLuxuryWeaponPrepared(slotKey, 0.94))
        : loadGltfCached(wDef.modelUrl).then((gltf) =>
            prepareWeaponHierarchy(gltf.scene, slotKey, 0.94),
          );

      void prepPromise
        .then((prep) => {
          if (this.disposed) return;
          while (weaponGroup.children.length > 0) {
            weaponGroup.remove(weaponGroup.children[0]);
          }
          for (const m of prep.materials) this.disposables.push(m);
          for (const g of prep.extraGeometries) this.disposables.push(g);
          prep.root.rotation.set(Math.PI * 0.44, 0.14, 0);
          prep.root.position.set(-0.22, 0.095, 0);
          prep.root.updateMatrixWorld(true);

          // Batch static dropped-weapon sub-meshes sharing the same material to minimize draw calls
          const matBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
          const rootInv = new THREE.Matrix4().copy(prep.root.matrixWorld).invert();
          prep.root.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || !obj.geometry || Array.isArray(obj.material)) return;
            const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
            for (const attr of Object.keys(g.attributes)) {
              if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
                g.deleteAttribute(attr);
              }
            }
            if (!g.attributes.normal) g.computeVertexNormals();
            if (!g.attributes.uv) {
              g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
            }
            const relMat = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
            g.applyMatrix4(relMat);
            const bucket = matBuckets.get(obj.material) ?? [];
            bucket.push(g);
            matBuckets.set(obj.material, bucket);
          });

          if (matBuckets.size > 0) {
            const batchedRoot = new THREE.Group();
            batchedRoot.rotation.copy(prep.root.rotation);
            batchedRoot.position.copy(prep.root.position);
            for (const [mat, bGeos] of matBuckets.entries()) {
              const merged = bGeos.length === 1 ? bGeos[0] : mergeGeometries(bGeos, false);
              if (bGeos.length > 1) {
                for (const bg of bGeos) bg.dispose();
              }
              if (!merged) continue;
              this.disposables.push(merged);
              const mesh = new THREE.Mesh(merged, mat);
              mesh.castShadow = false;
              mesh.receiveShadow = false;
              batchedRoot.add(mesh);
            }
            weaponGroup.add(batchedRoot);
          } else {
            prep.root.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.castShadow = false;
                obj.receiveShadow = false;
              }
            });
            weaponGroup.add(prep.root);
          }
        })
        .catch(() => {
          // Keep placeholder mesh cleanly visible if model load fails
        });

      // 2. Open upright Weapon & Ammo Rack Cabinet (خزانة أسلحة وذخيرة — merged to 4 meshes)
      const ammoGroup = lootItem.ammoGroup;
      ammoGroup.position.set(0.76, 0, -0.2);
      ammoGroup.rotation.y = -0.35;

      const cabSteel = new THREE.Mesh(cabSteelMergedGeo, cabinetSteelMat);
      cabSteel.castShadow = false;
      const cabBrass = new THREE.Mesh(cabBrassMergedGeo, brassAmmoMat);
      cabBrass.castShadow = false;
      const ammoBox = new THREE.Mesh(ammoCrateGeo, cabinetOliveMat);
      ammoBox.position.set(0, 0.16, 0.02);
      ammoBox.castShadow = false;
      const centerMag = new THREE.Mesh(magClipGeo, darkMetalMat);
      centerMag.position.set(0, 0.54, 0.03);
      centerMag.castShadow = false;
      ammoGroup.add(cabSteel, cabBrass, ammoBox, centerMag);
      group.add(ammoGroup);

      // 3. Ground Tactical Utility Item (Medkit / Armor Vest / Gloo Core — merged 2-3 meshes, zero shadow overhead)
      const utilityGroup = lootItem.utilityGroup;
      utilityGroup.position.set(-0.68, 0, 0.26);
      if (bonusKind === 'medkit' || bonusKind === 'bandage' || bonusKind === 'energy') {
        const box = new THREE.Mesh(medCaseGeo, bonusKind === 'energy' ? brassAmmoMat : medWhiteMat);
        box.position.y = 0.09;
        box.castShadow = false;
        const cross = new THREE.Mesh(medCrossMergedGeo, bonusKind === 'bandage' ? vestTrimMat : medCrossMat);
        cross.castShadow = false;
        utilityGroup.add(box, cross);
      } else if (bonusKind === 'armor') {
        const chest = new THREE.Mesh(vestChestGeo, vestSlateMat);
        chest.position.y = 0.2;
        chest.rotation.x = -0.35;
        chest.castShadow = false;
        const straps = new THREE.Mesh(vestStrapsMergedGeo, vestTrimMat);
        straps.castShadow = false;
        const buckle = new THREE.Mesh(vestBuckleGeo, brassAmmoMat);
        buckle.position.set(0, 0.2, -0.01);
        buckle.rotation.x = -0.35;
        buckle.castShadow = false;
        utilityGroup.add(chest, straps, buckle);
      } else {
        const core = new THREE.Mesh(glooCoreGeo, glooObsidianMat);
        core.position.y = 0.24;
        core.castShadow = false;
        const belt = new THREE.Mesh(glooBeltGeo, brassAmmoMat);
        belt.position.y = 0.24;
        belt.rotation.x = Math.PI * 0.35;
        belt.castShadow = false;
        utilityGroup.add(core, belt);
      }
      group.add(utilityGroup);

      this.scene.add(group);
      this.lootItems.push(lootItem);
    });
  }

  private disposeGlooWall(gw: PlacedGlooWall): void {
    this.scene.remove(gw.group);
    const disposed = new Set<THREE.Material>();
    for (const m of gw.hitMeshes) {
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

  private clearActiveGrenades(): void {
    for (const g of this.activeGrenades) {
      this.scene.remove(g.group);
      g.ledMat.dispose();
    }
    this.activeGrenades = [];
  }

  private removeGlooWallById(glooId: string, broadcastBreak: boolean): boolean {
    const idx = this.glooWalls.findIndex((g) => g.id === glooId);
    if (idx < 0) return false;
    const removed = this.glooWalls.splice(idx, 1)[0];
    this.disposeGlooWall(removed);
    playGlooBreakSfx(this.cfg.settings.sfxEnabled);
    if (broadcastBreak) {
      this.cfg.onSendMatchEvent?.({ kind: 'gloo_break', glooId });
    }
    return true;
  }

  private fillColliderScratch(): AabbCollider[] {
    const out = this.colliderScratch;
    out.length = 0;
    const mapCols = this.builtMap.colliders;
    for (let i = 0; i < mapCols.length; i++) out.push(mapCols[i]);
    for (let i = 0; i < this.glooWalls.length; i++) out.push(this.glooWalls[i].collider);
    if (this.isRedCubeActive()) {
      const walls = this.combatCollision.wallBoxes;
      for (let i = 0; i < walls.length; i++) {
        out.push({
          id: walls[i].id,
          minX: walls[i].minX,
          maxX: walls[i].maxX,
          minY: walls[i].minY,
          maxY: walls[i].maxY,
          minZ: walls[i].minZ,
          maxZ: walls[i].maxZ,
          blocksBullets: true,
        });
      }
    }
    return out;
  }

  private fillObstacleMeshes(): THREE.Object3D[] {
    const out = this.obstacleScratch;
    out.length = 0;
    const mapMeshes = this.builtMap.bulletMeshes;
    for (let i = 0; i < mapMeshes.length; i++) out.push(mapMeshes[i]);
    for (let i = 0; i < this.glooWalls.length; i++) {
      const hm = this.glooWalls[i].hitMeshes;
      for (let j = 0; j < hm.length; j++) out.push(hm[j]);
    }
    if (this.isRedCubeActive()) {
      const bMeshes = this.combatCollision.wallMeshes;
      for (let i = 0; i < bMeshes.length; i++) out.push(bMeshes[i]);
    }
    return out;
  }

  /** Fast zero-allocation analytical Ray-AABB line-of-sight test against map colliders & gloo walls */
  private hasAnalyticalLos(
    ox: number,
    oy: number,
    oz: number,
    tx: number,
    ty: number,
    tz: number,
  ): boolean {
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.15) return true;
    const invDx = Math.abs(dx) > 1e-6 ? dist / dx : 1e9;
    const invDy = Math.abs(dy) > 1e-6 ? dist / dy : 1e9;
    const invDz = Math.abs(dz) > 1e-6 ? dist / dz : 1e9;
    const cols = this.fillColliderScratch();
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.disabled || c.blocksBullets === false) continue;
      if (intersectRayAabbDistance(ox, oy, oz, invDx, invDy, invDz, dist, c) < dist - 0.18) {
        return false;
      }
    }
    return true;
  }

  private resolveMovementWithCollisions(actor: ActorEntity, nx: number, nz: number): void {
    const r = 0.46;
    const halfX = this.builtMap.def.arenaHalfX ?? this.builtMap.def.arenaHalfSize - 1;
    const halfZ = this.builtMap.def.arenaHalfZ ?? this.builtMap.def.arenaHalfSize - 1;
    let fx = Math.max(-halfX, Math.min(halfX, nx));
    let fz = Math.max(-halfZ, Math.min(halfZ, nz));

    const colliders = this.fillColliderScratch();
    // Multi-pass circle-vs-AABB push-out eliminates tunneling & diagonal corner sticking
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.disabled) continue;
        if (c.stepClimbable && c.maxY <= actor.y + 0.62 && c.maxY >= actor.y - 0.15) continue;
        if (actor.y >= c.maxY - 0.18) continue;
        if (actor.y + 1.6 <= c.minY) continue;

        const closestX = Math.max(c.minX, Math.min(fx, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(fz, c.maxZ));
        const dx = fx - closestX;
        const dz = fz - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = r - dist;
            fx += (dx / dist) * push;
            fz += (dz / dist) * push;
          } else {
            // Center is inside box; push out via shortest axis
            const left = Math.abs(fx - c.minX);
            const right = Math.abs(c.maxX - fx);
            const back = Math.abs(fz - c.minZ);
            const front = Math.abs(c.maxZ - fz);
            const m = Math.min(left, right, back, front);
            if (m === left) fx = c.minX - r;
            else if (m === right) fx = c.maxX + r;
            else if (m === back) fz = c.minZ - r;
            else fz = c.maxZ + r;
          }
        }
      }
      fx = Math.max(-halfX, Math.min(halfX, fx));
      fz = Math.max(-halfZ, Math.min(halfZ, fz));
    }

    if (this.isRedCubeActive() && this.redCubeBounds) {
      const box = actor.team === 'alpha' ? this.redCubeBounds.alpha : this.redCubeBounds.bravo;
      fx = Math.max(box.minX + r, Math.min(box.maxX - r, fx));
      fz = Math.max(box.minZ + r, Math.min(box.maxZ - r, fz));
    }
    actor.x = fx;
    actor.z = fz;
  }

  private groundHeightAt(x: number, z: number, currentY: number): number {
    let h = getTerrainHeight(this.cfg.mapId, x, z);
    for (let i = 0; i < this.builtMap.colliders.length; i++) {
      const c = this.builtMap.colliders[i];
      if (c.disabled || !c.isWalkableTop) continue;
      if (x >= c.minX - 0.3 && x <= c.maxX + 0.3 && z >= c.minZ - 0.3 && z <= c.maxZ + 0.3) {
        if (c.maxY <= currentY + 0.76 && c.maxY > h) {
          h = c.maxY;
        }
      }
    }
    for (let i = 0; i < this.glooWalls.length; i++) {
      const c = this.glooWalls[i].collider;
      if (x >= c.minX - 0.2 && x <= c.maxX + 0.2 && z >= c.minZ - 0.2 && z <= c.maxZ + 0.2) {
        if (c.maxY <= currentY + 0.76 && c.maxY > h) {
          h = c.maxY;
        }
      }
    }
    return h;
  }

  private tryStartWindowVault(
    actor: ActorEntity,
    moveDirX: number,
    moveDirZ: number,
  ): boolean {
    if (!actor.grounded || actor.vaultTimer > 0 || actor.preJumpTimer > 0) return false;
    const wins: WindowOpening[] = this.builtMap.windows;
    if (!wins || wins.length === 0) return false;

    const fwdX = Math.sin(actor.yaw);
    const fwdZ = Math.cos(actor.yaw);

    for (let i = 0; i < wins.length; i++) {
      const w = wins[i];
      if (actor.y < w.floorY - 0.35 || actor.y > w.sillY + 0.45) continue;

      const dx = actor.x - w.x;
      const dz = actor.z - w.z;
      const perpSigned = w.crossAxis === 'z' ? dz : dx;
      const alongOffset = w.crossAxis === 'z' ? dx : dz;

      if (Math.abs(alongOffset) > w.width * 0.5 - 0.32) continue;
      if (Math.abs(perpSigned) > w.wallHalfThickness + 1.55) continue;

      const crossSign = perpSigned >= 0 ? -1 : 1;
      const nx = w.crossAxis === 'z' ? 0 : crossSign;
      const nz = w.crossAxis === 'z' ? crossSign : 0;

      const facingDot = fwdX * nx + fwdZ * nz;
      const moveDot = moveDirX * nx + moveDirZ * nz;
      if (facingDot <= 0.32 && moveDot <= 0.32) continue;

      const clearDist = w.wallHalfThickness + 0.96;
      const clampedAlong = Math.max(
        -(w.width * 0.5 - 0.42),
        Math.min(w.width * 0.5 - 0.42, alongOffset),
      );
      const endX = w.crossAxis === 'z' ? w.x + clampedAlong : w.x + crossSign * clearDist;
      const endZ = w.crossAxis === 'z' ? w.z + crossSign * clearDist : w.z + clampedAlong;
      const endY = this.groundHeightAt(endX, endZ, Math.max(actor.y, w.floorY) + 0.45);

      actor.vaultTimer = VAULT_DURATION_SEC;
      actor.preJumpTimer = 0;
      actor.grounded = false;
      actor.vy = 0;
      actor.crouching = false;
      actor.vaultStartX = actor.x;
      actor.vaultStartY = actor.y;
      actor.vaultStartZ = actor.z;
      actor.vaultEndX = endX;
      actor.vaultEndY = endY;
      actor.vaultEndZ = endZ;
      actor.vaultSillY = w.sillY;
      actor.visualYaw = Math.atan2(nx, nz);

      if (actor.healActive) {
        actor.healActive = false;
        actor.healChannelTimer = 0;
        if (actor.isLocal) this.showHealBlocked();
      }
      if (actor.activeEmoteId) {
        actor.activeEmoteId = null;
        actor.emoteTimer = 0;
        actor.rig?.stopEmote();
      }
      actor.rig?.setJumpPhase?.('vault', 0);
      actor.rig?.setAnimState('jump');
      return true;
    }
    return false;
  }

  private computeGlooPlacement(actor: ActorEntity): {
    x: number;
    y: number;
    z: number;
    yaw: number;
    clamped: boolean;
  } {
    const desiredDist = actor.crouching ? 2.15 : 2.95;
    const fx = Math.sin(actor.yaw);
    const fz = Math.cos(actor.yaw);

    _raycaster.set(_v1.set(actor.x, actor.y + 1.12, actor.z), _v2.set(fx, 0, fz));
    _raycaster.far = desiredDist + 0.55;
    const blockers: THREE.Object3D[] = [
      ...this.builtMap.bulletMeshes,
      ...this.glooWalls.flatMap((g) => g.hitMeshes),
    ];
    const hits = _raycaster.intersectObjects(blockers, false);

    let dist = desiredDist;
    let clamped = false;
    if (hits.length > 0) {
      dist = Math.max(1.35, hits[0].distance - 0.58);
      clamped = true;
    }

    const halfX = (this.builtMap.def.arenaHalfX ?? this.builtMap.def.arenaHalfSize - 1) - 0.9;
    const halfZ = (this.builtMap.def.arenaHalfZ ?? this.builtMap.def.arenaHalfSize - 1) - 0.9;
    const gx = Math.max(-halfX, Math.min(halfX, actor.x + fx * dist));
    const gz = Math.max(-halfZ, Math.min(halfZ, actor.z + fz * dist));
    const gy = this.groundHeightAt(gx, gz, actor.y + 0.5);

    return { x: gx, y: gy, z: gz, yaw: actor.yaw, clamped };
  }

  private spawnGlooWall(
    glooId: string,
    ownerId: string,
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    chosenSkinId: GlooWallSkinId,
    broadcast: boolean,
  ): void {
    // Enforce strict Max-4 FIFO rule per actor: placing a 5th auto-breaks the 1st!
    const owned = this.glooWalls.filter((g) => g.ownerId === ownerId);
    while (owned.length >= MAX_GLOO_WALLS_PER_ACTOR) {
      const oldest = owned.shift()!;
      this.removeGlooWallById(oldest.id, broadcast);
    }

    const skin = GLOO_WALL_SKINS.find((s) => s.id === chosenSkinId) ?? GLOO_WALL_SKINS[0];
    const builtGloo = buildGlooWallGroup(skin, glooId, false);
    const group = builtGloo.group;
    group.position.set(gx, gy, gz);
    group.rotation.y = yaw;
    group.scale.set(1, 0.18, 1);
    this.scene.add(group);

    // Bounding AABB aligned to wall footprint
    const wallWidth = skin.shape === 'bastion_wings' ? 3.55 : 3.25;
    const wallDepth = 0.72;
    const cos = Math.abs(Math.cos(yaw));
    const sin = Math.abs(Math.sin(yaw));
    const halfX = (wallWidth * cos + wallDepth * sin) / 2;
    const halfZ = (wallWidth * sin + wallDepth * cos) / 2;

    const ownerTeam = this.actors.find((a) => a.id === ownerId)?.team ?? 'alpha';

    this.glooWalls.push({
      id: glooId,
      ownerId,
      team: ownerTeam,
      x: gx,
      z: gz,
      yaw,
      hp: GLOO_WALL_MAX_HP + (skin.hpBonus ?? 0),
      spawnAge: 0,
      group,
      hitMeshes: builtGloo.hitMeshes,
      collider: {
        id: glooId,
        minX: gx - halfX,
        maxX: gx + halfX,
        minY: gy,
        maxY: gy + GLOO_WALL_HEIGHT,
        minZ: gz - halfZ,
        maxZ: gz + halfZ,
        blocksBullets: true,
      },
    });

    playGlooDeploySfx(this.cfg.settings.sfxEnabled);
    if (broadcast) {
      this.cfg.onSendMatchEvent?.({
        kind: 'gloo_place',
        glooId,
        ownerId,
        x: gx,
        y: gy,
        z: gz,
        yaw,
        skinId: chosenSkinId,
      });
    }
  }

  private placeGlooWall(
    actor: ActorEntity,
    overrideTransform?: { x: number; y: number; z: number; yaw: number },
  ): void {
    if (!actor.alive) return;
    if (actor.isBot || !this.roomSettings.unlimitedAmmo) {
      if (actor.glooCharges <= 0) return;
      actor.glooCharges -= 1;
    } else {
      actor.glooCharges = 99;
    }

    const chosenSkinId: GlooWallSkinId = actor.isLocal
      ? this.glooSkinId
      : actor.team === 'alpha'
        ? 'gloo_obsidian'
        : 'gloo_ivory';

    const spot = overrideTransform ?? this.computeGlooPlacement(actor);
    const id = `gloo-${actor.id.slice(0, 6)}-${Date.now()}-${++this.glooCounter}`;
    this.spawnGlooWall(id, actor.id, spot.x, spot.y, spot.z, spot.yaw, chosenSkinId, actor.isLocal || actor.isBot);
  }

  private spawnImpactSpark(point: THREE.Vector3): void {
    const slot = this.impactPool[this.impactCursor];
    this.impactCursor = (this.impactCursor + 1) % this.impactPool.length;
    slot.mesh.position.copy(point);
    slot.mesh.scale.setScalar(0.8);
    slot.mesh.visible = true;
    slot.age = 0;
    slot.ttl = 0.14;
    slot.active = true;
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, isGold: boolean, triggerImpact = true): void {
    const slot = this.bulletPool[this.bulletCursor];
    this.bulletCursor = (this.bulletCursor + 1) % this.bulletPool.length;
    slot.start.copy(start);
    slot.end.copy(end);
    slot.dir.subVectors(end, start);
    const dist = slot.dir.length();
    if (dist < 0.05) {
      slot.active = false;
      slot.group.visible = false;
      return;
    }
    slot.dir.divideScalar(dist);
    slot.totalDist = dist;
    slot.traveled = 0;
    slot.speed = 122;
    slot.isGold = isGold;
    slot.spawnedImpact = !triggerImpact;
    slot.firstFramePending = true;
    slot.coreMesh.material = isGold ? this.bulletGoldMat : this.bulletWhiteMat;
    slot.trailMesh.material = isGold ? this.bulletTrailGoldMat : this.bulletTrailWhiteMat;
    slot.group.position.copy(start).addScaledVector(slot.dir, 0.22);
    slot.group.quaternion.setFromUnitVectors(_bulletForward, slot.dir);
    slot.group.visible = true;
    slot.active = true;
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

  private computeDistanceFalloffRatio(weapon: WeaponDef, distanceM: number): number {
    if (distanceM <= weapon.optimalRangeM) return 1;
    const span = Math.max(1, weapon.range - weapon.optimalRangeM);
    const t = Math.min(1, Math.max(0, (distanceM - weapon.optimalRangeM) / span));
    return 1 - (1 - weapon.minFalloffRatio) * Math.pow(t, 1.15);
  }

  private computeActiveSpreadRad(actor: ActorEntity, weapon: WeaponDef): number {
    const isAiming = actor.isLocal && this.input.isAiming;
    const speed = Math.hypot(actor.vx, actor.vz);

    // Scoped stationary snipers shoot 100% dead-center (zero spread)
    if (weapon.category === 'sniper' && isAiming && actor.grounded && speed < 0.8) {
      return 0;
    }

    let base = isAiming ? weapon.adsSpreadRad : weapon.spreadRad;
    if (actor.crouching) {
      base *= 0.72;
    }

    const moveFactor = actor.grounded
      ? speed > 0.45
        ? Math.min(1, speed / 9.5)
        : 0
      : 1.35;
    const movePenalty = weapon.moveSpreadPenalty * moveFactor;

    const burstActive = performance.now() - actor.lastShotAtMs <= 220;
    const bloom = burstActive ? actor.bloomRad * (actor.crouching ? 0.78 : 1) : 0;

    // Terrain slope accuracy penalty: 15-30 deg (-10% accuracy), 30-45 deg (-20% accuracy)
    let slopeSpreadMult = 1.0;
    const sInfo = getTerrainSlopeInfo(this.cfg.mapId, actor.x, actor.z, this.slopeScratch);
    if (actor.y <= sInfo.height + 0.14) {
      if (sInfo.slopeDeg > 30) slopeSpreadMult = 1.2;
      else if (sInfo.slopeDeg > 15) slopeSpreadMult = 1.1;
    }

    return (base + movePenalty + bloom) * slopeSpreadMult;
  }

  private performMeleeAttack(shooter: ActorEntity): void {
    if (shooter.fireCooldown > 0) return;
    const meleeId = shooter.customization.meleeId;
    const kind: 'scythe' | 'knife' | 'fist' =
      meleeId === 'melee_scythe'
        ? 'scythe'
        : meleeId === 'melee_knife'
          ? 'knife'
          : 'fist';
    const isKatana = meleeId === 'melee_katana';
    const isPan = meleeId === 'melee_pan';

    const cooldown =
      meleeId === 'melee_scythe'
        ? 0.38
        : meleeId === 'melee_knife'
          ? 0.27
          : isKatana
            ? 0.34
            : isPan
              ? 0.42
              : 0.3;
    const rangeM =
      meleeId === 'melee_scythe'
        ? 3.45
        : isKatana
          ? 3.25
          : meleeId === 'melee_knife'
            ? 2.85
            : isPan
              ? 2.65
              : 2.45;
    const halfConeCos = Math.cos(meleeId === 'melee_scythe' || isKatana ? 1.1 : 0.85);
    const bodyDmg =
      isPan ? 68 : isKatana ? 62 : meleeId === 'melee_scythe' ? 58 : meleeId === 'melee_knife' ? 46 : 40;
    const headDmg = Math.round(bodyDmg * 1.65);

    shooter.fireCooldown = cooldown;
    if (shooter.healActive) {
      shooter.healActive = false;
      shooter.healChannelTimer = 0;
    }
    if (shooter.activeEmoteId) {
      shooter.activeEmoteId = null;
      shooter.emoteTimer = 0;
      shooter.rig?.stopEmote();
    }
    shooter.rig?.triggerMeleeSwing?.(kind);
    playMeleeSwingSfx(kind, this.cfg.settings.sfxEnabled);

    const fwdX = Math.sin(shooter.yaw);
    const fwdZ = Math.cos(shooter.yaw);
    const ox = shooter.x;
    const oy = shooter.y + 1.25;
    const oz = shooter.z;
    const cols = this.fillColliderScratch();

    for (let i = 0; i < this.actors.length; i++) {
      const e = this.actors[i];
      if (!e.alive || e.id === shooter.id || e.team === shooter.team) continue;
      const dx = e.x - ox;
      const dy = e.y + 1.1 - oy;
      const dz = e.z - oz;
      const distHoriz = Math.hypot(dx, dz);
      if (distHoriz > rangeM || Math.abs(dy) > 1.9) continue;
      if (distHoriz > 0.35) {
        const dot = (dx * fwdX + dz * fwdZ) / distHoriz;
        if (dot < halfConeCos) continue;
      }
      // Verify no wall directly separates attacker & victim
      const dist3d = Math.hypot(dx, dy, dz);
      const invDx = Math.abs(dx / Math.max(dist3d, 1e-4)) > 1e-6 ? dist3d / dx : 1e9;
      const invDy = Math.abs(dy / Math.max(dist3d, 1e-4)) > 1e-6 ? dist3d / dy : 1e9;
      const invDz = Math.abs(dz / Math.max(dist3d, 1e-4)) > 1e-6 ? dist3d / dz : 1e9;
      let blocked = false;
      for (let ci = 0; ci < cols.length; ci++) {
        const c = cols[ci];
        if (c.disabled || c.blocksBullets === false) continue;
        if (intersectRayAabbDistance(ox, oy, oz, invDx, invDy, invDz, dist3d, c) < dist3d - 0.25) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      const isHead = shooter.pitch > 0.14;
      this.applyDamage(
        shooter,
        e,
        isHead ? headDmg : bodyDmg,
        isHead,
        shooter.isLocal,
        kind === 'scythe' ? 'melee_scythe' : kind === 'knife' ? 'melee_knife' : 'fist',
      );
      if (shooter.isLocal) {
        this.cameraController.addShake(isHead ? 0.12 : 0.065);
      }
      if (meleeId !== 'melee_scythe' && !isKatana) {
        break; // single target for stab/punch/baton; scythe & katana cleave wide arc
      }
    }
  }

  private fireActorWeapon(shooter: ActorEntity): void {
    if (shooter.unarmed) {
      this.performMeleeAttack(shooter);
      return;
    }
    const weapon = WEAPON_CATALOG[shooter.weaponIndex];
    if (shooter.reloadTimer > 0 || shooter.fireCooldown > 0) return;
    if (shooter.ammoMag[shooter.weaponIndex] <= 0) {
      this.startReload(shooter);
      return;
    }

    const nowMs = performance.now();
    if (nowMs - shooter.lastShotAtMs > 220) {
      shooter.bloomRad = 0;
    }

    shooter.ammoMag[shooter.weaponIndex] -= 1;
    const sprintFireBoost =
      shooter.skillActiveTimer > 0 && shooter.activeSkillId === 'sprint_dash' ? 0.85 : 1.0;
    shooter.fireCooldown = weapon.fireRateSec * sprintFireBoost;
    if (shooter.healActive) {
      shooter.healActive = false;
      shooter.healChannelTimer = 0;
    }
    if (shooter.activeEmoteId) {
      shooter.activeEmoteId = null;
      shooter.emoteTimer = 0;
      shooter.rig?.stopEmote();
    }
    shooter.rig?.setAnimState('fire');
    const recStrength =
      weapon.category === 'sniper' ? 1.45 : weapon.category === 'shotgun' ? 1.25 : weapon.category === 'pistol' || weapon.category === 'smg' ? 0.68 : 1.0;
    shooter.rig?.triggerRecoilKick?.(recStrength);

    playGunshotSfx(
      weapon.id,
      this.cfg.settings.sfxEnabled,
      (shooter.isLocal ? 1.0 : 0.42) * (this.cfg.settings.weaponVolume ?? this.cfg.settings.sfxVolume),
    );
    if (shooter.isLocal) {
      playRecoilClickSfx(this.cfg.settings.sfxEnabled, 0.55 * (this.cfg.settings.weaponVolume ?? 1));
    }

    // Raycast hitscan origin from eye/shoulder line + visual muzzle start from actual barrel socket
    const origin = _v1.set(
      shooter.x,
      shooter.y + (shooter.prone ? 0.62 : shooter.crouching ? 1.12 : 1.48),
      shooter.z,
    );
    if (shooter.rig && (!shooter.isLocal || !this.input.isAiming)) {
      shooter.rig.getMuzzleWorldPosition(_muzzlePos);
    } else {
      _muzzlePos.copy(origin);
    }

    const baseDir = _v2.set(
      Math.sin(shooter.yaw) * Math.cos(shooter.pitch),
      Math.sin(shooter.pitch),
      Math.cos(shooter.yaw) * Math.cos(shooter.pitch),
    );
    this.vfxSystem.spawnMuzzleSmoke(_muzzlePos.x, _muzzlePos.y, _muzzlePos.z, baseDir.x, baseDir.z);

    const obstacles = this.fillObstacleMeshes();
    const rayTargets = this.rayTargetScratch;
    rayTargets.length = 0;
    for (let i = 0; i < obstacles.length; i++) rayTargets.push(obstacles[i]);
    for (let i = 0; i < this.actors.length; i++) {
      const act = this.actors[i];
      if (act.alive && act.id !== shooter.id && act.team !== shooter.team) {
        rayTargets.push(act.hitProxy);
      }
    }

    // Align local player shots precisely with center crosshair / live ADS scope camera
    if (shooter.isLocal) {
      if (this.input.isAiming && Math.abs(this.camera.fov - weapon.scopeFov) > 0.05) {
        this.camera.fov = weapon.scopeFov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.updateWorldMatrix(true, false);

      _raycaster.setFromCamera(_centerNdc, this.camera);
      _raycaster.far = weapon.range;
      const aimHits = _raycaster.intersectObjects(rayTargets, false);
      let targetPt = _v3.copy(this.camera.position).addScaledVector(_raycaster.ray.direction, weapon.range);
      if (aimHits.length > 0 && aimHits[0].distance > 0.35) {
        targetPt = aimHits[0].point;
      }
      baseDir.copy(targetPt).sub(origin).normalize();

      // Crisp muzzle flash light + visible star burst at real barrel socket
      if (this.cfg.settings.dynamicLightingEnabled !== false) {
        this.muzzleFlashLight.position.copy(_muzzlePos);
        this.muzzleFlashLight.intensity = 6.5;
        this.muzzleFlashTimer = 0.06;
      }
      if (!this.input.isAiming) {
        this.muzzleBurstMesh.position.copy(_muzzlePos);
        this.muzzleBurstMesh.rotation.z = Math.random() * Math.PI;
        this.muzzleBurstMesh.lookAt(this.camera.position);
        this.muzzleBurstMesh.visible = true;
        this.muzzleBurstTimer = 0.085;
      }
      // Differentiated weapon recoil kick (SMG/Pistol light; AR/LMG/Shotgun/Sniper heavy)
      const kickByCat: Record<WeaponDef['category'], number> = {
        pistol: 0.006,
        smg: 0.0085,
        ar: 0.014,
        lmg: 0.016,
        shotgun: 0.028,
        sniper: 0.036,
      };
      const catKick = kickByCat[weapon.category] ?? 0.012;
      const aimDamp = this.input.isAiming ? 0.65 : 1.0;
      const crouchDamp = shooter.prone ? 0.6 : shooter.crouching ? 0.78 : 1.0;
      const finalKick = catKick * aimDamp * crouchDamp;
      this.recoilKick = Math.min(0.08, this.recoilKick + finalKick);
      this.lastRecoilKick = finalKick;
      shooter.pitch = Math.max(-0.82, Math.min(0.72, shooter.pitch + finalKick * 0.30));
      this.cameraController.addShake(Math.min(0.09, finalKick * 1.9));
      if (this.cfg.settings.vibration && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(weapon.category === 'sniper' || weapon.category === 'shotgun' ? 22 : 12); } catch { /* noop */ }
      }
    }

    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    const shooterSpeed = Math.hypot(shooter.vx, shooter.vz);
    // First stationary tap/burst shot on non-shotgun weapons lands dead-center!
    const isFirstStationaryTap =
      shooter.isLocal &&
      weapon.category !== 'shotgun' &&
      shooter.bloomRad === 0 &&
      shooter.grounded &&
      shooterSpeed < 0.45;
    const baseSpread = shooter.isLocal
      ? isFirstStationaryTap
        ? 0
        : this.computeActiveSpreadRad(shooter, weapon)
      : diffCfg.spreadRad;

    // Accumulate bloom AFTER shot calculation so sustained auto fire widens spray realistically
    shooter.bloomRad = Math.min(weapon.maxBloomRad, shooter.bloomRad + weapon.bloomPerShot);
    shooter.lastShotAtMs = nowMs;

    const isShotgun = weapon.category === 'shotgun';
    const pelletCount = isShotgun ? 6 : 1;
    const perPelletBody = Math.max(1, Math.round(weapon.damage / pelletCount));
    const perPelletHead = Math.max(1, Math.round(weapon.headshotDamage / pelletCount));

    const hitTallies = new Map<string, { total: number; anyHead: boolean }>();
    const lastEnd = new THREE.Vector3();
    const cols = shooter.isLocal ? this.fillColliderScratch() : [];

    for (let p = 0; p < pelletCount; p++) {
      const pSpread = isShotgun ? Math.max(baseSpread, 0.068) : baseSpread;
      const pDir = baseDir.clone();
      pDir.x += (Math.random() - 0.5) * pSpread;
      pDir.y += (Math.random() - 0.5) * pSpread;
      pDir.z += (Math.random() - 0.5) * pSpread;
      pDir.normalize();

      _raycaster.set(origin, pDir);
      _raycaster.far = weapon.range;

      const hits = _raycaster.intersectObjects(rayTargets, false);
      const barrierHit = this.isRedCubeActive()
        ? this.combatCollision.raycastRedBarrier(origin, pDir, weapon.range)
        : null;
      const endPoint = origin.clone().addScaledVector(pDir, weapon.range);
      let didHitSurface = false;
      let directHitHandled = false;
      let maxAllowedDist = weapon.range;

      // Hard clamp bullet at Red Barrier BVH hit if closer than any other object
      if (barrierHit && (hits.length === 0 || barrierHit.distance <= hits[0].distance)) {
        endPoint.copy(barrierHit.point);
        didHitSurface = true;
        directHitHandled = true;
        maxAllowedDist = barrierHit.distance;
        this.vfxSystem.spawnWallImpact(barrierHit.point.x, barrierHit.point.y, barrierHit.point.z);
      } else if (hits.length > 0) {
        const first = hits[0];
        endPoint.copy(first.point);
        didHitSurface = true;
        maxAllowedDist = first.distance;
        // Sniper bullet drop past 150m
        if (weapon.category === 'sniper' && first.distance > 150) {
          const over = first.distance - 150;
          endPoint.y -= Math.min(3.2, 0.00045 * over * over);
        }
        if (!first.object.userData.actorId) {
          this.vfxSystem.spawnWallImpact(first.point.x, first.point.y, first.point.z);
        }

        const isRedBarrierHit = Boolean(first.object.userData.isRedBarrier);
        const glooId = first.object.userData.glooId as string | undefined;
        if (isRedBarrierHit) {
          // Physical Red Barrier wall: stops bullet completely from BOTH inside->outside and outside->inside
          directHitHandled = true;
          this.vfxSystem.spawnWallImpact(first.point.x, first.point.y, first.point.z);
        } else if (glooId) {
          directHitHandled = true;
          const gwIdx = this.glooWalls.findIndex((g) => g.id === glooId);
          if (gwIdx >= 0) {
            this.glooWalls[gwIdx].hp -= perPelletBody;
            if (this.glooWalls[gwIdx].hp <= 0) {
              this.removeGlooWallById(glooId, shooter.isLocal);
            }
          }
        } else {
          const victimId = first.object.userData.actorId as string | undefined;
          if (victimId) {
            const victim = this.actors.find((a) => a.id === victimId);
            if (victim && victim.alive) {
              directHitHandled = true;
              const relY = first.point.y - victim.y;
              const neckThreshold = victim.prone ? 0.42 : victim.crouching ? 1.04 : 1.42;
              const legThreshold = victim.prone ? 0.16 : victim.crouching ? 0.50 : 0.72;
              const isHeadshot = shooter.isBot
                ? Math.random() < diffCfg.headshotChance
                : relY >= neckThreshold;
              const isLegShot = !isHeadshot && !shooter.isBot && relY < legThreshold;
              const falloff = this.computeDistanceFalloffRatio(weapon, first.distance);
              const zoneMult = isLegShot ? 0.65 : 1.0;
              const rawDmg = Math.max(
                1,
                Math.round((isHeadshot ? perPelletHead : perPelletBody) * falloff * zoneMult),
              );
              if (isLegShot) {
                victim.legSlowTimer = Math.max(victim.legSlowTimer, 2.0);
              }
              this.vfxSystem.spawnHitSparks(
                first.point.x,
                first.point.y,
                first.point.z,
                isHeadshot,
                victim.armor > 0,
              );
              const prev = hitTallies.get(victimId) ?? { total: 0, anyHead: false };
              hitTallies.set(victimId, {
                total: prev.total + rawDmg,
                anyHead: prev.anyHead || isHeadshot,
              });
            }
          }
        }
      }

      // Smart distance-scaled hit cylinder assist for local shooter (neck split -> chest vs head, LOS checked)
      if (!directHitHandled && shooter.isLocal) {
        let bestEnemy: ActorEntity | null = null;
        let bestT = maxAllowedDist;
        let bestIsHead = false;
        const invDx = Math.abs(pDir.x) > 1e-6 ? 1 / pDir.x : 1e9;
        const invDy = Math.abs(pDir.y) > 1e-6 ? 1 / pDir.y : 1e9;
        const invDz = Math.abs(pDir.z) > 1e-6 ? 1 / pDir.z : 1e9;

        for (let ei = 0; ei < this.actors.length; ei++) {
          const e = this.actors[ei];
          if (!e.alive || e.id === shooter.id || e.team === shooter.team) continue;
          const t = (e.x - origin.x) * pDir.x + (e.y + 1.15 - origin.y) * pDir.y + (e.z - origin.z) * pDir.z;
          if (t < 0.8 || t > bestT) continue;
          const smartRad = getSmartAimRadiusForDistance(t);
          const rx = origin.x + pDir.x * t;
          const ry = origin.y + pDir.y * t;
          const rz = origin.z + pDir.z * t;
          const horizErr = Math.hypot(rx - e.x, rz - e.z);
          if (horizErr > smartRad) continue;
          const maxBodyH = e.prone ? 0.68 : e.crouching ? 1.55 : 1.98;
          if (ry < e.y - 0.15 || ry > e.y + maxBodyH + Math.min(0.45, smartRad * 0.28)) continue;

          // Ensure no solid wall or gloo shield stands between shooter & enemy
          let blocked = false;
          for (let ci = 0; ci < cols.length; ci++) {
            const c = cols[ci];
            if (c.disabled || c.blocksBullets === false) continue;
            if (intersectRayAabbDistance(origin.x, origin.y, origin.z, invDx, invDy, invDz, t, c) < t - 0.2) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;
          const neckY = e.y + (e.prone ? 0.42 : e.crouching ? 1.04 : 1.42);
          bestT = t;
          bestEnemy = e;
          bestIsHead = ry >= neckY;
        }

        if (bestEnemy) {
          endPoint.set(
            bestEnemy.x,
            bestEnemy.y + (bestIsHead
              ? (bestEnemy.prone ? 0.52 : bestEnemy.crouching ? 1.24 : 1.66)
              : (bestEnemy.prone ? 0.28 : bestEnemy.crouching ? 0.84 : 1.18)),
            bestEnemy.z,
          );
          didHitSurface = true;
          this.vfxSystem.spawnHitSparks(
            endPoint.x,
            endPoint.y,
            endPoint.z,
            bestIsHead,
            bestEnemy.armor > 0,
          );
          const falloff = this.computeDistanceFalloffRatio(weapon, bestT);
          const rawDmg = Math.max(
            1,
            Math.round((bestIsHead ? perPelletHead : perPelletBody) * falloff),
          );
          const prev = hitTallies.get(bestEnemy.id) ?? { total: 0, anyHead: false };
          hitTallies.set(bestEnemy.id, {
            total: prev.total + rawDmg,
            anyHead: prev.anyHead || bestIsHead,
          });
        }
      }

      lastEnd.copy(endPoint);
      if (shooter.isLocal && this.input.isAiming) {
        const shotDist = _muzzlePos.distanceTo(endPoint);
        if (shotDist > 4.6) {
          // Offset slightly below optical sight axis & downrange so bullet glow never obscures the center scope reticle
          const rightX = Math.cos(shooter.yaw);
          const rightZ = -Math.sin(shooter.yaw);
          _tracerStartScratch.copy(_muzzlePos).addScaledVector(pDir, 4.2);
          _tracerStartScratch.x += rightX * 0.08;
          _tracerStartScratch.y -= 0.14;
          _tracerStartScratch.z += rightZ * 0.08;
          this.spawnTracer(_tracerStartScratch, endPoint, shooter.isLocal, didHitSurface);
        } else if (didHitSurface) {
          this.spawnImpactSpark(endPoint);
        }
      } else {
        this.spawnTracer(_muzzlePos, endPoint, shooter.isLocal, didHitSurface);
      }
    }

    for (const [victimId, tally] of hitTallies) {
      const victim = this.actors.find((a) => a.id === victimId);
      if (victim && victim.alive) {
        this.applyDamage(shooter, victim, tally.total, tally.anyHead, shooter.isLocal, weapon.id);
      }
    }

    if (shooter.isLocal) {
      this.cfg.onSendMatchEvent?.({
        kind: 'weapon_fire',
        shooterId: shooter.id,
        weaponId: weapon.id,
        sx: _muzzlePos.x,
        sy: _muzzlePos.y,
        sz: _muzzlePos.z,
        ex: lastEnd.x,
        ey: lastEnd.y,
        ez: lastEnd.z,
      });
      this.sendLocalTransformSnapshot();
    }
  }

  private applyDamage(
    attacker: ActorEntity,
    victim: ActorEntity,
    rawDmg: number,
    isHeadshot: boolean,
    broadcast = false,
    weaponKind?: WeaponDef['id'] | 'melee_scythe' | 'melee_knife' | 'fist',
  ): void {
    // Apply Room Settings damage scaling, headshot tuning, weapon armor penetration & helmet mitigation
    const activeShopWpn = attacker.isLocal && this.equippedShopWeaponId
      ? ROUND_SHOP_WEAPONS.find((w) => w.id === this.equippedShopWeaponId)
      : undefined;
    const inflictedScale = (this.roomSettings.damageInflictedPct ?? 100) / 100;
    const takenScale = (this.roomSettings.damageTakenPct ?? 100) / 100;
    let scaledDmg = Math.max(1, Math.round(rawDmg * inflictedScale * takenScale));
    if (isHeadshot && this.roomSettings.headshotMultiplier > 2.0) {
      scaledDmg = Math.round(scaledDmg * (this.roomSettings.headshotMultiplier / 2.0));
    }
    if (isHeadshot && victim.isLocal && this.helmetLevel > 0) {
      const mitPct = getHelmetMitigationPct(this.helmetLevel, Boolean(this.roomSettings.thickenerEnabled));
      scaledDmg = Math.max(1, Math.round(scaledDmg * (1 - mitPct / 100)));
    }
    if (this.roomSettings.rangeDropOffEnabled && attacker !== victim) {
      const dist = Math.hypot(attacker.x - victim.x, attacker.z - victim.z);
      scaledDmg = Math.max(
        1,
        Math.round(scaledDmg * getRangeDropOffMultiplier(dist, true)),
      );
    }

    let remaining = scaledDmg;
    if (victim.armor > 0) {
      const penPct = activeShopWpn ? activeShopWpn.armorPenPct : 0;
      const effectiveAbsorbRatio = 0.4 * (1 - penPct / 100);
      const absorbed = Math.min(victim.armor, Math.round(scaledDmg * effectiveAbsorbRatio));
      victim.armor -= absorbed;
      remaining -= absorbed;
    }
    victim.hp = Math.max(0, victim.hp - remaining);
    victim.lastDamagedTimer = 2.0;
    if (victim.isBot && victim.hurtCalloutCooldown <= 0 && remaining > 0) {
      victim.hurtCalloutCooldown = 2.2;
      const distToLocal = this.localActor ? Math.hypot(victim.x - this.localActor.x, victim.z - this.localActor.z) : 99;
      if (distToLocal < 38) {
        playBotCalloutSfx('hurt', this.cfg.settings.sfxEnabled, Math.max(0.2, 1 - distToLocal / 40));
      }
    }

    // Show floating damage numbers above enemy head (Red = Headshot, White = Body)
    if (!victim.isLocal) {
      this.pushDamageNumber(victim, rawDmg, isHeadshot);
      if (isHeadshot && attacker.isLocal) {
        this.headshotPopups.push({
          id: ++this.damageCounter,
          worldX: victim.x,
          worldY: victim.y + (victim.crouching ? 1.88 : 2.34),
          worldZ: victim.z,
          age: 0,
          ttl: 0.72,
        });
        if (this.headshotPopups.length > 8) this.headshotPopups.shift();
      }
    }

    if (attacker !== victim) {
      let effDmg = rawDmg;
      if (attacker.skillActiveTimer > 0 && attacker.activeSkillId === 'gloo_breaker') {
        effDmg = Math.round(effDmg * 1.15);
      }
      if (victim.skillActiveTimer > 0 && victim.activeSkillId === 'armor_fortify') {
        effDmg = Math.max(1, Math.round(effDmg * 0.75));
      }
      attacker.damageDealt = (attacker.damageDealt ?? 0) + effDmg;
      if (isHeadshot) attacker.headshots = (attacker.headshots ?? 0) + 1;
    }
    if (attacker.isLocal) {
      this.damageDealt += rawDmg;
      if (isHeadshot) this.headshotsCount += 1;
      this.hitConfirmKind = isHeadshot ? 'head' : 'body';
      this.hitConfirmTimer = isHeadshot ? 0.3 : 0.2;
      playHitConfirmSfx(
        isHeadshot,
        this.cfg.settings.sfxEnabled,
        weaponKind ?? (WEAPON_CATALOG[attacker.weaponIndex]?.id),
      );
      this.cameraController.addShake(isHeadshot ? 0.11 : 0.048);
    }
    if (victim.isLocal) {
      this.hitFlashTimer = 0.24;
      const dmgRatio = Math.min(1, rawDmg / Math.max(1, victim.maxHp * 0.45));
      const lowHpBoost = Math.max(0, 1 - victim.hp / Math.max(1, victim.maxHp));
      this.bloodIntensity = Math.min(1, Math.max(this.bloodIntensity, 0.35 + dmgRatio * 0.45 + lowHpBoost * 0.35));
      this.bloodDecayTimer = 3.0;
      const dirX = attacker.x - victim.x;
      const dirZ = attacker.z - victim.z;
      const worldAng = Math.atan2(dirX, dirZ);
      this.bloodSideRad = worldAng - victim.yaw;
      this.damageArrows.push({
        id: ++this.damageCounter,
        worldX: attacker.x,
        worldZ: attacker.z,
        age: 0,
        ttl: 1.65,
      });
      if (this.damageArrows.length > 6) this.damageArrows.shift();
      this.cameraController.addShake(0.075 + dmgRatio * 0.09);
    }

    if (broadcast) {
      this.cfg.onSendMatchEvent?.({
        kind: 'damage',
        attackerId: attacker.id,
        victimId: victim.id,
        amount: rawDmg,
        isHeadshot,
      });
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
      const feedWeaponId =
        weaponKind ?? (WEAPON_CATALOG[attacker.weaponIndex]?.id ?? 'assault_rifle');
      const isAr = this.cfg.settings.language === 'ar';
      const hasStandingTeammate = this.actors.some(
        (m) => m.team === victim.team && m.id !== victim.id && m.alive && m.reviveState === 'alive',
      );
      if (hasStandingTeammate && victim.reviveState === 'alive') {
        // Enter Downed state so teammate can revive before bleedout (returns with 40% HP)
        victim.hp = 1;
        victim.reviveState = 'downed';
        victim.reviveProgress01 = 0;
        victim.downedBleedTimer = 14.0;
        victim.downedByLocalBleed = attacker.isLocal && this.selectedPerk === 'bleed';
        victim.vx = 0;
        victim.vz = 0;
        victim.healActive = false;
        victim.healChannelTimer = 0;
        victim.activeEmoteId = null;
        victim.rig?.setAnimState('downed');
        this.killFeed.unshift({
          id: ++this.killFeedCounter,
          attackerName: attacker.name,
          attackerTeam: attacker.team,
          victimName: victim.name,
          victimTeam: victim.team,
          weaponId: feedWeaponId,
          isHeadshot,
          isKnockdown: true,
          age: 0,
        });
        if (this.killFeed.length > 4) this.killFeed.pop();
        if (attacker.isLocal && attacker !== victim) {
          this.roundCoins += 50;
          playKnockdownSfx(this.cfg.settings.sfxEnabled);
          if (this.streakBannerTimer <= 0) {
            this.streakLabel = isAr ? `إسقاط: ${victim.name}` : `KNOCKDOWN: ${victim.name}`;
            this.streakCount = 0;
            this.streakBannerTimer = 1.65;
          }
        }
        if (victim.isLocal) {
          this.sendLocalTransformSnapshot();
        }
        return;
      }

      victim.alive = false;
      victim.reviveState = 'dead';
      victim.reviveProgress01 = 0;
      victim.downedBleedTimer = 0;
      victim.corpseTimer = 0;
      victim.vx = 0;
      victim.vz = 0;
      victim.vy = Math.min(victim.vy, -4.0);
      victim.healActive = false;
      victim.healChannelTimer = 0;
      victim.activeEmoteId = null;
      victim.hitProxy.visible = false;
      if (victim.nameBar) victim.nameBar.visible = false;
      if (victim.rig) {
        victim.rig.root.visible = true;
        victim.rig.setAnimState('death');
      }
      victim.deaths = (victim.deaths ?? 0) + 1;
      this.dropEliminationLoot(victim);
      if (victim.isLocal) {
        this.sendLocalTransformSnapshot();
      }

      const existingFeedIdx = this.killFeed.findIndex(
        (entry) =>
          entry.attackerName === attacker.name &&
          entry.victimName === victim.name &&
          entry.age < 2.6,
      );
      if (existingFeedIdx >= 0) {
        this.killFeed[existingFeedIdx] = {
          ...this.killFeed[existingFeedIdx],
          isKnockdown: false,
          isHeadshot: this.killFeed[existingFeedIdx].isHeadshot || isHeadshot,
          weaponId: feedWeaponId,
          age: 0,
        };
      } else {
        this.killFeed.unshift({
          id: ++this.killFeedCounter,
          attackerName: attacker.name,
          attackerTeam: attacker.team,
          victimName: victim.name,
          victimTeam: victim.team,
          weaponId: feedWeaponId,
          isHeadshot,
          isKnockdown: false,
          age: 0,
        });
        if (this.killFeed.length > 3) this.killFeed.pop();
      }

      if (attacker !== victim) {
        attacker.kills = (attacker.kills ?? 0) + 1;
      }
      const localTeam = this.localActor?.team ?? 'alpha';
      if (attacker.team === localTeam && victim.team !== localTeam) {
        this.roundElimsLocalTeam += 1;
      }
      const enemyAliveRemaining = this.actors.filter(
        (m) => m.team !== localTeam && m.alive && m.reviveState === 'alive',
      ).length;
      if (attacker.isLocal && attacker !== victim) {
        this.eliminations += 1;
        this.roundCoins += this.roomSettings.coinsPerKill ?? 200;
        this.ep = Math.min(this.maxEp, this.ep + (isHeadshot ? 50 : 25));
        if (victim.botRole === 'sniper') this.sniperBotsDefeatedCount += 1;
        this.killBanner = victim.name;
        this.killBannerTimer = 2.4;

        this.localKillStreak = this.localStreakTimer > 0 ? this.localKillStreak + 1 : 1;
        this.localStreakTimer = 9.0;
        let callout = '';
        if (enemyAliveRemaining === 0 && this.roundElimsLocalTeam >= 2) {
          callout = isAr ? 'سحق كامل! ACE' : 'SQUAD WIPE! ACE!';
        } else if (!this.firstBloodDone && this.localKillStreak === 1) {
          this.firstBloodDone = true;
          callout = isAr ? 'الدم الأول!' : 'FIRST BLOOD';
        } else {
          this.firstBloodDone = true;
          if (this.localKillStreak === 2) callout = isAr ? 'قتل مزدوج!' : 'DOUBLE KILL';
          else if (this.localKillStreak === 3) callout = isAr ? 'قتل ثلاثي!' : 'TRIPLE KILL';
          else if (this.localKillStreak === 4) callout = isAr ? 'قتل رباعي!' : 'QUADRA KILL!';
          else if (this.localKillStreak >= 5) callout = isAr ? 'مجزرة كاملة!' : 'RAMPAGE!';
        }
        playKillStreakSfx(this.localKillStreak, isHeadshot, this.cfg.settings.sfxEnabled);
        if (callout) {
          this.streakLabel = callout;
          this.streakCount = this.localKillStreak;
          this.streakBannerTimer = 2.6;
        }
      } else if (!this.firstBloodDone && attacker !== victim) {
        this.firstBloodDone = true;
      }
      if (victim.isLocal) {
        this.deaths += 1;
        // Clear blood & damage indicators immediately on death for a clean death overlay
        this.bloodIntensity = 0;
        this.bloodDecayTimer = 0;
        this.hitFlashTimer = 0;
        this.damageArrows = [];
      }

      this.checkRoundEnd();
    }
  }

  private dropEliminationLoot(victim: ActorEntity): void {
    const wDef = WEAPON_CATALOG[victim.weaponIndex] ?? WEAPON_CATALOG[0];
    const groundY = this.groundHeightAt(victim.x, victim.z, victim.y + 0.35);
    const group = new THREE.Group();
    group.position.set(victim.x, groundY, victim.z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 18);
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.03;
    this.disposables.push(ringGeo);
    group.add(ringMesh);

    const weaponGroup = new THREE.Group();
    const gunGeo = new THREE.BoxGeometry(0.68, 0.08, 0.06);
    const gunMat = new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.85, roughness: 0.25 });
    const gunMesh = new THREE.Mesh(gunGeo, gunMat);
    gunMesh.position.y = 0.1;
    this.disposables.push(gunGeo, gunMat);
    weaponGroup.add(gunMesh);
    group.add(weaponGroup);

    const ammoGroup = new THREE.Group();
    const ammoGeo = new THREE.BoxGeometry(0.26, 0.16, 0.18);
    const ammoMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.45, metalness: 0.5 });
    const ammoMesh = new THREE.Mesh(ammoGeo, ammoMat);
    ammoMesh.position.set(0.42, 0.08, 0);
    this.disposables.push(ammoGeo, ammoMat);
    ammoGroup.add(ammoMesh);
    group.add(ammoGroup);

    const utilityGroup = new THREE.Group();
    this.scene.add(group);
    this.lootItems.push({
      id: `drop-${this.roundNumber}-${victim.id}-${Date.now()}`,
      weaponIndex: victim.weaponIndex,
      bonusKind: 'medkit',
      ammoBonus: wDef.magSize * 2,
      x: victim.x,
      y: groundY,
      z: victim.z,
      collected: false,
      weaponPicked: false,
      ammoPicked: false,
      utilityPicked: true,
      mesh: group,
      weaponGroup,
      ammoGroup,
      utilityGroup,
      ringMat,
    });
  }

  private detonateExplosion(
    x: number,
    y: number,
    z: number,
    maxDmg = 105,
    attacker?: ActorEntity | null,
    broadcast = true,
  ): void {
    const BLAST_RADIUS = 4.6;
    this.vfxSystem.spawnExplosion(x, y, z, BLAST_RADIUS);
    const localDist = this.localActor ? Math.hypot(x - this.localActor.x, z - this.localActor.z) : 0;
    const sfxVol = Math.max(0.15, Math.min(1, 1 - localDist / 65));
    playExplosionSfx(this.cfg.settings.sfxEnabled, sfxVol);
    if (localDist < 18) {
      this.cameraController.addShake(Math.max(0.05, 0.24 * (1 - localDist / 18)));
    }
    if (broadcast) {
      this.cfg.onSendMatchEvent?.({
        kind: 'explosion',
        x,
        y,
        z,
        maxDmg,
        attackerId: attacker?.id ?? '',
      });
    }
    for (let i = 0; i < this.actors.length; i++) {
      const target = this.actors[i];
      if (!target.alive) continue;
      const dx = target.x - x;
      const dy = target.y + 0.9 - y;
      const dz = target.z - z;
      const d = Math.hypot(dx, target.y - y, dz);
      if (d <= BLAST_RADIUS) {
        const falloff = Math.max(0.18, 1 - d / BLAST_RADIUS);
        let shieldMult = 1.0;
        if (this.glooWalls.length > 0 && d > 0.35) {
          const dist3 = Math.hypot(dx, dy, dz);
          const invDx = Math.abs(dx / dist3) > 1e-6 ? dist3 / dx : 1e9;
          const invDy = Math.abs(dy / dist3) > 1e-6 ? dist3 / dy : 1e9;
          const invDz = Math.abs(dz / dist3) > 1e-6 ? dist3 / dz : 1e9;
          for (let gi = 0; gi < this.glooWalls.length; gi++) {
            const gw = this.glooWalls[gi];
            if (intersectRayAabbDistance(x, y + 0.15, z, invDx, invDy, invDz, dist3, gw.collider) < dist3 - 0.1) {
              shieldMult = 0.25;
              gw.hp -= 120;
              if (gw.hp <= 0) {
                this.removeGlooWallById(gw.id, Boolean(attacker?.isLocal));
              }
              break;
            }
          }
        }
        const dmg = Math.max(1, Math.round(maxDmg * falloff * shieldMult));
        if (target.isLocal) this.lastExplosionDmg = dmg;
        this.applyDamage(attacker ?? target, target, dmg, false, Boolean(attacker?.isLocal));
      }
    }
  }

  private spawnGrenadeProjectile(
    owner: ActorEntity,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
  ): void {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.sharedGrenadeBodyGeo, this.sharedGrenadeBodyMat);
    const pin = new THREE.Mesh(this.sharedGrenadePinGeo, this.sharedGrenadeBodyMat);
    pin.position.y = 0.12;
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const led = new THREE.Mesh(this.sharedGrenadeLedGeo, ledMat);
    led.position.set(0, 0.14, 0.05);
    group.add(body, pin, led);
    group.position.set(x, y, z);
    this.scene.add(group);
    this.activeGrenades.push({
      id: ++this.grenadeCounter,
      owner,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      fuseTimer: 1.65,
      bounceCount: 0,
      group,
      ledMat,
    });
  }

  private throwGrenade(actor: ActorEntity): void {
    if (!actor.alive || actor.reviveState !== 'alive' || actor.grenades <= 0) return;
    actor.grenades -= 1;
    const ox = actor.x + Math.sin(actor.yaw) * 0.45;
    const oy = actor.y + (actor.crouching ? 1.05 : 1.48);
    const oz = actor.z + Math.cos(actor.yaw) * 0.45;
    const horizSpeed = 16.2;
    const cosPitch = Math.cos(actor.pitch);
    const vx = Math.sin(actor.yaw) * cosPitch * horizSpeed;
    const vz = Math.cos(actor.yaw) * cosPitch * horizSpeed;
    const vy = Math.max(4.4, Math.sin(actor.pitch) * 14.5 + 6.2);
    if (actor.isLocal) {
      playGrenadePinSfx(this.cfg.settings.sfxEnabled);
      this.cfg.onSendMatchEvent?.({
        kind: 'grenade_throw',
        ownerId: actor.id,
        x: ox,
        y: oy,
        z: oz,
        vx,
        vy,
        vz,
      });
    }
    this.spawnGrenadeProjectile(actor, ox, oy, oz, vx, vy, vz);
  }

  private finishRound(winner: 'alpha' | 'bravo', broadcast = true): void {
    if (this.roundResetTimer > 0 || this.matchFinished || this.pendingMatchWinner) return;
    if (winner === 'alpha') this.alphaScore += 1;
    else this.bravoScore += 1;
    this.lastRoundWinner = winner;

    const localTeam = this.localActor?.team ?? 'alpha';
    if (winner === localTeam) {
      this.localWinStreak += 1;
      this.localLossStreak = 0;
    } else {
      this.localLossStreak += 1;
      this.localWinStreak = 0;
    }
    const isAr = this.cfg.settings.language === 'ar';

    if (broadcast) {
      this.cfg.onSendMatchEvent?.({
        kind: 'round_end',
        winner,
        alphaScore: this.alphaScore,
        bravoScore: this.bravoScore,
      });
    }

    if (this.alphaScore >= this.cfg.roundsToWin || this.bravoScore >= this.cfg.roundsToWin) {
      const won = winner === localTeam;
      this.isBooyahActive = won;
      this.pendingMatchWinner = winner;
      this.matchEndDelayTimer = 2.1;
      this.roundTransitionText = won
        ? isAr ? 'بويا! انتصار' : 'BOOYAH! VICTORY'
        : isAr ? 'انتهت المباراة' : 'DEFEAT';
      if (won) {
        playBooyahSfx(this.cfg.settings.sfxEnabled);
      } else {
        playRoundEndSfx(false, this.cfg.settings.sfxEnabled);
      }
    } else {
      playRoundEndSfx(winner === localTeam, this.cfg.settings.sfxEnabled);
      this.roundResetTimer = 2.5;
      this.roundTransitionText =
        winner === localTeam
          ? isAr
            ? `فوز الجولة ${this.roundNumber}!`
            : `ROUND ${this.roundNumber} VICTORY`
          : isAr
            ? `خسارة الجولة ${this.roundNumber}`
            : `ROUND ${this.roundNumber} DEFEAT`;
    }
  }

  private checkRoundEnd(): void {
    if (this.roundResetTimer > 0 || this.matchFinished || this.pendingMatchWinner) return;
    const alphaStanding = this.actors.filter((a) => a.team === 'alpha' && a.alive && a.reviveState === 'alive').length;
    const bravoStanding = this.actors.filter((a) => a.team === 'bravo' && a.alive && a.reviveState === 'alive').length;

    if (alphaStanding === 0 || bravoStanding === 0) {
      const winner: 'alpha' | 'bravo' = alphaStanding > 0 ? 'alpha' : 'bravo';
      this.finishRound(winner, true);
    }
  }

  private getNextRoundRewardCoins(wonLast: boolean): number {
    if (wonLast) {
      return Math.max(1800, this.roomSettings.coinsPerWin || 1800);
    }
    const streak = Math.max(1, this.localLossStreak);
    return Math.min(2400, 1500 + (streak - 1) * 300);
  }

  private startNextRound(): void {
    this.roundNumber += 1;
    this.roundTimeLeftSec = ROUND_DURATION_SEC;
    this.roundElapsedSec = 0;
    this.roundShopOpen = false;
    this.roundShopDismissedByUser = false;
    const localTeam = this.localActor?.team ?? 'alpha';
    const localWonPrev = this.lastRoundWinner === localTeam;
    this.roundCoins += this.getNextRoundRewardCoins(localWonPrev);
    this.roundTransitionText = '';
    this.isBooyahActive = false;
    this.localKillStreak = 0;
    this.localStreakTimer = 0;
    this.roundElimsLocalTeam = 0;
    this.reconActiveTimer = 0;
    this.streakLabel = '';
    this.streakCount = 0;
    this.streakBannerTimer = 0;
    this.glooPreviewActive = false;
    this.damagePopups = [];
    this.headshotPopups = [];
    this.damageArrows = [];
    this.bloodIntensity = 0;
    this.bloodDecayTimer = 0;
    this.hitFlashTimer = 0;
    this.clearGlooWalls();
    this.clearActiveGrenades();
    this.zoneSystem.reset(true);
    this.spawnFloorLoot();
    this.roundStartWallMs = performance.now();
    this.pausedAccumMs = 0;
    this.pauseStartedWallMs = 0;
    if (this.redCubeMeshes) {
      this.redCubeMeshes.alpha.visible = true;
      this.redCubeMeshes.bravo.visible = true;
      for (const m of this.redCubeMaterials) {
        m.uniforms.uOpacity.value = 1.0;
      }
      this.combatCollision.setRedBarrierActive(true);
    }

    this.sprintLocked = false;
    this.healBlockedReason = '';
    this.healBlockedTimer = 0;

    const def = MAP_DEFS[this.cfg.mapId];
    const diffCfg = BOT_DIFFICULTY_CONFIG[this.botDifficulty];
    const sortedActors = this.actors.slice().sort((a, b) => {
      if (a.team !== b.team) return a.team === 'alpha' ? -1 : 1;
      const sa = Number.isFinite(a.slotIndex) ? (a.slotIndex as number) : 99;
      const sb = Number.isFinite(b.slotIndex) ? (b.slotIndex as number) : 99;
      if (sa !== sb) return sa - sb;
      return a.id.localeCompare(b.id);
    });
    const placedSpawns: { x: number; y: number; z: number }[] = [];
    let alphaIdx = 0;
    let bravoIdx = 0;
    for (const a of sortedActors) {
      const arr = a.team === 'alpha' ? def.alphaSpawns : def.bravoSpawns;
      const baseSp = arr[(a.team === 'alpha' ? alphaIdx++ : bravoIdx++) % arr.length];
      let sx = baseSp.x;
      let sz = baseSp.z;
      const sy = Math.max(baseSp.y, getTerrainHeight(this.cfg.mapId, sx, sz));
      for (let attempt = 0; attempt < 6; attempt++) {
        const collides = placedSpawns.some(
          (ps) => Math.abs(ps.y - sy) < 1.5 && Math.hypot(ps.x - sx, ps.z - sz) < 1.8,
        );
        if (!collides) break;
        sz += (attempt % 2 === 0 ? 1 : -1) * (2.1 + attempt * 0.4);
      }
      const sp = { x: sx, y: sy, z: sz };
      placedSpawns.push(sp);
      a.x = sp.x;
      a.y = sp.y;
      a.z = sp.z;
      a.prevX = sp.x;
      a.prevY = sp.y;
      a.prevZ = sp.z;
      a.renderX = sp.x;
      a.renderY = sp.y;
      a.renderZ = sp.z;
      a.hasRemoteState = false;
      a.remoteTargetX = sp.x;
      a.remoteTargetY = sp.y;
      a.remoteTargetZ = sp.z;
      a.remoteVx = 0;
      a.remoteVy = 0;
      a.remoteVz = 0;
      a.remoteIsFiring = false;
      a.vx = 0;
      a.vz = 0;
      a.vy = 0;
      a.yaw = a.team === 'alpha' ? Math.PI * 0.5 : -Math.PI * 0.5;
      a.visualYaw = a.yaw;
      a.remoteTargetYaw = a.yaw;
      a.remoteTargetVisualYaw = a.yaw;
      a.remoteTargetPitch = 0;
      a.pitch = 0;
      a.hp = this.roomSettings.maxHp || 200;
      a.maxHp = this.roomSettings.maxHp || 200;
      a.pendingHeal = 0;
      a.healTickTimer = 0;
      a.healActive = false;
      a.healChannelTimer = 0;
      a.healCooldown = 0;
      a.activeEmoteId = null;
      a.emoteTimer = 0;
      const survivedRound = a.alive;
      a.armor = survivedRound ? Math.max(50, a.armor) : 50;
      if (a.isLocal && !survivedRound) {
        this.helmetLevel = 0;
        this.vestLevel = 0;
        this.ownedShopWeaponIds.clear();
        this.equippedShopWeaponId = null;
        const pistolIdx = Math.max(0, WEAPON_CATALOG.findIndex((w) => w.id === 'm1911'));
        a.unlockedWeapons = [pistolIdx];
        a.weaponIndex = pistolIdx;
        a.unarmed = false;
        this.syncActorWeaponModel(a, true);
      } else if (a.isBot) {
        // Escalating AI weapons across Clash Squad rounds 2+
        const roundBotPool = this.roundNumber >= 3 ? [0, 1, 2, 3, 5, 7, 8] : [5, 6, 7, 0];
        const nextIdx = roundBotPool[(this.roundNumber + a.id.charCodeAt(a.id.length - 1)) % roundBotPool.length];
        a.weaponIndex = nextIdx;
        a.unlockedWeapons = Array.from(new Set([nextIdx, 11]));
        a.unarmed = false;
        this.syncActorWeaponModel(a, true);
      }
      a.alive = true;
      a.reviveState = 'alive';
      a.reviveProgress01 = 0;
      a.downedBleedTimer = 0;
      a.downedByLocalBleed = false;
      a.skillCooldown = Math.min(a.skillCooldown, 4);
      a.skillActiveTimer = 0;
      a.legSlowTimer = 0;
      a.bandages = 2;
      a.medkits = 1;
      a.energyDrinks = 1;
      a.energyBuffTimer = 0;
      a.zoneDamageAccum = 0;
      a.fallStartY = a.y;
      a.wasGroundedPrev = true;
      a.grenades = 1;
      a.prevSpeed = 0;
      a.hurtCalloutCooldown = 0;
      a.alertedOnce = false;
      a.navPath = [];
      a.navPathTimer = Math.random() * 0.6;
      a.hearingTimer = 0;
      a.corpseTimer = 0;
      a.preJumpTimer = 0;
      a.landingImpact01 = 0;
      a.vaultTimer = 0;
      a.glooCharges = a.isBot ? diffCfg.glooCharges : this.roomSettings.unlimitedAmmo ? 99 : 2;
      a.glooCooldown = 0;
      a.lastDamagedTimer = 0;
      a.ammoMag = WEAPON_CATALOG.map((w) => w.magSize);
      a.reserve = WEAPON_CATALOG.map((w) => w.reserveAmmo);
      a.reloadTimer = 0;
      a.bloomRad = 0;
      a.lastShotAtMs = 0;
      a.hitProxy.visible = true;
      a.hitProxy.position.set(a.x, a.y + 0.96, a.z);
      if (a.nameBar && !a.isLocal) {
        a.nameBar.visible = true;
      }
      if (a.rig) {
        a.rig.root.visible = true;
        a.rig.root.position.set(a.x, a.y, a.z);
        a.rig.stopEmote();
        a.rig.setJumpPhase?.('none');
        a.rig.setAnimState('idle');
      }
    }
    this.cameraController.reset();
    this.sendLocalTransformSnapshot();
  }

  private finishMatch(winningTeam: 'alpha' | 'bravo'): void {
    if (this.matchFinished) return;
    this.matchFinished = true;
    const playerTeam = this.localActor?.team ?? 'alpha';
    const won = winningTeam === playerTeam;
    // Intentionally slow XP reward paired with exponential progression curve
    const xpEarned = (won ? 45 : 20) + this.eliminations * 12 + Math.floor(this.damageDealt * 0.04);

    const survivalMinutes = Math.max(1, Math.round((Date.now() - this.matchStartedAtMs) / 60_000));
    const aliveCount = this.actors.filter((a) => a.alive).length;

    const scored: MatchScoreboardEntry[] = this.actors.map((ac) => {
      const k = ac.isLocal ? this.eliminations : (ac.kills ?? 0);
      const d = ac.isLocal ? this.deaths : (ac.deaths ?? 0);
      const dmg = ac.isLocal ? this.damageDealt : (ac.damageDealt ?? 0);
      const hs = ac.isLocal ? this.headshotsCount : (ac.headshots ?? 0);
      const rev = ac.revives ?? 0;
      const score = k * 120 + hs * 45 + Math.round(dmg * 0.5) + rev * 80;
      return {
        id: ac.id,
        name: ac.name,
        team: ac.team,
        characterId: ac.characterId,
        kills: k,
        deaths: d,
        headshots: hs,
        damage: dmg,
        revives: rev,
        score,
        isLocal: ac.isLocal,
        isBot: Boolean(ac.isBot),
      };
    });
    let bestId = scored[0]?.id ?? '';
    let bestScore = -1;
    for (const s of scored) {
      if (s.score > bestScore) {
        bestScore = s.score;
        bestId = s.id;
      }
    }
    const scoreboard = [...scored].sort((a, b) => b.score - a.score);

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
      lootOpened: this.lootOpenedCount,
      sniperBotsDefeated: this.sniperBotsDefeatedCount,
      headshots: this.headshotsCount,
      survivalMinutes,
      placementRank: won ? 1 : Math.min(10, Math.max(2, aliveCount + 1)),
      mvpPlayerId: bestId,
      scoreboard,
    });
  }

  private startReload(actor: ActorEntity): void {
    const w = WEAPON_CATALOG[actor.weaponIndex];
    if (actor.reloadTimer > 0) return;
    if (actor.ammoMag[actor.weaponIndex] >= w.magSize) return;
    if (actor.reserve[actor.weaponIndex] <= 0) return;
    const rapidReloadMult =
      actor.skillActiveTimer > 0 && actor.activeSkillId === 'rapid_reload' ? 0.5 : 1.0;
    actor.reloadTimer = w.reloadSec * rapidReloadMult;
    actor.rig?.setAnimState('reload');
    if (actor.isLocal) {
      playReloadSfx(this.cfg.settings.sfxEnabled);
      this.sendLocalTransformSnapshot();
    }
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

  private collectLoot(
    actor: ActorEntity,
    item: LootItem,
    broadcast = true,
    kind: 'weapon' | 'ammo' | 'utility' | 'all' = 'all',
  ): void {
    if (item.collected) return;

    const prevWeapon = actor.weaponIndex;
    let didAny = false;

    if ((kind === 'all' || kind === 'weapon') && !item.weaponPicked) {
      item.weaponPicked = true;
      didAny = true;
      if (!actor.unlockedWeapons.includes(item.weaponIndex)) {
        actor.unlockedWeapons.push(item.weaponIndex);
      }
      actor.ammoMag[item.weaponIndex] = WEAPON_CATALOG[item.weaponIndex].magSize;
      if (actor.isLocal && item.weaponIndex !== prevWeapon) {
        actor.weaponIndex = item.weaponIndex;
        actor.reloadTimer = 0;
        this.syncActorWeaponModel(actor);
      }
    }

    if ((kind === 'all' || kind === 'ammo') && !item.ammoPicked) {
      item.ammoPicked = true;
      didAny = true;
      actor.reserve[item.weaponIndex] += item.ammoBonus;
      actor.reserve[actor.weaponIndex] += Math.round(WEAPON_CATALOG[actor.weaponIndex].magSize * 0.5);
    }

    if ((kind === 'all' || kind === 'utility') && !item.utilityPicked) {
      item.utilityPicked = true;
      didAny = true;
      if (item.bonusKind === 'medkit') {
        actor.medkits = Math.min(6, actor.medkits + 1);
      } else if (item.bonusKind === 'bandage') {
        actor.bandages = Math.min(10, actor.bandages + 2);
      } else if (item.bonusKind === 'energy') {
        actor.energyDrinks = Math.min(6, actor.energyDrinks + 1);
      } else if (item.bonusKind === 'armor') {
        actor.armor = Math.min(actor.maxArmor, actor.armor + 45);
      } else {
        actor.glooCharges = Math.min(8, actor.glooCharges + 3);
      }
    }

    if (!didAny) return;

    item.weaponGroup.visible = !item.weaponPicked;
    item.ammoGroup.visible = !item.ammoPicked;
    item.utilityGroup.visible = !item.utilityPicked;

    if (item.weaponPicked && item.ammoPicked && item.utilityPicked) {
      item.collected = true;
      item.ringMat.opacity = 0;
    }

    if (actor.isLocal) {
      this.lootOpenedCount += 1;
      playLootOpenSfx(this.cfg.settings.sfxEnabled);
    }

    if (broadcast && actor.isLocal && item.collected) {
      this.cfg.onSendMatchEvent?.({ kind: 'loot_open', lootId: item.id });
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
      // Hear enemy footsteps within 12m even without line-of-sight
      const eSpeed = e.isBot ? Math.hypot(e.vx, e.vz) : Math.hypot(e.vx || e.remoteVx, e.vz || e.remoteVz);
      if (eSpeed > 1.0 && d <= 12 * 12) {
        bot.hearingX = e.x;
        bot.hearingZ = e.z;
        bot.hearingTimer = 2.6;
      }
    }
    if (bot.hearingTimer > 0) bot.hearingTimer = Math.max(0, bot.hearingTimer - dt);
    const dist = Math.sqrt(bestDistSq);

    // Throttled zero-GC analytical Ray-AABB line-of-sight check (~8 Hz staggered per bot)
    const botRange = WEAPON_CATALOG[bot.weaponIndex]?.range ?? 95;
    bot.botLosTimer = (bot.botLosTimer ?? Math.random() * 0.12) - dt;
    let hasLos = bot.botHasLos ?? false;
    if (bot.botLosTimer <= 0) {
      bot.botLosTimer = 0.11 + Math.random() * 0.05;
      hasLos =
        dist < botRange &&
        this.hasAnalyticalLos(
          bot.x,
          bot.y + (bot.prone ? 0.45 : 1.52),
          bot.z,
          nearest.x,
          nearest.y + (nearest.prone ? 0.35 : nearest.crouching ? 0.95 : 1.25),
          nearest.z,
        );
      bot.botHasLos = hasLos;
    }

    // Ally Bot prioritizes reviving a nearby downed teammate for 10s
    const downedAlly = this.actors.find(
      (m) => m.team === bot.team && m.id !== bot.id && m.alive && m.reviveState !== 'alive',
    );
    if (downedAlly) {
      const allyDist = Math.hypot(downedAlly.x - bot.x, downedAlly.z - bot.z);
      if (allyDist <= 2.6) {
        bot.vx = 0;
        bot.vz = 0;
        bot.yaw = Math.atan2(downedAlly.x - bot.x, downedAlly.z - bot.z);
        if (downedAlly.reviveState !== 'reviving') {
          downedAlly.reviveState = 'reviving';
        }
        downedAlly.reviveProgress01 = Math.min(1, downedAlly.reviveProgress01 + dt / 10.0);
        bot.rig?.setAnimState('reviving');
        if (downedAlly.reviveProgress01 >= 1) {
          downedAlly.reviveState = 'alive';
          downedAlly.reviveProgress01 = 0;
          downedAlly.hp = Math.round(downedAlly.maxHp * 0.4);
          downedAlly.rig?.setAnimState('idle');
          this.cfg.onSendMatchEvent?.({ kind: 'revive_complete', targetId: downedAlly.id });
        }
        return;
      }
    }

    // Tactical radio alert chirp when bot first spots an enemy
    if (hasLos && !bot.alertedOnce) {
      bot.alertedOnce = true;
      if (bot.team === this.localActor?.team) {
        playBotCalloutSfx('alert', this.cfg.settings.sfxEnabled, 0.65);
        this.teamPingSender = bot.name;
        this.teamPingText = this.cfg.settings.language === 'ar' ? 'عدو أمامي' : 'Enemy ahead';
        this.teamPingTimer = 3.5;
      }
    } else if (!hasLos && dist > 35) {
      bot.alertedOnce = false;
    }

    // Decide tactical action based on Shrinking Zone, archetype, HP, LOS & hearing
    const outsideZone = this.zoneSystem.isOutside(bot.x, bot.z);
    if (outsideZone) {
      bot.aiAction = 'retreat';
    } else if (bot.hp < 35 && bot.lastDamagedTimer > 0) {
      bot.aiAction = 'retreat';
    } else if (bot.botRole === 'sniper') {
      bot.aiAction = hasLos && dist > 18 ? 'snipe' : 'climb';
    } else if (bot.botRole === 'patrol') {
      bot.aiAction = hasLos && (dist < 16 || bot.lastDamagedTimer > 0) ? 'attack' : 'patrol';
    } else if (bot.botRole === 'defensive') {
      bot.aiAction = hasLos ? 'attack' : bot.hearingTimer > 0 ? 'attack' : 'loot';
    } else {
      bot.aiAction = hasLos || bot.hearingTimer > 0 ? 'attack' : 'loot';
    }

    // Periodic NavMesh A* goal refresh (keeps CPU light across multiple bots)
    bot.navPathTimer -= dt;
    bot.aiThinkTimer -= dt;
    if (bot.navPathTimer <= 0 || bot.aiThinkTimer <= 0) {
      bot.aiThinkTimer = 0.9 + Math.random() * 0.9;
      bot.navPathTimer = 1.6 + Math.random() * 1.1;

      let goalX = nearest.x;
      let goalZ = nearest.z;
      if (outsideZone) {
        goalX = this.zoneSystem.centerX;
        goalZ = this.zoneSystem.centerZ;
      } else if (bot.aiAction === 'retreat') {
        const awayYaw = Math.atan2(bot.x - nearest.x, bot.z - nearest.z);
        goalX = bot.x + Math.sin(awayYaw) * 14;
        goalZ = bot.z + Math.cos(awayYaw) * 14;
      } else if (bot.aiAction === 'climb' && this.navGrid.sniperVantages.length > 0) {
        const pick = this.navGrid.sniperVantages[bot.id.charCodeAt(bot.id.length - 1) % this.navGrid.sniperVantages.length];
        goalX = pick.x;
        goalZ = pick.z;
      } else if (bot.aiAction === 'patrol' && this.navGrid.poiAnchors.length > 0) {
        const poiIdx = Math.floor((this.elapsedSec * 0.08 + bot.id.charCodeAt(bot.id.length - 1)) % this.navGrid.poiAnchors.length);
        goalX = this.navGrid.poiAnchors[poiIdx].x;
        goalZ = this.navGrid.poiAnchors[poiIdx].z;
      } else if (bot.aiAction === 'loot') {
        const uncollected = this.lootItems.find((l) => !l.collected && !this.zoneSystem.isOutside(l.x, l.z));
        if (uncollected) {
          goalX = uncollected.x;
          goalZ = uncollected.z;
        }
      } else {
        // Aggressive flanks laterally; Defensive holds cover angles; Sniper strafes slowly
        const flankBias = ((bot.id.charCodeAt(bot.id.length - 1) % 3) - 1) * (bot.botRole === 'aggressive' ? 0.78 : 0.4);
        const targetRefX = hasLos ? nearest.x : bot.hearingTimer > 0 ? bot.hearingX : nearest.x;
        const targetRefZ = hasLos ? nearest.z : bot.hearingTimer > 0 ? bot.hearingZ : nearest.z;
        const ang = Math.atan2(targetRefX - bot.x, targetRefZ - bot.z) + flankBias + (Math.random() - 0.5) * 0.7;
        const step = bot.botRole === 'sniper' ? 3.0 : bot.botRole === 'defensive' ? 4.2 : dist > 12 ? 9.5 : 5.0;
        goalX = bot.x + Math.sin(ang) * step;
        goalZ = bot.z + Math.cos(ang) * step;
      }

      const halfBound = (this.builtMap.def.arenaHalfX ?? this.builtMap.def.arenaHalfSize) - 4;
      const halfZBound = (this.builtMap.def.arenaHalfZ ?? this.builtMap.def.arenaHalfSize) - 4;
      goalX = Math.max(-halfBound, Math.min(halfBound, goalX));
      goalZ = Math.max(-halfZBound, Math.min(halfZBound, goalZ));

      if (Math.hypot(goalX - bot.x, goalZ - bot.z) > 6.5) {
        bot.navPath = this.navGrid.findPath(bot.x, bot.z, goalX, goalZ, 180);
      } else {
        bot.navPath = [{ x: goalX, z: goalZ }];
      }
      if (bot.navPath.length > 0) {
        bot.aiTargetX = bot.navPath[0].x;
        bot.aiTargetZ = bot.navPath[0].z;
      }
    }

    // Advance along NavMesh waypoints
    while (bot.navPath.length > 1 && Math.hypot(bot.navPath[0].x - bot.x, bot.navPath[0].z - bot.z) < 2.2) {
      bot.navPath.shift();
    }
    if (bot.navPath.length > 0) {
      bot.aiTargetX = bot.navPath[0].x;
      bot.aiTargetZ = bot.navPath[0].z;
    }

    const toEnemyYaw = hasLos
      ? Math.atan2(nearest.x - bot.x, nearest.z - bot.z)
      : bot.hearingTimer > 0
        ? Math.atan2(bot.hearingX - bot.x, bot.hearingZ - bot.z)
        : Math.atan2(bot.aiTargetX - bot.x, bot.aiTargetZ - bot.z);
    bot.yaw = dampAngle(bot.yaw, toEnemyYaw, this.botDifficulty === 'pro' ? 7.2 : 5.6, dt);

    // Terrain slope speed & forward lean for AI bots
    const bSlope = getTerrainSlopeInfo(this.cfg.mapId, bot.x, bot.z, this.slopeScratch);
    const botOnFloor = bot.y > bSlope.height + 0.14;
    const botSlopeDeg = botOnFloor ? 0 : bSlope.slopeDeg;
    const botSlopeMult = botSlopeDeg > 30 ? 0.6 : botSlopeDeg > 15 ? 0.8 : 1.0;
    const roleSpeedMult = bot.botRole === 'sniper' ? 0.72 : bot.botRole === 'defensive' ? 0.86 : bot.botRole === 'aggressive' ? 1.06 : 0.92;
    const legSlowMult = bot.legSlowTimer > 0 ? 0.8 : 1.0;
    const botMoveSpeed = diffCfg.speed * roleSpeedMult * botSlopeMult * legSlowMult;

    const mx = bot.aiTargetX - bot.x;
    const mz = bot.aiTargetZ - bot.z;
    const mLen = Math.hypot(mx, mz);
    let slopeFwdDot = 0;
    if (mLen > 0.65 && !(bot.aiAction === 'snipe' && hasLos && mLen < 3.5)) {
      let dirX = mx / mLen;
      let dirZ = mz / mLen;

      // Fast zero-allocation analytical ahead-probe obstacle avoidance
      if (!this.hasAnalyticalLos(bot.x, bot.y + 1.0, bot.z, bot.x + dirX * 2.4, bot.y + 1.0, bot.z + dirZ * 2.4)) {
        const sign = bot.id.charCodeAt(bot.id.length - 1) % 2 === 0 ? 1 : -1;
        dirX = -dirZ * sign;
        dirZ = (mx / mLen) * sign;
      }

      // Auto-open closed doors along path
      const doorList = this.builtMap.doors;
      if (doorList && doorList.length > 0) {
        for (let di = 0; di < doorList.length; di++) {
          const d = doorList[di];
          if (d.isOpen) continue;
          if (Math.abs(bot.y - d.y) < 1.8 && Math.hypot(bot.x - d.x, bot.z - d.z) < 2.3) {
            this.setDoorOpenState(d, true, true);
          }
        }
      }

      bot.vx = dirX * botMoveSpeed;
      bot.vz = dirZ * botMoveSpeed;
      if (!botOnFloor && botSlopeDeg > 6) {
        const gLen = Math.hypot(bSlope.gradX, bSlope.gradZ);
        if (gLen > 0.01) {
          slopeFwdDot = (dirX * bSlope.gradX + dirZ * bSlope.gradZ) / gLen;
        }
      }
      this.resolveMovementWithCollisions(bot, bot.x + bot.vx * dt, bot.z + bot.vz * dt);
      bot.rig?.setMoveSpeed?.(botMoveSpeed);
      bot.rig?.setLocomotionContext?.(botSlopeDeg, slopeFwdDot, bot.landingImpact01, bot.botRole === 'aggressive');
      bot.rig?.setAnimState(bot.botRole === 'sniper' ? 'walk' : 'run');
    } else {
      bot.vx = 0;
      bot.vz = 0;
      bot.rig?.setMoveSpeed?.(0);
      bot.rig?.setLocomotionContext?.(botSlopeDeg, 0, bot.landingImpact01, false);
      bot.rig?.setAnimState(hasLos ? 'aim' : 'idle');
    }

    // Bots pick up floor loot & heal opportunistically when hurt
    const loot = this.checkNearbyLoot(bot);
    if (loot) this.collectLoot(bot, loot);
    if (bot.hp < 50 && bot.healCooldown <= 0 && !hasLos) {
      if (bot.medkits > 0) {
        bot.medkits -= 1;
        bot.hp = Math.min(bot.maxHp, bot.hp + 60);
        bot.healCooldown = 8;
      } else if (bot.bandages > 0) {
        bot.bandages -= 1;
        bot.hp = Math.min(bot.maxHp, bot.hp + 20);
        bot.healCooldown = 5;
      }
    }

    // Tactical Gloo Wall placement or active character skill trigger when engaging
    if (
      hasLos &&
      bot.skillCooldown <= 0 &&
      bot.hp < 155 &&
      dist < 32 &&
      Math.random() < dt * 0.35
    ) {
      this.activateActorSkill(bot);
    }
    if (
      bot.hp < 65 &&
      bot.glooCharges > 0 &&
      bot.glooCooldown <= 0 &&
      dist < 28 &&
      Math.random() < diffCfg.glooProb * dt * 0.8
    ) {
      bot.yaw = toEnemyYaw;
      this.placeGlooWall(bot);
      bot.glooCooldown = 6.0;
    }

    // Combat firing gated by LOS & archetype engagement rules
    const canEngage = bot.botRole !== 'patrol' || dist < 16 || bot.lastDamagedTimer > 0;
    if (canEngage && hasLos && bot.fireCooldown <= 0 && bot.reloadTimer <= 0) {
      bot.pitch = 0;
      const roleFireBonus = bot.botRole === 'sniper' ? 0.65 : bot.botRole === 'aggressive' ? 1.15 : 0.95;
      if (Math.random() < diffCfg.fireChance * roleFireBonus) {
        this.fireActorWeapon(bot);
        const cdScale = bot.botRole === 'sniper' ? 1.45 : 1.0;
        bot.fireCooldown =
          (diffCfg.cooldownMin + Math.random() * (diffCfg.cooldownMax - diffCfg.cooldownMin)) * cdScale;
      }
    }
  }

  private activateActorSkill(actor: ActorEntity): boolean {
    if (!actor.alive || actor.reviveState !== 'alive' || actor.skillCooldown > 0) return false;
    const skillDef = CHARACTER_MAP[actor.characterId]?.skill;
    if (!skillDef) return false;

    actor.activeSkillId = skillDef.id;
    actor.skillCooldown = skillDef.cooldownSec;
    actor.skillActiveTimer = skillDef.durationSec;

    this.vfxSystem.spawnSkillPulse(
      actor.x,
      actor.y,
      actor.z,
      skillDef.accentHex,
      skillDef.id === 'recon_pulse' ? 14 : skillDef.id === 'gloo_breaker' ? 9 : 4.8,
    );
    if (actor.isLocal) {
      playTeamPingSfx(this.cfg.settings.sfxEnabled);
    }

    switch (skillDef.id) {
      case 'heal_aura': {
        actor.hp = Math.min(actor.maxHp, actor.hp + 20);
        for (const ally of this.actors) {
          if (ally.team === actor.team && ally.alive && Math.hypot(ally.x - actor.x, ally.z - actor.z) <= 6.5) {
            ally.pendingHeal += 42;
            ally.healTickTimer = 0.25;
          }
        }
        break;
      }
      case 'gloo_breaker': {
        for (let gi = this.glooWalls.length - 1; gi >= 0; gi--) {
          const gw = this.glooWalls[gi];
          if (gw.team !== actor.team && Math.hypot(gw.x - actor.x, gw.z - actor.z) <= 12.5) {
            this.removeGlooWallById(gw.id, actor.isLocal);
          }
        }
        break;
      }
      case 'armor_fortify': {
        actor.maxArmor = Math.max(actor.maxArmor, 120);
        actor.armor = Math.min(actor.maxArmor, actor.armor + 65);
        break;
      }
      case 'recon_pulse': {
        if (actor.team === (this.localActor?.team ?? 'alpha')) {
          this.reconActiveTimer = Math.max(this.reconActiveTimer, skillDef.durationSec);
        }
        break;
      }
      case 'rapid_reload': {
        const w = WEAPON_CATALOG[actor.weaponIndex];
        if (w) {
          actor.ammoMag[actor.weaponIndex] = w.magSize;
          actor.reloadTimer = 0;
        }
        break;
      }
      case 'sprint_dash':
      default:
        break;
    }
    return true;
  }

  private findNearestDoor(actor: ActorEntity, maxDist = 3.2): InteractiveDoorDef | null {
    const doors = this.builtMap.doors;
    if (!doors || doors.length === 0) return null;
    let best: InteractiveDoorDef | null = null;
    let bestD = maxDist;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (Math.abs(actor.y - d.y) > 2.1) continue;
      const dist = Math.hypot(actor.x - d.x, actor.z - d.z);
      if (dist <= bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  private setDoorOpenState(door: InteractiveDoorDef, isOpen: boolean, broadcast: boolean): void {
    if (door.isOpen === isOpen) return;
    door.isOpen = isOpen;
    if (broadcast) {
      this.cfg.onSendMatchEvent?.({ kind: 'door_toggle', doorId: door.id, isOpen });
    }
  }

  private toggleNearestDoor(actor: ActorEntity): boolean {
    const door = this.findNearestDoor(actor, 3.3);
    if (!door) return false;
    this.setDoorOpenState(door, !door.isOpen, true);
    return true;
  }

  private stepSimulation(dt: number): void {
    if (this.paused || this.matchFinished) return;

    // Smoothly animate interactive hinged & double-bay sliding doors
    const mapDoors = this.builtMap.doors;
    if (mapDoors && mapDoors.length > 0) {
      for (let di = 0; di < mapDoors.length; di++) {
        const d = mapDoors[di];
        const target = d.isOpen ? 1 : 0;
        if (Math.abs(d.openProgress01 - target) > 0.002) {
          d.openProgress01 = THREE.MathUtils.damp(d.openProgress01, target, 10, dt);
          if (Math.abs(d.openProgress01 - target) <= 0.004) {
            d.openProgress01 = target;
          }
          if (d.kind === 'hinged') {
            const p = d.pivot as THREE.Object3D | null;
            if (p) p.rotation.y = d.openProgress01 * (Math.PI * 0.56);
          } else if (d.kind === 'sliding_double') {
            const pA = d.pivot as THREE.Object3D | null;
            const pB = d.secondaryPanel as THREE.Object3D | null;
            const center = d.closedOffsetA ?? (d.slideAxis === 'x' ? d.x : d.z);
            const openDist = d.openOffsetA ?? d.width * 0.47;
            const off = d.width * 0.25 + d.openProgress01 * openDist;
            if (d.slideAxis === 'x') {
              if (pA) pA.position.x = center - off;
              if (pB) pB.position.x = center + off;
            } else {
              if (pA) pA.position.z = center - off;
              if (pB) pB.position.z = center + off;
            }
          }
        }
        d.collider.disabled = d.isOpen || d.openProgress01 > 0.55;
      }
    }

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.localActor && !this.localActor.alive) {
      this.bloodIntensity = 0;
      this.bloodDecayTimer = 0;
      this.damageArrows = [];
    } else if (this.bloodDecayTimer > 0) {
      this.bloodDecayTimer = Math.max(0, this.bloodDecayTimer - dt);
      if (this.bloodDecayTimer === 0) {
        this.bloodIntensity = 0;
      }
    } else if (this.bloodIntensity > 0) {
      this.bloodIntensity = Math.max(0, this.bloodIntensity - dt * 1.6);
    }
    if (this.glooFireBlockTimer > 0) this.glooFireBlockTimer = Math.max(0, this.glooFireBlockTimer - dt);
    if (this.healBlockedTimer > 0) {
      this.healBlockedTimer = Math.max(0, this.healBlockedTimer - dt);
      if (this.healBlockedTimer === 0) this.healBlockedReason = '';
    }
    if (this.hitConfirmTimer > 0) {
      this.hitConfirmTimer = Math.max(0, this.hitConfirmTimer - dt);
      if (this.hitConfirmTimer === 0) this.hitConfirmKind = 'none';
    }
    if (this.killBannerTimer > 0) {
      this.killBannerTimer = Math.max(0, this.killBannerTimer - dt);
      if (this.killBannerTimer === 0) this.killBanner = '';
    }
    if (this.localStreakTimer > 0) {
      this.localStreakTimer = Math.max(0, this.localStreakTimer - dt);
      if (this.localStreakTimer === 0) this.localKillStreak = 0;
    }
    if (this.streakBannerTimer > 0) {
      this.streakBannerTimer = Math.max(0, this.streakBannerTimer - dt);
      if (this.streakBannerTimer === 0) {
        this.streakLabel = '';
        this.streakCount = 0;
      }
    }
    for (let kfi = this.killFeed.length - 1; kfi >= 0; kfi--) {
      this.killFeed[kfi].age += dt;
      if (this.killFeed[kfi].age >= 4.5) {
        this.killFeed.splice(kfi, 1);
      }
    }

    // Step active 3D frag grenades with gravity, wall/ground bounce & blinking fuse
    if (this.activeGrenades.length > 0) {
      const cols = this.fillColliderScratch();
      const pulsePhase = this.elapsedSec;
      for (let gi = this.activeGrenades.length - 1; gi >= 0; gi--) {
        const g = this.activeGrenades[gi];
        g.fuseTimer -= dt;
        g.vy -= 21.0 * dt;
        const nx = g.x + g.vx * dt;
        const ny = g.y + g.vy * dt;
        const nz = g.z + g.vz * dt;
        let rx = nx;
        let ry = ny;
        let rz = nz;

        const gy = this.groundHeightAt(rx, rz, g.y + 0.35);
        if (ry <= gy + 0.11) {
          ry = gy + 0.11;
          if (g.vy < -1.3) {
            const dLocal = this.localActor ? Math.hypot(rx - this.localActor.x, rz - this.localActor.z) : 8;
            if (dLocal < 28) {
              playGrenadeBounceSfx(this.cfg.settings.sfxEnabled, Math.max(0.2, 1 - dLocal / 28));
            }
            g.bounceCount += 1;
          }
          g.vy = Math.abs(g.vy) * 0.44;
          if (g.vy < 0.75) g.vy = 0;
          g.vx *= 0.72;
          g.vz *= 0.72;
        }

        // Reflect horizontally off building walls, crates & Gloo shields
        for (let ci = 0; ci < cols.length; ci++) {
          const c = cols[ci];
          if (c.disabled || c.blocksBullets === false) continue;
          if (ry < c.minY - 0.12 || ry > c.maxY + 0.12) continue;
          if (rx >= c.minX - 0.12 && rx <= c.maxX + 0.12 && rz >= c.minZ - 0.12 && rz <= c.maxZ + 0.12) {
            const penLeft = Math.abs(rx - (c.minX - 0.12));
            const penRight = Math.abs(c.maxX + 0.12 - rx);
            const penBack = Math.abs(rz - (c.minZ - 0.12));
            const penFront = Math.abs(c.maxZ + 0.12 - rz);
            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) {
              rx = c.minX - 0.14;
              g.vx = -Math.abs(g.vx) * 0.55;
            } else if (minPen === penRight) {
              rx = c.maxX + 0.14;
              g.vx = Math.abs(g.vx) * 0.55;
            } else if (minPen === penBack) {
              rz = c.minZ - 0.14;
              g.vz = -Math.abs(g.vz) * 0.55;
            } else {
              rz = c.maxZ + 0.14;
              g.vz = Math.abs(g.vz) * 0.55;
            }
            const dLocal = this.localActor ? Math.hypot(rx - this.localActor.x, rz - this.localActor.z) : 8;
            if (dLocal < 28) {
              playGrenadeBounceSfx(this.cfg.settings.sfxEnabled, Math.max(0.2, 1 - dLocal / 28));
            }
            break;
          }
        }

        g.x = rx;
        g.y = ry;
        g.z = rz;
        g.group.position.set(g.x, g.y, g.z);
        const moveSpd = Math.hypot(g.vx, g.vz);
        if (moveSpd > 0.35) {
          g.group.rotation.x += dt * moveSpd * 1.4;
          g.group.rotation.z += dt * moveSpd * 0.9;
        }
        const blinkFreq = g.fuseTimer < 0.55 ? 26 : 11;
        g.ledMat.color.setHex(Math.sin(pulsePhase * blinkFreq) > 0 ? 0xff2222 : 0x450a0a);

        if (g.fuseTimer <= 0) {
          this.activeGrenades.splice(gi, 1);
          this.scene.remove(g.group);
          g.ledMat.dispose();
          this.detonateExplosion(g.x, g.y, g.z, 105, g.owner, g.owner.isLocal);
        }
      }
    }

    if (this.pendingMatchWinner) {
      this.matchEndDelayTimer -= dt;
      if (this.matchEndDelayTimer <= 0) {
        const w = this.pendingMatchWinner;
        this.pendingMatchWinner = null;
        this.finishMatch(w);
      }
      return;
    }

    if (this.roundResetTimer > 0) {
      this.roundResetTimer -= dt;
      if (this.roundResetTimer <= 0) {
        this.startNextRound();
      }
      return;
    }

    // Strictly 1:1 real wall-clock elapsed seconds (Time Scale = 1.0 always!)
    this.roundElapsedSec = Math.max(0, (performance.now() - this.roundStartWallMs - this.pausedAccumMs) * 0.001 * this.timeScale);
    const shopWindow = this.isRoundShopWindowActive();
    if (shopWindow && !this.roundShopOpen && !this.roundShopDismissedByUser) {
      this.roundShopOpen = true;
    } else if (!shopWindow && this.roundShopOpen) {
      this.roundShopOpen = false;
      this.roundShopDismissedByUser = false;
    }
    if (this.redCubeMeshes && this.redCubeMaterials.length > 0) {
      const timeToRelease = SHOP_TIMING.redCubeReleaseSec - this.roundElapsedSec;
      const barrierOn = timeToRelease > 0;
      this.combatCollision.setRedBarrierActive(barrierOn);
      if (barrierOn) {
        this.redCubeMeshes.alpha.visible = true;
        this.redCubeMeshes.bravo.visible = true;
        const fade = timeToRelease < 1.5 ? Math.max(0, timeToRelease / 1.5) : 1.0;
        for (const m of this.redCubeMaterials) {
          m.uniforms.uTime.value += dt;
          m.uniforms.uOpacity.value = fade;
        }
      } else {
        this.redCubeMeshes.alpha.visible = false;
        this.redCubeMeshes.bravo.visible = false;
      }
    }

    // Active 90s round countdown timer
    this.roundTimeLeftSec = Math.max(0, this.roundTimeLeftSec - dt);
    if (this.roundTimeLeftSec <= 0) {
      const alphaAlive = this.actors.filter((a) => a.team === 'alpha' && a.alive);
      const bravoAlive = this.actors.filter((a) => a.team === 'bravo' && a.alive);
      let winner: 'alpha' | 'bravo' = 'alpha';
      if (bravoAlive.length > alphaAlive.length) {
        winner = 'bravo';
      } else if (bravoAlive.length === alphaAlive.length) {
        const alphaHp = alphaAlive.reduce((s, a) => s + a.hp, 0);
        const bravoHp = bravoAlive.reduce((s, a) => s + a.hp, 0);
        winner = bravoHp > alphaHp ? 'bravo' : 'alpha';
      }
      this.finishRound(winner, true);
      return;
    }

    // Advance Shrinking Zone & apply escalating stage damage ticks outside the safe circle
    this.zoneSystem.step(dt);
    this.zoneTickTimer += dt;
    const applyZoneTick = this.zoneTickTimer >= 0.5;
    if (applyZoneTick) this.zoneTickTimer -= 0.5;

    if (this.reconActiveTimer > 0) {
      this.reconActiveTimer = Math.max(0, this.reconActiveTimer - dt);
    }

    for (let ai = 0; ai < this.actors.length; ai++) {
      const a = this.actors[ai];
      a.prevX = a.x;
      a.prevY = a.y;
      a.prevZ = a.z;

      if (a.fireCooldown > 0) a.fireCooldown = Math.max(0, a.fireCooldown - dt);
      if (a.glooCooldown > 0) a.glooCooldown = Math.max(0, a.glooCooldown - dt);
      if (a.healCooldown > 0) a.healCooldown = Math.max(0, a.healCooldown - dt);
      if (a.lastDamagedTimer > 0) a.lastDamagedTimer = Math.max(0, a.lastDamagedTimer - dt);
      if (a.legSlowTimer > 0) a.legSlowTimer = Math.max(0, a.legSlowTimer - dt);
      if (a.energyBuffTimer > 0) a.energyBuffTimer = Math.max(0, a.energyBuffTimer - dt);
      if (a.hurtCalloutCooldown > 0) a.hurtCalloutCooldown = Math.max(0, a.hurtCalloutCooldown - dt);
      if (a.skillCooldown > 0) a.skillCooldown = Math.max(0, a.skillCooldown - dt);
      if (a.skillActiveTimer > 0) a.skillActiveTimer = Math.max(0, a.skillActiveTimer - dt);

      // Heal Aura active tick (+8 HP/s to nearby allies)
      if (a.alive && a.skillActiveTimer > 0 && a.activeSkillId === 'heal_aura') {
        a.hp = Math.min(a.maxHp, a.hp + 8.0 * dt);
      }

      // Downed bleed-out timer (accelerated 45% by 'bleed' CS perk)
      if (a.alive && a.reviveState !== 'alive') {
        const bleedRate = (a.reviveState === 'reviving' ? 0.35 : 1.0) * (a.downedByLocalBleed ? 1.45 : 1.0);
        a.downedBleedTimer = Math.max(0, a.downedBleedTimer - dt * bleedRate);
        if (a.downedBleedTimer <= 0) {
          a.alive = false;
          a.reviveState = 'dead';
          a.deaths = (a.deaths ?? 0) + 1;
          a.hitProxy.visible = false;
          if (a.nameBar) a.nameBar.visible = false;
          a.rig?.setAnimState('death');
          this.dropEliminationLoot(a);
          if (a.isLocal) this.deaths += 1;
          this.checkRoundEnd();
        }
      }

      if (applyZoneTick && a.alive && (a.isLocal || a.isBot) && this.zoneSystem.isOutside(a.x, a.z)) {
        const dmg = this.zoneSystem.damagePerSec * 0.5;
        a.hp = Math.max(0, a.hp - dmg);
        if (a.isLocal) {
          this.hitFlashTimer = 0.14;
          this.bloodIntensity = Math.min(0.65, Math.max(this.bloodIntensity, 0.25));
          this.bloodDecayTimer = 0.9;
        }
        if (a.hp <= 0) {
          a.alive = false;
          a.reviveState = 'dead';
          a.hitProxy.visible = false;
          if (a.nameBar) a.nameBar.visible = false;
          a.rig?.setAnimState('death');
          if (a.isLocal) this.deaths += 1;
          this.checkRoundEnd();
        }
      }

      // Gradual staged healing from pickup crates (+10 HP every 0.42s)
      if (a.alive && a.pendingHeal > 0) {
        if (a.hp >= a.maxHp) {
          a.pendingHeal = 0;
          a.healTickTimer = 0;
        } else {
          a.healTickTimer -= dt;
          if (a.healTickTimer <= 0) {
            const step = Math.min(10, a.pendingHeal, a.maxHp - a.hp);
            a.hp += step;
            a.pendingHeal = Math.max(0, a.pendingHeal - step);
            a.healTickTimer = 0.42;
          }
        }
      }
      if (a.reloadTimer > 0) {
        a.reloadTimer -= dt;
        if (a.reloadTimer <= 0) {
          a.reloadTimer = 0;
          const w = WEAPON_CATALOG[a.weaponIndex];
          const needed = w.magSize - a.ammoMag[a.weaponIndex];
          const take = Math.min(needed, a.reserve[a.weaponIndex]);
          a.ammoMag[a.weaponIndex] += take;
          a.reserve[a.weaponIndex] -= take;
          if (a.isLocal) {
            playReloadDoneSfx(this.cfg.settings.sfxEnabled);
          }
        }
      }
      // Active EP -> HP regeneration (+3.5 HP/s when alive and below maxHp)
      if (a.isLocal && a.alive && a.reviveState === 'alive' && this.ep > 0 && a.hp < a.maxHp) {
        const epConv = Math.min(this.ep, a.maxHp - a.hp, 3.5 * dt);
        this.ep = Math.max(0, this.ep - epConv);
        a.hp = Math.min(a.maxHp, a.hp + epConv);
      }

      if (!a.alive) {
        const deadGroundY = this.groundHeightAt(a.x, a.z, a.y);
        if (a.y > deadGroundY || a.vy !== 0) {
          a.vy -= 46.0 * dt;
          a.y += a.vy * dt;
          if (a.y <= deadGroundY) {
            a.y = deadGroundY;
            a.vy = 0;
            a.grounded = true;
          }
        }
        a.corpseTimer += dt;
        if (a.rig) {
          if (a.corpseTimer >= 1.0) {
            a.rig.root.visible = false;
          } else {
            a.rig.root.visible = true;
            if (a.corpseTimer > 0.65) {
              const sinkT = (a.corpseTimer - 0.65) / 0.35;
              a.renderY = a.y - sinkT * 0.35;
            }
          }
        }
        continue;
      }

      if (a.bloomRad > 0 && performance.now() - a.lastShotAtMs > 180) {
        a.bloomRad = THREE.MathUtils.damp(a.bloomRad, 0, 14, dt);
        if (a.bloomRad < 0.0005) a.bloomRad = 0;
      }

      if (a.isLocal) {
        if (this.teamPingTimer > 0) {
          this.teamPingTimer = Math.max(0, this.teamPingTimer - dt);
          if (this.teamPingTimer === 0) {
            this.teamPingText = '';
            this.teamPingSender = '';
          }
        }
        if (this.input.teamPingMsg) {
          const msg = this.input.teamPingMsg.slice(0, 48);
          this.input.teamPingMsg = undefined;
          this.teamPingSender = a.name;
          this.teamPingText = msg;
          this.teamPingTimer = 4.0;
          playTeamPingSfx(this.cfg.settings.sfxEnabled);
          this.cfg.onSendMatchEvent?.({ kind: 'team_ping', senderName: a.name, msg });
        }
        if (this.input.grenadeQueued) {
          this.input.grenadeQueued = false;
          this.throwGrenade(a);
        }

        // Ambient biome ticks (mountain wind, coastal waves, forest birds, city hum)
        this.ambientTimer -= dt;
        if (this.ambientTimer <= 0) {
          this.ambientTimer = 4.8 + Math.random() * 2.4;
          const zKey =
            this.localTerrainZone === 'mountain' ||
            this.localTerrainZone === 'coast' ||
            this.localTerrainZone === 'hills'
              ? this.localTerrainZone
              : 'city';
          playAmbientTickSfx(zKey, this.cfg.settings.sfxEnabled);
        }

        if (this.input.skillQueued) {
          this.input.skillQueued = false;
          this.activateActorSkill(a);
        }

        // Downed players can crawl slowly (1.05 m/s) toward cover while waiting for teammate revive
        if (a.reviveState !== 'alive') {
          let cmx = this.input.moveX;
          let cmy = this.input.moveY;
          if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) cmy += 1;
          if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) cmy -= 1;
          if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) cmx -= 1;
          if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) cmx += 1;
          const clen = Math.hypot(cmx, cmy);
          if (a.reviveState === 'downed' && clen > 0.1) {
            const cFwdX = Math.sin(a.yaw);
            const cFwdZ = Math.cos(a.yaw);
            const cRightX = -Math.cos(a.yaw);
            const cRightZ = Math.sin(a.yaw);
            const cDirX = (cFwdX * cmy + cRightX * cmx) / clen;
            const cDirZ = (cFwdZ * cmy + cRightZ * cmx) / clen;
            a.vx = cDirX * 1.05;
            a.vz = cDirZ * 1.05;
            this.resolveMovementWithCollisions(a, a.x + a.vx * dt, a.z + a.vz * dt);
          } else {
            a.vx = 0;
            a.vz = 0;
          }
          a.rig?.setAnimState('downed');
          this.input.isFiring = false;
          this.input.jumpQueued = false;
          this.activeReviveTargetId = null;
          this.isLocalReviving = false;
          continue;
        }

        // Check nearby downed teammate for Clash Squad revive hold (accelerated 2x by 'fast_rev' perk)
        const nearDowned = this.actors.find(
          (m) =>
            m.team === a.team &&
            m.id !== a.id &&
            m.alive &&
            m.reviveState !== 'alive' &&
            Math.hypot(m.x - a.x, m.z - a.z) <= 2.6,
        );
        if (nearDowned && this.input.isRevivingHold) {
          this.isLocalReviving = true;
          this.activeReviveTargetId = nearDowned.id;
          a.vx = 0;
          a.vz = 0;
          if (nearDowned.reviveState !== 'reviving') {
            nearDowned.reviveState = 'reviving';
            this.cfg.onSendMatchEvent?.({ kind: 'revive_start', targetId: nearDowned.id });
          }
          const reviveDurationSec = this.selectedPerk === 'fast_rev' ? 2.2 : 4.2;
          nearDowned.reviveProgress01 = Math.min(1, nearDowned.reviveProgress01 + dt / reviveDurationSec);
          a.rig?.setAnimState('reviving');
          if (nearDowned.reviveProgress01 >= 1) {
            nearDowned.reviveState = 'alive';
            nearDowned.reviveProgress01 = 0;
            nearDowned.downedBleedTimer = 0;
            nearDowned.hp = Math.round(nearDowned.maxHp * 0.45);
            nearDowned.rig?.setAnimState('idle');
            a.revives = (a.revives ?? 0) + 1;
            this.isLocalReviving = false;
            this.activeReviveTargetId = null;
            this.cfg.onSendMatchEvent?.({ kind: 'revive_complete', targetId: nearDowned.id });
          }
          continue;
        } else {
          if (this.activeReviveTargetId) {
            const prevTarget = this.actors.find((m) => m.id === this.activeReviveTargetId);
            if (prevTarget && prevTarget.reviveState === 'reviving') {
              prevTarget.reviveState = 'downed';
              prevTarget.reviveProgress01 = 0;
            }
          }
          this.isLocalReviving = false;
          this.activeReviveTargetId = null;
        }

        this.applyAimAssist(dt, a);

        // Apply frame-rate-independent fire-stick edge pan velocity inside fixed step
        if (this.firePanX !== 0 || this.firePanY !== 0) {
          const s = this.cfg.settings;
          const sensCurve = (v: number) =>
            v <= 0 ? 0.15 : 0.15 + Math.pow(Math.max(0, v) / 100, 1.05) * 0.85;
          const camMult = sensCurve(s.sensCamera ?? 100);
          let sensScale = 1.15 * sensCurve(s.sensGeneral) * camMult;
          if (this.input.isAiming) {
            const st = WEAPON_CATALOG[a.weaponIndex]?.scopeType ?? 'red_dot';
            const scopeVal =
              st === 'sniper_8x'
                ? s.sensSniper
                : st === 'scope_4x'
                  ? s.sens4x
                  : st === 'scope_2x'
                    ? s.sens2x
                    : s.sensRedDot;
            const fovRatio = THREE.MathUtils.clamp(this.camera.fov / 62, 0.34, 1.0);
            sensScale = 0.88 * sensCurve(scopeVal) * camMult * fovRatio;
          }
          a.yaw -= this.firePanX * 2.85 * sensScale * dt;
          a.pitch = Math.max(-0.82, Math.min(0.72, a.pitch - this.firePanY * 1.82 * sensScale * dt));
        }

        // Toggle Sprint Lock (Auto-Run)
        if (this.input.sprintToggleQueued) {
          this.input.sprintToggleQueued = false;
          this.sprintLocked = !this.sprintLocked;
          if (this.sprintLocked && a.healActive) {
            a.healActive = false;
            a.healChannelTimer = 0;
            this.showHealBlocked();
          }
        }

        if (this.input.doorInteractQueued) {
          this.input.doorInteractQueued = false;
          this.toggleNearestDoor(a);
        }

        // Combine touch joystick + keyboard WASD (8-way & 360° analog)
        let mx = this.input.moveX;
        let my = this.input.moveY;
        if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) my += 1;
        if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) my -= 1;
        if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) mx -= 1;
        if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) mx += 1;

        a.prone = Boolean(this.input.isProne || this.keysDown.has('KeyZ'));
        a.crouching = !a.prone && (this.input.isCrouching || this.keysDown.has('KeyC'));
        const isHoldingRun = Boolean(this.input.isRunningHold) && !a.crouching && !a.prone && !this.input.isAiming;

        // Cancel Sprint Lock automatically on backpedal, firing, ADS scope, crouch, or prone
        if (
          this.sprintLocked &&
          (my < -0.35 || this.input.isFiring || this.input.isAiming || a.crouching || a.prone)
        ) {
          this.sprintLocked = false;
        }

        // Auto-Run forward when Sprint Lock is active and stick is idle
        if (this.sprintLocked && Math.hypot(mx, my) < 0.08) {
          mx = 0;
          my = 1;
        }

        let len = Math.hypot(mx, my);
        if (len > 1) {
          mx /= len;
          my /= len;
          len = 1;
        }

        // Sample terrain slope for Battle Royale terrain physics (disabled inside flat buildings/stairs)
        const slopeInfo = getTerrainSlopeInfo(this.cfg.mapId, a.x, a.z, this.slopeScratch);
        const onStructuralFloor = a.y > slopeInfo.height + 0.14;
        const effectiveSlopeDeg = onStructuralFloor ? 0 : slopeInfo.slopeDeg;
        this.localSlopeDeg = effectiveSlopeDeg;
        this.localTerrainZone = slopeInfo.zone;

        // Realistic human tactical speed tiers (smooth, grounded & natural on all maps)
        const speedSettingMult = (this.roomSettings.movementSpeedPct ?? 100) / 100;
        const slopePenalty =
          effectiveSlopeDeg > 30 ? 0.65 : effectiveSlopeDeg > 15 ? 0.84 : 1.0;
        const unarmedBoost = a.unarmed ? 1.07 : 1.0;
        const energyBoost = a.energyBuffTimer > 0 ? 1.1 : 1.0;
        const dashSkillBoost =
          a.skillActiveTimer > 0 && a.activeSkillId === 'sprint_dash' ? 1.24 : 1.0;
        const legSlowMult = a.legSlowTimer > 0 ? 0.8 : 1.0;
        const baseTierSpeed = a.prone
          ? 1.35
          : a.crouching
            ? 2.75
            : this.input.isAiming && !a.unarmed
              ? 3.15
              : this.sprintLocked || isHoldingRun
                ? 5.85
                : 4.10;
        const maxTierSpeed = baseTierSpeed * unarmedBoost * slopePenalty * energyBoost * dashSkillBoost * legSlowMult * speedSettingMult;

        // CS 'field_rec' perk: gradual HP regeneration while moving briskly or fighting
        if (this.selectedPerk === 'field_rec' && a.hp < a.maxHp && (isHoldingRun || this.sprintLocked || a.lastDamagedTimer > 0)) {
          a.hp = Math.min(a.maxHp, a.hp + 4.0 * dt);
        }

        const forwardX = Math.sin(a.yaw);
        const forwardZ = Math.cos(a.yaw);
        const rightX = -Math.cos(a.yaw);
        const rightZ = Math.sin(a.yaw);

        // Decay landing shock flexion smoothly
        if (a.landingImpact01 > 0) {
          a.landingImpact01 = Math.max(0, a.landingImpact01 - dt * 4.5);
        }

        // Active Window Vault trajectory OR standard pre-jump/walk/run physics
        let dirX = 0;
        let dirZ = 0;
        let slopeForwardDot = 0;
        if (a.vaultTimer > 0) {
          a.vaultTimer = Math.max(0, a.vaultTimer - dt);
          const vt = 1 - a.vaultTimer / VAULT_DURATION_SEC;
          const easeVt = vt < 0.5 ? 2 * vt * vt : 1 - Math.pow(-2 * vt + 2, 2) * 0.5;
          a.x = a.vaultStartX + (a.vaultEndX - a.vaultStartX) * easeVt;
          a.z = a.vaultStartZ + (a.vaultEndZ - a.vaultStartZ) * easeVt;
          const arcPeak = a.vaultSillY + 0.28;
          const baseLerpY = a.vaultStartY + (a.vaultEndY - a.vaultStartY) * vt;
          a.y = Math.max(baseLerpY, baseLerpY + Math.sin(vt * Math.PI) * Math.max(0.55, arcPeak - baseLerpY));
          a.vy = 0;
          a.grounded = a.vaultTimer === 0;
          a.rig?.setMoveSpeed?.(7.5);
          a.rig?.setJumpPhase?.(a.vaultTimer > 0 ? 'vault' : 'none', vt);
          if (a.vaultTimer === 0) {
            this.resolveMovementWithCollisions(a, a.x, a.z);
          }
          this.input.jumpQueued = false;
        } else {
          dirX = forwardX * my + rightX * mx;
          dirZ = forwardZ * my + rightZ * mx;
          const moveNormLen = Math.max(len, 1e-4);
          const ndx = len > 0.03 ? dirX / moveNormLen : 0;
          const ndz = len > 0.03 ? dirZ / moveNormLen : 0;
          const targetVx = ndx * maxTierSpeed;
          const targetVz = ndz * maxTierSpeed;

          // Surface & slope-dependent friction (wet coastal slip, higher bite on steep slopes)
          const isWetCoast = !onStructuralFloor && slopeInfo.zone === 'coast';
          const isSteep = !onStructuralFloor && effectiveSlopeDeg > 20;
          const velLambda = len > 0.04 ? (isWetCoast ? 18 : 22) : isWetCoast ? 18 : isSteep ? 28 : 26;
          const alphaVel = 1 - Math.exp(-velLambda * dt);
          a.vx += (targetVx - a.vx) * alphaVel;
          a.vz += (targetVz - a.vz) * alphaVel;
          if (len <= 0.03 && Math.hypot(a.vx, a.vz) < 0.08) {
            a.vx = 0;
            a.vz = 0;
          }

          // Steep cliff (>45°) downhill pushback so player cannot scale vertical cliffs
          if (!onStructuralFloor && slopeInfo.slopeDeg > 45) {
            const horizNormalLen = Math.hypot(slopeInfo.nx, slopeInfo.nz);
            if (horizNormalLen > 0.01) {
              const pushX = slopeInfo.nx / horizNormalLen;
              const pushZ = slopeInfo.nz / horizNormalLen;
              const slidePush = Math.min(8.5, (slopeInfo.slopeDeg - 43) * 0.48);
              a.vx += pushX * slidePush * dt * 8;
              a.vz += pushZ * slidePush * dt * 8;
            }
          }

          // Uphill (+1) vs downhill (-1) dot against terrain gradient for posture/IK
          if (!onStructuralFloor && effectiveSlopeDeg > 6) {
            const gLen = Math.hypot(slopeInfo.gradX, slopeInfo.gradZ);
            if (gLen > 0.01) {
              const spd = Math.hypot(a.vx, a.vz);
              if (spd > 0.25) {
                slopeForwardDot = (a.vx * slopeInfo.gradX + a.vz * slopeInfo.gradZ) / (spd * gLen);
              }
            }
          }

          this.resolveMovementWithCollisions(a, a.x + a.vx * dt, a.z + a.vz * dt);
        }

        const actualSpeed = a.vaultTimer > 0 ? 4.8 : Math.hypot(a.vx, a.vz);
        const decelRate = (a.prevSpeed - actualSpeed) / Math.max(dt, 0.001);
        a.prevSpeed = actualSpeed;
        a.rig?.setDecelLean?.(decelRate > 12 ? Math.min(1, (decelRate - 12) / 18) : 0);
        if (a.vaultTimer <= 0) {
          a.rig?.setMoveSpeed?.(actualSpeed);
          a.rig?.setLocomotionContext?.(
            effectiveSlopeDeg,
            slopeForwardDot,
            a.landingImpact01,
            isHoldingRun || this.sprintLocked,
          );

          // Subtle camera stride bob when running & not aiming
          if (a.grounded && actualSpeed > 0.8 && !this.input.isAiming && !a.crouching) {
            const bobRate = this.sprintLocked ? 10.5 : isHoldingRun ? 8.6 : 6.2;
            this.strideBobPhase += dt * bobRate;
            const targetBob = this.sprintLocked ? 0.036 : isHoldingRun ? 0.025 : 0.012;
            this.strideBobAmp = THREE.MathUtils.damp(this.strideBobAmp, targetBob, 10, dt);
          } else {
            this.strideBobAmp = THREE.MathUtils.damp(this.strideBobAmp, 0, 12, dt);
          }

          // Smooth tactical facing: follow forward/diagonal runs, hold forward aim on backpedal/heavy strafe (no awkward crab-spinning!)
          const isBackOrHeavyStrafe = my < -0.15 || Math.abs(mx) > 0.72;
          if (actualSpeed > 0.45 && !this.input.isFiring && !this.input.isAiming && !isBackOrHeavyStrafe) {
            const moveYaw = Math.atan2(a.vx, a.vz);
            a.visualYaw = dampAngle(a.visualYaw, moveYaw, 10, dt);
          } else {
            a.visualYaw = dampAngle(a.visualYaw, a.yaw, 16, dt);
          }
        }

        // Consumable selection & heal channel (Bandage +20, Medkit +100, Energy Drink +10% run speed)
        if (this.input.selectConsumable) {
          a.activeConsumable = this.input.selectConsumable;
          this.input.selectConsumable = undefined;
        }
        if (this.input.healQueued) {
          this.input.healQueued = false;
          this.tryStartHeal(a, actualSpeed > 0.35 || len > 0.08);
        }
        if (a.healActive) {
          const movedOrInterrupted =
            len > 0.08 ||
            actualSpeed > 0.45 ||
            !a.grounded ||
            a.crouching ||
            this.input.isFiring ||
            this.input.isAiming ||
            this.input.jumpQueued ||
            this.sprintLocked;
          if (movedOrInterrupted) {
            a.healActive = false;
            a.healChannelTimer = 0;
            this.showHealBlocked();
            this.sendLocalTransformSnapshot();
          } else {
            a.healChannelTimer -= dt;
            if (a.healChannelTimer <= 0) {
              a.healActive = false;
              a.healChannelTimer = 0;
              if (a.activeConsumable === 'bandage' && a.bandages > 0) {
                a.bandages -= 1;
                a.hp = Math.min(a.maxHp, a.hp + 20);
                a.healCooldown = 2.5;
              } else if (a.activeConsumable === 'energy' && a.energyDrinks > 0) {
                a.energyDrinks -= 1;
                a.energyBuffTimer = 45;
                a.hp = Math.min(a.maxHp, a.hp + 10);
                if (a.isLocal) {
                  this.ep = Math.min(this.maxEp, this.ep + 35);
                }
                a.healCooldown = 2.0;
              } else if (a.medkits > 0) {
                a.medkits -= 1;
                a.hp = Math.min(a.maxHp, a.hp + 100);
                a.pendingHeal = 0;
                a.healCooldown = HEAL_COOLDOWN_SEC;
              }
              this.sendLocalTransformSnapshot();
            }
          }
        }

        // In-match 3D Emote trigger + movement interruption
        if (this.input.emoteId) {
          const reqEmote = this.input.emoteId;
          this.input.emoteId = undefined;
          if (a.grounded && !a.healActive && !this.input.isFiring && len <= 0.1) {
            a.activeEmoteId = reqEmote;
            a.emoteTimer = 2.6;
            this.glooPreviewActive = false;
            a.rig?.playEmote(reqEmote, false);
          }
        }
        if (a.activeEmoteId) {
          if (len > 0.08 || actualSpeed > 0.45 || !a.grounded || this.input.isFiring || this.input.isAiming || a.crouching || a.healActive) {
            a.activeEmoteId = null;
            a.emoteTimer = 0;
            a.rig?.stopEmote();
          } else {
            a.emoteTimer -= dt;
            if (a.emoteTimer <= 0) {
              a.activeEmoteId = null;
              a.emoteTimer = 0;
            }
          }
        }

        // Window Vault or Instant Responsive Jump (with Coyote Time + Jump Buffer)
        if (a.grounded && a.vaultTimer <= 0) {
          this.localCoyoteTimer = COYOTE_TIME_SEC;
        } else {
          this.localCoyoteTimer = Math.max(0, this.localCoyoteTimer - dt);
        }
        if (this.input.jumpQueued) {
          this.input.jumpQueued = false;
          this.localJumpBufferTimer = JUMP_BUFFER_SEC;
        } else {
          this.localJumpBufferTimer = Math.max(0, this.localJumpBufferTimer - dt);
        }

        if (a.vaultTimer <= 0) {
          const canJumpNow = (a.grounded || this.localCoyoteTimer > 0) && a.preJumpTimer <= 0;
          if (this.localJumpBufferTimer > 0 && canJumpNow) {
            this.localJumpBufferTimer = 0;
            this.localCoyoteTimer = 0;
            const normDirX = len > 0.05 ? dirX / len : 0;
            const normDirZ = len > 0.05 ? dirZ / len : 0;
            // Stand up cleanly before leaping out of crouch or prone
            if (a.crouching || a.prone) {
              a.crouching = false;
              a.prone = false;
              this.input.isCrouching = false;
              this.input.isProne = false;
            }
            if (!this.tryStartWindowVault(a, normDirX, normDirZ)) {
              if (PRE_JUMP_CROUCH_SEC > 0) {
                a.preJumpTimer = PRE_JUMP_CROUCH_SEC;
                a.rig?.setJumpPhase?.('prejump');
              } else {
                a.vy = JUMP_LAUNCH_VY;
                this.localJumpStartY = a.y;
                this.lastJumpApexRel = 0;
                if (effectiveSlopeDeg > 12 && actualSpeed > 0.6) {
                  const boost = slopeForwardDot < -0.15 ? 1.12 : slopeForwardDot > 0.15 ? 0.94 : 1.0;
                  a.vx *= boost;
                  a.vz *= boost;
                }
                a.grounded = false;
                a.wasGroundedPrev = false;
                a.fallStartY = a.y;
                a.rig?.setJumpPhase?.('airborne');
                a.rig?.setAnimState('jump');
                this.sendLocalTransformSnapshot();
              }
            } else {
              this.sendLocalTransformSnapshot();
            }
          }

          if (a.preJumpTimer > 0) {
            a.preJumpTimer -= dt;
            a.rig?.setJumpPhase?.('prejump');
            if (a.preJumpTimer <= 0) {
              a.preJumpTimer = 0;
              a.vy = JUMP_LAUNCH_VY;
              this.localJumpStartY = a.y;
              this.lastJumpApexRel = 0;
              if (effectiveSlopeDeg > 12 && actualSpeed > 0.6) {
                const boost = slopeForwardDot < -0.15 ? 1.12 : slopeForwardDot > 0.15 ? 0.94 : 1.0;
                a.vx *= boost;
                a.vz *= boost;
              }
              a.grounded = false;
              a.wasGroundedPrev = false;
              a.fallStartY = a.y;
              a.rig?.setJumpPhase?.('airborne');
              a.rig?.setAnimState('jump');
              this.sendLocalTransformSnapshot();
            }
          }
        }

        if (this.input.reloadQueued) {
          if (!a.unarmed) this.startReload(a);
          this.input.reloadQueued = false;
        }

        if (this.input.toggleFastGlooQueued) {
          this.input.toggleFastGlooQueued = false;
          this.fastGlooEnabled = !this.fastGlooEnabled;
        }

        if (this.input.glooCancelQueued) {
          this.glooPreviewActive = false;
          this.input.glooCancelQueued = false;
        }

        if (this.input.glooQueued) {
          this.input.glooQueued = false;
          const instantCombatGloo =
            this.fastGlooEnabled ||
            a.crouching ||
            this.input.isFiring ||
            performance.now() - a.lastShotAtMs < 1400;
          if (!this.glooPreviewActive && instantCombatGloo) {
            this.placeGlooWall(a, this.computeGlooPlacement(a));
            this.glooFireBlockTimer = 0.16;
          } else if (!this.glooPreviewActive) {
            this.glooPreviewActive = true;
            this.glooPreviewTransform = this.computeGlooPlacement(a);
          } else {
            this.placeGlooWall(a, this.glooPreviewTransform);
            this.glooPreviewActive = false;
            this.glooFireBlockTimer = 0.25;
          }
        }

        if (this.input.selectUnarmed) {
          this.input.selectUnarmed = false;
          this.glooPreviewActive = false;
          if (!a.unarmed) {
            a.unarmed = true;
            a.reloadTimer = 0;
            this.syncActorWeaponModel(a);
          }
        }

        if (
          this.input.selectWeaponIndex !== undefined &&
          a.unlockedWeapons.includes(this.input.selectWeaponIndex)
        ) {
          this.glooPreviewActive = false;
          if (a.unarmed || a.weaponIndex !== this.input.selectWeaponIndex) {
            a.unarmed = false;
            a.weaponIndex = this.input.selectWeaponIndex;
            a.reloadTimer = 0;
            this.syncActorWeaponModel(a);
          }
          this.input.selectWeaponIndex = undefined;
        }

        if (this.input.switchWeaponQueued) {
          this.glooPreviewActive = false;
          const twoGuns = (a.unlockedWeapons.length > 0 ? a.unlockedWeapons : [0]).slice(0, 2);
          if (a.unarmed) {
            a.unarmed = false;
            a.weaponIndex = twoGuns[0];
          } else {
            const curIdx = twoGuns.indexOf(a.weaponIndex);
            if (curIdx === twoGuns.length - 1) {
              a.unarmed = true;
            } else {
              a.weaponIndex = twoGuns[curIdx + 1] ?? twoGuns[0];
            }
          }
          a.reloadTimer = 0;
          this.syncActorWeaponModel(a);
          this.input.switchWeaponQueued = false;
        }

        if (this.input.lootQueued || this.cfg.settings.autoPickup) {
          const lootKind = this.input.lootItemKind ?? 'all';
          const nearby = this.checkNearbyLoot(a);
          if (nearby) this.collectLoot(a, nearby, true, this.input.lootQueued ? lootKind : 'all');
          this.input.lootQueued = false;
          this.input.lootItemKind = undefined;
        }

        a.rig?.setProne?.(Boolean(a.prone));

        if (this.input.isFiring && this.glooPreviewActive) {
          this.placeGlooWall(a, this.glooPreviewTransform);
          this.glooPreviewActive = false;
          this.input.isFiring = false;
          this.glooFireBlockTimer = 0.28;
        } else if (this.input.isFiring && this.glooFireBlockTimer <= 0) {
          this.fireActorWeapon(a);
        }

        // Always update lower-body/locomotion state independently of firing so moving while shooting never slides with frozen legs!
        if (a.healActive) {
          a.rig?.setAnimState('heal');
        } else if (a.activeEmoteId) {
          // preserve active 3D emote state
        } else if (a.reloadTimer > 0) {
          a.rig?.setAnimState('reload');
        } else if (a.vaultTimer > 0) {
          a.rig?.setJumpPhase?.('vault', 1 - a.vaultTimer / VAULT_DURATION_SEC);
          a.rig?.setAnimState('jump');
        } else if (a.preJumpTimer > 0) {
          a.rig?.setJumpPhase?.('prejump');
          a.rig?.setAnimState('crouch');
        } else if (!a.grounded) {
          a.rig?.setJumpPhase?.('airborne');
          a.rig?.setAnimState('jump');
        } else if (a.prone) {
          a.rig?.setJumpPhase?.('none');
          a.rig?.setAnimState('prone');
        } else if (a.crouching) {
          a.rig?.setJumpPhase?.('none');
          a.rig?.setAnimState('crouch');
        } else if (actualSpeed > 0.35) {
          a.rig?.setJumpPhase?.('none');
          a.rig?.setAnimState(this.sprintLocked || isHoldingRun ? 'run' : 'walk');
        } else if (!(this.input.isFiring && this.glooFireBlockTimer <= 0)) {
          a.rig?.setJumpPhase?.('none');
          a.rig?.setAnimState(this.input.isAiming && !a.unarmed ? 'aim' : 'idle');
        }

        // Footstep SFX cadence matched to realistic walk / hold-run / sprint
        if (a.grounded && actualSpeed > 0.6) {
          this.footstepTimer -= dt;
          if (this.footstepTimer <= 0) {
            this.footstepTimer =
              this.input.isAiming || a.crouching
                ? 0.48
                : this.sprintLocked && a.unarmed
                  ? 0.29
                  : this.sprintLocked
                    ? 0.32
                    : isHoldingRun
                      ? 0.39
                      : 0.49;
            const footSurf: 'dirt' | 'wood' | 'metal' | 'sand' | 'grass' | 'asphalt' | 'rock' =
              onStructuralFloor
                ? 'wood'
                : slopeInfo.surface === 'sand' ||
                    slopeInfo.surface === 'grass' ||
                    slopeInfo.surface === 'rock' ||
                    slopeInfo.surface === 'asphalt'
                  ? slopeInfo.surface
                  : 'dirt';
            const runningNow = isHoldingRun || this.sprintLocked;
            const fVol = this.cfg.settings.footstepVolume ?? this.cfg.settings.sfxVolume;
            playFootstepSfx(this.cfg.settings.sfxEnabled, 0.92 * fVol, false, footSurf, runningNow);
            if (runningNow && !onStructuralFloor && (footSurf === 'dirt' || footSurf === 'sand' || footSurf === 'grass')) {
              this.vfxSystem.spawnFootDust(a.x, a.y, a.z, effectiveSlopeDeg > 18 && slopeForwardDot < -0.15);
            }
          }
        } else {
          this.footstepTimer = 0.06;
        }
      } else if (a.isBot) {
        if (a.reviveState !== 'alive') {
          a.vx = 0;
          a.vz = 0;
          a.rig?.setAnimState('downed');
        } else {
          this.updateBotAI(a, dt);
          a.visualYaw = dampAngle(a.visualYaw, a.yaw, 9.5, dt);
        }
      }

      // Distance-attenuated 3D footsteps for nearby moving enemies & allies (<= 28m)
      if (!a.isLocal && a.alive && this.localActor) {
        const horizSpeed = a.isBot
          ? Math.hypot(a.vx, a.vz)
          : Math.hypot(a.remoteVx, a.remoteVz);
        if (a.grounded && horizSpeed > 0.95) {
          a.footstepTimer -= dt;
          if (a.footstepTimer <= 0) {
            a.footstepTimer = Math.max(0.22, Math.min(0.4, 2.5 / Math.max(4, horizSpeed)));
            const dist = Math.hypot(a.x - this.localActor.x, a.z - this.localActor.z);
            if (dist < 28) {
              const atten = Math.pow(1 - dist / 28, 1.45);
              const isEnemy = a.team !== this.localActor.team;
              const botSurfInfo = getTerrainSlopeInfo(this.cfg.mapId, a.x, a.z, this.slopeScratch);
              const bSurf: 'dirt' | 'wood' | 'metal' | 'sand' | 'grass' | 'asphalt' | 'rock' =
                a.y > botSurfInfo.height + 0.14
                  ? 'wood'
                  : botSurfInfo.surface === 'sand' ||
                      botSurfInfo.surface === 'grass' ||
                      botSurfInfo.surface === 'rock' ||
                      botSurfInfo.surface === 'asphalt'
                    ? botSurfInfo.surface
                    : 'dirt';
              playFootstepSfx(this.cfg.settings.sfxEnabled, atten * (isEnemy ? 0.95 : 0.55), isEnemy, bSurf, horizSpeed > 7.5);
            }
          }
        } else {
          a.footstepTimer = 0.1;
        }
      }

      // Exact 1.20m Jump Gravity + downhill slope ground adhesion + landing shock flexion
      if ((a.isLocal || a.isBot) && a.vaultTimer <= 0) {
        const groundY = this.groundHeightAt(a.x, a.z, a.y);
        const wasAirborne = !a.grounded;
        const prevVy = a.vy;
        if (a.grounded && a.vy <= 0.01 && a.y > groundY && a.y - groundY <= 0.24) {
          // Downhill terrain adhesion: keep character smoothly glued to steep slopes
          a.y = groundY;
          a.vy = 0;
        } else {
          a.vy -= JUMP_GRAVITY * dt;
          a.y += a.vy * dt;
          if (a.isLocal && !a.grounded) {
            const relH = a.y - this.localJumpStartY;
            if (relH > this.lastJumpApexRel) this.lastJumpApexRel = relH;
          }
          if (a.vy <= 0 && a.y <= groundY) {
            a.y = groundY;
            if (wasAirborne && prevVy < -2.6) {
              a.landingImpact01 = Math.min(1, Math.abs(prevVy) / 9.5);
              // Fall damage thresholds: 3m light (12), 6m medium (32), 10m+ high (65)
              const dropM = a.fallStartY - a.y;
              if (dropM >= 3.0 && a.alive) {
                const fDmg = dropM >= 10 ? 65 : dropM >= 6 ? 32 : 12;
                if (a.isLocal) this.lastFallDamage = fDmg;
                this.applyDamage(a, a, fDmg, false, a.isLocal);
              }
            }
            a.vy = 0;
            a.grounded = true;
            a.wasGroundedPrev = true;
            a.fallStartY = a.y;
            if (a.preJumpTimer <= 0) {
              a.rig?.setJumpPhase?.('none');
            }
          } else if (a.vy > 0 || a.y - groundY > 0.24) {
            if (a.wasGroundedPrev) {
              a.fallStartY = a.y;
              a.wasGroundedPrev = false;
            } else if (a.y > a.fallStartY) {
              a.fallStartY = a.y;
            }
            a.grounded = false;
          }
        }
      }

      a.hitProxy.position.set(a.x, a.y + (a.crouching ? 0.74 : 0.96), a.z);
    }

    // Solid actor-vs-actor separation so players/bots NEVER overlap or ghost through each other
    const minSep = 1.05;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.actors.length; j++) {
        const b = this.actors[j];
        if (!b.alive || Math.abs(a.y - b.y) > 1.45) continue;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let dSq = dx * dx + dz * dz;
        if (dSq < minSep * minSep) {
          if (dSq <= 0.0001) {
            dx = a.id < b.id ? 0.01 : -0.01;
            dz = 0;
            dSq = 0.0001;
          }
          const d = Math.sqrt(dSq);
          const totalOverlap = minSep - d;
          const nx = dx / d;
          const nz = dz / d;
          const aIsRemote = !a.isLocal && !a.isBot;
          const bIsRemote = !b.isLocal && !b.isBot;
          const pushA = aIsRemote && !bIsRemote ? 0.25 : !aIsRemote && bIsRemote ? 0.85 : 0.5;
          const pushB = 1 - pushA;
          this.resolveMovementWithCollisions(a, a.x - nx * totalOverlap * pushA, a.z - nz * totalOverlap * pushA);
          this.resolveMovementWithCollisions(b, b.x + nx * totalOverlap * pushB, b.z + nz * totalOverlap * pushB);
        }
      }
    }
  }

  private showHealBlocked(customReasonAr?: string, customReasonEn?: string): void {
    const isAr = this.cfg.settings.language === 'ar';
    this.healBlockedReason = isAr
      ? (customReasonAr ?? 'توقف عن الحركة للعلاج')
      : (customReasonEn ?? 'Stop moving to heal');
    this.healBlockedTimer = 1.65;
  }

  private tryStartHeal(a: ActorEntity, isMovingInput: boolean): void {
    if (!a.alive || a.healActive) return;
    if (a.healCooldown > 0) {
      this.showHealBlocked(
        `انتظر ${a.healCooldown.toFixed(1)} ثانية`,
        `Wait ${a.healCooldown.toFixed(1)}s`,
      );
      return;
    }
    const type = a.activeConsumable;
    const count = type === 'bandage' ? a.bandages : type === 'energy' ? a.energyDrinks : a.medkits;
    if (count <= 0) {
      // Fall back to any available consumable cleanly
      if (a.medkits > 0) a.activeConsumable = 'medkit';
      else if (a.bandages > 0) a.activeConsumable = 'bandage';
      else if (a.energyDrinks > 0) a.activeConsumable = 'energy';
      else {
        this.showHealBlocked('لا توجد مستهلكات', 'No consumables left');
        return;
      }
    }
    if (a.activeConsumable !== 'energy' && a.hp >= a.maxHp) {
      this.showHealBlocked('الصحة ممتلئة', 'HP already full');
      return;
    }
    if (isMovingInput || this.sprintLocked || !a.grounded || a.crouching || this.input.isFiring || this.input.isAiming || a.reloadTimer > 0) {
      this.showHealBlocked();
      return;
    }
    a.healActive = true;
    a.healChannelTimer =
      a.activeConsumable === 'energy' ? 1.2 : a.activeConsumable === 'bandage' ? 1.4 : HEAL_CHANNEL_SEC;
    a.activeEmoteId = null;
    a.emoteTimer = 0;
    this.glooPreviewActive = false;
    a.rig?.stopEmote();
    a.rig?.setAnimState('heal');
    if (a.isLocal) this.sendLocalTransformSnapshot();
  }

  private flushImmediateActions(): void {
    const a = this.localActor;
    if (!a || !a.alive || this.paused || this.matchFinished) return;
    let changedHud = false;

    if (this.input.sprintToggleQueued) {
      this.input.sprintToggleQueued = false;
      this.sprintLocked = !this.sprintLocked;
      if (this.sprintLocked && a.healActive) {
        a.healActive = false;
        a.healChannelTimer = 0;
        this.showHealBlocked();
      }
      changedHud = true;
    }
    if (this.input.skillQueued) {
      this.input.skillQueued = false;
      if (this.activateActorSkill(a)) changedHud = true;
    }
    if (this.input.doorInteractQueued) {
      this.input.doorInteractQueued = false;
      if (this.toggleNearestDoor(a)) changedHud = true;
    }
    if (this.input.selectConsumable) {
      a.activeConsumable = this.input.selectConsumable;
      this.input.selectConsumable = undefined;
      changedHud = true;
    }
    if (this.input.healQueued) {
      this.input.healQueued = false;
      const movingNow =
        Math.hypot(this.input.moveX, this.input.moveY) > 0.08 || Math.hypot(a.vx, a.vz) > 0.35;
      this.tryStartHeal(a, movingNow);
      changedHud = true;
    }
    if (this.input.emoteId) {
      const reqEmote = this.input.emoteId;
      this.input.emoteId = undefined;
      const movingNow =
        Math.hypot(this.input.moveX, this.input.moveY) > 0.08 || Math.hypot(a.vx, a.vz) > 0.35;
      if (a.grounded && !a.healActive && !this.input.isFiring && !movingNow) {
        a.activeEmoteId = reqEmote;
        a.emoteTimer = 2.6;
        this.glooPreviewActive = false;
        a.rig?.playEmote(reqEmote, false);
        changedHud = true;
      }
    }
    if (this.input.jumpQueued) {
      this.input.jumpQueued = false;
      this.localJumpBufferTimer = JUMP_BUFFER_SEC;
      if ((a.grounded || this.localCoyoteTimer > 0) && a.vaultTimer <= 0 && a.preJumpTimer <= 0) {
        this.localJumpBufferTimer = 0;
        this.localCoyoteTimer = 0;
        const fwdX = Math.sin(a.yaw);
        const fwdZ = Math.cos(a.yaw);
        const rightX = -Math.cos(a.yaw);
        const rightZ = Math.sin(a.yaw);
        const mx = this.input.moveX;
        const my = this.input.moveY;
        const mLen = Math.hypot(mx, my);
        const mdx = mLen > 0.08 ? (fwdX * my + rightX * mx) / mLen : 0;
        const mdz = mLen > 0.08 ? (fwdZ * my + rightZ * mx) / mLen : 0;
        if (a.crouching || a.prone) {
          a.crouching = false;
          a.prone = false;
          this.input.isCrouching = false;
          this.input.isProne = false;
        }
        if (!this.tryStartWindowVault(a, mdx, mdz)) {
          if (PRE_JUMP_CROUCH_SEC > 0) {
            a.preJumpTimer = PRE_JUMP_CROUCH_SEC;
            a.rig?.setJumpPhase?.('prejump');
          } else {
            a.vy = JUMP_LAUNCH_VY;
            this.localJumpStartY = a.y;
            this.lastJumpApexRel = 0;
            a.grounded = false;
            a.wasGroundedPrev = false;
            a.fallStartY = a.y;
            a.rig?.setJumpPhase?.('airborne');
            a.rig?.setAnimState('jump');
            this.sendLocalTransformSnapshot();
          }
        } else {
          this.sendLocalTransformSnapshot();
        }
        if (a.healActive) {
          a.healActive = false;
          a.healChannelTimer = 0;
          this.showHealBlocked();
        }
        changedHud = true;
      }
    }
    if (this.input.reloadQueued) {
      this.input.reloadQueued = false;
      if (!a.unarmed) this.startReload(a);
      changedHud = true;
    }
    if (this.input.toggleFastGlooQueued) {
      this.input.toggleFastGlooQueued = false;
      this.fastGlooEnabled = !this.fastGlooEnabled;
      changedHud = true;
    }
    if (this.input.glooCancelQueued) {
      this.input.glooCancelQueued = false;
      this.glooPreviewActive = false;
      changedHud = true;
    }
    if (this.input.glooQueued) {
      this.input.glooQueued = false;
      const instantCombatGloo =
        this.fastGlooEnabled ||
        a.crouching ||
        this.input.isFiring ||
        performance.now() - a.lastShotAtMs < 1400;
      if (!this.glooPreviewActive && instantCombatGloo) {
        this.placeGlooWall(a, this.computeGlooPlacement(a));
        this.glooFireBlockTimer = 0.16;
      } else if (!this.glooPreviewActive) {
        this.glooPreviewActive = true;
        this.lastPreviewKey = '';
        this.glooPreviewTransform = this.computeGlooPlacement(a);
      } else {
        this.placeGlooWall(a, this.glooPreviewTransform);
        this.glooPreviewActive = false;
        this.glooFireBlockTimer = 0.22;
      }
      changedHud = true;
    }
    if (this.input.selectUnarmed) {
      this.input.selectUnarmed = false;
      this.glooPreviewActive = false;
      if (!a.unarmed) {
        a.unarmed = true;
        a.reloadTimer = 0;
        this.syncActorWeaponModel(a);
      }
      changedHud = true;
    }
    if (this.input.selectWeaponIndex !== undefined) {
      const targetIdx = this.input.selectWeaponIndex;
      this.input.selectWeaponIndex = undefined;
      if (a.unlockedWeapons.includes(targetIdx)) {
        this.glooPreviewActive = false;
        if (a.unarmed || a.weaponIndex !== targetIdx) {
          a.unarmed = false;
          a.weaponIndex = targetIdx;
          a.reloadTimer = 0;
          this.syncActorWeaponModel(a);
        }
        changedHud = true;
      }
    }
    if (this.input.switchWeaponQueued) {
      this.input.switchWeaponQueued = false;
      this.glooPreviewActive = false;
      const twoGuns = (a.unlockedWeapons.length > 0 ? a.unlockedWeapons : [0]).slice(0, 2);
      if (a.unarmed) {
        a.unarmed = false;
        a.weaponIndex = twoGuns[0];
      } else {
        const curIdx = twoGuns.indexOf(a.weaponIndex);
        if (curIdx === twoGuns.length - 1) {
          a.unarmed = true;
        } else {
          a.weaponIndex = twoGuns[curIdx + 1] ?? twoGuns[0];
        }
      }
      a.reloadTimer = 0;
      this.syncActorWeaponModel(a);
      changedHud = true;
    }
    if (this.input.lootQueued) {
      const lootKind = this.input.lootItemKind ?? 'all';
      this.input.lootQueued = false;
      this.input.lootItemKind = undefined;
      const nearby = this.checkNearbyLoot(a);
      if (nearby) this.collectLoot(a, nearby, true, lootKind);
      changedHud = true;
    }
    if (this.input.isFiring) {
      if (this.glooPreviewActive) {
        this.placeGlooWall(a, this.glooPreviewTransform);
        this.glooPreviewActive = false;
        this.input.isFiring = false;
        this.glooFireBlockTimer = 0.24;
        changedHud = true;
      } else if (this.glooFireBlockTimer <= 0 && a.fireCooldown <= 0 && a.reloadTimer <= 0) {
        this.fireActorWeapon(a);
        changedHud = true;
      }
    }

    if (changedHud) {
      this.hudTimer = 0;
      this.pushHudSnapshot(this.lastCamTargetActor ?? a, this.lastIsSpectating);
    }
  }

  public setInputState(patch: Partial<MatchInputState>): void {
    const prevAim = this.input.isAiming;
    const prevCrouch = this.input.isCrouching;
    const prevProne = Boolean(this.input.isProne);
    const prevFiring = this.input.isFiring;
    Object.assign(this.input, patch);
    if (this.localActor && patch.isCrouching !== undefined) {
      this.localActor.crouching = this.input.isCrouching;
    }
    if (this.localActor && patch.isProne !== undefined) {
      this.localActor.prone = Boolean(this.input.isProne);
    }

    // Only execute discrete actions synchronously (skip continuous moveX/moveY joystick updates for zero frame hitches!)
    const hasDiscreteAction = Boolean(
      patch.jumpQueued ||
        patch.reloadQueued ||
        patch.healQueued ||
        patch.selectConsumable ||
        patch.sprintToggleQueued ||
        patch.doorInteractQueued ||
        patch.emoteId ||
        patch.glooQueued ||
        patch.glooCancelQueued ||
        patch.toggleFastGlooQueued ||
        patch.lootQueued ||
        patch.switchWeaponQueued ||
        patch.selectWeaponIndex !== undefined ||
        patch.selectUnarmed ||
        patch.skillQueued ||
        (patch.isFiring !== undefined && patch.isFiring !== prevFiring),
    );
    if (hasDiscreteAction) {
      this.flushImmediateActions();
    }

    if (
      this.localActor &&
      (prevAim !== this.input.isAiming ||
        prevCrouch !== this.input.isCrouching ||
        prevProne !== Boolean(this.input.isProne) ||
        prevFiring !== this.input.isFiring)
    ) {
      this.sendLocalTransformSnapshot();
    }
    if (
      this.localActor &&
      (prevAim !== this.input.isAiming || prevCrouch !== this.input.isCrouching || prevProne !== Boolean(this.input.isProne))
    ) {
      this.hudTimer = 0;
      this.pushHudSnapshot(this.lastCamTargetActor ?? this.localActor, this.lastIsSpectating);
    }
  }

  public setFirePanVelocity(vx: number, vy: number): void {
    this.firePanX = Math.max(-1, Math.min(1, vx));
    this.firePanY = Math.max(-1, Math.min(1, vy));
  }

  private applyAimAssist(dt: number, local: ActorEntity): void {
    if (local.unarmed) return;
    const mode = this.cfg.settings.aimPrecision ?? 'default';
    if (mode === 'full_control') return;
    if (mode === 'precise_on_scope' && this.input.isAiming) return;

    const weapon = WEAPON_CATALOG[local.weaponIndex] ?? WEAPON_CATALOG[0];
    const isActive = this.input.isFiring || this.input.isAiming;
    const maxDist = Math.min(weapon.range, 160);
    const ox = local.x;
    const oy = local.y + (local.prone ? 0.62 : local.crouching ? 1.15 : 1.48);
    const oz = local.z;
    const fwdX = Math.sin(local.yaw) * Math.cos(local.pitch);
    const fwdY = Math.sin(local.pitch);
    const fwdZ = Math.cos(local.yaw) * Math.cos(local.pitch);

    // Gentle upward-drag & quick-flick preservation so aim assist helps without fighting manual control
    const nowPerf = performance.now();
    const upwardDragRecent = nowPerf - this.lastLookUpwardMs < 360;
    if (nowPerf - this.lastLookFastMs < 75) return;

    let bestEnemy: ActorEntity | null = null;
    let bestErr = Infinity;
    let bestTargetY = 0;

    for (let i = 0; i < this.actors.length; i++) {
      const e = this.actors[i];
      if (!e.alive || e.id === local.id || e.team === local.team) continue;

      const t = (e.x - ox) * fwdX + (e.y + (e.prone ? 0.36 : 1.15) - oy) * fwdY + (e.z - oz) * fwdZ;
      if (t < 1.0 || t > maxDist) continue;

      const smartRad = getSmartAimRadiusForDistance(t);
      const rx = ox + fwdX * t;
      const ry = oy + fwdY * t;
      const rz = oz + fwdZ * t;
      const horizErr = Math.hypot(rx - e.x, rz - e.z);
      if (horizErr > smartRad) continue;

      const maxBodyH = e.prone ? 0.72 : e.crouching ? 1.55 : 2.02;
      if (ry < e.y - 0.35 || ry > e.y + maxBodyH + 0.6) continue;

      if (horizErr < bestErr) {
        bestErr = horizErr;
        bestEnemy = e;
        const neckY = e.y + (e.prone ? 0.40 : e.crouching ? 0.98 : 1.34);
        const chestY = e.y + (e.prone ? 0.28 : e.crouching ? 0.84 : 1.18);
        const headY = e.y + (e.prone ? 0.54 : e.crouching ? 1.26 : 1.66);
        bestTargetY = ry >= neckY || upwardDragRecent ? headY : chestY;
      }
    }

    if (!bestEnemy) return;

    const tx = bestEnemy.x - ox;
    const ty = bestTargetY - oy;
    const tz = bestEnemy.z - oz;
    const dist3d = Math.hypot(tx, ty, tz);
    if (dist3d < 0.5) return;

    const invDx = Math.abs(tx / dist3d) > 1e-6 ? dist3d / tx : 1e9;
    const invDy = Math.abs(ty / dist3d) > 1e-6 ? dist3d / ty : 1e9;
    const invDz = Math.abs(tz / dist3d) > 1e-6 ? dist3d / tz : 1e9;
    const cols = this.fillColliderScratch();
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.disabled || c.blocksBullets === false) continue;
      if (intersectRayAabbDistance(ox, oy, oz, invDx, invDy, invDz, dist3d, c) < dist3d - 0.25) {
        return;
      }
    }

    // Crisp supportive magnetic pull + rewarding upward-drag headshot synergy
    const desiredYaw = Math.atan2(tx, tz);
    const desiredPitch = Math.max(-0.82, Math.min(0.72, Math.asin(Math.max(-1, Math.min(1, ty / dist3d)))));
    const yawStrength = isActive ? (this.input.isFiring ? 4.2 : 3.6) : 2.2;
    const pitchStrength = upwardDragRecent && this.input.isFiring ? 4.4 : upwardDragRecent ? 2.6 : isActive ? 3.0 : 1.8;
    local.yaw = dampAngle(local.yaw, desiredYaw, yawStrength, dt);
    const pitchDiff = desiredPitch - local.pitch;
    local.pitch = Math.max(-0.82, Math.min(0.72, local.pitch + pitchDiff * (1 - Math.exp(-pitchStrength * dt))));
  }

  public updateSettings(nextSettings: AppSettings): void {
    this.cfg.settings = nextSettings;
    const shadowsOk =
      !this.isSoftwareGl && nextSettings.graphicsTier !== 'low' && nextSettings.shadowsEnabled;
    this.renderer.shadowMap.enabled = shadowsOk;
    this.sunLight.castShadow = shadowsOk;
    this.renderer.setPixelRatio(getTargetPixelRatio(nextSettings.graphicsTier));
    if (nextSettings.fogEnabled === false) {
      this.scene.fog = null;
    } else if (!(this.scene.fog instanceof THREE.FogExp2)) {
      const mapDef = MAP_DEFS[this.cfg.mapId];
      this.scene.fog = new THREE.FogExp2(mapDef.fogHex, this.baseFogDensity);
    }
  }

  public addLookDelta(dx: number, dy: number, isFireDrag = false): void {
    if (!this.localActor || !this.localActor.alive) return;
    const clampedDx = Math.max(-135, Math.min(135, dx));
    const clampedDy = Math.max(-135, Math.min(135, dy));
    const dragMag = Math.hypot(clampedDx, clampedDy);
    if (clampedDy < -1.1) {
      this.lastLookUpwardMs = performance.now();
    }
    if (dragMag > 12) {
      this.lastLookFastMs = performance.now();
    }
    const s = this.cfg.settings;
    // Free Fire-style responsive sensitivity curve (100/100 turns ~180° in one comfortable swipe)
    const sensCurve = (v: number) =>
      v <= 0 ? 0.15 : 0.15 + Math.pow(Math.max(0, v) / 100, 1.08) * 0.85;
    const camMult = sensCurve(s.sensCamera ?? 100);
    let sensYaw: number;
    let sensPitch: number;
    if (this.input.isAiming) {
      const st = WEAPON_CATALOG[this.localActor.weaponIndex]?.scopeType ?? 'red_dot';
      const scopeVal =
        st === 'sniper_8x'
          ? s.sensSniper
          : st === 'scope_4x'
            ? s.sens4x
            : st === 'scope_2x'
              ? s.sens2x
              : s.sensRedDot;
      const fovRatio = THREE.MathUtils.clamp(this.camera.fov / 62, 0.34, 1.0);
      sensYaw = 0.0072 * sensCurve(scopeVal) * camMult * fovRatio;
      sensPitch = sensYaw;
    } else {
      sensYaw = 0.0098 * sensCurve(s.sensGeneral) * camMult;
      sensPitch = sensYaw;
    }

    // Effortless Fire-Button Drag Aiming: turns smoothly with much less thumb/hand travel
    if (isFireDrag) {
      const fireRamp = 1 + Math.min(0.45, dragMag / 22);
      const baseFireBoost = (this.input.isAiming ? 1.4 : 1.68) * fireRamp;
      sensYaw *= baseFireBoost;
      sensPitch *= baseFireBoost * (clampedDy < 0 ? 1.22 : 1.08);
    }

    // Light Sticky Aim Friction: never fights fire-button drag or upward headshot drags
    const mode = s.aimPrecision ?? 'default';
    if (
      this.isEnemyTargetLockedNow &&
      dragMag <= 14 &&
      clampedDy >= -1.8 &&
      mode !== 'full_control' &&
      !(mode === 'precise_on_scope' && this.input.isAiming)
    ) {
      const lockDamp = isFireDrag ? 0.95 : 0.86;
      sensYaw *= lockDamp;
      sensPitch *= lockDamp;
    }
    this.localActor.yaw -= clampedDx * sensYaw;
    this.localActor.pitch = Math.max(-0.82, Math.min(0.72, this.localActor.pitch - clampedDy * sensPitch));
  }

  public cycleSpectatorTarget(): void {
    const alive = this.actors.filter((a) => a.alive);
    if (alive.length > 0) {
      this.spectateIndex = (this.spectateIndex + 1) % alive.length;
    }
  }

  public setPaused(p: boolean): void {
    if (p && !this.paused) {
      this.pauseStartedWallMs = performance.now();
    } else if (!p && this.paused) {
      if (this.pauseStartedWallMs > 0) {
        this.pausedAccumMs += Math.max(0, performance.now() - this.pauseStartedWallMs);
        this.pauseStartedWallMs = 0;
      }
      // Drain delta on unpause so paused duration never spikes dt
      this.lastFrameMs = performance.now();
      this.simAccum = 0;
    }
    this.paused = p;
  }

  public updateSize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.postFx.setSize(width, height);
  }

  private sendLocalTransformSnapshot(): void {
    const la = this.localActor;
    if (!la || !this.cfg.onSendTransform) return;
    const speed = Math.hypot(la.vx, la.vz);
    const moveState: ActorMoveState = !la.grounded
      ? 'jump'
      : la.prone
        ? 'prone'
        : la.crouching
          ? 'crouch'
          : this.sprintLocked
            ? 'sprint'
            : this.input.isRunningHold && speed > 0.5
              ? 'run'
              : speed > 0.35
                ? 'walk'
                : 'idle';
    this.cfg.onSendTransform({
      x: la.x,
      y: la.y,
      z: la.z,
      yaw: la.yaw,
      hp: la.hp,
      alive: la.alive,
      vx: la.vx,
      vy: la.vy,
      vz: la.vz,
      visualYaw: la.visualYaw,
      pitch: la.pitch,
      grounded: la.grounded,
      crouching: la.crouching,
      prone: Boolean(la.prone),
      weaponIndex: la.weaponIndex,
      unarmed: la.unarmed,
      isAiming: this.input.isAiming && !la.unarmed,
      isFiring: this.input.isFiring,
      healActive: la.healActive,
      moveState,
      reviveState: la.reviveState,
      reviveProgress01: la.reviveProgress01,
      emoteId: la.activeEmoteId,
      ts: Date.now(),
    });
  }

  public applyRemotePlayerState(
    playerId: string,
    state: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      hp: number;
      alive: boolean;
      vx?: number;
      vy?: number;
      vz?: number;
      visualYaw?: number;
      pitch?: number;
      grounded?: boolean;
      crouching?: boolean;
      prone?: boolean;
      weaponIndex?: number;
      unarmed?: boolean;
      isAiming?: boolean;
      isFiring?: boolean;
      healActive?: boolean;
      moveState?: ActorMoveState;
      reviveState?: ReviveState;
      reviveProgress01?: number;
      emoteId?: string | null;
      ts?: number;
    },
  ): void {
    const actor = this.actors.find((a) => a.id === playerId && !a.isLocal);
    if (!actor) return;

    const wasAlive = actor.alive;
    const snapDist = Math.hypot(state.x - actor.x, state.z - actor.z);
    const shouldSnap = !actor.hasRemoteState || snapDist > 6.5 || (state.alive && !wasAlive);

    actor.hasRemoteState = true;
    actor.remoteTargetX = state.x;
    actor.remoteTargetY = state.y;
    actor.remoteTargetZ = state.z;
    actor.remoteTargetYaw = state.yaw;
    actor.remoteTargetVisualYaw = Number.isFinite(state.visualYaw) ? (state.visualYaw as number) : state.yaw;
    actor.remoteTargetPitch = Number.isFinite(state.pitch) ? (state.pitch as number) : 0;
    actor.remoteVx = Number.isFinite(state.vx) ? (state.vx as number) : 0;
    actor.remoteVy = Number.isFinite(state.vy) ? (state.vy as number) : 0;
    actor.remoteVz = Number.isFinite(state.vz) ? (state.vz as number) : 0;
    actor.remoteGrounded = typeof state.grounded === 'boolean' ? state.grounded : true;
    actor.remoteIsAiming = Boolean(state.isAiming);
    actor.remoteIsFiring = Boolean(state.isFiring);
    if (state.moveState) actor.remoteMoveState = state.moveState;
    if (state.reviveState) {
      actor.remoteReviveState = state.reviveState;
      actor.reviveState = state.reviveState;
    }
    if (typeof state.reviveProgress01 === 'number') {
      actor.remoteReviveProgress01 = state.reviveProgress01;
      actor.reviveProgress01 = state.reviveProgress01;
    }
    actor.remoteLastPacketAtMs = performance.now();
    actor.hp = state.hp;

    if (typeof state.crouching === 'boolean') actor.crouching = state.crouching;
    if (typeof state.prone === 'boolean') {
      actor.prone = state.prone;
    } else if (state.moveState === 'prone') {
      actor.prone = true;
    }
    if (typeof state.healActive === 'boolean') actor.healActive = state.healActive;

    let weaponChanged = false;
    if (
      Number.isFinite(state.weaponIndex) &&
      (state.weaponIndex as number) >= 0 &&
      (state.weaponIndex as number) < WEAPON_CATALOG.length &&
      actor.weaponIndex !== state.weaponIndex
    ) {
      actor.weaponIndex = state.weaponIndex as number;
      weaponChanged = true;
    }
    if (typeof state.unarmed === 'boolean' && actor.unarmed !== state.unarmed) {
      actor.unarmed = state.unarmed;
      weaponChanged = true;
    }
    if (weaponChanged) {
      this.syncActorWeaponModel(actor);
    }

    if (state.emoteId && state.emoteId !== actor.activeEmoteId) {
      actor.activeEmoteId = state.emoteId as EmoteId;
      actor.rig?.playEmote(actor.activeEmoteId, false);
    } else if (!state.emoteId && actor.activeEmoteId) {
      actor.activeEmoteId = null;
      actor.rig?.stopEmote();
    }

    if (shouldSnap) {
      actor.x = state.x;
      actor.y = state.y;
      actor.z = state.z;
      actor.prevX = state.x;
      actor.prevY = state.y;
      actor.prevZ = state.z;
      actor.renderX = state.x;
      actor.renderY = state.y;
      actor.renderZ = state.z;
      actor.yaw = state.yaw;
      actor.visualYaw = actor.remoteTargetVisualYaw;
      actor.pitch = actor.remoteTargetPitch;
      actor.hitProxy.position.set(actor.x, actor.y + (actor.crouching ? 0.74 : 0.96), actor.z);
    }

    if (state.alive && !wasAlive) {
      actor.alive = true;
      actor.corpseTimer = 0;
      actor.hitProxy.visible = true;
      if (actor.nameBar) actor.nameBar.visible = true;
      if (actor.proxyVisual) actor.proxyVisual.visible = true;
      if (actor.rig) {
        actor.rig.root.visible = true;
        actor.rig.stopEmote();
        actor.rig.setAnimState('idle');
      }
    } else if (!state.alive && wasAlive) {
      actor.alive = false;
      actor.corpseTimer = 0;
      actor.vx = 0;
      actor.vz = 0;
      actor.vy = Math.min(actor.vy, -4.0);
      actor.healActive = false;
      actor.activeEmoteId = null;
      actor.hitProxy.visible = false;
      if (actor.nameBar) actor.nameBar.visible = false;
      if (actor.proxyVisual) actor.proxyVisual.visible = false;
      if (actor.rig) {
        actor.rig.root.visible = true;
        actor.rig.setAnimState('death');
      }
    }
  }

  public applyRemoteMatchEvent(event: Record<string, unknown>): void {
    const kind = String(event.kind ?? '');
    if (kind === 'weapon_fire') {
      const shooterId = String(event.shooterId ?? '');
      if (shooterId === this.localActor?.id) return;
      const sx = Number(event.sx ?? 0);
      const sy = Number(event.sy ?? 1.4);
      const sz = Number(event.sz ?? 0);
      const ex = Number(event.ex ?? 0);
      const ey = Number(event.ey ?? 1.4);
      const ez = Number(event.ez ?? 0);
      this.spawnTracer(new THREE.Vector3(sx, sy, sz), new THREE.Vector3(ex, ey, ez), false);
      const rawW = String(event.weaponId ?? 'assault_rifle');
      const matchedW = WEAPON_CATALOG.find((w) => w.id === rawW)?.id ?? 'assault_rifle';
      playGunshotSfx(matchedW, this.cfg.settings.sfxEnabled, 0.45);
      return;
    }
    if (kind === 'damage') {
      const attackerId = String(event.attackerId ?? '');
      if (attackerId === this.localActor?.id) return;
      const attacker = this.actors.find((a) => a.id === attackerId);
      const victim = this.actors.find((a) => a.id === String(event.victimId ?? ''));
      if (attacker && victim && victim.alive) {
        this.applyDamage(
          attacker,
          victim,
          Math.max(1, Number(event.amount ?? 10)),
          Boolean(event.isHeadshot),
          false,
        );
      }
      return;
    }
    if (kind === 'gloo_place') {
      const ownerId = String(event.ownerId ?? '');
      if (ownerId === this.localActor?.id) return;
      const glooId = String(event.glooId ?? `remote-${Date.now()}`);
      if (this.glooWalls.some((g) => g.id === glooId)) return;
      const skinId = String(event.skinId ?? 'gloo_ivory') as GlooWallSkinId;
      this.spawnGlooWall(
        glooId,
        ownerId,
        Number(event.x ?? 0),
        Number(event.y ?? 0),
        Number(event.z ?? 0),
        Number(event.yaw ?? 0),
        skinId,
        false,
      );
      return;
    }
    if (kind === 'gloo_break') {
      const glooId = String(event.glooId ?? '');
      this.removeGlooWallById(glooId, false);
      return;
    }
    if (kind === 'door_toggle') {
      const doorId = String(event.doorId ?? '');
      const isOpen = Boolean(event.isOpen);
      const found = this.builtMap.doors?.find((d) => d.id === doorId);
      if (found) this.setDoorOpenState(found, isOpen, false);
      return;
    }
    if (kind === 'revive_start') {
      const targetId = String(event.targetId ?? '');
      const target = this.actors.find((a) => a.id === targetId);
      if (target) target.reviveState = 'reviving';
      return;
    }
    if (kind === 'revive_complete') {
      const targetId = String(event.targetId ?? '');
      const target = this.actors.find((a) => a.id === targetId);
      if (target) {
        target.reviveState = 'alive';
        target.reviveProgress01 = 0;
        target.alive = true;
        target.hp = Math.round(target.maxHp * 0.4);
        target.hitProxy.visible = true;
        target.rig?.setAnimState('idle');
      }
      return;
    }
    if (kind === 'team_ping') {
      const msg = String(event.msg ?? '').slice(0, 48);
      const senderName = String(event.senderName ?? '');
      if (msg) {
        this.teamPingSender = senderName;
        this.teamPingText = msg;
        this.teamPingTimer = 4.0;
        playTeamPingSfx(this.cfg.settings.sfxEnabled);
      }
      return;
    }
    if (kind === 'explosion') {
      const ex = Number(event.x ?? 0);
      const ey = Number(event.y ?? 0);
      const ez = Number(event.z ?? 0);
      const maxDmg = Number(event.maxDmg ?? 95);
      const attacker = this.actors.find((a) => a.id === String(event.attackerId ?? '')) ?? null;
      this.detonateExplosion(ex, ey, ez, maxDmg, attacker, false);
      return;
    }
    if (kind === 'loot_open') {
      const lootId = String(event.lootId ?? '');
      const item = this.lootItems.find((l) => l.id === lootId);
      if (item && !item.collected) {
        item.collected = true;
        item.weaponPicked = true;
        item.ammoPicked = true;
        item.utilityPicked = true;
        item.weaponGroup.visible = false;
        item.ammoGroup.visible = false;
        item.utilityGroup.visible = false;
        item.ringMat.opacity = 0;
      }
      return;
    }
    if (kind === 'grenade_throw') {
      const ownerId = String(event.ownerId ?? '');
      if (ownerId === this.localActor?.id) return;
      const owner = this.actors.find((a) => a.id === ownerId);
      if (owner) {
        this.spawnGrenadeProjectile(
          owner,
          Number(event.x ?? owner.x),
          Number(event.y ?? owner.y + 1.4),
          Number(event.z ?? owner.z),
          Number(event.vx ?? 0),
          Number(event.vy ?? 5),
          Number(event.vz ?? 0),
        );
      }
      return;
    }
    if (kind === 'round_end') {
      const winner = event.winner === 'bravo' ? 'bravo' : 'alpha';
      if (typeof event.alphaScore === 'number') this.alphaScore = event.alphaScore;
      if (typeof event.bravoScore === 'number') this.bravoScore = event.bravoScore;
      if (this.roundResetTimer <= 0 && !this.matchFinished && !this.pendingMatchWinner) {
        const localTeam = this.localActor?.team ?? 'alpha';
        const isAr = this.cfg.settings.language === 'ar';
        if (this.alphaScore >= this.cfg.roundsToWin || this.bravoScore >= this.cfg.roundsToWin) {
          const won = winner === localTeam;
          this.isBooyahActive = won;
          this.pendingMatchWinner = winner;
          this.matchEndDelayTimer = 2.1;
          this.roundTransitionText = won
            ? isAr ? 'بويا! انتصار' : 'BOOYAH! VICTORY'
            : isAr ? 'انتهت المباراة' : 'DEFEAT';
          if (won) playBooyahSfx(this.cfg.settings.sfxEnabled);
        } else {
          this.roundResetTimer = 2.5;
          this.roundTransitionText =
            winner === 'alpha'
              ? isAr
                ? `فاز الفريق ألفا بالجولة ${this.roundNumber}`
                : `Team Alpha wins Round ${this.roundNumber}`
              : isAr
                ? `فاز الفريق برافو بالجولة ${this.roundNumber}`
                : `Team Bravo wins Round ${this.roundNumber}`;
        }
      }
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

  private pushHudSnapshot(camTargetActor: ActorEntity | null, isSpectating: boolean): void {
    if (!this.localActor) return;
    const activeWeapon = WEAPON_CATALOG[this.localActor.weaponIndex] ?? WEAPON_CATALOG[0];
    const nearby = this.localActor.alive ? this.checkNearbyLoot(this.localActor) : null;
    const isAr = this.cfg.settings.language === 'ar';
    const lootNearbyItems: LootNearbyItem[] = [];
    if (nearby) {
      const nw = WEAPON_CATALOG[nearby.weaponIndex];
      if (!nearby.weaponPicked) {
        lootNearbyItems.push({
          crateId: nearby.id,
          kind: 'weapon',
          weaponIndex: nearby.weaponIndex,
          labelAr: nw.nameAr,
          labelEn: nw.nameEn,
        });
      }
      if (!nearby.ammoPicked) {
        lootNearbyItems.push({
          crateId: nearby.id,
          kind: 'ammo',
          weaponIndex: nearby.weaponIndex,
          labelAr: 'ذخيرة',
          labelEn: 'Ammo',
          countText: `x${nearby.ammoBonus}`,
        });
      }
      if (!nearby.utilityPicked) {
        lootNearbyItems.push({
          crateId: nearby.id,
          kind: 'utility',
          bonusKind: nearby.bonusKind,
          labelAr:
            nearby.bonusKind === 'medkit'
              ? 'حقيبة طبية'
              : nearby.bonusKind === 'bandage'
                ? 'ضمادة'
                : nearby.bonusKind === 'energy'
                  ? 'مشروب طاقة'
                  : nearby.bonusKind === 'armor'
                    ? 'درع'
                    : 'جلو',
          labelEn:
            nearby.bonusKind === 'medkit'
              ? 'Medkit'
              : nearby.bonusKind === 'bandage'
                ? 'Bandage'
                : nearby.bonusKind === 'energy'
                  ? 'Energy Drink'
                  : nearby.bonusKind === 'armor'
                    ? 'Armor'
                    : 'Gloo',
          countText:
            nearby.bonusKind === 'gloo'
              ? 'x3'
              : nearby.bonusKind === 'armor'
                ? '+45'
                : nearby.bonusKind === 'bandage'
                  ? 'x2'
                  : nearby.bonusKind === 'energy'
                    ? '+10%'
                    : '+100',
        });
      }
    }

    const lootLabel =
      nearby && lootNearbyItems.length > 0
        ? isAr
          ? `التقاط من الأرض: ${WEAPON_CATALOG[nearby.weaponIndex].nameAr}`
          : `Pick up: ${WEAPON_CATALOG[nearby.weaponIndex].nameEn}`
        : null;

    // Fast zero-allocation analytical reticle lock check against enemy capsules & map/gloo AABBs
    let isEnemyTargetLocked = false;
    if (this.localActor.alive && !isSpectating) {
      _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const ox = this.camera.position.x;
      const oy = this.camera.position.y;
      const oz = this.camera.position.z;
      const dx = _v1.x;
      const dy = _v1.y;
      const dz = _v1.z;
      const invDx = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
      const invDy = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
      const invDz = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;
      const maxRange = activeWeapon.range;

      let bestEnemyDist = maxRange;
      for (let i = 0; i < this.actors.length; i++) {
        const enemy = this.actors[i];
        if (!enemy.alive || enemy.id === this.localActor.id || enemy.team === this.localActor.team) continue;
        // Quick cylinder/capsule mid-point distance-to-ray test
        const cx = enemy.renderX;
        const cz = enemy.renderZ;
        const cyMin = enemy.renderY;
        const cyMax = enemy.renderY + (enemy.prone ? 0.68 : enemy.crouching ? 1.48 : 1.88);
        const t = (cx - ox) * dx + ((cyMin + cyMax) * 0.5 - oy) * dy + (cz - oz) * dz;
        if (t <= 0.4 || t >= bestEnemyDist) continue;
        const px = ox + dx * t;
        const py = oy + dy * t;
        const pz = oz + dz * t;
        if (py >= cyMin - 0.14 && py <= cyMax + 0.14) {
          const radSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
          if (radSq <= 0.6 * 0.6) {
            bestEnemyDist = t;
          }
        }
      }

      if (bestEnemyDist < maxRange) {
        // Verify line-of-sight is not obstructed by walls or gloo shields
        const cols = this.fillColliderScratch();
        let blocked = false;
        for (let i = 0; i < cols.length; i++) {
          const c = cols[i];
          if (c.disabled || c.blocksBullets === false) continue;
          const hitD = intersectRayAabbDistance(ox, oy, oz, invDx, invDy, invDz, bestEnemyDist, c);
          if (hitD < bestEnemyDist - 0.15) {
            blocked = true;
            break;
          }
        }
        isEnemyTargetLocked = !blocked;
      }
    }
    this.isEnemyTargetLockedNow = isEnemyTargetLocked;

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

    const projectedHeadshots: HeadshotMarkerSnapshot[] = [];
    for (const h of this.headshotPopups) {
      _proj.set(h.worldX, h.worldY + h.age * 0.45, h.worldZ).project(this.camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        const xPct = (_proj.x * 0.5 + 0.5) * 100;
        const yPct = (-_proj.y * 0.5 + 0.5) * 100;
        if (xPct >= 2 && xPct <= 98 && yPct >= 2 && yPct <= 96) {
          const t = h.age / h.ttl;
          projectedHeadshots.push({
            id: h.id,
            xPct,
            yPct,
            opacity: t > 0.45 ? Math.max(0, 1 - (t - 0.45) / 0.55) : 1,
            scale: t < 0.16 ? 0.65 + (t / 0.16) * 0.55 : 1.2 - t * 0.2,
          });
        }
      }
    }

    const projectedArrows: DamageArrowSnapshot[] = [];
    if (this.localActor.alive) {
      for (const ar of this.damageArrows) {
        const worldAng = Math.atan2(ar.worldX - this.localActor.x, ar.worldZ - this.localActor.z);
        const relAngDeg = ((worldAng - this.localActor.yaw) * 180) / Math.PI;
        const t = ar.age / ar.ttl;
        projectedArrows.push({
          id: ar.id,
          angleDeg: relAngDeg,
          opacity: t > 0.35 ? Math.max(0, 1 - (t - 0.35) / 0.65) : 1,
        });
      }
    }

    const la = this.localActor;
    const roundTimeCeil = Math.ceil(this.roundTimeLeftSec);
    const shopOpenNow = this.isRoundShopWindowActive();
    const redCubeNow = this.isRedCubeActive();
    const redCubeCeil = Math.max(0, Math.ceil(SHOP_TIMING.redCubeReleaseSec - this.roundElapsedSec));
    const shopCeil = Math.max(0, Math.ceil(SHOP_TIMING.openAtSec + SHOP_TIMING.durationSec - this.roundElapsedSec));
    const yawDegRounded = Math.round(((la.yaw * 180) / Math.PI + 360) % 360);
    let actorMoveHash = 0;
    for (let i = 0; i < this.lastMinimapActors.length; i++) {
      const ma = this.lastMinimapActors[i];
      actorMoveHash = (actorMoveHash * 31 + Math.round(ma.x * 2) * 7 + Math.round(ma.z * 2) * 13 + (ma.alive ? 1 : 0)) | 0;
    }
    let closestGrenadeDistM: number | null = null;
    if (la.alive && this.activeGrenades.length > 0) {
      for (let gi = 0; gi < this.activeGrenades.length; gi++) {
        const g = this.activeGrenades[gi];
        const gd = Math.hypot(g.x - la.x, g.y - la.y, g.z - la.z);
        if (gd <= 8.5 && (closestGrenadeDistM === null || gd < closestGrenadeDistM)) {
          closestGrenadeDistM = Math.round(gd * 10) / 10;
        }
      }
    }
    const hudSig = [
      Math.round(la.hp),
      Math.round(la.armor),
      Math.round(la.pendingHeal),
      la.weaponIndex,
      la.ammoMag[la.weaponIndex],
      la.reserve[la.weaponIndex],
      la.reloadTimer > 0 ? Math.round(la.reloadTimer * 20) : 0,
      this.input.isFiring ? 1 : 0,
      this.input.isAiming ? 1 : 0,
      la.crouching ? 1 : 0,
      la.prone ? 1 : 0,
      this.input.isRunningHold ? 1 : 0,
      this.sprintLocked ? 1 : 0,
      la.healActive ? Math.round(la.healChannelTimer * 10) : -1,
      Math.round(la.healCooldown),
      this.healBlockedReason,
      la.bandages,
      la.medkits,
      la.energyDrinks,
      la.activeConsumable,
      Math.ceil(la.energyBuffTimer),
      la.legSlowTimer > 0 ? 1 : 0,
      isEnemyTargetLocked ? 1 : 0,
      la.glooCharges,
      la.grenades,
      this.glooPreviewActive ? 1 : 0,
      this.fastGlooEnabled ? 1 : 0,
      this.roundNumber,
      roundTimeCeil,
      this.alphaScore,
      this.bravoScore,
      this.eliminations,
      this.deaths,
      this.damageDealt,
      yawDegRounded,
      this.hitFlashTimer > 0 ? 1 : 0,
      this.hitConfirmKind,
      projectedDamages.length,
      projectedHeadshots.length,
      projectedArrows.length,
      Math.round(this.bloodIntensity * 20),
      la.alive ? 1 : 0,
      la.unarmed ? 1 : 0,
      la.reviveState,
      this.isLocalReviving ? 1 : 0,
      this.teamPingText,
      this.killBanner ? 1 : 0,
      this.killFeed.length,
      this.streakLabel,
      this.isBooyahActive ? 1 : 0,
      closestGrenadeDistM ?? -1,
      this.roundTransitionText,
      shopOpenNow ? 1 : 0,
      this.roundShopOpen ? 1 : 0,
      shopCeil,
      redCubeNow ? 1 : 0,
      redCubeCeil,
      this.roundCoins,
      this.helmetLevel,
      this.vestLevel,
      this.backpackLevel,
      Math.round(this.ep),
      this.ownedShopWeaponIds.size,
      this.equippedShopWeaponId ?? '',
      lootLabel,
      actorMoveHash,
      Math.ceil(this.zoneSystem.phaseTimerSec),
      Math.round(this.zoneSystem.currentRadius),
      this.paused ? 1 : 0,
      Math.ceil(la.skillCooldown),
      Math.ceil(la.skillActiveTimer),
      this.reconActiveTimer > 0 ? 1 : 0,
      this.selectedPerk,
      this.localWinStreak,
      this.localLossStreak,
    ].join('|');
    const hasActiveTransientFx =
      projectedDamages.length > 0 ||
      projectedHeadshots.length > 0 ||
      projectedArrows.length > 0 ||
      this.bloodIntensity > 0.01 ||
      this.killFeed.length > 0 ||
      Boolean(this.streakLabel) ||
      la.reloadTimer > 0 ||
      closestGrenadeDistM !== null ||
      this.isBooyahActive;
    if (!hasActiveTransientFx && hudSig === this.lastHudSignature) {
      return;
    }
    this.lastHudSignature = hudSig;

    this.cfg.onHudUpdate({
      hp: Math.round(this.localActor.hp),
      pendingHeal: Math.round(this.localActor.pendingHeal),
      maxHp: this.localActor.maxHp,
      armor: Math.round(this.localActor.armor),
      maxArmor: this.localActor.maxArmor,
      weaponIndex: this.localActor.weaponIndex,
      ammoInMag: this.localActor.ammoMag[this.localActor.weaponIndex],
      reserveAmmo: this.localActor.reserve[this.localActor.weaponIndex],
      weaponSlots: (() => {
        const list =
          this.localActor.unlockedWeapons.length > 0
            ? this.localActor.unlockedWeapons
            : [this.localActor.weaponIndex];
        // Strictly 2 switchable gun slots + Slot 3 reserved for Fist/Melee
        const picked = list.slice(0, 2);
        if (!this.localActor.unarmed && !picked.includes(this.localActor.weaponIndex)) {
          picked[picked.length - 1] = this.localActor.weaponIndex;
        }
        return picked.map((idx) => ({
          index: idx,
          ammoInMag: this.localActor!.ammoMag[idx] ?? 0,
          magSize: (WEAPON_CATALOG[idx] ?? WEAPON_CATALOG[0]).magSize,
          reserveAmmo: this.localActor!.reserve[idx] ?? 0,
        }));
      })(),
      isReloading: this.localActor.reloadTimer > 0,
      isFiring: this.input.isFiring,
      isAiming: this.input.isAiming,
      scopeType: activeWeapon.scopeType,
      scopeLabel: activeWeapon.scopeLabel,
      scopeFov: activeWeapon.scopeFov,
      crosshairSpreadPx: Math.round(
        Math.max(
          3,
          Math.min(
            14,
            this.computeActiveSpreadRad(this.localActor, activeWeapon) * 145 +
              (this.input.isFiring ? 3 : 0),
          ),
        ),
      ),
      isCrouching: this.localActor.crouching,
      isProne: Boolean(this.localActor.prone),
      isRunningHold: Boolean(this.input.isRunningHold) && !this.localActor.crouching && !this.localActor.prone && !this.input.isAiming,
      isSprintLocked: this.sprintLocked,
      isHealing: this.localActor.healActive,
      healProgress01: this.localActor.healActive
        ? Math.max(
            0,
            Math.min(
              1,
              1 -
                this.localActor.healChannelTimer /
                  (this.localActor.activeConsumable === 'energy'
                    ? 1.2
                    : this.localActor.activeConsumable === 'bandage'
                      ? 1.4
                      : HEAL_CHANNEL_SEC),
            ),
          )
        : 0,
      healCooldownSec: this.localActor.healCooldown,
      healBlockedReason: this.healBlockedReason,
      bandages: this.localActor.bandages,
      medkits: this.localActor.medkits,
      energyDrinks: this.localActor.energyDrinks,
      activeConsumable: this.localActor.activeConsumable,
      energyBuffSec: Math.ceil(this.localActor.energyBuffTimer),
      legSlowActive: this.localActor.legSlowTimer > 0,
      ...(() => {
        const zs = this.zoneSystem.getSnapshot();
        const isOut = this.zoneSystem.isOutside(this.localActor!.x, this.localActor!.z);
        return {
          zoneStage: zs.stage,
          zoneRadius: Math.round(zs.currentRadius),
          zoneTargetRadius: Math.round(zs.targetRadius),
          zoneCenterX: zs.centerX,
          zoneCenterZ: zs.centerZ,
          zoneTimeLeftSec: Math.ceil(zs.timeToNextShrinkSec),
          zoneIsShrinking: zs.isShrinking,
          isOutsideZone: isOut,
          zoneDistOutside: Math.round(this.zoneSystem.distOutside(this.localActor!.x, this.localActor!.z)),
          zoneDamagePerSec: zs.damagePerSec,
        };
      })(),
      activeEmoteId: this.localActor.activeEmoteId,
      isEnemyTargetLocked,
      glooCharges: this.localActor.glooCharges,
      grenades: this.localActor.grenades,
      unlimitedGloo: Boolean(this.roomSettings.unlimitedAmmo),
      ...(() => {
        const nearDown = this.localActor!.alive && this.localActor!.reviveState === 'alive'
          ? this.actors.find(
              (m) =>
                m.team === this.localActor!.team &&
                m.id !== this.localActor!.id &&
                m.alive &&
                m.reviveState !== 'alive' &&
                Math.hypot(m.x - this.localActor!.x, m.z - this.localActor!.z) <= 2.6,
            ) ?? null
          : null;
        return {
          nearDownedTeammateId: nearDown ? nearDown.id : null,
          nearDownedTeammateName: nearDown ? nearDown.name : '',
          isLocalDowned: this.localActor!.alive && this.localActor!.reviveState !== 'alive',
          reviveProgress01: nearDown
            ? nearDown.reviveProgress01
            : this.localActor!.reviveState !== 'alive'
              ? this.localActor!.reviveProgress01
              : 0,
          isRevivingTeammate: this.isLocalReviving,
          teamPingText: this.teamPingText,
          teamPingSender: this.teamPingSender,
        };
      })(),
      activeGlooCount: this.glooWalls.filter((g) => g.ownerId === this.localActor?.id).length,
      isGlooPreviewing: this.glooPreviewActive,
      roundNumber: this.roundNumber,
      roundTimeLeftSec: Math.ceil(this.roundTimeLeftSec),
      roundsToWin: this.cfg.roundsToWin,
      alphaScore: this.alphaScore,
      bravoScore: this.bravoScore,
      alphaAlive: this.actors.filter((a) => a.team === 'alpha' && a.alive).length,
      bravoAlive: this.actors.filter((a) => a.team === 'bravo' && a.alive).length,
      eliminations: this.eliminations,
      deaths: this.deaths,
      damageDealt: this.damageDealt,
      nearLootLabel: lootLabel,
      hasNearbyLoot: Boolean(nearby && lootNearbyItems.length > 0),
      nearbyDoorOpen: (() => {
        if (!this.localActor.alive) return null;
        const nearDoor = this.findNearestDoor(this.localActor, 3.3);
        return nearDoor ? nearDoor.isOpen : null;
      })(),
      playerSlopeDeg: Math.round(this.localSlopeDeg),
      terrainZone: this.localTerrainZone,
      lootNearbyItems,
      isSpectating,
      spectateTargetName: isSpectating && camTargetActor ? camTargetActor.name : '',
      yawDeg: ((this.localActor.yaw * 180) / Math.PI + 360) % 360,
      hitFlash: this.hitFlashTimer > 0,
      hitConfirmKind: this.hitConfirmKind,
      damageNumbers: projectedDamages,
      headshotMarkers: projectedHeadshots,
      damageArrows: projectedArrows,
      bloodIntensity01: this.localActor.alive ? this.bloodIntensity : 0,
      bloodSideRad: this.bloodSideRad,
      isLocalDead: !this.localActor.alive,
      isUnarmed: this.localActor.unarmed,
      equippedMeleeId: this.localActor.customization.meleeId,
      killBanner: this.killBanner,
      minimapActors: this.lastMinimapActors,
      squadMembers: this.actors
        .filter((ac) => ac.team === this.localActor!.team)
        .slice(0, 4)
        .map((ac, idx) => ({
          id: ac.id,
          name: ac.name,
          slotNumber: idx + 1,
          hp: Math.max(0, Math.round(ac.hp)),
          maxHp: ac.maxHp,
          alive: ac.alive,
          isDowned: ac.alive && ac.reviveState !== 'alive',
          isSelf: ac.isLocal,
          kills: ac.kills ?? 0,
        })),
      minimapWalls: this.staticMinimapWalls,
      minimapCrates: this.lastMinimapCrates,
      minimapGlooWalls: this.lastMinimapGloo,
      arenaHalfSize: this.builtMap.def.arenaHalfSize,
      arenaHalfX: this.builtMap.def.arenaHalfX,
      arenaHalfZ: this.builtMap.def.arenaHalfZ,
      roundTransitionText: this.roundTransitionText,
      roomTheme: this.roomTheme,
      roundElapsedSec: this.roundElapsedSec,
      roundShopWindowActive: this.isRoundShopWindowActive(),
      roundShopOpen: this.roundShopOpen,
      roundShopTimeLeftSec: Math.max(
        0,
        Math.ceil(SHOP_TIMING.openAtSec + SHOP_TIMING.durationSec - this.roundElapsedSec),
      ),
      redCubeActive: this.isRedCubeActive(),
      redCubeTimeLeftSec: Math.max(0, Math.ceil(SHOP_TIMING.redCubeReleaseSec - this.roundElapsedSec)),
      roundCoins: this.roundCoins,
      helmetLevel: this.helmetLevel,
      vestLevel: this.vestLevel,
      backpackLevel: this.backpackLevel,
      ep: Math.round(this.ep),
      maxEp: this.maxEp,
      ownedShopWeaponIds: (() => {
        const key = `${this.ownedShopWeaponIds.size}:${this.equippedShopWeaponId ?? ''}`;
        if (key !== this.cachedOwnedShopWeaponKey) {
          this.cachedOwnedShopWeaponKey = key;
          this.cachedOwnedShopWeaponIds = Array.from(this.ownedShopWeaponIds);
        }
        return this.cachedOwnedShopWeaponIds;
      })(),
      selectedLoadoutIds: this.selectedLoadoutIds,
      equippedShopWeaponId: this.equippedShopWeaponId,
      ownedLobbyWeapons: this.ownedLobbyWeapons,
      killFeed: this.killFeed.slice(0, 3).map((k) => ({ ...k })),
      streakLabel: this.streakLabel,
      streakCount: this.streakCount,
      isBooyah: this.isBooyahActive,
      reloadProgress01:
        this.localActor.reloadTimer > 0 && activeWeapon.reloadSec > 0
          ? Math.max(0, Math.min(1, 1 - this.localActor.reloadTimer / activeWeapon.reloadSec))
          : 0,
      grenadeDangerDistM: closestGrenadeDistM,
      fastGlooEnabled: this.fastGlooEnabled,
      ...(() => {
        const skill = CHARACTER_MAP[this.localActor!.characterId]?.skill;
        return {
          skillId: skill?.id ?? 'heal_aura',
          skillNameAr: skill?.nameAr ?? 'هالة الشفاء',
          skillNameEn: skill?.nameEn ?? 'Heal Aura',
          skillAccentHex: skill?.accentHex ?? '#10b981',
          skillCooldownLeftSec: Math.ceil(this.localActor!.skillCooldown),
          skillCooldownMaxSec: skill?.cooldownSec ?? 28,
          skillActiveLeftSec: Math.ceil(this.localActor!.skillActiveTimer),
          reconActive: this.reconActiveTimer > 0,
          selectedPerk: this.selectedPerk,
          winStreak: this.localWinStreak,
          lossStreak: this.localLossStreak,
          nextRoundWinCoins: Math.max(1800, this.roomSettings.coinsPerWin || 1800),
          nextRoundLossCoins: Math.min(2400, 1500 + this.localLossStreak * 300),
        };
      })(),
    });
  }

  private startLoop(): void {
    const FIXED_DT = 1 / 60;
    this.lastFrameMs = performance.now();
    this.roundStartWallMs = this.lastFrameMs;
    this.pausedAccumMs = 0;

    const tick = () => {
      if (this.disposed) return;

      const frameNowMs = performance.now();
      const rawDt = Math.max(0.0001, (frameNowMs - this.lastFrameMs) / 1000);
      this.lastFrameMs = frameNowMs;
      // Strict 1:1 real wall-clock speed (Time Scale = 1.0 always; only cap background tab spikes > 0.25s)
      const dt = Math.min(rawDt, 0.25) * this.timeScale;
      this.elapsedSec += dt;
      const elapsed = this.elapsedSec;

      this.perfFrames += 1;
      this.perfTimeAccum += rawDt;
      if (this.perfTimeAccum >= 0.25) {
        const fps = this.perfFrames / this.perfTimeAccum;
        this.perfAvgFrameMs = (this.perfTimeAccum / this.perfFrames) * 1000;
        let botCount = 0;
        let downedCount = 0;
        let botRolesStr = '';
        for (let i = 0; i < this.actors.length; i++) {
          const act = this.actors[i];
          if (act.isBot) {
            botCount += 1;
            botRolesStr = botRolesStr ? `${botRolesStr},${act.botRole}` : act.botRole;
          }
          if (act.alive && act.reviveState !== 'alive') downedCount += 1;
        }
        (window as unknown as { __ROOM_GAMES_PERF__?: Record<string, number | string> }).__ROOM_GAMES_PERF__ = {
          fps: Number(fps.toFixed(1)),
          frameTimeMs: Number(this.perfAvgFrameMs.toFixed(2)),
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          simTime: Number(this.elapsedSec.toFixed(3)),
          playerX: Number((this.localActor?.x ?? 0).toFixed(2)),
          playerY: Number((this.localActor?.y ?? 0).toFixed(3)),
          playerZ: Number((this.localActor?.z ?? 0).toFixed(2)),
          playerYaw: Number((this.localActor?.yaw ?? 0).toFixed(2)),
          grounded: this.localActor?.grounded ? 1 : 0,
          vaulting: (this.localActor?.vaultTimer ?? 0) > 0 ? 1 : 0,
          slopeDeg: Number(this.localSlopeDeg.toFixed(1)),
          terrainZone: this.localTerrainZone,
          lastJumpApex: Number(this.lastJumpApexRel.toFixed(3)),
          bloodIntensity: Number(this.bloodIntensity.toFixed(2)),
          zoneStage: this.zoneSystem.stage,
          zoneRadius: Number(this.zoneSystem.currentRadius.toFixed(1)),
          zoneTimeLeftSec: Number(this.zoneSystem.phaseTimerSec.toFixed(1)),
          isOutsideZone: this.localActor ? (this.zoneSystem.isOutside(this.localActor.x, this.localActor.z) ? 1 : 0) : 0,
          botCount,
          botRoles: botRolesStr,
          energyBuffSec: Number((this.localActor?.energyBuffTimer ?? 0).toFixed(1)),
          legSlowActive: (this.localActor?.legSlowTimer ?? 0) > 0 ? 1 : 0,
          lastRecoilKick: Number(this.lastRecoilKick.toFixed(4)),
          grenades: this.localActor?.grenades ?? 0,
          lastFallDamage: this.lastFallDamage,
          lastExplosionDmg: this.lastExplosionDmg,
          downedCount,
          isLocalDowned: this.localActor && this.localActor.alive && this.localActor.reviveState !== 'alive' ? 1 : 0,
          reviveProgress01: Number((this.localActor?.reviveProgress01 ?? 0).toFixed(2)),
          teamPingText: this.teamPingText,
        };
        this.perfFrames = 0;
        this.perfTimeAccum = 0;
      }

      this.simAccum = Math.min(this.simAccum + dt, 0.25);
      while (this.simAccum >= FIXED_DT) {
        this.stepSimulation(FIXED_DT);
        this.simAccum -= FIXED_DT;
      }
      // Sync cannon-es SAPBroadphase world once per frame (<= ~250 broadphase checks)
      for (let i = 0; i < this.actors.length; i++) {
        const ac = this.actors[i];
        if (ac.alive) {
          this.physicsWorld.syncActor(ac.id, ac.x, ac.y, ac.z, 0.44, ac.prone ? 0.65 : ac.crouching ? 1.25 : 1.8);
        }
      }
      this.physicsWorld.step(dt);
      this.vfxSystem.update(dt);

      const alpha = this.paused ? 1 : Math.min(1, this.simAccum / FIXED_DT);

      // Interpolate visual actor transforms + smooth per-frame remote dead-reckoning + skeletal animations
      const nowMs = performance.now();
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        const isRemotePlayer = !a.isLocal && !a.isBot;

        if (isRemotePlayer && a.hasRemoteState && a.alive) {
          const ageSec = Math.min(0.085, Math.max(0, (nowMs - a.remoteLastPacketAtMs) * 0.001));
          const predX = a.remoteTargetX + a.remoteVx * ageSec;
          const predZ = a.remoteTargetZ + a.remoteVz * ageSec;
          const groundAtPred = this.groundHeightAt(predX, predZ, a.remoteTargetY);
          const predY = Math.max(groundAtPred, a.remoteTargetY + a.remoteVy * ageSec * 0.35);

          const posBlend = 1 - Math.exp(-34 * Math.max(dt, 0.001));
          a.x += (predX - a.x) * posBlend;
          a.y += (predY - a.y) * posBlend;
          a.z += (predZ - a.z) * posBlend;
          a.vx = a.remoteVx;
          a.vy = a.remoteVy;
          a.vz = a.remoteVz;
          a.grounded = a.remoteGrounded;
          a.yaw = dampAngle(a.yaw, a.remoteTargetYaw, 30, dt);
          a.visualYaw = dampAngle(a.visualYaw, a.remoteTargetVisualYaw, 30, dt);
          a.pitch = THREE.MathUtils.damp(a.pitch, a.remoteTargetPitch, 28, dt);
          a.renderX = a.x;
          a.renderY = a.y;
          a.renderZ = a.z;
          a.hitProxy.position.set(a.x, a.y + (a.prone ? 0.38 : a.crouching ? 0.74 : 0.96), a.z);

          const rSpeed = Math.hypot(a.remoteVx, a.remoteVz);
          a.rig?.setMoveSpeed?.(rSpeed);
          a.rig?.setProne?.(Boolean(a.prone));
          a.rig?.setAiming?.((a.remoteIsAiming || a.remoteIsFiring) && !a.unarmed);
          if (a.healActive) {
            a.rig?.setJumpPhase?.('none');
            a.rig?.setAnimState('heal');
          } else if (a.activeEmoteId) {
            // preserve emote pose
          } else if (!a.grounded) {
            a.rig?.setJumpPhase?.('airborne');
            a.rig?.setAnimState('jump');
          } else if (a.prone) {
            a.rig?.setJumpPhase?.('none');
            a.rig?.setAnimState('prone');
          } else if (a.crouching) {
            a.rig?.setJumpPhase?.('none');
            a.rig?.setAnimState('crouch');
          } else if (rSpeed > 0.4) {
            a.rig?.setJumpPhase?.('none');
            a.rig?.setAnimState(a.remoteMoveState === 'walk' ? 'walk' : 'run');
          } else if (a.remoteIsFiring) {
            a.rig?.setJumpPhase?.('none');
            a.rig?.setAnimState('fire');
          } else {
            a.rig?.setJumpPhase?.('none');
            a.rig?.setAnimState(a.remoteIsAiming && !a.unarmed ? 'aim' : 'idle');
          }
        } else {
          a.renderX = a.prevX + (a.x - a.prevX) * alpha;
          a.renderY =
            !a.alive && a.corpseTimer > 0.65
              ? a.y - ((Math.min(1.0, a.corpseTimer) - 0.65) / 0.35) * 0.35
              : a.prevY + (a.y - a.prevY) * alpha;
          a.renderZ = a.prevZ + (a.z - a.prevZ) * alpha;
          if (a.isLocal) {
            a.rig?.setAiming?.((this.input.isFiring || this.input.isAiming) && !a.unarmed);
          } else if (a.isBot) {
            const botAiming = a.alive && !a.unarmed && (a.fireCooldown > 0.05 || a.aiAction === 'attack' || a.aiAction === 'snipe');
            a.rig?.setAiming?.(botAiming);
          }
        }

        if (a.nameBar && a.alive && !a.isLocal) {
          const camDist = Math.hypot(
            a.renderX - this.camera.position.x,
            a.renderY + 2.05 - this.camera.position.y,
            a.renderZ - this.camera.position.z,
          );
          const markerScale = THREE.MathUtils.clamp(camDist / 20, 0.95, 9.5);
          a.nameBar.position.set(a.renderX, a.renderY + 2.02 + markerScale * 0.12, a.renderZ);
          a.nameBar.scale.set(markerScale, markerScale * 1.35, markerScale * 0.45);
          a.nameBar.lookAt(this.camera.position);
        }
        if (a.proxyVisual) {
          a.proxyVisual.visible = a.alive || a.corpseTimer < 1.0;
          a.proxyVisual.position.set(a.renderX, a.renderY, a.renderZ);
          _targetQuat.setFromAxisAngle(_upAxis, a.visualYaw);
          a.proxyVisual.quaternion.copy(_targetQuat);
        }
        if (a.rig) {
          if (!a.alive && a.corpseTimer >= 1.0) {
            a.rig.root.visible = false;
          } else {
            a.rig.root.position.set(a.renderX, a.renderY, a.renderZ);
            _targetQuat.setFromAxisAngle(_upAxis, a.visualYaw);
            a.rig.root.quaternion.slerp(_targetQuat, 1 - Math.exp(-20 * Math.max(dt, 0.001)));
            a.rig.setAimPitch(a.pitch);
            a.rig.update(dt, elapsed);
          }
        }
      }

      for (let i = 0; i < this.lootItems.length; i++) {
        const l = this.lootItems[i];
        if (!l.collected) {
          if (!l.weaponPicked) {
            l.weaponGroup.position.y = Math.sin(elapsed * 2.4 + i) * 0.025;
            l.weaponGroup.rotation.y = elapsed * 0.65 + i * 0.4;
          }
          if (!l.utilityPicked) {
            l.utilityGroup.position.y = Math.sin(elapsed * 2.8 + i + 1) * 0.02;
          }
          l.ringMat.opacity = 0.56 + Math.sin(elapsed * 3.4 + i) * 0.16;
        }
      }

      // Smooth Gloo shield pop-in animation (0.18 -> 1.0 over 0.22s)
      for (let i = 0; i < this.glooWalls.length; i++) {
        const gw = this.glooWalls[i];
        if (gw.spawnAge < 0.22) {
          gw.spawnAge = Math.min(0.22, gw.spawnAge + dt);
          const t = gw.spawnAge / 0.22;
          const easeOut = 1 - (1 - t) * (1 - t);
          gw.group.scale.y = 0.18 + 0.82 * easeOut;
        }
      }

      // Age floating damage numbers, headshot markers & directional damage arrows
      for (let i = this.damagePopups.length - 1; i >= 0; i--) {
        this.damagePopups[i].age += dt;
        if (this.damagePopups[i].age >= this.damagePopups[i].ttl) {
          this.damagePopups.splice(i, 1);
        }
      }
      for (let i = this.headshotPopups.length - 1; i >= 0; i--) {
        this.headshotPopups[i].age += dt;
        if (this.headshotPopups[i].age >= this.headshotPopups[i].ttl) {
          this.headshotPopups.splice(i, 1);
        }
      }
      for (let i = this.damageArrows.length - 1; i >= 0; i--) {
        this.damageArrows[i].age += dt;
        if (this.damageArrows[i].age >= this.damageArrows[i].ttl) {
          this.damageArrows.splice(i, 1);
        }
      }

      // Advance flying 3D bullet projectiles along [start -> end] & spawn hit sparks
      for (let i = 0; i < this.bulletPool.length; i++) {
        const b = this.bulletPool[i];
        if (!b.active) continue;
        if (b.firstFramePending) {
          b.firstFramePending = false;
          continue;
        }
        b.traveled += b.speed * dt;
        if (b.traveled >= b.totalDist) {
          b.active = false;
          b.group.visible = false;
          if (!b.spawnedImpact) {
            b.spawnedImpact = true;
            this.spawnImpactSpark(b.end);
          }
        } else {
          b.group.position.copy(b.start).addScaledVector(b.dir, b.traveled);
        }
      }

      // Animate hit spark bursts
      for (let i = 0; i < this.impactPool.length; i++) {
        const sp = this.impactPool[i];
        if (!sp.active) continue;
        sp.age += dt;
        if (sp.age >= sp.ttl) {
          sp.active = false;
          sp.mesh.visible = false;
        } else {
          const t = sp.age / sp.ttl;
          sp.mesh.scale.setScalar(0.8 + t * 1.4);
          sp.mesh.rotation.y += dt * 12;
        }
      }

      // Fade muzzle flash light, star burst & recoil kick smoothly
      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
        this.muzzleFlashLight.intensity = this.muzzleFlashTimer > 0 ? 6.5 : 0;
      }
      if (this.muzzleBurstTimer > 0) {
        this.muzzleBurstTimer = Math.max(0, this.muzzleBurstTimer - dt);
        if (this.muzzleBurstTimer <= 0) {
          this.muzzleBurstMesh.visible = false;
        }
      }
      this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 18, dt);

      // Update transparent Gloo Wall ghost preview (cached raycast only when moved/rotated/gloo changed!)
      if (this.glooPreviewActive && this.localActor?.alive) {
        const la = this.localActor;
        const pKey = `${Math.round(la.x * 16)},${Math.round(la.y * 16)},${Math.round(la.z * 16)},${Math.round(la.yaw * 40)},${this.glooWalls.length}`;
        if (pKey !== this.lastPreviewKey) {
          this.lastPreviewKey = pKey;
          this.glooPreviewTransform = this.computeGlooPlacement(la);
        }
        const spot = this.glooPreviewTransform;
        this.glooPreviewGroup.visible = true;
        this.glooPreviewGroup.position.set(spot.x, spot.y, spot.z);
        this.glooPreviewGroup.rotation.y = spot.yaw;
        const pulse = 0.4 + Math.sin(elapsed * 6.5) * 0.08;
        this.glooPreviewBodyMat.opacity = pulse;
        this.glooPreviewBodyMat.color.set(spot.clamped ? '#2c2c34' : '#1b160a');
        this.glooPreviewBodyMat.emissive.set(spot.clamped ? '#52525b' : '#8c6d1f');
        this.glooPreviewTrimMat.color.set(spot.clamped ? '#e5e5e5' : '#f2cf66');
        this.glooPreviewTrimMat.emissive.set(spot.clamped ? '#d4d4d8' : '#f2cf66');
      } else {
        this.glooPreviewGroup.visible = false;
      }

      // Independent Third-Person Follow Camera / Telescopic Scope / Spectator Camera
      let camTargetActor = this.localActor;
      let isSpectating = false;
      if (!camTargetActor || !camTargetActor.alive) {
        const alive = this.actors.filter((a) => a.alive);
        if (alive.length > 0) {
          camTargetActor = alive[this.spectateIndex % alive.length];
          isSpectating = true;
        }
      }
      this.lastCamTargetActor = camTargetActor;
      this.lastIsSpectating = isSpectating;

      const activeWeapon = WEAPON_CATALOG[this.localActor?.weaponIndex ?? 0] ?? WEAPON_CATALOG[0];
      if (camTargetActor) {
        const aim = this.input.isAiming && !isSpectating;
        if (this.localActor?.rig) {
          this.localActor.rig.root.visible = this.localActor.alive
            ? true
            : this.localActor.corpseTimer < 1.0;
        }
        if (this.localActor?.proxyVisual) {
          this.localActor.proxyVisual.visible = this.localActor.alive
            ? true
            : this.localActor.corpseTimer < 1.0;
        }
        const cols = this.fillColliderScratch();
        const halfX = this.builtMap.def.arenaHalfX ?? this.builtMap.def.arenaHalfSize - 1;
        const halfZ = this.builtMap.def.arenaHalfZ ?? this.builtMap.def.arenaHalfSize - 1;
        this.cameraController.update(
          this.camera,
          {
            id: camTargetActor.id,
            x: camTargetActor.renderX,
            y: camTargetActor.renderY,
            z: camTargetActor.renderZ,
            yaw: camTargetActor.yaw,
            pitch: camTargetActor.pitch,
            crouching: camTargetActor.crouching,
          },
          {
            isAiming: aim,
            isSpectating,
            scopeFov: activeWeapon.scopeFov,
            arenaHalfX: halfX,
            arenaHalfZ: halfZ,
            colliders: cols,
            floorYAtCam: this.groundHeightAt(
              camTargetActor.renderX,
              camTargetActor.renderZ,
              camTargetActor.renderY,
            ),
            strideBobPhase: this.strideBobPhase,
            strideBobAmp: this.strideBobAmp,
          },
          dt,
        );
        // Scale fog density dynamically with scope zoom so distant enemies remain crystal clear
        if (this.scene.fog instanceof THREE.FogExp2 && this.baseFogDensity > 0) {
          this.scene.fog.density =
            this.baseFogDensity * THREE.MathUtils.clamp(this.camera.fov / 54, 0.22, 1.0);
        }
        // Keep directional sunLight static for baked shadow maps (zero per-frame shadow thrash)
        this.camera.updateWorldMatrix(true, false);
      }

      // Instant 45Hz PeerJS real-time transform sync when moving/aiming/firing (75ms idle keepalive)
      this.netTimer += dt;
      const isLocalActive = Boolean(
        this.localActor &&
          (Math.hypot(this.localActor.vx, this.localActor.vz) > 0.15 ||
            !this.localActor.grounded ||
            this.input.isFiring ||
            this.input.isAiming),
      );
      const netInterval = isLocalActive ? 0.022 : 0.075;
      if (this.netTimer >= netInterval && this.localActor && this.cfg.onSendTransform) {
        this.netTimer = 0;
        this.sendLocalTransformSnapshot();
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
        this.lastMinimapCrates =
          this.cfg.mapId === 'battle_island'
            ? []
            : this.lootItems.map((l) => ({ x: l.x, z: l.z, opened: l.collected }));
        this.lastMinimapGloo = this.glooWalls.map((g) => ({ x: g.x, z: g.z, yaw: g.yaw, team: g.team }));
      }

      // Adaptive HUD snapshot rate: crisp 20Hz during combat popups, light 11Hz during routine movement
      const hudInterval =
        this.damagePopups.length > 0 || this.headshotPopups.length > 0 || this.input.isFiring
          ? 0.05
          : 0.09;
      this.hudTimer += dt;
      if (this.hudTimer >= hudInterval && this.localActor) {
        this.hudTimer = 0;
        this.pushHudSnapshot(camTargetActor, isSpectating);
      }

      // Drift sky dome texture & 3D volumetric cloud clusters cleanly
      this.builtMap.update?.(elapsed);
      this.sceneEnv.update(this.camera);

      this.postFx.render(dt);
    };

    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      let timerId: number | null = null;
      const scheduleNext = () => {
        if (this.disposed) return;
        const fence = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        if (fence) {
          gl.flush();
          const poll = () => {
            if (this.disposed) {
              gl.deleteSync(fence);
              return;
            }
            const status = gl.clientWaitSync(fence, 0, 0);
            if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED || status === gl.WAIT_FAILED) {
              gl.deleteSync(fence);
              timerId = window.setTimeout(() => {
                if (!this.disposed) {
                  tick();
                  scheduleNext();
                }
              }, 80);
            } else {
              timerId = window.setTimeout(poll, 16);
            }
          };
          timerId = window.setTimeout(poll, 16);
        } else {
          timerId = window.setTimeout(() => {
            if (!this.disposed) {
              tick();
              scheduleNext();
            }
          }, 95);
        }
      };
      this.disposables.push({
        dispose: () => {
          if (timerId !== null) window.clearTimeout(timerId);
        },
      });
      tick();
      scheduleNext();
    } else {
      this.renderer.setAnimationLoop(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    for (const a of this.actors) {
      if (a.proxyVisual) {
        this.scene.remove(a.proxyVisual);
        a.proxyVisual.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of ms) m.dispose();
          }
        });
        a.proxyVisual = undefined;
      }
      a.rig?.dispose();
    }
    for (const b of this.bulletPool) {
      this.scene.remove(b.group);
    }
    for (const sp of this.impactPool) {
      this.scene.remove(sp.mesh);
    }
    this.scene.remove(this.muzzleBurstMesh);
    this.bulletGoldMat.dispose();
    this.bulletWhiteMat.dispose();
    this.bulletTrailGoldMat.dispose();
    this.bulletTrailWhiteMat.dispose();
    this.impactSparkMat.dispose();
    this.clearGlooWalls();
    this.clearActiveGrenades();
    this.sharedGrenadeBodyGeo.dispose();
    this.sharedGrenadePinGeo.dispose();
    this.sharedGrenadeLedGeo.dispose();
    this.sharedGrenadeBodyMat.dispose();
    this.zoneSystem.dispose();
    this.vfxSystem.dispose();
    this.scene.remove(this.glooPreviewGroup);
    this.scene.remove(this.muzzleFlashLight);
    this.glooPreviewBodyMat.dispose();
    this.glooPreviewTrimMat.dispose();
    this.sharedGlooBodyGeo.dispose();
    this.sharedGlooCrestGeo.dispose();
    this.sharedGlooBandGeo.dispose();
    this.builtMap.dispose();
    this.sharedHitGeo.dispose();
    this.sharedHitMat.dispose();
    if (this.redCubeMeshes) {
      this.scene.remove(this.redCubeMeshes.alpha, this.redCubeMeshes.bravo);
      this.redCubeMeshes.alpha.geometry.dispose();
      this.redCubeMeshes.bravo.geometry.dispose();
      this.redCubeMeshes = null;
    }
    for (const m of this.redCubeMaterials) m.dispose();
    this.redCubeMaterials = [];
    for (const d of this.disposables) d.dispose();
    this.combatCollision.dispose();
    this.physicsWorld.dispose();
    this.postFx.dispose();
    this.sceneEnv.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
