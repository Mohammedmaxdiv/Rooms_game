import { Language } from '../types/lobby';

export interface Translations {
  dir: 'rtl' | 'ltr';
  brandLine1: string;
  brandLine2: string;
  designedBy: string;
  designerName: string;
  levelPrefix: string;
  lanConnected: string;
  lanOffline: string;
  lanChecking: string;
  chooseCharacter: string;
  editCharacter: string;
  storeBtn: string;
  inventoryBtn: string;
  statsBtn: string;
  settingsBtn: string;
  resetViewBtn: string;
  exitBtn: string;
  // 3 Main Room Buttons
  createRoomTitle: string;
  createRoomSub: string;
  enterRoomTitle: string;
  enterRoomSub: string;
  joinRoomTitle: string;
  joinRoomSub: string;
  // Auto-entry status
  autoEnteringTitle: string;
  autoScanning: string;
  autoJoining: string;
  autoCreating: string;
  autoFailed: string;
  // Model loading
  loadingModel: string;
  modelErrorTitle: string;
  modelErrorRetry: string;
  webglFallbackTitle: string;
  webglFallbackDesc: string;
  // Common
  close: string;
  cancel: string;
  confirm: string;
  save: string;
  saved: string;
  reset: string;
  refresh: string;
  back: string;
  copy: string;
  copied: string;
  retry: string;
  none: string;
  owned: string;
  equipped: string;
  equip: string;
  buy: string;
  freeStarter: string;
  coins: string;
  gems: string;
  xp: string;
  insufficientCoins: string;
  insufficientGems: string;
  // Customize Character Modal
  customizeTitle: string;
  tabIdentity: string;
  tabOutfits: string;
  tabHair: string;
  playerNameLabel: string;
  playerNamePlaceholder: string;
  avatarLabel: string;
  rifleToggleLabel: string;
  rifleToggleDesc: string;
  hairColorLabel: string;
  visorColorLabel: string;
  hairSupportNoteFull: string;
  hairSupportNoteVisor: string;
  hairSupportNoteLimited: string;
  // Create Room Modal
  createModalTitle: string;
  createModalSub: string;
  roomNameLabel: string;
  roomNamePlaceholder: string;
  roomPasswordLabel: string;
  roomPasswordPlaceholder: string;
  roomPasswordOptional: string;
  modeLabel: string;
  mapLabel: string;
  maxPlayersLabel: string;
  playersWord: string;
  createAndHostBtn: string;
  creatingRoom: string;
  // Join Rooms Screen
  joinScreenTitle: string;
  joinScreenSub: string;
  noRoomsTitle: string;
  noRoomsDesc: string;
  scanningRooms: string;
  joinBtn: string;
  spectateBtn: string;
  fullBadge: string;
  lockedBadge: string;
  openBadge: string;
  inMatchBadge: string;
  hostLabel: string;
  slotsLabel: string;
  manualConnectTitle: string;
  manualHostLabel: string;
  manualPortLabel: string;
  manualConnectBtn: string;
  passwordPromptTitle: string;
  passwordPromptDesc: string;
  wrongPasswordError: string;
  // Room Waiting Lobby
  roomLobbyTitle: string;
  roomCodeLabel: string;
  hostEndpointLabel: string;
  copyInviteBtn: string;
  teamAlpha: string;
  teamBravo: string;
  spectatorsTitle: string;
  emptySlot: string;
  switchTeamBtn: string;
  watchBtn: string;
  readyBtn: string;
  unreadyBtn: string;
  readyBadge: string;
  notReadyBadge: string;
  hostCrownBadge: string;
  kickBtn: string;
  startMatchBtn: string;
  needFullRosterHint: string;
  leaveRoomBtn: string;
  closeRoomBtn: string;
  latencyLabel: string;
  udpActiveLabel: string;
  udpFallbackLabel: string;
  matchReadyNotice: string;
  roomClosedNotice: string;
  kickedNotice: string;
  disconnectedNotice: string;
  // Store Modal
  storeTitle: string;
  storeSub: string;
  storeTabOutfits: string;
  storeTabHair: string;
  storeTabLedger: string;
  ledgerHonestTitle: string;
  ledgerHonestDesc: string;
  ledgerEmpty: string;
  // Inventory Modal
  inventoryTitle: string;
  inventorySub: string;
  invTabCharacters: string;
  invTabOutfits: string;
  invTabHair: string;
  // Stats Modal
  statsTitle: string;
  statsSub: string;
  levelProgressLabel: string;
  levelFormulaNote: string;
  statMatches: string;
  statWins: string;
  statLosses: string;
  statEliminations: string;
  statRoomsCreated: string;
  statRoomsJoined: string;
  achievementsTitle: string;
  recentLedgerTitle: string;
  unlockedBadge: string;
  // Settings Modal
  settingsTitle: string;
  languageLabel: string;
  graphicsLabel: string;
  gfxLow: string;
  gfxMedium: string;
  gfxHigh: string;
  autoRotateLabel: string;
  sfxLabel: string;
  on: string;
  off: string;
  resetDataLabel: string;
  resetDataDesc: string;
  resetDataBtn: string;
  resetConfirmTitle: string;
  resetConfirmDesc: string;
  androidNoteTitle: string;
  androidNoteDesc: string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  ar: {
    dir: 'rtl',
    brandLine1: 'ROOM',
    brandLine2: 'GAMES',
    designedBy: 'Designed by',
    designerName: 'محمد عاصم',
    levelPrefix: 'Lv.',
    lanConnected: 'متصل بالشبكة المحلية',
    lanOffline: 'غير متصل',
    lanChecking: 'جاري فحص الشبكة...',
    chooseCharacter: 'اختر شخصيتك',
    editCharacter: 'تعديل الشخصية',
    storeBtn: 'المتجر',
    inventoryBtn: 'المخزون',
    statsBtn: 'الإحصائيات',
    settingsBtn: 'الإعدادات',
    resetViewBtn: 'إعادة ضبط المنظور',
    exitBtn: 'إعادة العرض',
    createRoomTitle: 'إنشاء غرفة',
    createRoomSub: 'ابدأ سيرفر غرفة جديد',
    enterRoomTitle: 'دخول روم',
    enterRoomSub: 'انضم أو أنشئ سيرفر تلقائياً',
    joinRoomTitle: 'الانضمام لغرفة',
    joinRoomSub: 'ابحث عن غرف موجودة',
    autoEnteringTitle: 'الدخول السريع للغرف',
    autoScanning: 'جاري البحث عن غرف مفتوحة على الشبكة...',
    autoJoining: 'تم العثور على غرفة متاحة، جاري الدخول...',
    autoCreating: 'لا توجد غرف مفتوحة، جاري فتح إعدادات غرفة جديدة...',
    autoFailed: 'تعذر الدخول التلقائي، يمكنك المحاولة مجدداً أو اختيار غرفة يدوياً.',
    loadingModel: 'جاري تحميل النموذج ثلاثي الأبعاد...',
    modelErrorTitle: 'تعذر تحميل النموذج ثلاثي الأبعاد',
    modelErrorRetry: 'إعادة المحاولة',
    webglFallbackTitle: 'العرض ثلاثي الأبعاد غير متاح',
    webglFallbackDesc: 'قد لا يدعم هذا الجهاز تسريع الرسوميات WebGL، لكن يمكنك متابعة إنشاء الغرف والانضمام إليها.',
    close: 'إغلاق',
    cancel: 'إلغاء',
    confirm: 'تأكيد',
    save: 'حفظ',
    saved: 'تم الحفظ',
    reset: 'استعادة الافتراضي',
    refresh: 'تحديث',
    back: 'رجوع',
    copy: 'نسخ',
    copied: 'تم النسخ',
    retry: 'إعادة المحاولة',
    none: 'لا يوجد',
    owned: 'مملوك',
    equipped: 'مُجهز',
    equip: 'تجهيز',
    buy: 'شراء',
    freeStarter: 'أساسي مجاني',
    coins: 'عملات',
    gems: 'جواهر',
    xp: 'خبرة',
    insufficientCoins: 'رصيد العملات غير كافٍ.',
    insufficientGems: 'رصيد الجواهر غير كافٍ.',
    customizeTitle: 'تعديل الشخصية',
    tabIdentity: 'البيانات',
    tabOutfits: 'الملابس',
    tabHair: 'التسريحات',
    playerNameLabel: 'اسم اللاعب المحلي',
    playerNamePlaceholder: 'أدخل اسمك (حد أقصى 18 حرفاً)',
    avatarLabel: 'صورة الحساب',
    rifleToggleLabel: 'إظهار البندقية التكتيكية (GLB)',
    rifleToggleDesc: 'إرفاق نموذج سلاح ثلاثي الأبعاد حقيقي بجانب الشخصية.',
    hairColorLabel: 'لون الشعر / الطيف',
    visorColorLabel: 'لون الإضاءة والحلقة',
    hairSupportNoteFull: 'هذا النموذج يدعم خامة شعر منفصلة تتغير مباشرة.',
    hairSupportNoteVisor: 'هذا النموذج يرتدي خوذة/قناعاً؛ يتم تطبيق اللون على العدسة والحلقة.',
    hairSupportNoteLimited: 'لا يحتوي هذا النموذج على خامة شعر منفصلة؛ ينعكس اللون على إضاءة القاعدة.',
    createModalTitle: 'إنشاء غرفة جديدة',
    createModalSub: 'يتم تسجيل الغرفة فعلياً على سيرفر Express وفتح اتصال WebSocket مباشر.',
    roomNameLabel: 'اسم الغرفة',
    roomNamePlaceholder: 'مثال: ساحة الأبطال',
    roomPasswordLabel: 'كلمة المرور',
    roomPasswordPlaceholder: 'اتركه فارغاً لغرفة مفتوحة',
    roomPasswordOptional: 'اختيارية',
    modeLabel: 'وضع المباراة',
    mapLabel: 'الخريطة',
    maxPlayersLabel: 'الحد الأقصى للاعبين',
    playersWord: 'لاعبين',
    createAndHostBtn: 'إنشاء واستضافة الغرفة',
    creatingRoom: 'جاري إنشاء الغرفة...',
    joinScreenTitle: 'الانضمام لغرفة',
    joinScreenSub: 'الغرف الفعلية المتاحة الآن على السيرفر المحلي أو الشبكة.',
    noRoomsTitle: 'لا توجد غرف نشطة حالياً',
    noRoomsDesc: 'اضغط تحديث لإعادة الفحص أو قم بإنشاء غرفة جديدة ليستضيف جهازك المباراة.',
    scanningRooms: 'جاري البحث عن الغرف...',
    joinBtn: 'انضمام',
    spectateBtn: 'مشاهدة',
    fullBadge: 'مكتملة',
    lockedBadge: 'محمية',
    openBadge: 'مفتوحة',
    inMatchBadge: 'جارية',
    hostLabel: 'المضيف',
    slotsLabel: 'الأماكن المتاحة',
    manualConnectTitle: 'اتصال يدوي عبر IP والمنفذ',
    manualHostLabel: 'عنوان IP أو المضيف',
    manualPortLabel: 'المنفذ',
    manualConnectBtn: 'فحص واتصال',
    passwordPromptTitle: 'غرفة محمية بكلمة مرور',
    passwordPromptDesc: 'أدخل كلمة المرور للانضمام إلى الغرفة.',
    wrongPasswordError: 'كلمة المرور غير صحيحة.',
    roomLobbyTitle: 'صالة انتظار الغرفة',
    roomCodeLabel: 'رمز الغرفة',
    hostEndpointLabel: 'عنوان الاستضافة',
    copyInviteBtn: 'نسخ بيانات الدعوة',
    teamAlpha: 'الفريق ألفا',
    teamBravo: 'الفريق برافو',
    spectatorsTitle: 'المشاهدون',
    emptySlot: 'مكان شاغر',
    switchTeamBtn: 'تبديل الفريق',
    watchBtn: 'الانتقال للمشاهدة',
    readyBtn: 'أنا مستعد',
    unreadyBtn: 'إلغاء الاستعداد',
    readyBadge: 'مستعد',
    notReadyBadge: 'ينتظر',
    hostCrownBadge: 'المضيف',
    kickBtn: 'طرد',
    startMatchBtn: 'بدء المباراة',
    needFullRosterHint: 'يجب اكتمال العدد المطلوب في الفريقين لبدء المباراة.',
    leaveRoomBtn: 'مغادرة الغرفة',
    closeRoomBtn: 'إغلاق الغرفة',
    latencyLabel: 'الاستجابة',
    udpActiveLabel: 'بث UDP نشط على المنفذ',
    udpFallbackLabel: 'الاتصال عبر HTTP/WebSocket على المنفذ 3000',
    matchReadyNotice: 'اكتمل الفريقان وأصبحت الغرفة جاهزة لمرحلة القتال ثلاثي الأبعاد.',
    roomClosedNotice: 'تم إغلاق الغرفة من قِبل المضيف.',
    kickedNotice: 'تم إخراجك من الغرفة من قِبل المضيف.',
    disconnectedNotice: 'انقطع الاتصال بسيرفر الغرفة.',
    storeTitle: 'المتجر والسجل المالي',
    storeSub: 'جميع العناصر مربوطة بأصول محلية حقيقية وأرصدة فعلية تبدأ من الصفر.',
    storeTabOutfits: 'الملابس',
    storeTabHair: 'التسريحات',
    storeTabLedger: 'سجل الأرصدة',
    ledgerHonestTitle: 'نظام الأرصدة النزيه',
    ledgerHonestDesc: 'تبدأ العملات والجواهر بقيمة 0 ولا يتم شحن أرصدة وهمية. تتغير فقط عند تسجيل معاملات فعلية في السجل المحلي.',
    ledgerEmpty: 'لا توجد معاملات مالية مسجلة حتى الآن.',
    inventoryTitle: 'المخزون والشخصيات',
    inventorySub: '8 نماذج ثلاثية الأبعاد حقيقية بصيغتي GLB و VRM محفوظة محلياً داخل المشروع.',
    invTabCharacters: 'الشخصيات (8)',
    invTabOutfits: 'الملابس المملوكة',
    invTabHair: 'التسريحات المملوكة',
    statsTitle: 'الإحصائيات والإنجازات',
    statsSub: 'كل الأرقام تُحسب ديناميكياً من ملف اللاعب المحلي المحفوظ.',
    levelProgressLabel: 'تقدم المستوى',
    levelFormulaNote: 'معادلة المستوى: يبدأ Lv.1 من 0 XP، وكل مستوى L يتطلب 100 + (L-1) × 50 XP.',
    statMatches: 'المباريات',
    statWins: 'الانتصارات',
    statLosses: 'الخسائر',
    statEliminations: 'الإقصاءات',
    statRoomsCreated: 'الغرف المُنشأة',
    statRoomsJoined: 'الغرف المُنضَم إليها',
    achievementsTitle: 'الإنجازات الديناميكية',
    recentLedgerTitle: 'آخر المعاملات',
    unlockedBadge: 'مفتوح',
    settingsTitle: 'الإعدادات',
    languageLabel: 'اللغة',
    graphicsLabel: 'جودة الرسوميات',
    gfxLow: 'منخفضة',
    gfxMedium: 'متوسطة',
    gfxHigh: 'عالية',
    autoRotateLabel: 'تدوير الشخصية تلقائياً',
    sfxLabel: 'المؤثرات الصوتية للواجهة',
    on: 'مفعل',
    off: 'معطل',
    resetDataLabel: 'إعادة تعيين البيانات المحلية',
    resetDataDesc: 'يمسح الاسم والخبرة والأرصدة والإحصائيات والتخصيصات ويعيدها إلى الصفر.',
    resetDataBtn: 'مسح وإعادة الضبط',
    resetConfirmTitle: 'تأكيد مسح البيانات؟',
    resetConfirmDesc: 'سيعود اللاعب إلى Lv.1 برصيد 0 عملات و0 جواهر وتُحذف جميع الإحصائيات المحلية.',
    androidNoteTitle: 'ملاحظة مهمة لنسخة Android',
    androidNoteDesc: 'في متصفح الويب يعمل الاتصال عبر HTTP/WebSocket المحلي على المنفذ 3000. أما استمرار السيرفر في الخلفية أو مع إطفاء الشاشة واكتشاف Wi-Fi الأصلي فيتطلب بناء Android بـ Foreground Service وMulticastLock.',
  },
  en: {
    dir: 'ltr',
    brandLine1: 'ROOM',
    brandLine2: 'GAMES',
    designedBy: 'Designed by',
    designerName: 'Mohammed Asim',
    levelPrefix: 'Lv.',
    lanConnected: 'LAN Connected',
    lanOffline: 'Offline',
    lanChecking: 'Checking LAN...',
    chooseCharacter: 'Choose Character',
    editCharacter: 'Customize',
    storeBtn: 'Store',
    inventoryBtn: 'Inventory',
    statsBtn: 'Stats',
    settingsBtn: 'Settings',
    resetViewBtn: 'Reset View',
    exitBtn: 'Reset View',
    createRoomTitle: 'Create Room',
    createRoomSub: 'Start a new room server',
    enterRoomTitle: 'Enter Room',
    enterRoomSub: 'Auto-join or host a server',
    joinRoomTitle: 'Join Room',
    joinRoomSub: 'Browse active local rooms',
    autoEnteringTitle: 'Quick Room Entry',
    autoScanning: 'Scanning local network for open rooms...',
    autoJoining: 'Open room found, connecting...',
    autoCreating: 'No open rooms found, opening room creation...',
    autoFailed: 'Auto-entry failed. Please retry or select a room manually.',
    loadingModel: 'Loading 3D model...',
    modelErrorTitle: 'Failed to load 3D model',
    modelErrorRetry: 'Retry',
    webglFallbackTitle: '3D viewport unavailable',
    webglFallbackDesc: 'WebGL acceleration is unavailable on this device, but rooms and menus remain active.',
    close: 'Close',
    cancel: 'Cancel',
    confirm: 'Confirm',
    save: 'Save',
    saved: 'Saved',
    reset: 'Reset Default',
    refresh: 'Refresh',
    back: 'Back',
    copy: 'Copy',
    copied: 'Copied',
    retry: 'Retry',
    none: 'None',
    owned: 'Owned',
    equipped: 'Equipped',
    equip: 'Equip',
    buy: 'Buy',
    freeStarter: 'Starter Free',
    coins: 'Coins',
    gems: 'Gems',
    xp: 'XP',
    insufficientCoins: 'Insufficient coins balance.',
    insufficientGems: 'Insufficient gems balance.',
    customizeTitle: 'Customize Character',
    tabIdentity: 'Identity',
    tabOutfits: 'Outfits',
    tabHair: 'Hairstyles',
    playerNameLabel: 'Local Player Name',
    playerNamePlaceholder: 'Enter player name (max 18 chars)',
    avatarLabel: 'Profile Avatar',
    rifleToggleLabel: 'Equip Tactical Rifle (GLB)',
    rifleToggleDesc: 'Attach a real bundled 3D weapon prop beside the character.',
    hairColorLabel: 'Hair / Accent Color',
    visorColorLabel: 'Visor & Pedestal Glow',
    hairSupportNoteFull: 'This model has a dedicated hair material that updates live.',
    hairSupportNoteVisor: 'This model wears a helmet/visor; tint applies to visor and pedestal glow.',
    hairSupportNoteLimited: 'No separate hair material on this rig; color applies to pedestal glow.',
    createModalTitle: 'Create New Room',
    createModalSub: 'Registers a real room on the Express server with live WebSocket sync.',
    roomNameLabel: 'Room Name',
    roomNamePlaceholder: 'e.g. Heroes Arena',
    roomPasswordLabel: 'Password',
    roomPasswordPlaceholder: 'Leave empty for an open room',
    roomPasswordOptional: 'Optional',
    modeLabel: 'Match Mode',
    mapLabel: 'Map',
    maxPlayersLabel: 'Max Players',
    playersWord: 'players',
    createAndHostBtn: 'Create & Host Room',
    creatingRoom: 'Creating room...',
    joinScreenTitle: 'Join Room',
    joinScreenSub: 'Live rooms currently registered on the local server or LAN.',
    noRoomsTitle: 'No Active Rooms Right Now',
    noRoomsDesc: 'Click Refresh to scan again or create a new room to host a match.',
    scanningRooms: 'Scanning rooms...',
    joinBtn: 'Join',
    spectateBtn: 'Spectate',
    fullBadge: 'Full',
    lockedBadge: 'Locked',
    openBadge: 'Open',
    inMatchBadge: 'In Match',
    hostLabel: 'Host',
    slotsLabel: 'Open Slots',
    manualConnectTitle: 'Manual Connect by IP & Port',
    manualHostLabel: 'IP Address / Host',
    manualPortLabel: 'Port',
    manualConnectBtn: 'Check & Join',
    passwordPromptTitle: 'Password Protected Room',
    passwordPromptDesc: 'Enter the room password to join.',
    wrongPasswordError: 'Incorrect password.',
    roomLobbyTitle: 'Room Waiting Lobby',
    roomCodeLabel: 'Room Code',
    hostEndpointLabel: 'Host Address',
    copyInviteBtn: 'Copy Invite Info',
    teamAlpha: 'Team Alpha',
    teamBravo: 'Team Bravo',
    spectatorsTitle: 'Spectators',
    emptySlot: 'Empty Slot',
    switchTeamBtn: 'Switch Team',
    watchBtn: 'Move to Spectate',
    readyBtn: 'Ready Up',
    unreadyBtn: 'Cancel Ready',
    readyBadge: 'Ready',
    notReadyBadge: 'Waiting',
    hostCrownBadge: 'Host',
    kickBtn: 'Kick',
    startMatchBtn: 'Start Match',
    needFullRosterHint: 'Both teams must be filled to start the match.',
    leaveRoomBtn: 'Leave Room',
    closeRoomBtn: 'Close Room',
    latencyLabel: 'Ping',
    udpActiveLabel: 'UDP Broadcast active on port',
    udpFallbackLabel: 'Running over HTTP/WebSocket on port 3000',
    matchReadyNotice: 'Teams are filled and ready for the 3D match stage.',
    roomClosedNotice: 'The host closed the room.',
    kickedNotice: 'You were kicked from the room by the host.',
    disconnectedNotice: 'Disconnected from the room server.',
    storeTitle: 'Store & Balance Ledger',
    storeSub: 'Real local assets backed by honest balances starting at 0.',
    storeTabOutfits: 'Outfits',
    storeTabHair: 'Hairstyles',
    storeTabLedger: 'Ledger',
    ledgerHonestTitle: 'Honest Economy Ledger',
    ledgerHonestDesc: 'Coins and gems start at 0 with zero fake top-ups. Balances change only via real recorded transactions.',
    ledgerEmpty: 'No transactions recorded yet.',
    inventoryTitle: 'Inventory & Characters',
    inventorySub: '8 real locally bundled GLB and VRM 3D character models.',
    invTabCharacters: 'Characters (8)',
    invTabOutfits: 'Owned Outfits',
    invTabHair: 'Owned Hairstyles',
    statsTitle: 'Stats & Achievements',
    statsSub: 'Every figure is computed dynamically from your local saved profile.',
    levelProgressLabel: 'Level Progress',
    levelFormulaNote: 'Level curve: Lv.1 starts at 0 XP; each level L requires 100 + (L-1) × 50 XP.',
    statMatches: 'Matches',
    statWins: 'Wins',
    statLosses: 'Losses',
    statEliminations: 'Eliminations',
    statRoomsCreated: 'Rooms Created',
    statRoomsJoined: 'Rooms Joined',
    achievementsTitle: 'Dynamic Achievements',
    recentLedgerTitle: 'Recent Transactions',
    unlockedBadge: 'Unlocked',
    settingsTitle: 'Settings',
    languageLabel: 'Language',
    graphicsLabel: 'Graphics Tier',
    gfxLow: 'Low',
    gfxMedium: 'Medium',
    gfxHigh: 'High',
    autoRotateLabel: 'Auto-rotate character',
    sfxLabel: 'UI Sound Effects',
    on: 'On',
    off: 'Off',
    resetDataLabel: 'Reset Local Data',
    resetDataDesc: 'Clears name, XP, balances, stats, and customizations back to zero.',
    resetDataBtn: 'Clear & Reset',
    resetConfirmTitle: 'Reset all local data?',
    resetConfirmDesc: 'Returns player to Lv.1 with 0 coins, 0 gems, and cleared local stats.',
    androidNoteTitle: 'Android Hosting Note',
    androidNoteDesc: 'In the web app, multiplayer runs over local HTTP/WebSocket on port 3000. Persistent background hosting with screen off and native Wi-Fi discovery require an Android Foreground Service + MulticastLock.',
  },
};
