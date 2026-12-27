import { WeaponSlotId } from '../../shared/types/lobby';
import { WeaponDef } from '../../systems/weapons/weaponCatalog';

export type ShopWeaponTab = 'all' | 'sniper' | 'short' | 'long';

export interface RoundShopWeapon {
  id: string;
  nameAr: string;
  nameEn: string;
  classLabelAr: string;
  classLabelEn: string;
  tab: Exclude<ShopWeaponTab, 'all'>;
  damage: number;
  fireRate: number;
  magSize: number;
  range: number;
  armorPenPct: number;
  ttkSec?: number;
  price: number;
  noteAr: string;
  noteEn: string;
  catalogId: WeaponDef['id'];
  slotId: WeaponSlotId;
  builtinScope?: '2x' | '4x' | '8x';
  isRareLobbyWeapon?: boolean;
  breaksGloo?: boolean;
}

/**
 * Exact 22 Round Shop weapons specified by the player,
 * mapped cleanly onto our verified PBR 3D weapon GLBs & WEAPON_CATALOG slots.
 */
export const ROUND_SHOP_WEAPONS: RoundShopWeapon[] = [
  {
    id: 'ump',
    nameAr: 'UMP',
    nameEn: 'UMP',
    classLabelAr: 'SMG',
    classLabelEn: 'SMG',
    tab: 'short',
    damage: 50,
    fireRate: 74,
    magSize: 30,
    range: 37,
    armorPenPct: 63,
    ttkSec: 0.28,
    price: 500,
    noteAr: 'ثابت ودقيق • اختراق درع 63% • TTK 0.28s',
    noteEn: 'Stable SMG • 63% Armor Pen • 0.28s TTK',
    catalogId: 'mp5a5',
    slotId: 'mp5a5',
  },
  {
    id: 'groza',
    nameAr: 'Groza',
    nameEn: 'Groza',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 61,
    fireRate: 58,
    magSize: 30,
    range: 77,
    armorPenPct: 28,
    price: 1100,
    noteAr: 'ثابت وقوي',
    noteEn: 'Stable & high damage',
    catalogId: 'scarl',
    slotId: 'scarl',
  },
  {
    id: 'desert_eagle',
    nameAr: 'نسر الصحراء Desert Eagle',
    nameEn: 'Desert Eagle',
    classLabelAr: 'مسدس',
    classLabelEn: 'Pistol',
    tab: 'short',
    damage: 90,
    fireRate: 33,
    magSize: 7,
    range: 74,
    armorPenPct: 45,
    price: 400,
    noteAr: 'قوي شديد، ينهي الخصم النوك بطلقة في الرأس',
    noteEn: 'One-tap finisher on headshot',
    catalogId: 'm1911',
    slotId: 'm1911',
  },
  {
    id: 'm16',
    nameAr: 'السكستين M16',
    nameEn: 'M16',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 48,
    fireRate: 62,
    magSize: 30,
    range: 68,
    armorPenPct: 20,
    price: 700,
    noteAr: 'ثابت ودقيق، ارتداد خفيف، مناسب للمسافات المتوسطة',
    noteEn: 'Low recoil, accurate mid-range',
    catalogId: 'm4a1',
    slotId: 'm4a1',
  },
  {
    id: 'ak47',
    nameAr: 'الكلاش AK47',
    nameEn: 'AK47',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 61,
    fireRate: 56,
    magSize: 30,
    range: 72,
    armorPenPct: 26,
    price: 850,
    noteAr: 'ضرر عالي، ارتداد قوي للرش المتقطع',
    noteEn: 'High damage burst rifle',
    catalogId: 'ar_heavy',
    slotId: 'ar_heavy',
  },
  {
    id: 'mp40',
    nameAr: 'MP40',
    nameEn: 'MP40',
    classLabelAr: 'SMG',
    classLabelEn: 'SMG',
    tab: 'short',
    damage: 48,
    fireRate: 83,
    magSize: 20,
    range: 23,
    armorPenPct: 0,
    ttkSec: 0.31,
    price: 650,
    noteAr: 'أسرع معدل إطلاق في اللعبة • يذوب القريب • TTK 0.31s',
    noteEn: 'Fastest fire rate • 0.31s TTK',
    catalogId: 'tactical_smg',
    slotId: 'smg',
  },
  {
    id: 'm1887',
    nameAr: 'M1887',
    nameEn: 'M1887',
    classLabelAr: 'شوتقن',
    classLabelEn: 'Shotgun',
    tab: 'short',
    damage: 100,
    fireRate: 33,
    magSize: 2,
    range: 20,
    armorPenPct: 54,
    price: 900,
    noteAr: 'ملك القريب، طلقتين بس وبيخلص • اختراق درع 54%',
    noteEn: 'Double-barrel king • 54% Armor Pen',
    catalogId: 'shotgun',
    slotId: 'shotgun',
  },
  {
    id: 'awm',
    nameAr: 'AWM',
    nameEn: 'AWM',
    classLabelAr: 'قناصة',
    classLabelEn: 'Sniper',
    tab: 'sniper',
    damage: 90,
    fireRate: 27,
    magSize: 5,
    range: 91,
    armorPenPct: 80,
    price: 1600,
    noteAr: 'ون تاب للرأس، أطول مدى في اللعبة',
    noteEn: 'One-tap headshot, longest range',
    catalogId: 'awm',
    slotId: 'awm',
    builtinScope: '8x',
  },
  {
    id: 'kar98k',
    nameAr: 'Kar98k',
    nameEn: 'Kar98k',
    classLabelAr: 'قناصة',
    classLabelEn: 'Sniper',
    tab: 'sniper',
    damage: 90,
    fireRate: 27,
    magSize: 5,
    range: 84,
    armorPenPct: 68,
    price: 1200,
    noteAr: 'قناصة أرضية، ون تاب للرأس',
    noteEn: 'Ground sniper, one-tap headshot',
    catalogId: 'm24',
    slotId: 'm24',
    builtinScope: '8x',
  },
  {
    id: 'scar',
    nameAr: 'SCAR',
    nameEn: 'SCAR',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 53,
    fireRate: 61,
    magSize: 30,
    range: 60,
    armorPenPct: 22,
    price: 750,
    noteAr: 'ارتداد خفيف، سهل ومتوازن للمبتدئين',
    noteEn: 'Balanced & easy to control',
    catalogId: 'scarl',
    slotId: 'scarl',
  },
  {
    id: 'm4a1',
    nameAr: 'M4A1',
    nameEn: 'M4A1',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 53,
    fireRate: 57,
    magSize: 30,
    range: 79,
    armorPenPct: 24,
    price: 800,
    noteAr: 'أطول مدى في الرشاشات الهجومية',
    noteEn: 'Longest AR range',
    catalogId: 'm4a1',
    slotId: 'm4a1',
  },
  {
    id: 'famas',
    nameAr: 'FAMAS',
    nameEn: 'FAMAS',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 53,
    fireRate: 67,
    magSize: 30,
    range: 70,
    armorPenPct: 22,
    price: 750,
    noteAr: 'يضرب 3 طلقات مع بعض، سريع في الهيدشوت',
    noteEn: '3-round burst headshot machine',
    catalogId: 'assault_rifle',
    slotId: 'ak',
  },
  {
    id: 'woodpecker',
    nameAr: 'Woodpecker',
    nameEn: 'Woodpecker',
    classLabelAr: 'Marksman',
    classLabelEn: 'Marksman',
    tab: 'sniper',
    damage: 85,
    fireRate: 42,
    magSize: 12,
    range: 77,
    armorPenPct: 75,
    price: 1100,
    noteAr: 'يذوب الدروع 75% • ون تاب للرأس',
    noteEn: '75% Armor Pen • One-tap headshot',
    catalogId: 'sniper',
    slotId: 'sniper',
    builtinScope: '4x',
  },
  {
    id: 'spas12',
    nameAr: 'SPAS12',
    nameEn: 'SPAS12',
    classLabelAr: 'شوتقن',
    classLabelEn: 'Shotgun',
    tab: 'short',
    damage: 97,
    fireRate: 42,
    magSize: 5,
    range: 15,
    armorPenPct: 32,
    price: 750,
    noteAr: 'قوي في القريب، بس بطيء شوية',
    noteEn: 'Strong close-range shotgun',
    catalogId: 'shotgun',
    slotId: 'shotgun',
  },
  {
    id: 'm82b',
    nameAr: 'M82B',
    nameEn: 'M82B',
    classLabelAr: 'قناصة',
    classLabelEn: 'Sniper',
    tab: 'sniper',
    damage: 91,
    fireRate: 22,
    magSize: 2,
    range: 85,
    armorPenPct: 88,
    price: 1500,
    noteAr: 'يكسر Gloo Wall • ضرر عالي شديد',
    noteEn: 'Penetrates & shatters Gloo Walls',
    catalogId: 'awm',
    slotId: 'awm',
    builtinScope: '8x',
    breaksGloo: true,
  },
  {
    id: 'ac80',
    nameAr: 'AC80',
    nameEn: 'AC80',
    classLabelAr: 'Marksman',
    classLabelEn: 'Marksman',
    tab: 'sniper',
    damage: 71,
    fireRate: 36,
    magSize: 14,
    range: 61,
    armorPenPct: 48,
    price: 1050,
    noteAr: 'طلقتين متتاليتين بضرر مضاعف • متخصص هيدشوت',
    noteEn: 'Consecutive shots deal bonus damage',
    catalogId: 'm24',
    slotId: 'm24',
    builtinScope: '4x',
  },
  {
    id: 'an94',
    nameAr: 'AN94',
    nameEn: 'AN94',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 60,
    fireRate: 58,
    magSize: 30,
    range: 55,
    armorPenPct: 26,
    price: 800,
    noteAr: 'ضرر عالي في المسافة المتوسطة، ثابت',
    noteEn: 'High stable mid-range damage',
    catalogId: 'ar_heavy',
    slotId: 'ar_heavy',
  },
  {
    id: 'xm8',
    nameAr: 'XM8',
    nameEn: 'XM8',
    classLabelAr: 'رشاش هجومي',
    classLabelEn: 'AR',
    tab: 'long',
    damage: 57,
    fireRate: 60,
    magSize: 25,
    range: 58,
    armorPenPct: 24,
    price: 850,
    noteAr: 'فيه سكوب 2x جاهز جواهو، دقيق شديد',
    noteEn: 'Built-in 2x scope, crisp accuracy',
    catalogId: 'm4a1',
    slotId: 'm4a1',
    builtinScope: '2x',
  },
  {
    id: 'aug',
    nameAr: 'AUG',
    nameEn: 'AUG',
    classLabelAr: 'رشاش هجومي نادر',
    classLabelEn: 'Rare AR',
    tab: 'long',
    damage: 41,
    fireRate: 61,
    magSize: 30,
    range: 56,
    armorPenPct: 24,
    price: 900,
    noteAr: 'نادر، متوازن، ارتداد خفيف',
    noteEn: 'Rare balanced low-recoil rifle',
    catalogId: 'scarl',
    slotId: 'scarl',
    isRareLobbyWeapon: true,
  },
  {
    id: 'm14',
    nameAr: 'M14',
    nameEn: 'M14',
    classLabelAr: 'AR / Marksman',
    classLabelEn: 'AR / Marksman',
    tab: 'long',
    damage: 77,
    fireRate: 43,
    magSize: 15,
    range: 77,
    armorPenPct: 40,
    price: 950,
    noteAr: 'ضرر الطلقة الواحدة عالي، هجين AR وقناصة',
    noteEn: 'High single-shot AR/DMR hybrid',
    catalogId: 'sniper',
    slotId: 'sniper',
  },
  {
    id: 'svd',
    nameAr: 'SVD Dragunov',
    nameEn: 'SVD Dragunov',
    classLabelAr: 'Marksman',
    classLabelEn: 'Marksman',
    tab: 'sniper',
    damage: 89,
    fireRate: 31,
    magSize: 10,
    range: 80,
    armorPenPct: 58,
    price: 1350,
    noteAr: 'سلاح دروب نصف آلي، ضرر رأس وجسم عالي',
    noteEn: 'Airdrop semi-auto marksman',
    catalogId: 'm24',
    slotId: 'm24',
    builtinScope: '4x',
  },
  {
    id: 'sks',
    nameAr: 'SKS',
    nameEn: 'SKS',
    classLabelAr: 'Marksman',
    classLabelEn: 'Marksman',
    tab: 'sniper',
    damage: 82,
    fireRate: 35,
    magSize: 10,
    range: 82,
    armorPenPct: 52,
    price: 1100,
    noteAr: 'فيه سكوب 4x جاهز، سريع في التاب المتتالي',
    noteEn: 'Built-in 4x scope, fast taps',
    catalogId: 'sniper',
    slotId: 'sniper',
    builtinScope: '4x',
  },
];

export interface ShopToolItem {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  price: number;
  icon: 'gloo' | 'medkit' | 'inhaler' | 'repair' | 'frag' | 'smoke' | 'flash' | 'flame' | 'sensor' | 'landmine' | 'decoy';
  accentHex: string;
}

export const SHOP_TOOLS_ITEMS: ShopToolItem[] = [
  { id: 'gloo_wall', nameAr: 'جيلي ثلجي Gloo Wall', nameEn: 'Gloo Wall', descAr: 'حاجز تكتيكي فوري', descEn: 'Instant cover shield', price: 200, icon: 'gloo', accentHex: '#38bdf8' },
  { id: 'medkit', nameAr: 'صندوق علاج Medkit', nameEn: 'Medkit', descAr: 'يرجع 75 HP في 5 ثواني', descEn: 'Restores 75 HP in 5s', price: 150, icon: 'medkit', accentHex: '#22c55e' },
  { id: 'inhaler', nameAr: 'Inhaler', nameEn: 'Inhaler', descAr: 'يرجع HP و EP أثناء الحركة في ثانيتين', descEn: 'Moving HP & EP boost (2s)', price: 120, icon: 'inhaler', accentHex: '#10b981' },
  { id: 'repair_kit', nameAr: 'Repair Kit', nameEn: 'Repair Kit', descAr: 'يصلح الخوذة والسترة 100', descEn: 'Repairs helmet & vest +100', price: 150, icon: 'repair', accentHex: '#fbbf24' },
  { id: 'frag', nameAr: 'قنبلة Frag', nameEn: 'Frag Grenade', descAr: 'انفجار شديد ضد المخبأ', descEn: 'High-damage explosive', price: 200, icon: 'frag', accentHex: '#ef4444' },
  { id: 'smoke', nameAr: 'قنبلة دخان Smoke', nameEn: 'Smoke Grenade', descAr: 'تغطية 25 ثانية', descEn: '25s smoke screen', price: 100, icon: 'smoke', accentHex: '#94a3b8' },
  { id: 'flashbang', nameAr: 'قنبلة ضوئية Flashbang', nameEn: 'Flashbang', descAr: 'تعمي الخصم لحظياً', descEn: 'Blinds nearby enemies', price: 100, icon: 'flash', accentHex: '#fde047' },
  { id: 'flame', nameAr: 'قنبلة نار Flame', nameEn: 'Flame Grenade', descAr: 'منطقة حرق 6 ثواني', descEn: '6s burning zone', price: 250, icon: 'flame', accentHex: '#f97316' },
  { id: 'sensor', nameAr: 'قنبلة سينسور Sensor', nameEn: 'Sensor Grenade', descAr: 'يكشف 10 متر لمدة 3 ثواني', descEn: 'Reveals 10m radius (3s)', price: 200, icon: 'sensor', accentHex: '#06b6d4' },
  { id: 'landmine', nameAr: 'لغم Landmine', nameEn: 'Landmine', descAr: 'كمين متفجر أرضي', descEn: 'Proximity trap', price: 250, icon: 'landmine', accentHex: '#dc2626' },
  { id: 'decoy', nameAr: 'Decoy', nameEn: 'Decoy Grenade', descAr: 'خداع صوتي وبصري للخصم', descEn: 'Fake gunfire lure', price: 120, icon: 'decoy', accentHex: '#a855f7' },
];

export interface ArmorSpec {
  id: string;
  kind: 'helmet' | 'vest' | 'backpack';
  level: 1 | 2 | 3 | 4;
  nameAr: string;
  mitigationPct?: number;
  durability?: number;
  capacity?: number;
  price: number;
}

export const ARMOR_AND_BACKPACK_ITEMS: ArmorSpec[] = [
  { id: 'helmet_1', kind: 'helmet', level: 1, nameAr: 'خوذة Lv1', mitigationPct: 33, durability: 70, price: 200 },
  { id: 'helmet_2', kind: 'helmet', level: 2, nameAr: 'خوذة Lv2', mitigationPct: 45, durability: 155, price: 350 },
  { id: 'helmet_3', kind: 'helmet', level: 3, nameAr: 'خوذة Lv3', mitigationPct: 57, durability: 240, price: 500 },
  { id: 'helmet_4', kind: 'helmet', level: 4, nameAr: 'خوذة Lv4', mitigationPct: 69, durability: 325, price: 750 },
  { id: 'vest_1', kind: 'vest', level: 1, nameAr: 'سترة Lv1', mitigationPct: 33, durability: 190, price: 200 },
  { id: 'vest_2', kind: 'vest', level: 2, nameAr: 'سترة Lv2', mitigationPct: 50, durability: 235, price: 350 },
  { id: 'vest_3', kind: 'vest', level: 3, nameAr: 'سترة Lv3', mitigationPct: 66, durability: 260, price: 500 },
  { id: 'vest_4', kind: 'vest', level: 4, nameAr: 'سترة Lv4', mitigationPct: 70, durability: 290, price: 750 },
  { id: 'bag_1', kind: 'backpack', level: 1, nameAr: 'حقيبة Lv1 (+100)', capacity: 100, price: 150 },
  { id: 'bag_2', kind: 'backpack', level: 2, nameAr: 'حقيبة Lv2 (+200)', capacity: 200, price: 250 },
  { id: 'bag_3', kind: 'backpack', level: 3, nameAr: 'حقيبة Lv3 (+500)', capacity: 500, price: 400 },
];

export const SHOP_ATTACHMENTS = [
  { id: 'muzzle_1', nameAr: 'Muzzle Lv1–3', descAr: 'يزيد المدى والضرر البعيد', price: 180 },
  { id: 'silencer', nameAr: 'Silencer كاتم', descAr: 'يكتم صوت السلاح والموقع', price: 250 },
  { id: 'mag_4', nameAr: 'Magazine Lv1–4', descAr: 'يزيد المخزن وسرعة التلقيم', price: 200 },
  { id: 'grip_3', nameAr: 'Foregrip Lv1–3', descAr: 'يقلل الارتداد العمودي والأفقي', price: 180 },
  { id: 'bipod', nameAr: 'Bipod', descAr: 'ثبات فائق عند الانحناء', price: 180 },
  { id: 'scope_set', nameAr: 'Scope x2 / x4 / x8 / Thermal', descAr: 'مناظير حرارية وبعيدة المدى', price: 250 },
  { id: 'stock_3', nameAr: 'Stock Lv1–3', descAr: 'يقلل الارتداد ويزيد سرعة الحركة', price: 180 },
];

export const SHOP_SPECIAL_MODS = [
  { id: 'mp5_elec', nameAr: 'MP5 Electrical Booster', descAr: 'يرفع معدل إطلاق MP5', price: 350 },
  { id: 'm60_spiral', nameAr: 'M60 Spiral Charger', descAr: 'يزيد الضرر عند الرش', price: 350 },
  { id: 'vss_ripper', nameAr: 'VSS Ripper', descAr: 'نزيف متتالي بعد الإصابة', price: 350 },
  { id: 'm14_rage', nameAr: 'M14 Rage Core', descAr: 'سرعة إطلاق وضربات أقوى', price: 350 },
  { id: 'kar98_bio', nameAr: 'Kar98k Biometric Scope', descAr: 'استهداف ذكي فوري للرأس', price: 400 },
  { id: 'plasma_boost', nameAr: 'Plasma Thermal Boost', descAr: 'يبرد أسرع ويضرب بقوة', price: 350 },
  { id: 'awm_ap', nameAr: 'AWM Armor Piercer', descAr: 'يخترق الدروع بالكامل', price: 450 },
];

export const VENDING_MACHINE_ITEMS = [
  { id: 'vm_woodpecker', nameAr: 'Woodpecker', price: 200, coinLabel: '200 FF' },
  { id: 'vm_m1887', nameAr: 'M1887', price: 200, coinLabel: '200 FF' },
  { id: 'vm_m7', nameAr: 'M7', price: 400, coinLabel: '400 FF' },
  { id: 'vm_hawk', nameAr: 'Hawk', price: 400, coinLabel: '400 FF' },
  { id: 'vm_awm', nameAr: 'AWM', price: 600, coinLabel: '600 FF' },
  { id: 'vm_arsenal_key', nameAr: 'Arsenal Key', price: 700, coinLabel: '600–800 FF' },
  { id: 'vm_lv3_gear', nameAr: 'Helmet / Vest / Backpack Lv3', price: 200, coinLabel: '200 FF' },
];

export const LOADOUT_8_ITEMS = [
  { id: 'bonfire', nameAr: 'Bonfire', descAr: 'يشفي الفريق حول النار' },
  { id: 'summon_airdrop', nameAr: 'Summon Airdrop', descAr: 'استدعاء إنزال جوي' },
  { id: 'resupply_map', nameAr: 'Resupply Map', descAr: 'كشف إمداد نادر' },
  { id: 'armor_crate', nameAr: 'Armor Crate', descAr: 'صندوق درع فوري' },
  { id: 'supply_crate', nameAr: 'Supply Crate', descAr: 'ذخيرة وأدوات' },
  { id: 'leg_pockets', nameAr: 'Leg Pockets (+30)', descAr: '+30 سعة إضافية' },
  { id: 'scan', nameAr: 'Scan', descAr: 'كشف الأعداء القريبين' },
  { id: 'bounty_token', nameAr: 'Bounty / Treasure Map', descAr: 'مكافأة صيد وكنز' },
];

export const SHOP_TIMING = {
  openAtSec: 5,
  durationSec: 30,
  redCubeReleaseSec: 35,
};

export function getHelmetMitigationPct(level: number, thickenerEnabled: boolean): number {
  if (level >= 4) return 69;
  if (level === 3) return thickenerEnabled ? 66 : 55;
  if (level === 2) return 45;
  if (level === 1) return 33;
  return 0;
}

export function getRangeDropOffMultiplier(distanceM: number, enabled: boolean): number {
  if (!enabled) return 1.0;
  if (distanceM < 15) return 1.0;
  if (distanceM <= 40) return 0.9;
  return 0.78;
}
