import type { SupportedLocale } from './locales'

export interface CreationMessages {
  toolbarNewNpcBtn: string
  toolbarNewSceneBtn: string
  toolbarHelpAriaNpc: string
  toolbarHelpAriaScene: string
  toolbarHelpNpcTitle: string
  toolbarHelpNpcBody: string
  toolbarHelpSceneTitle: string
  toolbarHelpSceneBody: string
  modalHelpAria: string
  keyboardHint: string
  stepBadgeTemplate: string
  stepNextScenePrefix: string
  dialogueDraftHint: string

  // NPC Creation Modal
  npcModalTitleManual: string
  npcModalTitlePrompt: string
  npcModeCreate: string
  npcModeBindExisting: string
  npcEntityKindLabel: string
  npcEntitySentient: string
  npcEntityCreature: string
  npcRaceLabel: string
  npcRaceImmutableHint: string
  npcGenderLabel: string
  npcGenderImmutableHint: string
  npcBodyTypeLabel: string
  npcSizeTierLabel: string
  npcSizeTiny: string
  npcSizeSmall: string
  npcSizeMedium: string
  npcSizeLarge: string
  npcSizeHuge: string
  npcSizeColossal: string
  npcTrueNameLabel: string
  npcTrueNamePlaceholder: string
  npcKnownByPlayerLabel: string
  npcKnownByPlayerHint: string
  npcMobilityLabel: string
  npcMobilityTransient: string
  npcMobilityAnchored: string
  npcMobilityCompanion: string
  npcAcquaintanceLabel: string
  npcAcqStranger: string
  npcAcqAcquainted: string
  npcAcqFriendly: string
  npcAcqClose: string
  npcAcqHostile: string
  npcDescLabel: string
  npcDescPlaceholder: string
  npcJoinFocusLabel: string
  npcExistingSelectLabel: string
  npcExistingFilterPlaceholder: string
  npcExistingFilterNoMatch: string
  npcExistingAliasHint: string
  npcPreviewBtn: string
  npcSubmitCreateBtn: string
  npcSubmitBindBtn: string
  npcCancelBtn: string
  npcCustomRaceHint: string

  // Scene Creation Modal
  sceneModalTitleManual: string
  sceneModalTitlePrompt: string
  sceneActionCreate: string
  sceneActionQuickDefault: string
  sceneActionBindExisting: string
  sceneActionStay: string
  sceneNameLabel: string
  sceneNamePlaceholder: string
  sceneSubtitleLabel: string
  sceneScaleTierLabel: string
  sceneScaleSmallIndoor: string
  sceneScaleOutpostPark: string
  sceneScaleLargeLandmark: string
  sceneScaleMacroDomain: string
  sceneMacroTerrainLabel: string
  sceneTerrainForest: string
  sceneTerrainMountain: string
  sceneTerrainSea: string
  sceneTerrainSwamp: string
  sceneTerrainWasteland: string
  sceneEnvTypeLabel: string
  sceneEnvIndoor: string
  sceneEnvOutdoorMild: string
  sceneEnvHarsh: string
  sceneSecurityLabel: string
  sceneSecStrict: string
  sceneSecNormal: string
  sceneSecLawless: string
  sceneTrafficLabel: string
  sceneTrafQuiet: string
  sceneTrafMedium: string
  sceneTrafBustling: string
  sceneDescLabel: string
  sceneDescPlaceholder: string
  sceneMoveImmediatelyLabel: string
  sceneIndependentCoordsLabel: string
  sceneParentMacroFuseHint: string
  sceneExistingSelectLabel: string
  sceneExistingFilterPlaceholder: string
  sceneExistingFilterNoMatch: string
  scenePreviewBtn: string
  sceneSubmitBtn: string
  sceneCancelBtn: string

  // NPC Detail & Creator Edit Modal
  npcDetailTitle: string
  npcUnknownNameBadge: string
  npcRelationshipLabel: string
  npcAppearanceLabel: string
  npcDemeanorLabel: string
  npcSpeakingStyleLabel: string
  npcKnownFactsLabel: string
  npcNoKnownFacts: string
  npcEditSectionTitle: string
  npcEditLockedNotice: string
  npcSaveEditBtn: string
  npcSavingEditBtn: string
  npcEditSuccess: string

  // Scene Detail & Creator Edit Modal
  sceneDetailTitle: string
  sceneStatusLabel: string
  sceneParentMacroLabel: string
  sceneVisibleObjectsLabel: string
  sceneNoVisibleObjects: string
  sceneEditSectionTitle: string
  sceneSaveEditBtn: string
  sceneSavingEditBtn: string
  sceneEditSuccess: string

  // Common labels
  closeBtn: string
  loadingText: string
  errOutOfWorld: string
  errDuplicateTrueName: string
  errForbidden: string
  errRequestFailed: string
}

const EN_CREATION: CreationMessages = {
  toolbarNewNpcBtn: '+ Create NPC',
  toolbarNewSceneBtn: '+ Create Scene',
  toolbarHelpAriaNpc: 'NPC creation help',
  toolbarHelpAriaScene: 'Scene creation help',
  toolbarHelpNpcTitle: 'Introduce or Create an NPC',
  toolbarHelpNpcBody:
    'Introduce a new traveler or creature manually at any time (Alt+N), or when one appears in conversation. Choose whether you already know their name; creatures skip dialogue.',
  toolbarHelpSceneTitle: 'Chart or Create a Scene',
  toolbarHelpSceneBody:
    'Chart a new room, landmark, or vast wilderness (Alt+L). Large wilderness regions create translucent territory zones and place your first outskirts entrance.',
  modalHelpAria: 'Toggle creation guide',
  keyboardHint: 'Tab to move fields · Arrow keys select options · Cmd/Ctrl+Enter confirm · Esc cancel',
  stepBadgeTemplate: 'Step {step} / {total}',
  stepNextScenePrefix: 'Next: Scene “{name}”',
  dialogueDraftHint: 'Prefilled from recent story context — review or adjust before confirming:',

  npcModalTitleManual: 'Introduce New Figure / Creature',
  npcModalTitlePrompt: 'New Figure Spotted — Confirm Creation',
  npcModeCreate: 'Create new figure',
  npcModeBindExisting: 'Bind to existing figure',
  npcEntityKindLabel: 'Entity Kind',
  npcEntitySentient: 'Sentient Person',
  npcEntityCreature: 'Animal / Beast',
  npcRaceLabel: 'Race / Species',
  npcRaceImmutableHint: 'Locked permanently after creation',
  npcGenderLabel: 'Gender',
  npcGenderImmutableHint: 'Locked permanently after creation',
  npcBodyTypeLabel: 'Build / Physique',
  npcSizeTierLabel: 'Size Tier',
  npcSizeTiny: 'Tiny',
  npcSizeSmall: 'Small',
  npcSizeMedium: 'Medium',
  npcSizeLarge: 'Large',
  npcSizeHuge: 'Huge',
  npcSizeColossal: 'Colossal',
  npcTrueNameLabel: 'True Name (optional, unique in world)',
  npcTrueNamePlaceholder: 'Leave blank if nameless or unknown',
  npcKnownByPlayerLabel: 'My character already knows their name',
  npcKnownByPlayerHint: 'If unchecked, strangers only see appearance until they introduce themselves.',
  npcMobilityLabel: 'Role / Presence',
  npcMobilityTransient: 'Passing Traveler',
  npcMobilityAnchored: 'Local Resident',
  npcMobilityCompanion: 'Traveling Companion',
  npcAcquaintanceLabel: 'Initial Relationship',
  npcAcqStranger: 'Stranger (First Meeting)',
  npcAcqAcquainted: 'Acquainted',
  npcAcqFriendly: 'Friendly / Old Friend',
  npcAcqClose: 'Close Confidant / Kin',
  npcAcqHostile: 'Hostile / Rival',
  npcDescLabel: 'Appearance & Background',
  npcDescPlaceholder: 'Describe attire, scars, bearing, or how they first meet you...',
  npcJoinFocusLabel: 'Step right into active conversation',
  npcExistingSelectLabel: 'Select existing figure to link alias',
  npcExistingFilterPlaceholder: 'Quick filter by name, appearance, race, or location...',
  npcExistingFilterNoMatch: 'No matching figures found',
  npcExistingAliasHint: 'Their description in this turn will be saved as an alias so the story remembers them.',
  npcPreviewBtn: 'Check Details',
  npcSubmitCreateBtn: 'Confirm Create NPC',
  npcSubmitBindBtn: 'Link Existing NPC',
  npcCancelBtn: 'Cancel (Do Not Create)',
  npcCustomRaceHint: 'Race follows the active WorldPack',

  sceneModalTitleManual: 'Chart New Scene / Territory',
  sceneModalTitlePrompt: 'New Place Mentioned — Choose Action',
  sceneActionCreate: 'Confirm & create new scene',
  sceneActionQuickDefault: 'Quick create with draft defaults',
  sceneActionBindExisting: 'This is an existing place',
  sceneActionStay: "Cancel — I didn't leave this scene",
  sceneNameLabel: 'Location Name',
  sceneNamePlaceholder: 'e.g. Harbor Tavern 2F, Dark Forest...',
  sceneSubtitleLabel: 'Subtitle (optional)',
  sceneScaleTierLabel: 'Scale & Footprint',
  sceneScaleSmallIndoor: 'Small / Indoor (~20m)',
  sceneScaleOutpostPark: 'Outpost / Courtyard (~200m)',
  sceneScaleLargeLandmark: 'Grand Landmark (~600m)',
  sceneScaleMacroDomain: 'Vast Territory (6km × 6km)',
  sceneMacroTerrainLabel: 'Territory Terrain',
  sceneTerrainForest: 'Forest / Deep Woods',
  sceneTerrainMountain: 'Mountains / Peaks',
  sceneTerrainSea: 'Sea / Archipelago',
  sceneTerrainSwamp: 'Swamp / Mire',
  sceneTerrainWasteland: 'Wasteland / Badlands',
  sceneEnvTypeLabel: 'Environment',
  sceneEnvIndoor: 'Indoor Shelter',
  sceneEnvOutdoorMild: 'Mild Outdoors',
  sceneEnvHarsh: 'Harsh Wilderness',
  sceneSecurityLabel: 'Security',
  sceneSecStrict: 'Heavily Guarded',
  sceneSecNormal: 'Ordinary Order',
  sceneSecLawless: 'Lawless / Dangerous',
  sceneTrafficLabel: 'Foot Traffic',
  sceneTrafQuiet: 'Quiet / Sparse',
  sceneTrafMedium: 'Steady Travelers',
  sceneTrafBustling: 'Bustling / Crowded',
  sceneDescLabel: 'Description & Atmosphere',
  sceneDescPlaceholder: 'Describe lighting, architecture, terrain landmarks...',
  sceneMoveImmediatelyLabel: 'Move to this scene right away',
  sceneIndependentCoordsLabel: 'Chart outside current territory',
  sceneParentMacroFuseHint: 'Inside territory "{macro}" — landmarks blend naturally with it.',
  sceneExistingSelectLabel: 'Choose existing place on map',
  sceneExistingFilterPlaceholder: 'Quick filter by name, subtitle, or landmark...',
  sceneExistingFilterNoMatch: 'No matching scenes found',
  scenePreviewBtn: 'Preview',
  sceneSubmitBtn: 'Confirm',
  sceneCancelBtn: 'Cancel',

  npcDetailTitle: 'Figure Profile',
  npcUnknownNameBadge: 'Name unknown to you',
  npcRelationshipLabel: 'Relationship',
  npcAppearanceLabel: 'Public Appearance',
  npcDemeanorLabel: 'Demeanor',
  npcSpeakingStyleLabel: 'Speaking Manner',
  npcKnownFactsLabel: 'What You Know',
  npcNoKnownFacts: 'No shared details learned yet.',
  npcEditSectionTitle: 'Creator Adjustments (Appearance & Manner)',
  npcEditLockedNotice: 'Race and gender are permanently sealed after creation; hidden motives stay private.',
  npcSaveEditBtn: 'Save & Update Portrait',
  npcSavingEditBtn: 'Saving...',
  npcEditSuccess: 'Profile updated and portrait refresh queued.',

  sceneDetailTitle: 'Location Chronicle',
  sceneStatusLabel: 'Condition',
  sceneParentMacroLabel: 'Territory',
  sceneVisibleObjectsLabel: 'Notable Objects Here',
  sceneNoVisibleObjects: 'Nothing notable rests here right now.',
  sceneEditSectionTitle: 'Creator Adjustments',
  sceneSaveEditBtn: 'Save & Refresh View',
  sceneSavingEditBtn: 'Saving...',
  sceneEditSuccess: 'Location updated and new illustration queued.',

  closeBtn: 'Close',
  loadingText: 'Loading...',
  errOutOfWorld: 'Details include elements outside this world setting.',
  errDuplicateTrueName: 'Another figure in this world already bears that true name.',
  errForbidden: 'Only the creator can modify this entry.',
  errRequestFailed: 'Unable to complete the request right now. Please try again.',
}

const ZH_TW_CREATION: CreationMessages = {
  toolbarNewNpcBtn: '＋ 生成 NPC',
  toolbarNewSceneBtn: '＋ 生成場景',
  toolbarHelpAriaNpc: '生成 NPC 說明',
  toolbarHelpAriaScene: '生成場景說明',
  toolbarHelpNpcTitle: '手動或於對話中建立 NPC',
  toolbarHelpNpcBody:
    '可隨時點擊「＋ 生成 NPC」（快速鍵 Alt+N）主動引入新角色或動物；若在對話提到新人物，回合會暫停並彈出預填草稿讓你確認、綁定既有角色或取消。可選擇對方名字是否已被主角得知。',
  toolbarHelpSceneTitle: '手動或於對話中建立場景',
  toolbarHelpSceneBody:
    '可隨時點擊「＋ 生成場景」（快速鍵 Alt+L）描繪新據點或大域地形；若移動或敘事出現新地點，可選擇建立、改用既有一地或留在原地。6km×6km 大域會在地圖鋪上淡色地形水印。',
  modalHelpAria: '切換填寫說明',
  keyboardHint: 'Tab 切換欄位 · 方向鍵選擇選項 · Cmd/Ctrl+Enter 送出 · Esc 取消',
  stepBadgeTemplate: '第 {step} / {total} 步',
  stepNextScenePrefix: '下一步：新場景「{name}」',
  dialogueDraftHint: '已從剛才的對話與情境自動帶入草稿，可直接微調或採用預設：',

  npcModalTitleManual: '手動引入新人物／動物',
  npcModalTitlePrompt: '偵測到新人物登場，請確認建立方式',
  npcModeCreate: '建立新人物',
  npcModeBindExisting: '這其實是既有角色（綁定別名）',
  npcEntityKindLabel: '角色類型',
  npcEntitySentient: '智慧人物',
  npcEntityCreature: '動物／野獸',
  npcRaceLabel: '種族／物種',
  npcRaceImmutableHint: '定案後永久鎖死不可修改',
  npcGenderLabel: '性別',
  npcGenderImmutableHint: '定案後永久鎖死不可修改',
  npcBodyTypeLabel: '體態',
  npcSizeTierLabel: '體型量級',
  npcSizeTiny: '極小',
  npcSizeSmall: '小型',
  npcSizeMedium: '中型',
  npcSizeLarge: '大型',
  npcSizeHuge: '巨型',
  npcSizeColossal: '超巨型',
  npcTrueNameLabel: '真實姓名（選填，全服不可重複）',
  npcTrueNamePlaceholder: '若尚無姓名可留白',
  npcKnownByPlayerLabel: '主角已認識他／知道名字',
  npcKnownByPlayerHint: '未勾選時，陌生人僅見外貌稱呼，NPC 仍知道自己的真名直到自報或相識。',
  npcMobilityLabel: '出場定位',
  npcMobilityTransient: '偶遇過客',
  npcMobilityAnchored: '常駐此地人物',
  npcMobilityCompanion: '隨行同伴',
  npcAcquaintanceLabel: '初始關係',
  npcAcqStranger: '初見陌生人',
  npcAcqAcquainted: '認識／點頭之交',
  npcAcqFriendly: '友善／老朋友',
  npcAcqClose: '摯友／親人／密友',
  npcAcqHostile: '敵對／宿敵',
  npcDescLabel: '外貌與背景描述',
  npcDescPlaceholder: '描述衣著、氣質、神態或初遇情境（符合當前世界觀）...',
  npcJoinFocusLabel: '立即加入當前對話焦點',
  npcExistingSelectLabel: '選擇要綁定的既有角色',
  npcExistingFilterPlaceholder: '快進篩選：輸入名稱、外觀、種族或地點...',
  npcExistingFilterNoMatch: '找不到符合條件的角色',
  npcExistingAliasHint: '綁定後會把本次稱呼記為別名，之後不再重複跳窗。',
  npcPreviewBtn: '檢查草稿',
  npcSubmitCreateBtn: '確認建立 NPC',
  npcSubmitBindBtn: '綁定既有角色',
  npcCancelBtn: '取消（不生成）',
  npcCustomRaceHint: '遵循世界觀設定之種族規範',

  sceneModalTitleManual: '手動開闢新場景／大域',
  sceneModalTitlePrompt: '偵測到前往或提及新場景，請選擇處理方式',
  sceneActionCreate: '確認生成並設定細節',
  sceneActionQuickDefault: '跳過表單、使用預設值快速生成',
  sceneActionBindExisting: '這其實是既有場景（選擇並切換）',
  sceneActionStay: '取消／我沒有要換場景（留在原地）',
  sceneNameLabel: '場景名稱',
  sceneNamePlaceholder: '例如：港灣酒館二樓、黑暗森林...',
  sceneSubtitleLabel: '副標題（選填）',
  sceneScaleTierLabel: '場景規模',
  sceneScaleSmallIndoor: '小型／室內（約 20m）',
  sceneScaleOutpostPark: '營地／莊園外區（約 200m）',
  sceneScaleLargeLandmark: '大型地標（約 600m）',
  sceneScaleMacroDomain: '廣闊大域（6km×6km，留白區域 + 入口外圍區）',
  sceneMacroTerrainLabel: '大域地形',
  sceneTerrainForest: '森林／密林',
  sceneTerrainMountain: '山脈／險峰',
  sceneTerrainSea: '海域／群島',
  sceneTerrainSwamp: '沼澤／泥淖',
  sceneTerrainWasteland: '荒原／沙海',
  sceneEnvTypeLabel: '環境類型',
  sceneEnvIndoor: '室內庇護',
  sceneEnvOutdoorMild: '一般戶外',
  sceneEnvHarsh: '險惡荒野',
  sceneSecurityLabel: '治安等級',
  sceneSecStrict: '戒備森嚴',
  sceneSecNormal: '普通治安',
  sceneSecLawless: '法外險境',
  sceneTrafficLabel: '人潮流量',
  sceneTrafQuiet: '人煙稀少',
  sceneTrafMedium: '旅人往來',
  sceneTrafBustling: '繁華喧囂',
  sceneDescLabel: '場景描述與氛圍',
  sceneDescPlaceholder: '描述周遭地形、光源、建築或地標線索...',
  sceneMoveImmediatelyLabel: '建立後立即移動到此場景',
  sceneIndependentCoordsLabel: '位於當前大域之外的獨立新座標',
  sceneParentMacroFuseHint: '目前正位於大域「{macro}」內，地標將自然融合於此地形中。',
  sceneExistingSelectLabel: '選擇既有場景',
  sceneExistingFilterPlaceholder: '快進篩選：輸入場景名稱或副標題...',
  sceneExistingFilterNoMatch: '找不到符合條件的場景',
  scenePreviewBtn: '檢查配置',
  sceneSubmitBtn: '確認送出',
  sceneCancelBtn: '取消',

  npcDetailTitle: '人物檔案詳情',
  npcUnknownNameBadge: '主角尚不知其真名',
  npcRelationshipLabel: '與主角關係',
  npcAppearanceLabel: '外顯外觀摘要',
  npcDemeanorLabel: '外顯舉止',
  npcSpeakingStyleLabel: '說話風格',
  npcKnownFactsLabel: '已知過往事實',
  npcNoKnownFacts: '目前尚未打聽或得知更多事實。',
  npcEditSectionTitle: '建立者編修（最小影響外顯設定）',
  npcEditLockedNotice: '種族與性別定案後鎖死，內在動機與隱藏性格不會外洩；儲存後將重產立繪。',
  npcSaveEditBtn: '儲存設定並重產立繪',
  npcSavingEditBtn: '更新中...',
  npcEditSuccess: '已更新設定並排入新版立繪繪製。',

  sceneDetailTitle: '場景詳情與現況',
  sceneStatusLabel: '現況狀態',
  sceneParentMacroLabel: '所屬大域',
  sceneVisibleObjectsLabel: '場景內可見物件',
  sceneNoVisibleObjects: '此處目前沒有明顯留存的物件。',
  sceneEditSectionTitle: '建立者編修場景設定',
  sceneSaveEditBtn: '儲存並重繪場景',
  sceneSavingEditBtn: '更新中...',
  sceneEditSuccess: '已更新場景並排入新版實景繪製。',

  closeBtn: '關閉',
  loadingText: '載入中...',
  errOutOfWorld: '輸入內容含有超出當前世界觀的設定，請調整為奇幻世界描述。',
  errDuplicateTrueName: '此世界中已有同名 NPC 存在，請改用不同真名。',
  errForbidden: '只有建立者本人可以編修此項目。',
  errRequestFailed: '目前無法完成此操作，請稍後再試。',
}

const ZH_CN_CREATION: CreationMessages = {
  ...ZH_TW_CREATION,
  toolbarNewNpcBtn: '＋ 生成 NPC',
  toolbarNewSceneBtn: '＋ 生成场景',
  toolbarHelpAriaNpc: '生成 NPC 说明',
  toolbarHelpAriaScene: '生成场景说明',
  toolbarHelpNpcTitle: '手动或在对话中创建 NPC',
  toolbarHelpNpcBody:
    '可随时点击“＋ 生成 NPC”（快捷键 Alt+N）主动引入新角色或动物；若在对话提到新人物，回合会暂停并弹出预填草稿供你确认、绑定已有角色或取消。可选择对方名字是否已被主角得知。',
  toolbarHelpSceneTitle: '手动或在对话中创建场景',
  toolbarHelpSceneBody:
    '可随时点击“＋ 生成场景”（快捷键 Alt+L）描绘新据点或大域地形；若移动或叙事出现新地点，可选择创建、改用已有地点或留在原地。6km×6km 大域会在地图铺上淡色地形水印。',
  modalHelpAria: '切换填写说明',
  keyboardHint: 'Tab 切换栏位 · 方向键选择选项 · Cmd/Ctrl+Enter 提交 · Esc 取消',
  stepBadgeTemplate: '第 {step} / {total} 步',
  stepNextScenePrefix: '下一步：新场景“{name}”',
  dialogueDraftHint: '已从刚才的对话与情境自动带入草稿，可直接微调或采用默认：',
  npcModalTitleManual: '手动引入新人物／动物',
  npcModalTitlePrompt: '检测到新人物登场，请确认创建方式',
  npcModeCreate: '创建新人物',
  npcModeBindExisting: '这其实是已有角色（绑定别名）',
  npcEntityKindLabel: '角色类型',
  npcEntitySentient: '智慧人物',
  npcEntityCreature: '动物／野兽',
  npcRaceLabel: '种族／物种',
  npcRaceImmutableHint: '定案后永久锁定不可修改',
  npcGenderLabel: '性别',
  npcGenderImmutableHint: '定案后永久锁定不可修改',
  npcBodyTypeLabel: '体态',
  npcSizeTierLabel: '体型量级',
  npcSizeTiny: '极小',
  npcSizeSmall: '小型',
  npcSizeMedium: '中型',
  npcSizeLarge: '大型',
  npcSizeHuge: '巨型',
  npcSizeColossal: '超巨型',
  npcTrueNameLabel: '真实姓名（选填，全服不可重复）',
  npcTrueNamePlaceholder: '若尚无姓名可留空',
  npcKnownByPlayerLabel: '主角已认识他／知道名字',
  npcKnownByPlayerHint: '未勾选时，陌生人仅见外貌称呼，NPC 仍知道自己的真名直到自报或相识。',
  npcMobilityLabel: '出场定位',
  npcMobilityTransient: '偶遇过客',
  npcMobilityAnchored: '常驻此地人物',
  npcMobilityCompanion: '随行同伴',
  npcAcquaintanceLabel: '初始关系',
  npcAcqStranger: '初见陌生人',
  npcAcqAcquainted: '认识／点头之交',
  npcAcqFriendly: '友善／老朋友',
  npcAcqClose: '挚友／亲人／密友',
  npcAcqHostile: '敌对／宿敌',
  npcDescLabel: '外貌与背景描述',
  npcDescPlaceholder: '描述衣着、气质、神态或初遇情境（符合当前世界观）...',
  npcJoinFocusLabel: '立即加入当前对话焦点',
  npcExistingSelectLabel: '选择要绑定的已有角色',
  npcExistingFilterPlaceholder: '快速筛选：输入名称、外貌、种族或地点...',
  npcExistingFilterNoMatch: '没有符合条件的角色',
  npcExistingAliasHint: '绑定后会把本次称呼记为别名，之后不再重复弹窗。',
  npcPreviewBtn: '检查草稿',
  npcSubmitCreateBtn: '确认创建 NPC',
  npcSubmitBindBtn: '绑定已有角色',
  npcCancelBtn: '取消（不生成）',
  sceneModalTitleManual: '手动开辟新场景／大域',
  sceneModalTitlePrompt: '检测到前往或提及新场景，请选择处理方式',
  sceneActionCreate: '确认生成并设定细节',
  sceneActionQuickDefault: '跳过表单、使用默认值快速生成',
  sceneActionBindExisting: '这其实是已有场景（选择并切换）',
  sceneActionStay: '取消／我没有要换场景（留在原地）',
  sceneNameLabel: '场景名称',
  sceneNamePlaceholder: '例如：港湾酒馆二楼、黑暗森林...',
  sceneSubtitleLabel: '副标题（选填）',
  sceneScaleTierLabel: '场景规模',
  sceneScaleSmallIndoor: '小型／室内（约 20m）',
  sceneScaleOutpostPark: '营地／庄园外区（约 200m）',
  sceneScaleLargeLandmark: '大型地标（约 600m）',
  sceneScaleMacroDomain: '广阔大域（6km×6km，留白区域 + 入口外围区）',
  sceneMacroTerrainLabel: '大域地形',
  sceneTerrainForest: '森林／密林',
  sceneTerrainMountain: '山脉／险峰',
  sceneTerrainSea: '海域／群岛',
  sceneTerrainSwamp: '沼泽／泥淖',
  sceneTerrainWasteland: '荒原／沙海',
  sceneEnvTypeLabel: '环境类型',
  sceneEnvIndoor: '室内庇护',
  sceneEnvOutdoorMild: '一般户外',
  sceneEnvHarsh: '险恶荒野',
  sceneSecurityLabel: '治安等级',
  sceneSecStrict: '戒备森严',
  sceneSecNormal: '普通治安',
  sceneSecLawless: '法外险境',
  sceneTrafficLabel: '人潮流量',
  sceneTrafQuiet: '人烟稀少',
  sceneTrafMedium: '旅人往来',
  sceneTrafBustling: '繁华喧嚣',
  sceneDescLabel: '场景描述与氛围',
  sceneDescPlaceholder: '描述周遭地形、光源、建筑或地标线索...',
  sceneMoveImmediatelyLabel: '创建后立即移动到此场景',
  sceneIndependentCoordsLabel: '位于当前大域之外的独立新坐标',
  sceneParentMacroFuseHint: '目前正位于大域“{macro}”内，地标将自然融合于此地形中。',
  sceneExistingSelectLabel: '选择已有场景',
  sceneExistingFilterPlaceholder: '快速筛选：输入场景名称或副标题...',
  sceneExistingFilterNoMatch: '没有符合条件的场景',
  scenePreviewBtn: '检查配置',
  sceneSubmitBtn: '确认提交',
  sceneCancelBtn: '取消',
  npcDetailTitle: '人物档案详情',
  npcUnknownNameBadge: '主角尚不知其真名',
  npcRelationshipLabel: '与主角关系',
  npcAppearanceLabel: '外显外观摘要',
  npcDemeanorLabel: '外显举止',
  npcSpeakingStyleLabel: '说话风格',
  npcKnownFactsLabel: '已知过往事实',
  npcNoKnownFacts: '目前尚未打听或得知更多事实。',
  npcEditSectionTitle: '创建者编修（最小影响外显设定）',
  npcEditLockedNotice: '种族与性别定案后锁定，内在动机与隐藏性格不会外泄；保存后将重产立绘。',
  npcSaveEditBtn: '保存设定并重产立绘',
  npcSavingEditBtn: '更新中...',
  npcEditSuccess: '已更新设定并排入新版立绘绘制。',
  sceneDetailTitle: '场景详情与现况',
  sceneStatusLabel: '现况状态',
  sceneParentMacroLabel: '所属大域',
  sceneVisibleObjectsLabel: '场景内可见物件',
  sceneNoVisibleObjects: '此处目前没有明显留存的物件。',
  sceneEditSectionTitle: '创建者编修场景设定',
  sceneSaveEditBtn: '保存并重绘场景',
  sceneSavingEditBtn: '更新中...',
  sceneEditSuccess: '已更新场景并排入新版实景绘制。',
  closeBtn: '关闭',
  loadingText: '载入中...',
  errOutOfWorld: '输入内容含有超出当前世界观的设定，请调整为奇幻世界描述。',
  errDuplicateTrueName: '此世界中已有同名 NPC 存在，请改用不同真名。',
  errForbidden: '只有创建者本人可以编修此项目。',
  errRequestFailed: '目前无法完成此操作，请稍后再试。',
}

const JA_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '＋ NPC を作成',
  toolbarNewSceneBtn: '＋ シーンを作成',
  toolbarHelpAriaNpc: 'NPC 作成ヘルプ',
  toolbarHelpAriaScene: 'シーン作成ヘルプ',
  toolbarHelpNpcTitle: 'NPC の作成または導入',
  toolbarHelpNpcBody:
    'いつでも手動で新しい人物や動物を追加でき（Alt+N）、会話中に新登場した場合も確認ウィンドウが表示されます。名前の認知有無も選べます。',
  toolbarHelpSceneTitle: 'シーンや広域テリトリーを作成',
  toolbarHelpSceneBody:
    '新しい拠点や広大な地形を作成できます（Alt+L）。広域（6km×6km）は地図上に淡い地形透かしと最初の入口区画を作ります。',
  modalHelpAria: '入力ガイドを切替',
  keyboardHint: 'Tab 移動 · 矢印キー 選択 · Cmd/Ctrl+Enter 確定 · Esc キャンセル',
  stepBadgeTemplate: 'ステップ {step} / {total}',
  stepNextScenePrefix: '次へ：シーン「{name}」',
  npcModalTitleManual: '新しい人物／動物を導入',
  npcModalTitlePrompt: '新しい人物を検知 — 作成を確認',
  npcModeCreate: '新規作成',
  npcModeBindExisting: '既存キャラに紐付ける',
  npcSubmitCreateBtn: 'NPC を作成',
  npcSubmitBindBtn: '既存 NPC に紐付け',
  npcCancelBtn: 'キャンセル（作成しない）',
  sceneModalTitleManual: '新しいシーン／広域を作成',
  sceneModalTitlePrompt: '新しい場所を検知 — 対応を選択',
  sceneActionCreate: '詳細を確認して新規作成',
  sceneActionQuickDefault: '下書きのまま素早く作成',
  sceneActionBindExisting: '既存の場所を指定して移動',
  sceneActionStay: 'キャンセル（移動しない）',
  sceneSubmitBtn: '確定',
  sceneCancelBtn: 'キャンセル',
  npcDetailTitle: '人物プロフィール',
  npcSizeTiny: '極小',
  npcSizeSmall: '小型',
  npcSizeMedium: '中型',
  npcSizeLarge: '大型',
  npcSizeHuge: '巨大',
  npcSizeColossal: '超巨大',
  npcMobilityTransient: '通りすがりの旅人',
  npcMobilityAnchored: 'この地の住人',
  npcMobilityCompanion: '同行者',
  npcAcqStranger: '初対面',
  npcAcqAcquainted: '顔見知り',
  npcAcqFriendly: '友人',
  npcAcqClose: '親しい間柄・身内',
  npcAcqHostile: '敵対関係',
  sceneTerrainForest: '森林・密林',
  sceneTerrainMountain: '山岳・険峰',
  sceneTerrainSea: '海域・群島',
  sceneTerrainSwamp: '沼地・湿地帯',
  sceneTerrainWasteland: '荒野・砂漠',
  sceneEnvIndoor: '屋内',
  sceneEnvOutdoorMild: '穏やかな屋外',
  sceneEnvHarsh: '過酷な荒野',
  sceneSecStrict: '厳重な警備',
  sceneSecNormal: '通常の治安',
  sceneSecLawless: '無法地帯',
  sceneTrafQuiet: '人通りが少ない',
  sceneTrafMedium: '往来あり',
  sceneTrafBustling: '賑わっている',
  sceneDetailTitle: 'シーン詳細',
  npcSaveEditBtn: '保存して立ち絵を更新',
  sceneSaveEditBtn: '保存して背景を更新',
  closeBtn: '閉じる',
}

const KO_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '＋ NPC 생성',
  toolbarNewSceneBtn: '＋ 장면 생성',
  toolbarHelpAriaNpc: 'NPC 생성 도움말',
  toolbarHelpAriaScene: '장면 생성 도움말',
  keyboardHint: 'Tab 이동 · 방향키 선택 · Cmd/Ctrl+Enter 확인 · Esc 취소',
  stepBadgeTemplate: '{step} / {total} 단계',
  npcModalTitleManual: '새 인물 / 동물 추가',
  npcModalTitlePrompt: '새 인물 등장 — 생성 확인',
  npcSubmitCreateBtn: 'NPC 생성 확인',
  npcCancelBtn: '취소 (생성 안 함)',
  sceneModalTitleManual: '새 장면 / 대역 생성',
  sceneModalTitlePrompt: '새 장소 감지 — 처리 선택',
  sceneActionCreate: '확인 후 새 장면 생성',
  sceneActionQuickDefault: '기본값으로 빠르게 생성',
  sceneActionBindExisting: '기존 장소로 연결',
  sceneActionStay: '취소 (현재 위치 유지)',
  sceneSubmitBtn: '확인',
  sceneCancelBtn: '취소',
  npcDetailTitle: '인물 정보',
  npcSizeTiny: '극소형',
  npcSizeSmall: '소형',
  npcSizeMedium: '중형',
  npcSizeLarge: '대형',
  npcSizeHuge: '거대형',
  npcSizeColossal: '초거대형',
  npcMobilityTransient: '지나가는 나그네',
  npcMobilityAnchored: '지역 주민',
  npcMobilityCompanion: '동행자',
  npcAcqStranger: '낯선 이',
  npcAcqAcquainted: '아는 사이',
  npcAcqFriendly: '우호적 / 친구',
  npcAcqClose: '친밀한 벗 / 가족',
  npcAcqHostile: '적대적 / 숙적',
  sceneTerrainForest: '숲 / 밀림',
  sceneTerrainMountain: '산맥 / 험봉',
  sceneTerrainSea: '바다 / 군도',
  sceneTerrainSwamp: '늪지 / 진창',
  sceneTerrainWasteland: '황무지 / 사막',
  sceneEnvIndoor: '실내',
  sceneEnvOutdoorMild: '온화한 야외',
  sceneEnvHarsh: '험준한 야외',
  sceneSecStrict: '삼엄한 경비',
  sceneSecNormal: '보통 치안',
  sceneSecLawless: '무법 지대',
  sceneTrafQuiet: '한적함',
  sceneTrafMedium: '왕래 있음',
  sceneTrafBustling: '번화함',
  sceneDetailTitle: '장면 상세',
  closeBtn: '닫기',
}

const ES_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '+ Crear PNJ',
  toolbarNewSceneBtn: '+ Crear Escena',
  sceneActionStay: 'Cancelar — no cambié de escena',
  closeBtn: 'Cerrar',
}

const PT_BR_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '+ Criar NPC',
  toolbarNewSceneBtn: '+ Criar Cena',
  sceneActionStay: 'Cancelar — não saí desta cena',
  closeBtn: 'Fechar',
}

const FR_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '+ Créer PNJ',
  toolbarNewSceneBtn: '+ Créer Scène',
  sceneActionStay: 'Annuler — rester ici',
  closeBtn: 'Fermer',
}

const DE_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '+ NSC erstellen',
  toolbarNewSceneBtn: '+ Szene erstellen',
  sceneActionStay: 'Abbrechen — hier bleiben',
  closeBtn: 'Schließen',
}

const RU_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '+ Создать НИП',
  toolbarNewSceneBtn: '+ Создать сцену',
  sceneActionStay: 'Отмена — остаться здесь',
  closeBtn: 'Закрыть',
}

const ID_CREATION: CreationMessages = {
  ...EN_CREATION,
  toolbarNewNpcBtn: '+ Buat NPC',
  toolbarNewSceneBtn: '+ Buat Adegan',
  sceneActionStay: 'Batal — tetap di sini',
  closeBtn: 'Tutup',
}

export const CREATION_MESSAGES: Record<SupportedLocale, CreationMessages> = {
  en: EN_CREATION,
  'zh-TW': ZH_TW_CREATION,
  'zh-CN': ZH_CN_CREATION,
  ja: JA_CREATION,
  ko: KO_CREATION,
  es: ES_CREATION,
  'pt-BR': PT_BR_CREATION,
  fr: FR_CREATION,
  de: DE_CREATION,
  ru: RU_CREATION,
  id: ID_CREATION,
}

export function getCreationMessages(locale: SupportedLocale | string): CreationMessages {
  return CREATION_MESSAGES[locale as SupportedLocale] ?? EN_CREATION
}
