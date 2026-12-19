# مخطط قاعدة البيانات المحلية (Database Schema) — ROOM GAMES
**محرك التخزين الأساسي على Android:** SQLite (عبر Capacitor SQLite Native Bridge).  
**محرك التخزين البديل للويب/التطوير:** IndexedDB بنفس الكيانات والعقود عبر طبقة `StorageRepository`.

---

## 1. مخطط العلاقات المفاهيمي (ER Overview)
- `player_profile` (1) ──< (N) `player_owned_cosmetics` >── (1) `cosmetics_catalog`
- `player_profile` (1) ──< (N) `hud_layouts`
- `player_profile` (1) ──< (N) `local_recordings`
- `room_presets` (N) ──> (1) `maps_catalog`
- `room_weapon_rules` >── (1) `room_presets` & `weapons_catalog`
- `match_snapshots` (ذاكرة حية + حفظ محلي طارئ للاستعادة)

---

## 2. جداول SQLite التفصيلية (DDL Specification)

### أ. جدول الملف الشخصي والإحصائيات (`player_profile`)
```sql
CREATE TABLE IF NOT EXISTS player_profile (
  player_id TEXT PRIMARY KEY,           -- UUID محلي مُولّد على الجهاز
  display_name TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  local_currency INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  matches_played INTEGER NOT NULL DEFAULT 0,
  eliminations INTEGER NOT NULL DEFAULT 0,
  equipped_character_id TEXT NOT NULL,
  equipped_gloo_skin_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### ب. جدول الإعدادات الشخصية والصوتية (`user_settings`)
```sql
CREATE TABLE IF NOT EXISTS user_settings (
  setting_key TEXT PRIMARY KEY,
  -- أمثلة المفاتيح:
  -- 'language' ('ar' | 'en'), 'orientation_mode' ('auto' | 'landscape' | 'portrait'),
  -- 'graphics_tier' ('low' | 'medium' | 'high'), 'target_fps' ('30' | '60'),
  -- 'voice_mode' ('listen_only' | 'talk_only' | 'listen_and_talk' | 'muted'),
  -- 'mic_activation' ('open' | 'ptt'), 'master_volume', 'sfx_volume', 'voice_volume',
  -- 'camera_sensitivity', 'ads_sensitivity', 'active_hud_layout_id'
  setting_value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### ج. جدول تخطيطات HUD القابلة للتخصيص (`hud_layouts`)
```sql
CREATE TABLE IF NOT EXISTS hud_layouts (
  layout_id TEXT PRIMARY KEY,
  layout_name TEXT NOT NULL,
  orientation TEXT NOT NULL CHECK (orientation IN ('landscape', 'portrait')),
  is_default INTEGER NOT NULL DEFAULT 0,
  elements_json TEXT NOT NULL, -- مصفوفة JSON: { id, xPct, yPct, scale, opacity, visible, anchor }
  updated_at INTEGER NOT NULL
);
```

### د. كتالوج الأسلحة القابل للتوسيع (`weapons_catalog`)
> **ملاحظة:** لا يتم تثبيت قيم إحصائية مخترعة هنا؛ الأعمدة الرقمية (`stats_json`) تبقى مهيأة لاستقبال جدول الإحصائيات المعتمد من المستخدم عند التنفيذ.
```sql
CREATE TABLE IF NOT EXISTS weapons_catalog (
  weapon_id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  category TEXT NOT NULL,               -- e.g., AR, SMG, Shotgun, Sniper, Pistol, Melee
  thumbnail_asset TEXT NOT NULL,
  model_3d_asset TEXT NOT NULL,
  muzzle_fx_asset TEXT NOT NULL,
  fire_sfx_asset TEXT NOT NULL,
  reload_sfx_asset TEXT NOT NULL,
  stats_json TEXT,                      -- NULL أو JSON بعد اعتماد مواصفات الأسلحة من المستخدم
  loot_tier TEXT NOT NULL,              -- فئة الظهور في اللوت
  is_enabled_v1 INTEGER NOT NULL DEFAULT 1
);
```

### هـ. كتالوج المظاهر والسكنات والعملات (`cosmetics_catalog` & `player_owned_cosmetics`)
```sql
CREATE TABLE IF NOT EXISTS cosmetics_catalog (
  cosmetic_id TEXT PRIMARY KEY,
  cosmetic_type TEXT NOT NULL CHECK (
    cosmetic_type IN ('character', 'character_skin', 'weapon_skin', 'gloo_wall_skin')
  ),
  target_ref_id TEXT,                   -- weapon_id أو gloo_base_type_id أو character_id
  base_geometry_id TEXT,                -- لـ Gloo Wall: الشكل الهندسي الثابت لا يتغير بتغير السكن
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  preview_asset TEXT NOT NULL,
  texture_or_material_asset TEXT NOT NULL,
  local_price INTEGER NOT NULL DEFAULT 0, -- بالعملة المحلية فقط (لا مدفوعات حقيقية)
  is_starter INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS player_owned_cosmetics (
  player_id TEXT NOT NULL,
  cosmetic_id TEXT NOT NULL,
  acquired_at INTEGER NOT NULL,
  is_equipped INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, cosmetic_id),
  FOREIGN KEY (player_id) REFERENCES player_profile(player_id) ON DELETE CASCADE,
  FOREIGN KEY (cosmetic_id) REFERENCES cosmetics_catalog(cosmetic_id) ON DELETE CASCADE
);
```

### و. كتالوج الخرائط (`maps_catalog`)
```sql
CREATE TABLE IF NOT EXISTS maps_catalog (
  map_id TEXT PRIMARY KEY,              -- 'white_room', 'small_island', 'tower_room', 'jungle_ruins'
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  description_en TEXT NOT NULL,
  thumbnail_asset TEXT NOT NULL,
  scene_glb_asset TEXT NOT NULL,
  collision_nav_json_asset TEXT NOT NULL, -- ملف التصادم ونقاط البداية واللوت ونقاط الملاحة للبوتات
  supported_modes_json TEXT NOT NULL,   -- '["1v1","2v2","3v3","4v4"]'
  minimap_texture_asset TEXT NOT NULL
);
```

### ز. إعدادات الغرف المحفوظة (`room_presets` & `room_weapon_rules`)
```sql
CREATE TABLE IF NOT EXISTS room_presets (
  preset_id TEXT PRIMARY KEY,
  preset_name TEXT NOT NULL,
  room_name_default TEXT NOT NULL,
  map_id TEXT NOT NULL,
  game_mode TEXT NOT NULL CHECK (game_mode IN ('1v1', '2v2', '3v3', '4v4')),
  has_password INTEGER NOT NULL DEFAULT 0,
  password_hash_local TEXT,             -- تخزين محلي مشفر اختياري للغرفة الخاصة
  round_count INTEGER,                  -- يُحدد بعد قرار المستخدم
  round_duration_sec INTEGER NOT NULL,
  gloo_wall_enabled INTEGER NOT NULL DEFAULT 1,
  gloo_wall_limit INTEGER NOT NULL,
  healing_enabled INTEGER NOT NULL DEFAULT 1,
  loot_mode TEXT NOT NULL,              -- 'random' | 'preset_loadout'
  zone_enabled INTEGER NOT NULL DEFAULT 1,
  airdrop_enabled INTEGER NOT NULL DEFAULT 0,
  bots_fill_empty INTEGER NOT NULL DEFAULT 0,
  bot_difficulty TEXT NOT NULL DEFAULT 'medium',
  spectators_allowed INTEGER NOT NULL DEFAULT 1,
  max_spectators INTEGER,               -- يُحدد بعد قرار المستخدم
  vehicles_enabled INTEGER NOT NULL DEFAULT 0, -- مقفل في v1.0 حتى تنفيذ المركبات
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (map_id) REFERENCES maps_catalog(map_id)
);

CREATE TABLE IF NOT EXISTS room_weapon_rules (
  preset_id TEXT NOT NULL,
  weapon_id TEXT NOT NULL,
  is_allowed INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (preset_id, weapon_id),
  FOREIGN KEY (preset_id) REFERENCES room_presets(preset_id) ON DELETE CASCADE,
  FOREIGN KEY (weapon_id) REFERENCES weapons_catalog(weapon_id) ON DELETE CASCADE
);
```

### ح. بيانات التسجيلات المحلية (`local_recordings`) وتخزين لقطة انتقال المضيف (`host_migration_cache`)
```sql
CREATE TABLE IF NOT EXISTS local_recordings (
  recording_id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  map_id TEXT NOT NULL,
  game_mode TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  resolution TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- تخزين طارئ خفيف في الذاكرة + IndexedDB/SQLite لأحدث Snapshot صالح أثناء المباراة
CREATE TABLE IF NOT EXISTS host_migration_cache (
  room_id TEXT PRIMARY KEY,
  snapshot_seq INTEGER NOT NULL,
  migration_token TEXT NOT NULL,
  snapshot_blob BLOB NOT NULL,
  updated_at INTEGER NOT NULL
);
```

---

## 3. تصميم مخازن IndexedDB المكافئة (للوضع التجريبي على الويب وDesktop مستقبلاً)
اسم قاعدة البيانات: `room_games_local_db` (الإصدار 1)، وتحتوي على `Object Stores` مطابقة تماماً للجداول الثمانية أعلاه مع فهارس:
- `player_profile` (`keyPath: "player_id"`)
- `user_settings` (`keyPath: "setting_key"`)
- `hud_layouts` (`keyPath: "layout_id"`, index `by_orientation`)
- `weapons_catalog` (`keyPath: "weapon_id"`, index `by_category`)
- `cosmetics_catalog` (`keyPath: "cosmetic_id"`, index `by_type`)
- `player_owned_cosmetics` (`keyPath: ["player_id", "cosmetic_id"]`)
- `maps_catalog` (`keyPath: "map_id"`)
- `room_presets` (`keyPath: "preset_id"`)
- `local_recordings` (`keyPath: "recording_id"`, index `by_created_at`)
