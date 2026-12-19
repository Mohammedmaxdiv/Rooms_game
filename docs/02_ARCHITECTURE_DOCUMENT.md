# وثيقة المعمارية الكاملة (Architecture Document) — ROOM GAMES
**الهدف:** تحديد طبقات النظام، مسؤولية كل طبقة، عقود الاتصال بينها، مسار بناء APK، وإدارة صلاحيات Android، مع ضمان قابلية التوسع إلى Windows مستقبلاً.

---

## 1. النظرة المعمارية الشاملة (High-Level Layered Architecture)
تعتمد **ROOM GAMES** على معمارية معيارية مفصولة الطبقات (**Decoupled Modular Architecture**) تمنع تداخل منطق العرض مع محاكاة الفيزياء أو الشبكة أو استدعاءات نظام التشغيل:

```
┌────────────────────────────────────────────────────────────────────────┐
│                       1. Presentation & UI Layer                       │
│         React + TypeScript + Tailwind CSS (RTL/LTR, 20 Screens)        │
│               HUD, HUD Editor, Menus, Room Browser, Store              │
└───────────────────────────────┬────────────────────────────────────────┘
                                │ State Subscriptions (Throttled 10–30Hz)
                                ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      2. Client Game Core & 3D Engine                   │
│       Three.js (WebGL2) + Simulation Client + Input/Multi-touch        │
│         Prediction/Interpolation, Audio Engine, Local Bots AI          │
└───────────┬───────────────────────────────────────────┬────────────────┘
            │ Local WebSocket / Voice Stream            │ Capacitor Bridge
            ▼                                           ▼
┌───────────────────────────────┐     ┌──────────────────────────────────┐
│  3. Authoritative Game Server │     │  4. Native Platform Layer        │
│   (Runs ONLY on Host Device)  │◄───►│  Capacitor + Kotlin Android      │
│  Match State, Physics, Bots,  │     │  Foreground Service, UDP         │
│  Loot, Zone, Rounds, Snapshot │     │  Discovery, MulticastLock,       │
└───────────────────────────────┘     │  Native Recorder, SQLite, Perms  │
                                      └──────────────────────────────────┘
```

---

## 2. توزيع المسؤوليات الدقيق عبر الطبقات

### أ. ما يعمل داخل React + TypeScript (طبقة الواجهة والإدارة)
- إدارة التنقل بين الشاشات العشرين (Menus, Lobby, Settings, Locker, Store, Profile, Host Dashboard).
- تعدد اللغات واتجاه النص (`dir="rtl"` للعربية و`dir="ltr"` للإنجليزية) وحفظ التفضيلات.
- **طبقة HUD والعرض الفوري:** رسم عناصر HUD فوق لوحة Three.js (`Canvas`) باستخدام تخطيطات قابلة للتخصيص، مع تحديثات منخفضة التكلفة (Throttled UI updates) مثل تحديث الخريطة المصغرة عند `10 Hz` ومؤشرات الصحة والذخيرة عند التغير فقط لتجنب إعادة تصيير React (Re-renders) كل إطار.
- **محرر HUD:** واجهة السحب وتغيير الحجم والشفافية وفحص التداخل وحفظ التخطيطات في التخزين المحلي.
- قراءة وكتابة البيانات الوصفية عبر طبقة تجريد التخزين (`StorageAdapter`).

### ب. ما يعمل داخل Three.js + WebGL2 (محرك اللعب والعميل)
- تهيئة المشهد ثلاثي الأبعاد (`WebGLRenderer` يستهدف WebGL2)، إدارة الإضاءة، السماء، الظلال المحدودة أو المخبوزة (Baked/Lightmapped)، والخرائط الأربع (`White Room`, `Small Island`, `Tower Room`, `Jungle Ruins`).
- **فصل المحاكاة عن الرسم:**
  - حلقة عرض مرنة (`requestAnimationFrame`) مع **Delta Time** محصور (`clamped dt`) لتلافي القفزات الفيزيائية عند الهبوط المفاجئ في الإطارات.
  - استيفاء مواقع اللاعبين والكيانات (`Entity Interpolation`) بناءً على حزم السيرفر الواردة بمعدل `20 Hz`.
- إدارة الكاميرا من منظور الشخص الثالث (TPS) مع كشف تصادم الكاميرا بالجدران (Camera Raycast/Spring Arm) وتعديل مجال الرؤية (FOV) عند تغيير اتجاه الشاشة (Portrait/Landscape).
- إدارة الإدخال باللمس المتعدد (`PointerEvents` مع تتبع `pointerId` مستقل لكل إصبع).
- تجميع الكائنات (`Object Pooling`) للمقذوفات، مؤثرات الإطلاق، حطام Gloo Wall، ومؤشرات الضرر.

### ج. ما يعمل داخل سيرفر الغرفة (Authoritative Local Server)
- **توضيح معماري حاسم (مكان تشغيل السيرفر):**
  في تطبيق Capacitor على Android، يتعرض WebView للإيقاف/التعليق (`onPause` / WebView Throttling) عند خروج المضيف من واجهة اللعبة أو إقفال الشاشة. وبما أن المتطلب الإلزامي ينص على: *"يجب أن يستمر السيرفر بالعمل عندما يغادر المضيف واجهة اللعبة، باستخدام Android Foreground Service"*، فإن هناك خيارين معماريين رئيسيين:
  1. **الخيار المعماري الموصى به (Native Kotlin Authoritative Server داخل Foreground Service):** تشغيل سيرفر WebSocket + UDP Discovery + حلقة المحاكاة (30 Hz) أو على الأقل ترحيل الحالة والمنطق الحرج داخل **Kotlin Foreground Service** (على خيط خلفي مخصص `Executor/Coroutine`)، بحيث لا يتوقف السيرفر إطلاقاً إذا خفض النظام أولوية WebView أو أغلق المستخدم واجهة اللعبة مؤقتاً، مع اتصال عميل المضيف نفسه بالسيرفر عبر `ws://127.0.0.1:<port>`.
  2. **الخيار البديل (Node.js/JS Engine داخل عملية خلفية أو WebView + WakeLock):** يتطلب تضمين بيئة تشغيل JS إضافية ثقيلة (تزيد حجم APK وتخالف قاعدة *"لا تضف مكتبات ثقيلة بلا مبرر"*) أو يعتمد على بقاء WebView حياً وهو أمر غير مضمون على هواتف الشركات المصنعة (Xiaomi/Samsung/Oppo) عند الخروج من التطبيق.
  - **القرار المقترح (بانتظار اعتماد المستخدم في وثيقة القرارات):** بناء **سيرفر الغرفة والـ WebSocket ومحرك الحالة الأساسي (30 Hz)** بلغة **Kotlin** داخل `Foreground Service` مع واجهة برمجية واضحة (`GameServerEngine`)، مع مشاركة توصيفات الخرائط والتصادمات (`Collision Maps JSON`) من حزمة الأصول المشتركة بين Three.js وKotlin، لضمان استمرارية حقيقية بنسبة 100% عند الخروج من الواجهة وتفادي تضخيم APK.

### د. ما يعمل داخل Kotlin Android Bridge وForeground Service
1. **إدارة دورة حياة السيرفر الخلفي:** `RoomHostForegroundService` مع إشعار مستمر (`Ongoing Notification`) يوضح حالة الغرفة وزر العودة أو الإغلاق السريع.
2. **اكتشاف الغرف المحلية (UDP Broadcast / Multicast):**
   - استخدام `WifiManager.MulticastLock` و`WifiManager.WifiLock`.
   - استخراج عنوان IP المحلي الفعلي للشبكة (`wlan0` / `ap0`) مع التحقق من وجود اتصال Wi-Fi أو Hotspot فعال.
3. **قناة الصوت المحلي (Local UDP Voice Transport + AudioRecord/AudioTrack):** معالجة التقاط الصوت وتشغيله أو تمريره بزمن تأخير منخفض جداً.
4. **التسجيل المحلي للشاشة واللعب (MediaProjection / MediaCodec أو Canvas+Audio Capture):** تسجيل منظور اللاعب فقط محلياً مع دعم الإيقاف المؤقت (`pause()` / `resume()` في API 24+) والحفظ في التخزين المحلي للتطبيق أو المعرض حسب صلاحيات التخزين.
5. **قاعدة البيانات المحلية (SQLite Native Plugin):** تخزين دائم آمن وسريع لا يتأثر بمسح ذاكرة التخزين المؤقت للمتصفح/WebView.

---

## 3. كيفية تواصل الطبقات (Inter-Layer Communication)

| المسار | البروتوكول / الآلية | البيانات المتبادلة | التردد / الطبيعة |
| :--- | :--- | :--- | :--- |
| **React ↔ Three.js** | `EventBus` خفيف + مخزن حالة قابل للقراءة (`Ref/Store`) | أوامر HUD (تحرك، إطلاق، تبديل سلاح، Gloo Wall) وبيانات العرض (الصحة، المؤقت، الرادار). | أوامر فورية؛ قراءة HUD عند `10–20 Hz` |
| **Three.js / Client ↔ Local Server** | **WebSocket محلي** (`ws://<host-ip>:<port>`) بصيغة ثنائية مضغوطة (Binary ArrayBuffer / MessagePack أو JSON مضغوط) | مدخلات اللاعب (`InputPacket`)، ولقطات الحالة (`StateSnapshot`)، أحداث الجولة، اللوت، حالة الفريق. | مدخلات عند تغيرها/حتى `30 Hz`؛ بث الحالة `20 Hz` |
| **React/Three.js ↔ Kotlin Bridge** | **Capacitor Plugin Bridge** (`@CapacitorPlugin`) | بدء/إيقاف `ForegroundService`، بدء/إيقاف UDP Discovery، قراءة IP/Port، التحكم بالتسجيل، استعلامات SQLite، طلب الصلاحيات. | عند الحدث (`Async Promise` + `Plugin Listeners`) |
| **Client Audio ↔ Host Audio Relay** | **UDP Socket محلي** (مفصول عن WebSocket) | حزم صوت مضغوطة (Opus/PCM Frames) مع معرف المرسل ووضع الصوت (`Listen`/`Talk`). | مستمر منخفض التأخير (~20ms frames) |

---

## 4. التخزين المحلي: SQLite مقابل IndexedDB
- **SQLite (عبر Capacitor SQLite Plugin على Android):**
  - **المستخدم لـ:** الملف الشخصي، الإحصائيات، المخزون والمظاهر المملوكة، العملات المحلية، إعدادات الصوت والحساسية، تخطيطات HUD المتعددة، البيانات المرجعية للأسلحة والخرائط، وسجلات المقاطع المسجلة محلياً.
  - **السبب:** ثبات أعلى على Android، عدم تأثره بسياسات إخلاء التخزين (`Eviction`) الخاصة بـ WebView، ودعم الاستعلامات العلائقية والنسخ الاحتياطي المحلي.
- **IndexedDB (كطبقة تجريد للويب/التطوير وWindows مستقبلاً أو كـ Cache مؤقت):**
  - **المستخدم لـ:** تخزين الأصول المفكوكة مؤقتاً (إن لزم)، أو التطوير والاختبار على المتصفح، مع إبقاء واجهة `StorageRepository` موحدة (`SQLiteAdapter` على Android و`IndexedDBAdapter` على المتصفح/Desktop).

---

## 5. مسار بناء APK والتعامل مع الصلاحيات
### أ. مسار بناء APK المستقبلي (عند البدء بالتنفيذ)
1. تجميع الواجهة ومحرك Three.js والأصول المحلية عبر `Vite` إلى مجلد `dist/` (مضمن بالكامل محلياً دون أي روابط CDN خارجية).
2. مزامنة الحزمة مع مشروع Android عبر `Capacitor` (`npx cap sync android`).
3. بناء حزمة Kotlin Native (Plugin + Foreground Service + Local Server + UDP/Voice + Recorder).
4. تغليف الأصول الكبيرة (نماذج 3D، خامات KTX2، صوتيات) داخل `android/app/src/main/assets` مع التحقق من حجم APK.
5. التوقيع الرقمي وبناء Debug/Release APK عبر Gradle.

### ب. مصفوفة الصلاحيات المطلوبة على Android (Android Permissions)
| الصلاحية | الغرض | متى تُطلب؟ | سلوك الرفض (Graceful Degradation) |
| :--- | :--- | :--- | :--- |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` | فتح WebSocket المحلي وقراءة عنوان IP المحلي. | تلقائية (Normal Permissions) | — |
| `CHANGE_WIFI_MULTICAST_STATE` | تفعيل `MulticastLock` لاكتشاف الغرف عبر UDP. | تلقائية في Manifest | عند تعذر الاكتشاف، يوجّه المستخدم للإدخال اليدوي عبر IP/Port. |
| `FOREGROUND_SERVICE` و`FOREGROUND_SERVICE_DATA_SYNC` / `CONNECTED_DEVICE` (Android 14+) | إبقاء سيرفر الغرفة حياً عند الخروج من الواجهة. | في Manifest + إشعار مستمر | تحذير المضيف بأن إيقاف الإشعار يغلق الغرفة. |
| `POST_NOTIFICATIONS` (Android 13+) | عرض إشعار الخدمة المستمرة للسيرفر والتسجيل. | عند إنشاء أول غرفة | يستمر السيرفر بالعمل تقنياً، مع تنبيه المضيف باحتمال تقييد النظام للخدمة. |
| `RECORD_AUDIO` | إرسال صوت اللاعب في أوضاع `Talk Only` و`Listen and Talk` وتسجيل الصوت مع الفيديو. | فقط عند تفعيل الميكروفون أو بدء التسجيل | إتاحة وضع `Listen Only` تلقائياً ومنع `Talk` برسالة واضحة. |
| `FOREGROUND_SERVICE_MEDIA_PROJECTION` (Android 14+) / `MediaProjection` Consent | التقاط منظور اللاعب للتسجيل المحلي عند ضغط Record. | فقط عند ضغط زر Record | إلغاء التسجيل دون التأثير على المباراة. |
| `WAKE_LOCK` | منع خمول المعالج أثناء استضافة المباراة فقط. | يُمسك أثناء وجود غرفة نشطة ويُحرر فوراً عند إغلاقها | — |

---

## 6. الجاهزية لنسخة Windows مستقبلاً
لجعل نسخة Windows ممكنة دون إعادة كتابة التطبيق:
1. عزل استدعاءات Android في واجهة TypeScript موحدة (`PlatformBridge`).
2. كتابة منطق قواعد اللعبة والمحاكاة وبنية الحزم (`Protocol Specs`) بصيغة قياسية قابلة للتنفيذ في بيئة Desktop (مثل Electron/Tauri مع سيرفر Node/Rust محلي يطبق نفس بروتوكول WebSocket وUDP Discovery).
3. بقاء Three.js وReact وCSS ومخطط البيانات مشتركة بنسبة تفوق 85%.
