/* 貝多媽媽 商品與門市資料（原型）
 * 芽米商品：照「2026 10訂購單-林口」（115.09.01 版）逐項輸入，價格與門市同價（不得低於芽米）
 * 自家商品（滴雞精、木耳飲、月子餐）規格與價格仍是示意，todo:true 標黃點
 * 正式版改由後台資料庫讀取
 */
window.BDM = {
  store: {
    brand: '貝多媽媽',
    brandEn: 'Beedoomama',
    slogan: '健康・簡約・媽媽選品',
    company: '貝多行銷',            // TODO 公司全名與統編
    address: '新北市林口區文化三路一段468號',
    phone: '02-2600-5619',           // 對外電話（12/26 確認）
    email: 'beedoomama@gmail.com',
    hours: '每天 11:30–20:30',        // 12/26 依 Google 商家檔案
    line: '',                         // TODO LINE 官方帳號 ID（空白時不顯示）
    lineUrl: 'https://lin.ee/fSWDILD', // 加 LINE 好友網址（12/26 Khris 提供，與 Google 商家檔案相同）
    mapQuery: '貝多媽媽 芽米寶貝 林口門市 文化三路一段468號'
  },

  menuVersion: '115.09.01',   // 對應門市紙本訂購單版本

  // 線上付款（綠界）審核通過後改 true；會員登入與線上下單看下面 api 有沒有填
  live: { pay: false, member: false },

  // 後端（Supabase）。url 與 lineChannelId 有填，官網就會開放 LINE 登入、線上送出訂單、門市後台
  // anon 是 Supabase 的 publishable key（公開的，只能讀商品價格與售完狀態）
  api: { url: 'https://izmgvhqxwgocnmuurbdn.supabase.co', anon: 'sb_publishable_U91ybjhgj9NsApLDhD42UA_aP43-eBp', lineChannelId: '2013445945' },

  cnyCutoff: '2027-01-28T23:59:00+08:00', // 年前冷凍宅配最後收單（暫定）
  deliveryAreas: '林口、龜山、新莊、泰山、五股、八里、蘆竹（南崁）',

  // 寄餐活動（40贈8海報）
  keepPromo: { buy: 40, free: 8, freeDelivery: 3, note: '寄餐購買限林口門市' },

  // 換齡二手市集（寄賣）：賣家線上申請，門市審核後上架，東西先留在賣家家裡；有人下單才送來門市，
  // 客人像逛一般網店一樣下單（宅配、超商、門市自取），錢由門市收，賣出後再結給賣家
  // 抽成只在後台與寄賣同意書使用，官網不公開（要跟後端 _shared/consign.ts 的 CONSIGN_RATES 一致）
  consign: {
    title: '換齡二手市集',
    nav: '換齡市集',
    rates: { cash: { rate: 25, min: 50, name: '領現金' }, credit: { rate: 15, min: 30, name: '換門市購物金' } },
    deliverDays: 3,    // 有人下單後，賣家幾天內送到門市（要跟後端 DELIVER_DAYS 一致）
    days: 45,          // 刊登期（後台到期提醒用）
    holdHours: 48,     // 門市手動保留時數
    intake: '營業時間（每天 11:30–20:30）',   // 送件時間（要跟後端 _shared/consign.ts 的 INTAKE 一致）
    cats: { feeding: '餵食用品', clothes: '童裝鞋襪', toys: '玩具繪本', outing: '外出用品', other: '其他' },
    ages: { '0-6m': '0–6 個月', '6-12m': '6–12 個月', '1-2y': '1–2 歲', '2-3y': '2–3 歲', '3y+': '3 歲以上', all: '不限年齡' },
    conds: { new: '全新未拆', like_new: '近全新', good: '良好' },
    condNote: { new: '沒拆封、沒用過', like_new: '用過幾次，幾乎看不出痕跡', good: '正常使用痕跡，功能完整，瑕疵會寫在說明' },
    // 退換貨（Khris 還在想，先放預設；線上下單依消保法有 7 天猶豫期，這條不能拿掉）
    returns: ['宅配、超商取貨：收到後 7 天內可以申請退貨，商品請保持收到時的狀態，退貨運費由買家負擔。', '收到的商品跟照片、說明明顯不符，運費由我們負擔。', '門市自取：可以在門市先看過再付款；付款後同樣享 7 天內退貨。'],
  },

  // group：store＝到門市拿，home＝送到家。todo：運費還沒定（結帳顯示「門市確認」）。off：暫停
  shipping: {
    pickup:  { name: '門市自取', group: 'store', fee: 0, note: '林口門市取貨，現場出示訂單編號' },
    keep:    { name: '寄餐（寄放林口門市）', group: 'store', fee: 0, note: '放門市冷凍庫，分次來拿；要先用 LINE 登入' },
    frozen:  { name: '冷凍宅配', group: 'home', fee: 200, freeOver: 2000, note: '低溫物流，全台本島' },
    ambient: { name: '常溫宅配', group: 'home', fee: 120, freeOver: 1200, note: '只限常溫商品' },
    cvs:     { name: '超商取貨', group: 'home', fee: 70, freeOver: 999, note: '7-ELEVEN、全家，只限常溫商品' },
    thu:     { name: '週四預約外送', group: 'home', off: true, fee: 100, freeOver: 699, todo: true, note: '林口、龜山、新莊、泰山、五股、八里、南崁' }
  },


  categories: [
    { id: 'cny',    name: '新春年貨',   en: 'Lunar New Year', color: 'rose',   desc: '送長輩、送新手爸媽，年前就備好' },
    { id: 'meal',   name: '寶寶粥・泥', en: 'Baby Meals',     color: 'butter', desc: '寶寶泥、高湯粥，依月齡挑' },
    { id: 'adv',    name: '炊飯・燴料・麵', en: 'Next Step',  color: 'sky',    desc: '13 個月以上，練習咀嚼' },
    { id: 'snack',  name: '點心・米餅', en: 'Snacks',         color: 'mint',   desc: '米餅、凍乾、肉鬆、貝果、饅頭' },
    { id: 'mama',   name: '媽媽養生',   en: 'For Mama',       color: 'cream',  desc: '滴雞精、木耳飲、月子養生餐' },
    { id: 'water',  name: '淨水・好水', en: 'Water',          color: 'sky',    desc: 'EVERPOLL 愛科濾淨，飲水機、淨水與沐浴' }
  ],

  /* 系列商品：一個系列一頁，口味用 flavors 選
   * unit = 計價單位；price = 每單位價格；flavor.price 有填就以口味價為準
   * mark：季=季節限定 冬=冬季限定 new=新品
   */
  products: [
    // ── 新春年貨（自家商品，示意）──
    { id: 'cny-chicken', cat: 'cny', name: '新春滴雞精禮盒', spec: '20 入／盒', unit: '盒', price: 1880, list: 2280, temp: 'frozen', art: 'bottle', tag: '年貨熱銷', own: true, todo: true,
      desc: '產後補身、長輩送禮都合適。冷凍保存，隔水加熱即可飲用。', age: '' },
    { id: 'cny-8more', cat: 'cny', name: '8more 白木耳飲 新春箱', spec: '24 瓶／箱', unit: '箱', price: 960, list: 1080, temp: 'ambient', art: 'drink', tag: '自家品牌', own: true, todo: true,
      desc: '店裡自己做的白木耳飲，常溫配送，拜年手提剛好。', age: '' },
    { id: 'cny-snack', cat: 'cny', name: '寶寶新年點心袋', spec: '米餅 4 包＋純豬肉鬆 1 盒', unit: '袋', price: 810, temp: 'ambient', art: 'cracker', tag: '送小孩', todo: true,
      desc: '給親戚家的小朋友，比紅包更貼心。組合內容依現貨搭配。', age: '' },
    { id: 'cny-confine', cat: 'cny', name: '月子養生 年節套組', spec: '養生湯品 7 日份', unit: '組', price: 3980, temp: 'frozen', art: 'pot', tag: '限量', own: true, todo: true,
      desc: '年節期間坐月子的媽媽，不用麻煩家人張羅。', age: '' },

    // ── 寶寶粥・泥 ──
    { id: 'A', cat: 'meal', name: '寶寶泥', spec: '每組 2 包・80g／包', unit: '組', price: 140, temp: 'frozen', art: 'puree', age: '4 個月以上', season: '無調味', veg: true, brand: '芽米寶貝', tag: '第一口',
      desc: '副食品第一口，單一食材打成泥，好觀察過敏。',
      flavors: [['A03','南瓜泥','季'],['A04','地瓜泥'],['A05','馬鈴薯紅蘿蔔泥','季'],['A10','青花菜米泥','季'],['A11','小松菜米泥']] },
    { id: 'B', cat: 'meal', name: '蔬果高湯粥', spec: '每組 2 包・120g／包', unit: '組', price: 160, temp: 'frozen', art: 'bowl', age: '6 個月以上', season: '無調味', veg: true, brand: '芽米寶貝', tag: '入門首選',
      desc: '蔬果熬高湯，米粒煮到軟爛，剛開始吃粥的寶寶最適合。',
      flavors: [['B01','地瓜蘋果藜麥粥'],['B02','地瓜葉地瓜南瓜粥'],['B03','高麗菜黑木耳紅棗粥'],['B06','紫山藥紅豆芋頭粥'],['B09','青花玉米蓮藕粥'],['B10','栗子馬鈴薯紫米粥']] },
    { id: 'C', cat: 'meal', name: '雞骨高湯粥', spec: '每組 2 包・120g／包', unit: '組', price: 160, temp: 'frozen', art: 'bowl', age: '7 個月以上', season: '無調味', brand: '芽米寶貝', tag: '回購王',
      desc: '雞骨慢熬高湯，加入肉類蛋白質，口味最多、最好輪替。',
      flavors: [['C01','黑木耳吻魚菇菇粥'],['C02','高鈣魚仔蔬菜粥'],['C04','紫山藥洋蔥鮭魚粥'],['C05','咕雞咕雞蔬菜粥'],['C06','胡蘿蔔莧籽小雞粥'],['C07','田園蔬菜小牛粥'],['C08','鮮菇小牛藜麥粥'],['C09','蘋果香菇小雞粥'],['C10','高纖蔬食小豬粥'],['C13','根莖野菜吻魚粥'],['C15','酪梨鮭魚蔬菜粥'],['C16','元氣酪梨豬豬粥'],['C20','小米燕麥雞蓉粥'],['C21','台式豬豬羅宋粥'],['C22','枸杞地瓜小雞粥'],['C23','南瓜牛牛玉米粥']] },
    { id: 'CC', cat: 'meal', name: '魚骨高湯粥', spec: '每組 2 包・120g／包', unit: '組', price: 180, temp: 'frozen', art: 'fish', age: '7 個月以上', season: '無調味', brand: '芽米寶貝',
      desc: '魚骨熬湯，去刺魚肉，鮮味足，寶寶比較願意吃。',
      flavors: [['CC01','田園時蔬鯛魚粥'],['CC02','陽光彩蔬鯛魚粥'],['CC03','元氣蔬菜鱸魚粥'],['CC04','黃金鱘龍菇菇粥']] },
    { id: 'I', cat: 'meal', name: '高湯與單品', spec: '每組 3 包・120g／包', unit: '組', price: 140, temp: 'frozen', art: 'pot', age: '6 個月以上', season: '無調味', brand: '芽米寶貝',
      desc: '自己煮副食品的好幫手，高湯、高湯飯、蔬果麵。',
      flavors: [['I01','芽米雞骨高湯（6m+）'],['I02','芽米高湯飯（13m+）'],['I03','天然日曬蔬果麵（13m+，100g／包）']] },

    // ── 炊飯・燴料・麵 ──
    { id: 'D', cat: 'adv', name: '寶寶炊飯', spec: '每組 2 盒・150g／盒', unit: '組', price: 210, temp: 'frozen', art: 'rice', age: '13 個月以上', season: '微調味', brand: '芽米寶貝', tag: '人氣',
      desc: '從粥進階到飯，顆粒感剛好，練習咀嚼。',
      flavors: [['D01','藜麥地瓜鮮菇炊飯'],['D02','彩虹小雞木耳炊飯'],['D03','小豬芋頭藜麥炊飯'],['D04','莧籽牛肉蔬菜炊飯'],['D05','香檸羅勒豬豬炊飯'],['D06','松子青醬雞肉炊飯'],['D07','高麗菜豬肉鹽麴炊飯'],['D08','椰香咖哩雞肉炊飯'],['D09','日式鮭魚菇菇炊飯',null,230],['D10','紅醬牛肉起司炊飯',null,230],['D11','鹽麴海鮮起司炊飯',null,230],['D12','南洋椰香豬肉炊飯']] },
    { id: 'E', cat: 'adv', name: '燴料', spec: '每組 2 包・120g／包', unit: '組', price: 160, temp: 'frozen', art: 'jar', age: '13 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '淋在飯或麵上就是一餐，大人加熱也能一起吃。',
      flavors: [['E01','芽米美味肉燥'],['E03','馬鈴薯燉雞肉燴料'],['E04','鮮嫩小牛蔬菜燴料'],['E05','牛奶鮭魚馬鈴薯燴料'],['E07','義式茄香起司肉醬'],['E08','奶香時蔬雞肉燴料']] },
    { id: 'F', cat: 'adv', name: '烏龍麵食', spec: '每組 2 包・150g／包', unit: '組', price: 195, temp: 'frozen', art: 'noodle', age: '18 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '請依寶寶咀嚼、吞嚥能力，剪成適口大小。',
      flavors: [['F01','豚肉鮮蔬烏龍麵'],['F02','鯛魚蔬菜烏龍麵'],['F03','茄香牛肉烏龍麵'],['F04','日式嫩雞烏龍麵']] },
    { id: 'G', cat: 'adv', name: '芽米八寶粥', spec: '每組 2 包・120g／包', unit: '組', price: 140, temp: 'frozen', art: 'bowl', age: '15 個月以上', season: '微調味', veg: true, brand: '芽米寶貝',
      desc: '甜粥，點心時間或早餐都適合。', flavors: [['G01','芽米八寶粥']] },
    { id: 'J', cat: 'adv', name: '手工水餃', spec: '每包約 25 顆・500g±15g', unit: '包', price: 205, temp: 'frozen', art: 'dumpling', age: '18 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '小顆好入口，冬季限定。', flavors: [['J01','手工高麗菜豬肉水餃','冬'],['J02','手工玉米豬肉水餃','冬']] },

    // ── 點心・米餅 ──
    { id: 'R', cat: 'snack', name: '大家好米餅', spec: '棒狀 45g／米菓棒 40g', unit: '包', price: 140, temp: 'ambient', art: 'stick', age: '', season: '無調味', veg: true, brand: '芽米寶貝', tag: '新口味',
      desc: '常溫好攜帶，出門、搭車安撫神器。',
      flavors: [['R01','棒狀米餅（原味）','new'],['R08','棒狀米餅（藍莓）','new'],['R09','棒狀米餅（香蕉）','new'],['R13','棒狀米餅（蘋果）','new'],['R12','米菓棒（菠菜）','new']] },
    { id: 'S', cat: 'snack', name: '水果凍乾', spec: '12g／包', unit: '包', price: 140, temp: 'ambient', art: 'berry', age: '12 個月以上', season: '無調味', veg: true, brand: '芽米寶貝',
      desc: '整顆水果冷凍乾燥，入口即化。', flavors: [['S01','芽米草莓凍乾'],['S02','芽米蘋果凍乾']] },
    { id: 'Q', cat: 'snack', name: '寶寶純豬肉鬆', spec: '每盒 8 包・13g×8', unit: '盒', price: 250, temp: 'ambient', art: 'jar', age: '12 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '小包裝不怕受潮，拌粥拌飯都好用。', flavors: [['Q01','原味'],['Q02','海藻']] },
    { id: 'K', cat: 'snack', name: '脆皮Q心貝果', spec: '單顆', unit: '個', price: 55, temp: 'frozen', art: 'bagel', age: '18 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '外脆內Q，回烤一下就好吃。', flavors: [['K01','貝果（原味）80g'],['K02','貝果（起司）90g',null,60]] },
    { id: 'M', cat: 'snack', name: '寶寶饅頭', spec: '每包', unit: '包', price: 182, temp: 'frozen', art: 'bun', age: '', brand: '芽米寶貝',
      desc: '蒸一下就能吃，早餐最省事。', flavors: [['M1','無糖無鹽饅頭'],['M2','無堅果饅頭',null,185],['M3','有堅果饅頭',null,189]] },
    { id: 'Z01', cat: 'snack', name: '袋熊走保溫保冷袋', spec: '單個', unit: '個', price: 250, temp: 'ambient', art: 'bag', age: '', brand: '芽米寶貝',
      desc: '寄餐外帶、出門裝副食品都好用。（門市加購價 $150）' },
    { id: 'Z05', cat: 'snack', name: '芽米熊不織布提袋', spec: '單個', unit: '個', price: 25, temp: 'ambient', art: 'bag', age: '', brand: '芽米寶貝',
      desc: '輕巧好收納，來店取貨、裝寶寶用品都方便。' },

    // ── 媽媽養生（自家，示意）──
    { id: 'mm-chicken', cat: 'mama', name: '滴雞精', spec: '10 入', unit: '盒', price: 980, temp: 'frozen', art: 'bottle', own: true, todo: true, age: '',
      desc: '孕期、產後、哺乳期補充。' },
    { id: 'mm-8more', cat: 'mama', name: '8more 白木耳飲', spec: '單瓶', unit: '瓶', price: 45, temp: 'ambient', art: 'drink', own: true, todo: true, age: '',
      desc: '店裡招牌，冰過更好喝。' },
    { id: 'mm-confine', cat: 'mama', name: '孕期月子養生餐', spec: '單日份', unit: '日', price: 680, temp: 'frozen', art: 'pot', own: true, todo: true, age: '',
      desc: '一天份湯品與主食，可預訂連續配送。' },
    // ── 淨水・好水（EVERPOLL 愛科濾淨，林口門市代理）──
    { id: 'EP-RO115AI', cat: 'water', name: '智能RO快煮壺', model: 'RO-115AI', spec: '桌上型・免安裝', unit: '台', price: 13800, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/ro115ai.webp', age: '', tag: '免安裝',
      desc: '放在桌上就能用的 RO 快煮壺，不用打牆、不用接管線，租屋或不方便裝機的家庭也適合。' },
    { id: 'EP-RO115AI-F', cat: 'water', name: 'RO-115AI 專用濾芯組（三入）', model: 'RO-AI-1Y', spec: '三入組', unit: '組', price: 2478, temp: 'ambient', art: 'box', brand: 'EVERPOLL', img: 'assets/brands/everpoll/ro115ai-filter.webp', age: '',
      desc: '智能RO快煮壺 RO-115AI 專用的三支濾芯，定期更換維持出水品質。' },
    { id: 'EP-RO115AI-P', cat: 'water', name: '智能RO快煮壺 多功能水壺', model: 'RO-115AI08', spec: '單個', unit: '個', price: 700, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/ro115ai-pot.webp', age: '',
      desc: 'RO-115AI 的替換水壺，多一個輪流使用、清洗更方便。' },
    { id: 'EP-TLS', cat: 'water', name: '智能感應冰熱飲水機', model: 'TLS-UV-B／TLS-UV-W', spec: '直立式・需安裝', unit: '台', price: 19800, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/tls-uv.webp', age: '', install: true,
      desc: '直立式冰熱飲水機，有曜黑、雪花白兩色。', flavors: [['B','曜黑'],['W','雪花白']] },
    { id: 'EP-EP168', cat: 'water', name: '廚下型雙溫無壓飲水機', model: 'EP-168', spec: '廚下型・需安裝', unit: '台', price: 18500, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/ep168.webp', age: '', install: true,
      desc: '裝在廚房水槽下方，檯面只留一支出水龍頭。' },
    { id: 'EP-EP166', cat: 'water', name: '廚下型雙溫無壓飲水機 mini', model: 'EP-166 mini', spec: '廚下型・需安裝', unit: '台', price: 17000, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/ep166mini.webp', age: '', install: true, tag: '新品',
      desc: '機身更小的廚下型雙溫飲水機，水槽下空間有限也放得下。' },
    { id: 'EP-GS680', cat: 'water', name: '除氯沐浴器', model: 'GS-680', spec: '單個', unit: '個', price: 6280, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/gs680.webp', age: '',
      desc: '裝在蓮蓬頭前的除氯沐浴器，全家洗澡用水都能用。' },
    { id: 'EP-GS680F', cat: 'water', name: '除氯沐浴器專用濾心', model: 'GS-680F', spec: '單支', unit: '支', price: 2950, temp: 'ambient', art: 'box', brand: 'EVERPOLL', img: 'assets/brands/everpoll/gs680f.webp', age: '',
      desc: 'GS-680 除氯沐浴器的替換濾心。' },
    { id: 'EP-YY01', cat: 'water', name: 'EVERPOLL 迷你保溫瓶', model: 'YY010／YY011', spec: '13 周年紀念款', unit: '個', price: 500, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/yy010.webp', age: '',
      desc: '小巧好帶的保溫瓶，媽媽包放得下。', flavors: [['YY010','黑'],['YY011','白']] },
    { id: 'EP-EC360', cat: 'water', name: '環保寵愛杯', model: 'EC360', spec: '單個', unit: '個', price: 1680, temp: 'ambient', art: 'bottle', brand: 'EVERPOLL', img: 'assets/brands/everpoll/ec360.webp', age: '',
      desc: 'EVERPOLL 隨行杯，出門帶自己的水。' }
  ],

  /* 口味食材標籤（一週菜單「想先避開的食材」用）
   * 只依「品名」判斷，沒有核對包裝成分表：品名沒寫到的食材（例如麵條或高湯裡可能有的蛋、乳）不會被標出來
   * 上線前請逐項拿包裝成分表核對後修正，有疑慮寧可多標
   * 過敏相關：蛋、魚、海鮮、牛、乳製品、堅果；葷素判斷：雞、豬、牛、魚、海鮮（有任一項算葷）
   * C 雞骨高湯粥一律含雞（高湯）、CC 魚骨高湯粥一律含魚
   */
  flavorTags: {
    A03:[], A04:[], A05:[], A10:[], A11:[],
    B01:[], B02:[], B03:[], B06:[], B09:[], B10:[],
    C01:['雞','魚'], C02:['雞','魚'], C04:['雞','魚'], C05:['雞'], C06:['雞'], C07:['雞','牛'], C08:['雞','牛'], C09:['雞'],
    C10:['雞','豬'], C13:['雞','魚'], C15:['雞','魚'], C16:['雞','豬'], C20:['雞'], C21:['雞','豬'], C22:['雞'], C23:['雞','牛'],
    CC01:['魚'], CC02:['魚'], CC03:['魚'], CC04:['魚'],
    I01:['雞'], I02:['雞'], I03:[],
    D01:[], D02:['雞'], D03:['豬'], D04:['牛'], D05:['豬'], D06:['雞','堅果','乳製品'], D07:['豬'], D08:['雞'],
    D09:['魚'], D10:['牛','乳製品'], D11:['魚','海鮮','乳製品'], D12:['豬'],
    E01:['豬'], E03:['雞'], E04:['牛'], E05:['魚','乳製品'], E07:['豬','乳製品'], E08:['雞','乳製品'],
    F01:['豬'], F02:['魚'], F03:['牛'], F04:['雞'],
    G01:['堅果'],
    J01:['豬'], J02:['豬'],
    R01:[], R08:[], R09:[], R13:[], R12:[], S01:[], S02:[], Q01:['豬'], Q02:['豬'],
    K01:[], K02:['乳製品'], M1:[], M2:[], M3:['堅果']
    // D06 松子青醬：松子算堅果；青醬常加起司，保守標乳製品
    // G01 八寶粥：常見配料有花生，保守標堅果
    // E07 肉醬未寫哪種肉，暫標豬；I02 高湯飯以雞骨高湯推估
  },

  // 合作品牌（首頁品牌橫幅、品牌頁；之後新品牌加在這裡）
  brands: [
    { id: 'yummybaby', name: '芽米寶貝', logo: 'assets/yummybaby.svg', match: '芽米寶貝', desc: '嬰幼兒副食品專賣，寶寶泥、高湯粥、炊飯、米餅。林口門市為芽米寶貝經銷門市。' },
    { id: 'everpoll', name: 'EVERPOLL 愛科濾淨', logo: 'assets/brands/everpoll/logo.svg', match: 'EVERPOLL', desc: '台灣的淨水設備品牌，林口門市代理。飲水機、淨水器與沐浴除氯，挑適合家裡的一台。需要安裝的機型，請加官方 LINE 詢問。' },
    { id: 'beedoo', name: '貝多媽媽', logo: 'assets/logo.svg', match: '貝多媽媽', desc: '林口門市自家商品：滴雞精、8more 白木耳飲、月子養生餐。' }
  ],

  // 首頁上方推廣輪播（照順序輪播，link 是站內路徑）
  promos: [
    { title: '新春年貨開賣', sub: '年前冷凍宅配 1/28 收單，自取外送可以再晚一點', link: 'shop/cny/', cta: '逛年貨', color: 'rose', art: 'gift' },
    { title: 'EVERPOLL 淨水新上架', sub: '智能RO快煮壺，桌上型免安裝', link: 'products/EP-RO115AI/', cta: '看商品', color: 'sky', img: 'assets/brands/everpoll/ro115ai.webp' },
    { title: '你寄餐，我外送', sub: '寄餐 40 贈 8，再送 3 次週四外送', link: 'store/', cta: '看寄餐', color: 'butter', art: 'box' },
    { title: '幫寶寶排一週菜單', sub: '選月齡，7 天口味自動排好', link: 'menu/', cta: '開始排', color: 'mint', art: 'bowl' }
  ],

  // 首頁「回購清單」
  bestSellers: ['C', 'B', 'D', 'R'],

  // 會員示意資料（正式版從 POS 同步）
  demoMember: {
    name: '王○○', level: '芽芽會員', points: 386, since: '2023-05',
    keep: [
      { item: '雞骨高湯粥', left: 17, total: 48, exp: '2027-03-31' },
      { item: '寶寶炊飯', left: 6, total: 20, exp: '2027-02-28' }
    ],
    orders: [
      { date: '2026-12-18', no: 'S20261218-032', amount: 1260, where: '門市' },
      { date: '2026-11-30', no: 'S20261130-011', amount: 6400, where: '門市' }
    ]
  },

  tips: '肉筋、魚刺、蔬菜粗纖維屬於食材天然構造，生產前都經人工挑除，但無法百分之百去除，吃之前請留意。初期嘗試泥類或粥類，建議加高湯或開水調整濃稠度。13 個月以上系列口感會有明顯顆粒，請放慢速度、小口餵食。'
};

// 芽米商品照片：芽米官網各口味的主圖（爸爸確認副食品可以使用），檔案在 assets/products/yummy/<代碼>.webp
// 有照片的口味代碼列在這裡；每個系列的封面用第一個有照片的口味
window.BDM.yummyImgs = 'A03 A04 A05 A10 A11 B01 B02 B03 B06 B09 B10 C01 C02 C04 C05 C06 C07 C08 C09 C10 C13 C15 C20 C21 C22 C23 CC01 CC02 CC03 CC04 D01 D02 D03 D04 D05 D06 D07 D08 D09 D10 D11 D12 E01 E03 E04 E05 E07 E08 F01 F02 F03 F04 G01 I01 I02 I03 K01 K02 M1 M2 M3 Q01 Q02 R01 R08 R09 R12 R13 S01 Z01 Z05';
(function(D){
  const has = new Set(D.yummyImgs.split(' '));
  D.flavorImg = {};
  D.products.forEach(p => {
    const codes = (p.flavors||[]).map(f => f[0]).filter(c => has.has(c));
    if (has.has(p.id)) codes.unshift(p.id);
    codes.forEach(c => { D.flavorImg[c] = 'assets/products/yummy/' + c + '.webp'; });
    if (codes.length && !p.img) { p.img = D.flavorImg[codes[0]]; p.imgFull = true; }
  });
})(window.BDM);

