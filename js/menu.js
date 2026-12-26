/* 寶寶這週吃什麼：月齡一週菜單
 * 路由：/menu/ 互動工具、/menu/4m/ 6m/ 7m/ 10m/ 13m/ 18m/ 月齡說明頁（示範菜單用固定種子，預先渲染後 Google 讀得到）
 * 這支檔案只定義工具本身，由 app.js 呼叫 window.MENU_TOOL(api) 取得 view()
 * 寶寶暱稱只放在記憶體、只畫在圖卡上，不寫進 localStorage / sessionStorage，也不送到任何地方
 */
window.MENU_TOOL = function(api){
  const { D, esc, money, byId, flavorsOf, priceOf, addMany, setMeta, toast, ss } = api;
  const $ = (s,el=document)=>el.querySelector(s);

  /* ───────── 設定 ───────── */
  const AGES = [
    { k:'4',  label:'4–5 個月',   rep:4,  slug:'4m',  maxMeals:1, demo:1, h:'4 個月' },
    { k:'6',  label:'6 個月',     rep:6,  slug:'6m',  maxMeals:3, demo:1, h:'6 個月' },
    { k:'7',  label:'7–9 個月',   rep:7,  slug:'7m',  maxMeals:3, demo:2, h:'7 個月' },
    { k:'10', label:'10–12 個月', rep:10, slug:'10m', maxMeals:3, demo:2, h:'10 個月' },
    { k:'13', label:'13–17 個月', rep:13, slug:'13m', maxMeals:3, demo:3, h:'13 個月' },
    { k:'18', label:'18–24 個月', rep:18, slug:'18m', maxMeals:3, demo:3, h:'18 個月' }
  ];
  // 排菜單用的系列（點心類、單位不是一餐的手工水餃不排）
  const SERIES = ['A','B','I','C','CC','D','E','G','F'];
  const MAX_AGE = { A:9 };              // 寶寶泥是泥狀，10 個月以後不再排
  const FLAVOR_MIN = { I02:13, I03:13 }; // 品名寫 13m+ 的口味
  const CAP = { I:1, G:1 };             // 高湯、八寶粥一週最多 1 次；其他口味一週最多 2 次
  const MEAT = ['雞','豬','牛','魚','海鮮'];
  const AVOID = ['蛋','魚','牛','乳製品','堅果'];
  const DAYS = ['週一','週二','週三','週四','週五','週六','週日'];
  const MEALN = { 1:['這一餐'], 2:['午餐','晚餐'], 3:['早餐','午餐','晚餐'] };
  const DISCLAIMER = '本工具僅供菜單規劃參考，不是營養或醫療建議，寶寶的飲食請諮詢兒科醫師。';
  const TAG_NOTE = '避開食材是依品名判斷，過敏請以包裝成分表為準。';
  const SRC = {
    ntuh: ['臺大醫院健康電子報 2021 年 1–2 月號〈成功副食品添加技巧〉', 'https://epaper.ntuh.gov.tw/health/202102/pdf/%E5%81%A5%E5%BA%B7%E7%87%9F%E9%A4%8A%E8%A3%9C%E7%B5%A6%E7%AB%99-%E6%B7%BB%E5%8A%A0%E5%89%AF%E9%A3%9F%E5%93%81.pdf'],
    mohw: ['衛生福利部〈何時添加副食品較好？國健局與專家提出剖析！〉', 'https://www.mohw.gov.tw/cp-16-25780-1.html']
  };
  // 月齡說明頁文字：質地依臺大醫院營養室衛教表格，開始時機依衛福部文章；餐數查不到明確數字，不寫數字
  const SEO = {
    '4m': { p:[
      '衛福部的文章引述國健局說法：6 個月開始添加副食品是國際上的主流建議；如果要提早，至少要滿 4 個月，而且寶寶頸部要夠穩、扶著能坐好、湯匙餵食時舌頭不會一直把食物頂出來。要不要提早，建議先問兒科醫師。',
      '臺大醫院營養室把 4 到 6 個月歸在吞嚥期，質地從液體慢慢到糊狀，吃食物原味，不加調味料。'],
      meals:'一天吃幾餐、每餐吃多少，衛教資料沒有給固定數字，每個寶寶差很多。下面的示範菜單以一天 1 餐排，只用單一食材的寶寶泥，比較好一次看一種。', src:['mohw','ntuh'] },
    '6m': { p:[
      '6 個月還在臺大醫院營養室說的吞嚥期，質地以液體到糊狀為主，原味不調味。衛福部的文章也提到，6 個月是國際上建議開始添加副食品的時間。',
      '芽米的蔬果高湯粥與雞骨高湯標示 6 個月以上，可以接在寶寶泥後面慢慢試。'],
      meals:'餐數與份量沒有統一標準，請依寶寶接受的程度慢慢加，有疑問問兒科醫師。示範菜單以一天 1 餐排。', src:['ntuh','mohw'] },
    '7m': { p:[
      '臺大醫院營養室把 7 到 9 個月歸在咀嚼期：寶寶開始長牙，質地改成軟質，從剁碎慢慢到小丁；食物種類可以陸續加入豆魚蛋肉類，以及高湯或少量油脂，一樣吃原味不調味。',
      '芽米的雞骨高湯粥、魚骨高湯粥標示 7 個月以上，有肉、有魚，口味多，好輪替。'],
      meals:'一天幾餐每個寶寶不同，下面的示範菜單以一天 2 餐排，只是排法示範，不是建議餐數。', src:['ntuh'] },
    '10m': { p:[
      '10 到 12 個月在臺大醫院營養室的分類是咬嚼期，口腔肌肉更有力，質地從大丁、小條狀到塊狀，寶寶也會開始想自己拿東西吃。一樣以食物原味為主。',
      '這個階段芽米還是以高湯粥為主，雞骨、魚骨、蔬果三種高湯輪著吃，寶寶比較不會膩。'],
      meals:'示範菜單以一天 2 餐排，只是排法示範。寶寶要吃幾餐，請依寶寶狀況和兒科醫師討論。', src:['ntuh'] },
    '13m': { p:[
      '過了 1 歲，臺大醫院營養室寫的是慢慢轉成餐桌飲食，跟大人吃的東西越來越像，質地從丁狀、條狀到塊狀；可以加少許鹽或醬油，避開辛辣和刺激的調味。',
      '芽米的炊飯、燴料標示 13 個月以上，顆粒感比粥明顯，適合練習咀嚼。第一次吃請放慢速度、小口餵。'],
      meals:'示範菜單以一天 3 餐排，只是排法示範，實際依家裡的作息調整。', src:['ntuh'] },
    '18m': { p:[
      '18 個月以後一樣是 1 歲以後的餐桌飲食階段，質地以條狀、塊狀為主，調味清淡，避開辛辣刺激。',
      '芽米的烏龍麵、八寶粥這時都能排進來。麵條請依寶寶咀嚼、吞嚥能力剪成適口大小。'],
      meals:'示範菜單以一天 3 餐排，只是排法示範，實際依家裡的作息調整。', src:['ntuh'] }
  };

  /* ───────── 口味索引 ───────── */
  const tagsOf = code => (D.flavorTags && D.flavorTags[code]) || [];
  const minAgeOf = p => parseInt(p.age,10) || 0;
  const FL = {};
  SERIES.forEach(s=>{ const p=byId(s); if(!p) return; const ms=minAgeOf(p);
    flavorsOf(p).forEach(f=>{ const t=tagsOf(f.code);
      FL[f.code] = { code:f.code, s, p, name:f.name.replace(/（.*?）/g,''), mark:f.mark, tags:t, meat:t.some(x=>MEAT.includes(x)),
        ms: FLAVOR_MIN[f.code]||ms, sms: ms, cap: CAP[s]||2, perSet: perSetOf(p) }; }); });
  function perSetOf(p){ const m=String(p.spec).match(/每組\s*(\d+)\s*[包盒]/); return m?+m[1]:1; }
  const ageIdx = k => AGES.findIndex(a=>a.k===k);

  function pool(ai, avoid){
    const a=AGES[ai];
    return Object.values(FL).filter(f=> f.ms<=a.rep && !(MAX_AGE[f.s] && a.rep>MAX_AGE[f.s]) && !f.tags.some(t=>avoid.includes(t)));
  }
  // 這個月齡新出現的系列：系列起始月齡落在「上一段月齡（不含）～這一段月齡」
  function newSeries(ai, P){
    const prev = ai>0 ? AGES[ai-1].rep : 0, rep = AGES[ai].rep;
    return SERIES.filter(s=>{ const f=P.find(x=>x.s===s); return f && f.sms>prev && f.sms<=rep; });
  }
  // 新系列錯開 3 天出場：第 1、4、7 天
  function introOf(ai, P){ const o={}; newSeries(ai,P).forEach((s,i)=>o[s]=Math.min(6,i*3)); return o; }

  function rng(seed){ let a=seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  const hash = s => [...String(s)].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0, 2166136261);

  function generate(ai, meals, avoid, seed){
    const R=rng(seed), P=pool(ai,avoid), intro=introOf(ai,P), news=Object.keys(intro), rep=AGES[ai].rep;
    const mixed = P.some(f=>f.meat) && P.some(f=>!f.meat);
    const cnt={}, grid=[], seen=new Set(); let prev=null, yesterday=[];
    for(let d=0; d<7; d++){
      const row=[];
      for(let m=0; m<meals; m++){
        let cand = P.filter(f=>(cnt[f.code]||0)<f.cap && !(f.s in intro && intro[f.s]>d) && !row.includes(f.code));
        // 新系列在自己的出場日排在當天第一餐
        const due = m===0 && news.find(s=>intro[s]===d && !seen.has(s));
        if(due){ const c2=cand.filter(f=>f.s===due); if(c2.length) cand=c2; }
        if(!cand.length){ row.push(null); continue; }
        let best=null, bs=-1;
        for(const f of cand){
          let s = R();
          // 一組 2 包：同口味排滿 2 次剛好吃完一組，所以優先把吃過一次的口味排第二次（隔天以後）
          if(cnt[f.code]===1 && f.perSet>=2) s += 1.3; else if(!cnt[f.code]) s += 0.9;
          if(mixed && prev!==null && f.meat!==prev) s += 1.6;
          if(!yesterday.includes(f.code)) s += 0.8;
          s += (f.sms/rep)*0.8;
          if(f.cap===1) s -= 0.5;
          if(s>bs){ bs=s; best=f; }
        }
        cnt[best.code]=(cnt[best.code]||0)+1; seen.add(best.s); row.push(best.code); prev=best.meat;
      }
      grid.push(row); yesterday=row;
    }
    return grid;
  }
  // 每個新系列第一次出現的格子
  function firsts(ai, grid, avoid){
    const P=pool(ai,avoid), news=newSeries(ai,P), out=new Set(), done=new Set();
    grid.forEach((row,d)=>row.forEach((c,m)=>{ const f=c&&FL[c]; if(f && news.includes(f.s) && !done.has(f.s)){ done.add(f.s); out.add(d+'-'+m); } }));
    return out;
  }
  function swapCell(ai, grid, avoid, d, m){
    const P=pool(ai,avoid), intro=introOf(ai,P), cur=grid[d][m], cnt={};
    grid.forEach((row,i)=>row.forEach((c,j)=>{ if(c && !(i===d&&j===m)) cnt[c]=(cnt[c]||0)+1; }));
    let cand = P.filter(f=>f.code!==cur && (cnt[f.code]||0)<f.cap && !(f.s in intro && intro[f.s]>d) && !grid[d].includes(f.code));
    if(cur && firsts(ai,grid,avoid).has(d+'-'+m)){
      const same=cand.filter(f=>f.s===FL[cur].s);
      cand = same.length ? same : cand.filter(f=>!(f.s in intro));
    } else {
      // 不讓新系列提早到「第一次吃」那格之前
      const fs=firsts(ai,grid,avoid), firstPos={};
      fs.forEach(k=>{ const [i,j]=k.split('-').map(Number); firstPos[FL[grid[i][j]].s]=i*10+j; });
      cand = cand.filter(f=>!(f.s in firstPos) || firstPos[f.s] < d*10+m);
    }
    if(!cand.length) return false;
    const prevC = m>0 ? grid[d][m-1] : (d>0 ? grid[d-1][grid[d-1].length-1] : null), prevMeat = prevC && FL[prevC] ? FL[prevC].meat : null;
    let best=null, bs=-1;
    cand.forEach(f=>{ let s=Math.random(); if(!cnt[f.code]) s+=0.8; if(prevMeat!==null && f.meat!==prevMeat) s+=0.6; if(s>bs){bs=s;best=f;} });
    grid[d][m]=best.code; return true;
  }

  /* ───────── 統計 ───────── */
  function stats(grid){
    const byCode={}; grid.flat().filter(Boolean).forEach(c=>byCode[c]=(byCode[c]||0)+1);
    let weekExact=0, weekSets=0, price=0; const items=[];
    Object.entries(byCode).forEach(([c,n])=>{ const f=FL[c]; const sets=Math.ceil(n/f.perSet); weekExact+=n/f.perSet; weekSets+=sets; price+=sets*priceOf(f.p,c); items.push([f.s,sets,c]); });
    const kp=D.keepPromo||{buy:40,free:8,freeDelivery:3};
    return { meals:grid.flat().filter(Boolean).length, weekSets, price, items, month:Math.ceil(weekExact*30/7), keepWeeks: weekExact? Math.floor((kp.buy+kp.free)/weekExact):0, kp };
  }

  /* ───────── 狀態（不含暱稱） ───────── */
  let nick = '';
  const blank = () => ({ step:0, age:null, meals:null, avoid:[], seed:0, grid:null, code:'' });
  let st = Object.assign(blank(), ss.get('bdm-menu', {}));
  const save = () => ss.set('bdm-menu', st);
  function trialCode(){
    const A='ACDEFGHJKMNPQRTUVWXY3469'; let s=''; const r=new Uint32Array(5);
    (window.crypto||{}).getRandomValues ? crypto.getRandomValues(r) : r.forEach((_,i)=>r[i]=Math.random()*1e9);
    r.forEach(x=>s+=A[x%A.length]); return 'BD-'+s;
  }

  /* ───────── 畫面 ───────── */
  const tableHTML = (ai, grid, avoid, opt={}) => {
    const meals=grid[0].length, fs=firsts(ai,grid,avoid), names=MEALN[meals];
    return `<div class="mt-wk"><table class="mt-tb m${meals}">
      <thead><tr><th scope="col"><span class="sr">星期</span></th>${names.map(n=>`<th scope="col">${n}</th>`).join('')}</tr></thead>
      <tbody>${grid.map((row,d)=>`<tr><th scope="row">${DAYS[d]}</th>${row.map((c,m)=>{
        const f=c&&FL[c];
        if(!f) return `<td class="mt-c empty"><span class="mt-free">這格自己安排</span></td>`;
        const first=fs.has(d+'-'+m);
        return `<td class="mt-c ${f.meat?'meat':'veg'}${first?' first':''}"><a href="products/${f.s}/"><em>${esc(f.code)}<span class="mt-sn">・${esc(f.p.name)}</span></em><b>${esc(f.name)}</b>${first?'<span class="mt-new">第一次吃，觀察 3 天</span>':''}</a>${opt.swap?`<button type="button" class="mt-swap" data-swap="${d}-${m}" aria-label="換掉${DAYS[d]}${names[m]}：${esc(f.name)}">換</button>`:''}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="mt-legend"><span><i class="dot veg"></i>蔬食</span><span><i class="dot meat"></i>有肉或魚</span>${fs.size?'<span><i class="dot new"></i>新系列第一次出現，觀察 3 天再加下一樣新的；已經吃過可以略過</span>':''}</p>`;
  };
  const disclaimerHTML = () => `<p class="mt-disc">${DISCLAIMER}</p>`;

  function stepHTML(){
    const s=st.step, a=st.age!==null?AGES[ageIdx(st.age)]:null;
    const dots = `<div class="mt-prog" aria-label="第 ${s+1} 題，共 4 題">${[0,1,2,3].map(i=>`<i class="${i<=s?'on':''}"></i>`).join('')}<span>${s+1} / 4</span></div>`;
    const back = s>0 ? `<button type="button" class="mt-back" data-mt="back">← 上一題</button>` : '';
    let body='';
    if(s===0) body = `<h2 id="mtQ" tabindex="-1">寶寶叫什麼名字？</h2><p class="mt-sub">選填，只會印在你下載的圖卡上，不會存下來，也不會傳到任何地方。</p>
      <div class="field"><label for="mtNick" class="sr">寶寶暱稱</label><input id="mtNick" maxlength="10" autocomplete="off" placeholder="例如：小米" value="${esc(nick)}"></div>
      <div class="mt-nav">${back}<button type="button" class="btn btn-ghost btn-sm" data-mt="skip">跳過</button><button type="button" class="btn btn-rose btn-sm" data-mt="nick">下一題</button></div>`;
    if(s===1) body = `<h2 id="mtQ" tabindex="-1">寶寶現在幾個月？</h2><p class="mt-sub">依芽米商品標示的月齡挑口味。</p>
      <div class="mt-opts c3" role="group" aria-label="月齡">${AGES.map(x=>`<button type="button" class="mt-o ${st.age===x.k?'on':''}" data-age-pick="${x.k}" aria-pressed="${st.age===x.k}"><b class="num">${esc(x.label.replace(' 個月',''))}</b><small>個月</small></button>`).join('')}</div>
      <div class="mt-nav">${back}</div>`;
    if(s===2) body = `<h2 id="mtQ" tabindex="-1">一天吃幾餐副食品？</h2><p class="mt-sub">${a&&a.maxMeals===1?'4–5 個月剛開始，工具先排一天一餐，用單一食材的寶寶泥。':'不確定的話，選現在大部分日子的餐數就好。'}</p>
      <div class="mt-opts c3" role="group" aria-label="一天幾餐">${[1,2,3].map(n=>{ const dis=a&&n>a.maxMeals; return `<button type="button" class="mt-o ${st.meals===n?'on':''}" data-meals="${n}" ${dis?'disabled':''} aria-pressed="${st.meals===n}"><b class="num">${n}</b><small>餐</small></button>`; }).join('')}</div>
      <div class="mt-nav">${back}</div>`;
    if(s===3){ const av=st.avoid, all=!av.length;
      body = `<h2 id="mtQ" tabindex="-1">有想先避開的食材嗎？</h2><p class="mt-sub">可以複選。${esc(TAG_NOTE)}</p>
      <div class="mt-opts c3" role="group" aria-label="想先避開的食材">${AVOID.map(t=>`<button type="button" class="mt-o chk ${av.includes(t)?'on':''}" data-avoid="${t}" aria-pressed="${av.includes(t)}"><b>${t}</b></button>`).join('')}<button type="button" class="mt-o chk ${all?'on':''}" data-avoid="all" aria-pressed="${all}"><b>都可以</b></button></div>
      <div class="mt-nav">${back}<button type="button" class="btn btn-rose" data-mt="go">排這週的菜單</button></div>`; }
    return `<div class="mt-quiz panel">${dots}${body}</div>`;
  }

  function resultHTML(){
    const ai=ageIdx(st.age), a=AGES[ai], g=st.grid, S=stats(g), kp=S.kp, line=String(D.store.lineUrl||'');
    const who = nick ? `${esc(nick)}的這一週` : '寶寶的這一週';
    const eggNote = st.avoid.includes('蛋') ? '<p class="mt-hint">目前沒有品名寫到蛋的口味，所以選了「蛋」菜單不會少掉口味。麵條、水餃皮、炊飯等可能用到蛋，請看包裝成分表。</p>' : '';
    const empties = g.flat().filter(c=>!c).length;
    return `<div class="mt-res">
      <div class="mt-res-head">
        <div><p class="mt-eyebrow">${esc(a.label)}・一天 ${st.meals} 餐${st.avoid.length?'・避開'+esc(st.avoid.join('、')):''}</p><h2 id="mtQ" tabindex="-1">${who}</h2></div>
        <div class="mt-acts"><button type="button" class="btn btn-ghost btn-sm" data-mt="reroll">整份重排</button><button type="button" class="btn btn-rose btn-sm" data-mt="card">下載圖卡</button></div>
      </div>
      <p class="mt-sub">每一格點下去可以看商品，按「換」只換那一格。同一個口味一週最多出現 2 次，葷素盡量輪著排。</p>
      ${tableHTML(ai,g,st.avoid,{swap:true})}
      ${empties?`<p class="mt-hint">避開的食材比較多，有 ${empties} 格排不到芽米的口味，留給自己煮或照平常的安排。</p>`:''}
      ${st.avoid.length?`<p class="mt-hint">${esc(TAG_NOTE)}</p>`:''}${eggNote}
      <div id="mtCardBox" class="mt-cardbox" hidden></div>
      <div class="mt-sum">
        <div class="mt-sum-n"><small>照這份菜單，一個月大約需要</small><b class="num">${S.month}</b><span>組</span></div>
        <div class="mt-sum-t">
          <p>這一週排了 ${S.meals} 餐，買整組大約 ${S.weekSets} 組，約 $${money(S.price)}。芽米一組多半是 2 包，一包剛好一餐。</p>
          <p><b>冷凍庫放不下？</b>寄餐買 ${kp.buy} 組送 ${kp.free} 組，共 ${kp.buy+kp.free} 組${S.keepWeeks?`，照這份菜單大約可以吃 ${S.keepWeeks} 週`:''}。放在林口門市冷凍庫分次拿，再送 ${kp.freeDelivery} 次週四外送。${kp.note?esc(kp.note)+'。':''}</p>
          <div class="mt-sum-b"><button type="button" class="btn btn-rose btn-sm" data-mt="cart">把這週份量加入購物車</button><a class="link-more" href="products/C/">逛逛全部口味</a></div>
        </div>
      </div>
      <div class="mt-coupon">
        <div class="mt-coupon-l"><small>請門市備貨</small><b class="num">${S.weekSets} 組</b><span>${esc(a.label)}${nick?'・'+esc(nick):''}</span></div>
        <div class="mt-coupon-r">
          <p>不想自己一項一項點？按「複製菜單」，貼到 LINE 傳給林口門市，或直接打電話，門市照這份菜單幫你備貨，可以來店取、週四外送，也可以寄餐。</p>
          <div class="mt-sum-b"><button type="button" class="btn btn-rose btn-sm" data-mt="copy">複製菜單傳給門市</button><a class="btn btn-ghost btn-sm" href="tel:${D.store.phone.replace(/-/g,'')}">打電話 ${esc(D.store.phone)}</a>${/^https:\/\//.test(line)?`<a class="btn btn-line btn-sm" href="${esc(line)}" target="_blank" rel="noopener">加 LINE 好友</a>`:''}</div>
        </div>
      </div>
      <p class="mt-again"><button type="button" class="mt-back" data-mt="restart">重新回答</button>　<a class="mt-back" href="menu/${a.slug}/">${esc(a.h)}副食品怎麼吃</a></p>
    </div>`;
  }

  function toolHTML(){ return st.step>=4 && st.grid && st.age!==null ? resultHTML() : stepHTML(); }

  function render(focus){
    const box=$('#mt'); if(!box) return;
    box.innerHTML = toolHTML();
    if(focus){ const el=$(focus,box)||$('#mtQ',box); if(el) el.focus({preventScroll:focus==='#mtQ'?false:true}); }
  }

  function view(arg){
    if(arg) return seoView(arg);
    setMeta('寶寶這週吃什麼｜月齡一週菜單・芽米寶貝林口門市・貝多媽媽', '回答 4 個問題，依寶寶月齡用芽米寶貝的口味排出一週 7 天的副食品菜單，可以單格換、整份重排、下載圖卡，也能直接傳給林口門市備貨。');
    const m = new URLSearchParams(location.search).get('m');
    if(m && ageIdx(m)>=0 && st.step<4 && st.age===null){ st.age=m; }
    return `<div class="page mt-page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / 一週菜單</div>
      <div class="mt-intro">
        <div><h1>寶寶這週吃什麼</h1><p class="mt-lead">回答 4 個問題，用芽米寶貝的口味，幫寶寶排好一週 7 天的副食品菜單。排好可以存成圖卡，貼在冰箱給家人看。</p></div>
        <ul class="mt-mlinks" aria-label="各月齡示範菜單">${AGES.map(x=>`<li><a href="menu/${x.slug}/">${esc(x.h)}</a></li>`).join('')}</ul>
      </div>
      <div id="mt" aria-live="polite">${toolHTML()}</div>
      ${disclaimerHTML()}
    </div></div>`;
  }

  function seoView(slug){
    const ai=AGES.findIndex(a=>a.slug===slug); const t=SEO[slug];
    if(ai<0||!t) return null;
    const a=AGES[ai], grid=generate(ai,a.demo,[],hash('demo-'+slug));
    const P=pool(ai,[]), series=SERIES.filter(s=>P.some(f=>f.s===s)).map(byId);
    setMeta(`${a.h}副食品一週菜單｜芽米寶貝林口門市・貝多媽媽`, `${a.h}寶寶副食品怎麼吃？整理臺大醫院、衛福部衛教的質地說明，附一份用芽米寶貝口味排好的一週示範菜單，也可以幫寶寶排專屬菜單。`);
    return `<div class="page mt-page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / <a href="menu/">一週菜單</a> / ${esc(a.h)}</div>
      <h1>${esc(a.h)}副食品一週菜單</h1>
      <div class="mt-seo">
        <div class="mt-seo-t">
          ${t.p.map(x=>`<p>${esc(x)}</p>`).join('')}
          <p>${esc(t.meals)}</p>
          <p class="mt-src">參考資料：${t.src.map(k=>`<a href="${SRC[k][1]}" target="_blank" rel="noopener">${esc(SRC[k][0])}</a>`).join('、')}</p>
        </div>
        <aside class="mt-seo-cta panel">
          <h2>幫寶寶排專屬菜單</h2>
          <p>選月齡、一天幾餐、想先避開的食材，1 分鐘排好一週，還能下載圖卡、傳給門市備貨。</p>
          <a class="btn btn-rose btn-block" href="menu/?m=${a.k}">幫我排專屬菜單</a>
        </aside>
      </div>
      <h2 class="mt-h2">${esc(a.label)}示範一週菜單</h2>
      <p class="mt-sub">一天 ${a.demo} 餐的示範排法，同一口味一週最多 2 次。每一格點進去可以看商品。</p>
      ${tableHTML(ai,grid,[])}
      <h2 class="mt-h2">這個月齡可以吃的芽米系列</h2>
      <ul class="mt-series">${series.map(p=>`<li><a href="products/${p.id}/"><b>${esc(p.name)}</b><small>${esc(p.age)}・${esc(p.spec)}</small></a></li>`).join('')}</ul>
      <p class="mt-other">其他月齡：${AGES.filter(x=>x.slug!==slug).map(x=>`<a href="menu/${x.slug}/">${esc(x.h)}</a>`).join('')}</p>
      ${disclaimerHTML()}
    </div></div>`;
  }

  /* ───────── 互動 ───────── */
  function goResult(newSeed){
    const ai=ageIdx(st.age);
    st.seed = newSeed ? (Math.random()*2**32)>>>0 : st.seed || (Math.random()*2**32)>>>0;
    st.grid = generate(ai, st.meals, st.avoid, st.seed);
    st.step = 4; save();
  }
  document.addEventListener('click', e=>{
    if(!$('#mt')) return;
    const b=e.target.closest('[data-mt],[data-age-pick],[data-meals],[data-avoid],[data-swap]'); if(!b || !$('#mt').contains(b)) return;
    const act=b.dataset.mt;
    if(act==='nick'){ nick=($('#mtNick').value||'').trim().slice(0,10); st.step=1; }
    else if(act==='skip'){ nick=''; st.step=1; }
    else if(act==='back'){ st.step=Math.max(0,st.step-1); }
    else if(act==='restart'){ const code=st.code; st=blank(); st.code=code; nick=''; save(); render('#mtQ'); window.scrollTo({top:$('#mt').getBoundingClientRect().top+scrollY-110,behavior:'smooth'}); return; }
    else if(act==='go'){ goResult(true); save(); render('#mtQ'); return; }
    else if(act==='reroll'){ goResult(true); render(); toast('已重新排一份'); return; }
    else if(act==='cart'){ const S=stats(st.grid); addMany(S.items); return; }
    else if(act==='card'){ makeCard(); return; }
    else if(act==='copy'){
      const S=stats(st.grid), a=AGES[ageIdx(st.age)];
      const lines=S.items.map(([sid,sets,code])=>{ const p=byId(sid), f=flavorsOf(p).find(x=>x.code===code); return `・${p.name}（${code} ${f?f.name:''}）× ${sets} ${p.unit||'組'}`; });
      const txt=['【貝多媽媽 一週菜單備貨】',`${a.label}・一天 ${st.meals} 餐${nick?'・'+nick:''}`,...lines,`共 ${S.weekSets} 組，約 $${money(S.price)}`,'','取貨方式：（來店取／週四外送／寄餐）','姓名：','電話：'].join('\n');
      const ok=()=>toast('已複製菜單，貼到 LINE 傳給門市就可以了');
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok,()=>prompt('請複製以下內容',txt)); else prompt('請複製以下內容',txt);
      return; }
    else if(b.dataset.agePick){ st.age=b.dataset.agePick; const a=AGES[ageIdx(st.age)]; if(st.meals && st.meals>a.maxMeals) st.meals=null; st.step=2; }
    else if(b.dataset.meals){ st.meals=+b.dataset.meals; st.step=3; }
    else if(b.dataset.avoid){ const t=b.dataset.avoid; if(t==='all') st.avoid=[]; else st.avoid = st.avoid.includes(t)? st.avoid.filter(x=>x!==t) : [...st.avoid,t]; save(); render('[data-avoid="'+t+'"]'); return; }
    else if(b.dataset.swap){ const [d,m]=b.dataset.swap.split('-').map(Number); if(swapCell(ageIdx(st.age),st.grid,st.avoid,d,m)){ save(); render('[data-swap="'+d+'-'+m+'"]'); } else toast('這一格沒有其他口味可以換了'); return; }
    save(); render('#mtQ');
  });
  document.addEventListener('keydown', e=>{ if(e.key==='Enter' && e.target.id==='mtNick'){ e.preventDefault(); const b=$('[data-mt="nick"]'); if(b) b.click(); } });

  /* ───────── 圖卡（canvas 1080×1350）───────── */
  const C = { rose:'#E26C78', roseD:'#C9505D', roseL:'#FBE3E5', butter:'#F6C65B', butterL:'#FFF3D3', mint:'#7FC79B', mintL:'#E2F4E8', sky:'#8FB2EE', skyL:'#E6EEFC', cream:'#FFF8F1', ink:'#4A2B30', ink2:'#7C5B60', ink3:'#A88E92', line:'#F0DCD8' };
  const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  let markImg = null;
  function loadMark(){
    if(markImg) return Promise.resolve(markImg);
    return fetch('assets/mark.svg').then(r=>r.ok?r.text():Promise.reject()).then(t=>new Promise((ok,no)=>{
      const svg=t.replace('<svg ','<svg width="600" height="600" '); const im=new Image();
      im.onload=()=>{ markImg=im; ok(im); }; im.onerror=no; im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    })).catch(()=>null);
  }
  function rr(ctx,x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
  // 單行放得下就單行，放不下就縮字，再不行拆兩行
  function fit(ctx, text, maxW, size, min, weight){
    for(let s=size; s>=min; s-=1){ ctx.font=`${weight} ${s}px ${FONT}`; if(ctx.measureText(text).width<=maxW) return {lines:[text], size:s}; }
    for(let s=size; s>=Math.max(14,min-6); s-=1){ ctx.font=`${weight} ${s}px ${FONT}`;
      for(let k=Math.ceil(text.length/2); k<text.length; k++){ const l=[text.slice(0,k),text.slice(k)]; if(l.every(x=>ctx.measureText(x).width<=maxW)) return {lines:l,size:s}; } }
    ctx.font=`${weight} ${min}px ${FONT}`; return {lines:[text], size:min};
  }
  function drawCard(mark){
    const W=1080, H=1350, cv=document.createElement('canvas'); cv.width=W; cv.height=H;
    const x=cv.getContext('2d'), ai=ageIdx(st.age), a=AGES[ai], g=st.grid, meals=g[0].length, fs=firsts(ai,g,st.avoid);
    x.fillStyle=C.cream; x.fillRect(0,0,W,H);
    // 上方粉色區塊＋波浪
    x.fillStyle=C.rose; x.fillRect(0,0,W,230);
    x.beginPath(); x.moveTo(0,230); for(let i=0;i<=6;i++){ const x0=i*180; x.quadraticCurveTo(x0+45,262,x0+90,230); x.quadraticCurveTo(x0+135,198,x0+180,230); } x.lineTo(W,0); x.lineTo(0,0); x.closePath(); x.fill();
    x.textBaseline='alphabetic'; x.fillStyle='#fff';
    x.font=`700 28px ${FONT}`; x.fillText('貝多媽媽・芽米寶貝 林口門市', 64, 78);
    const title = (nick||'寶寶')+'的這一週', tf=fit(x,title,700,74,44,900);
    x.font=`900 ${tf.size}px ${FONT}`; x.fillText(tf.lines.join(''), 64, 162);
    x.fillStyle=C.butter; x.font=`700 32px ${FONT}`; x.fillText(`${a.label}・一天 ${meals} 餐`, 64, 210);
    // logo
    x.fillStyle='#fff'; x.beginPath(); x.arc(930,128,92,0,Math.PI*2); x.fill();
    if(mark) x.drawImage(mark, 930-66, 128-66, 132, 132);
    // 欄名
    const left=64, dayW=104, gap=14, top=306, rowH=118, rowGap=8, colW=(W-left*2-dayW-gap*meals)/meals;
    x.fillStyle=C.ink3; x.font=`700 26px ${FONT}`; x.textAlign='center';
    MEALN[meals].forEach((n,m)=>{ if(meals>1) x.fillText(n, left+dayW+gap+m*(colW+gap)+colW/2, top-16); });
    const dayBg=[C.roseL,C.butterL,C.mintL,C.skyL,C.roseL,C.butterL,C.mintL], dayInk=[C.roseD,'#9A6A00','#2F7A4E','#3C64B1',C.roseD,'#9A6A00','#2F7A4E'];
    g.forEach((row,d)=>{
      const y=top+d*(rowH+rowGap);
      x.fillStyle=dayBg[d]; rr(x,left,y,dayW,rowH,26); x.fill();
      x.fillStyle=dayInk[d]; x.font=`900 34px ${FONT}`; x.textAlign='center'; x.fillText(DAYS[d], left+dayW/2, y+rowH/2+12);
      row.forEach((c,m)=>{
        const cx=left+dayW+gap+m*(colW+gap), f=c&&FL[c], first=fs.has(d+'-'+m);
        x.fillStyle='#fff'; rr(x,cx,y,colW,rowH,24); x.fill();
        x.lineWidth=3; x.strokeStyle= first? C.butter : C.line; x.stroke();
        // 左側葷素色條
        if(f){ x.fillStyle=f.meat?C.rose:C.mint; rr(x,cx+14,y+22,8,rowH-44,4); x.fill(); }
        x.textAlign='left';
        const tx=cx+36, maxW=colW-52;
        if(!f){ x.fillStyle=C.ink3; x.font=`500 26px ${FONT}`; x.fillText('自己安排', tx, y+rowH/2+9); return; }
        x.fillStyle=C.ink3; x.font=`600 20px ${FONT}`; x.fillText(f.code, tx, y+36);
        if(first){ x.font=`700 19px ${FONT}`; const lbl='第一次吃', w=x.measureText(lbl).width+20; x.fillStyle=C.butter; rr(x,cx+colW-w-12,y+14,w,30,15); x.fill(); x.fillStyle=C.ink; x.fillText(lbl,cx+colW-w-2,y+36); }
        const ft=fit(x,f.name,maxW, meals===1?40:meals===2?34:30, meals===3?24:26, 700);
        x.fillStyle=C.ink; x.font=`700 ${ft.size}px ${FONT}`;
        const lh=ft.size*1.2, by= ft.lines.length===1? y+rowH/2+ft.size*0.62+6 : y+58+ft.size*0.4;
        ft.lines.forEach((l,i)=>x.fillText(l, tx, by+i*lh - (ft.lines.length===2?ft.size*0.3:0)));
      });
    });
    // 頁尾
    const fy=top+7*(rowH+rowGap)+14; x.textAlign='left';
    x.fillStyle=C.butter; x.beginPath(); x.arc(left+12,fy+12,11,0,Math.PI*2); x.fill();
    x.fillStyle=C.ink2; x.font=`500 24px ${FONT}`; x.fillText('第一次吃：新的系列先單獨試，觀察 3 天', left+34, fy+21);
    x.fillStyle=C.rose; rr(x,left+500,fy+2,8,22,4); x.fill(); x.fillStyle=C.ink2; x.fillText('有肉或魚', left+516, fy+21);
    x.fillStyle=C.mint; rr(x,left+650,fy+2,8,22,4); x.fill(); x.fillStyle=C.ink2; x.fillText('蔬食', left+666, fy+21);
    x.strokeStyle=C.line; x.lineWidth=2; x.beginPath(); x.moveTo(left,fy+48); x.lineTo(W-left,fy+48); x.stroke();
    x.fillStyle=C.ink; x.font=`900 32px ${FONT}`; x.fillText('貝多媽媽　芽米寶貝 林口門市', left, fy+96);
    x.fillStyle=C.roseD; x.font=`700 30px ${FONT}`; x.textAlign='right'; x.fillText('beedoo.com.tw/menu/', W-left, fy+96);
    x.textAlign='left'; x.fillStyle=C.ink3; x.font=`400 20px ${FONT}`; x.fillText('僅供菜單規劃參考，不是營養或醫療建議，寶寶的飲食請諮詢兒科醫師。過敏請以包裝成分表為準。', left, fy+134);
    return cv;
  }
  function makeCard(){
    const btn=$('[data-mt="card"]'); if(btn) btn.disabled=true;
    const ready = (document.fonts&&document.fonts.ready) ? document.fonts.ready.catch(()=>{}) : Promise.resolve();
    Promise.all([ready, loadMark()]).then(([,mark])=>{
      const cv=drawCard(mark), url=cv.toDataURL('image/png');
      const box=$('#mtCardBox'); if(box){ box.hidden=false;
        box.innerHTML=`<div class="mt-card-h"><b>圖卡已下載</b><span class="mt-hint">手機沒有跳出下載的話，長按下面的圖片就能儲存。</span></div><img src="${url}" alt="${esc(nick||'寶寶')}的一週菜單圖卡" width="1080" height="1350">`; }
      const name=((nick||'寶寶').replace(/[\\/:*?"<>|]/g,''))+'_一週菜單.png';
      cv.toBlob(b=>{ if(!b) return; const u=URL.createObjectURL(b), l=document.createElement('a'); l.href=u; l.download=name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(()=>URL.revokeObjectURL(u),4000); }, 'image/png');
      if(btn) btn.disabled=false;
    });
  }

  return { view, AGES };
};
