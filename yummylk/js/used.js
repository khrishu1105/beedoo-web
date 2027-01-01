/* 貝多媽媽 換齡二手市集（寄賣）
 *   /secondhand/                 逛：搜尋、分類、年齡、狀況、排序（條件放在網址 ?q=&cat=&age=&cond=&sort=，可以分享）
 *   /secondhand/item/?id=U0012   單件商品頁：照片、說明、加入購物車／直接購買
 *   /secondhand/sell/            我要寄賣
 * 賣家線上申請 → 門市審核後直接上架，東西留在賣家家裡 → 有人下單才送來門市 → 店員檢查後交給買家（自取、宅配、超商）。
 * 買賣雙方不會看到對方的聯絡方式，問題都由門市轉達。
 * 資料：Supabase consign_items（官網只讀得到公開欄位，看不到賣家資料）
 *
 * 購物車：二手品用 U0012 當商品代碼，一件只能買一個。
 * 加進購物車時把名稱、價格、照片存在 localStorage（bdm-used），下次開網站先放回 D.products，購物車才認得。
 */
(function(){
  // 先把購物車裡的二手品放回商品清單（app.js 計算購物車時要找得到）
  const D = window.BDM; if(!D) return;
  try{ const snap=JSON.parse(localStorage.getItem('bdm-used')||'{}');
    Object.values(snap).forEach(v=>{ if(v&&/^U\d+$/.test(v.id)&&!D.products.some(p=>p.id===v.id)) D.products.push(v); }); }catch(e){}
})();

window.USED_TOOL = function({D,S,esc,money,setMeta,toast,add,inCart,goCheckout}){
  const C = D.consign, $ = (s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)];
  const OA = '@346boayt';
  const lineMsg = t => `https://line.me/R/oaMessage/${encodeURIComponent(OA)}/?${encodeURIComponent(t)}`;
  const photo = p => p ? `${S.url}/storage/v1/object/public/consign/${p}` : '';
  const code = id => 'U'+String(id).padStart(4,'0');
  const PER = 24;
  let items = null, loading = null, shown = PER;

  const avail = it => it.status==='listed' || (it.status==='held' && it.held_until && Date.parse(it.held_until) <= Date.now());
  const sold = it => it.status==='sold' || it.status==='settled';
  const badge = it => sold(it) ? '<span class="u-st sold">已售出</span>' : !avail(it) ? '<span class="u-st held">已被預訂</span>' : '';
  const off = it => it.orig_price && it.orig_price > it.price ? Math.round((1 - it.price/it.orig_price)*100) : 0;

  // 分類小圖示（線條）
  const ICON = {
    all:'<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    feeding:'<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M15 3l-3 8"/>',
    clothes:'<path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
    toys:'<rect x="4" y="11" width="7" height="9" rx="1"/><rect x="13" y="11" width="7" height="9" rx="1"/><rect x="8.5" y="3" width="7" height="8" rx="1"/>',
    outing:'<path d="M4 6h3l2 8h10l2-6H8"/><circle cx="9" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>',
    other:'<circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/>'
  };
  const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]||ICON.other}</svg>`;

  /* 篩選條件：存在網址 */
  function getF(){ const q=new URLSearchParams(location.search);
    return { q:(q.get('q')||'').slice(0,40), cat:C.cats[q.get('cat')]?q.get('cat'):'', age:C.ages[q.get('age')]?q.get('age'):'', cond:C.conds[q.get('cond')]?q.get('cond'):'', sort:['new','low','high','off'].includes(q.get('sort'))?q.get('sort'):'new', all:q.get('all')==='1' }; }
  function setF(patch){ const f=Object.assign(getF(),patch); const q=new URLSearchParams();
    if(f.q) q.set('q',f.q); if(f.cat) q.set('cat',f.cat); if(f.age) q.set('age',f.age); if(f.cond) q.set('cond',f.cond); if(f.sort!=='new') q.set('sort',f.sort); if(f.all) q.set('all','1');
    history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:'')); shown=PER; renderList(); }

  async function fetchItems(){
    if(items) return items;
    if(!loading) loading=(async()=>{
      if(!S.on||!S.anon) return items=[];
      try{ const cols='id,name,category,age_band,condition,price,orig_price,age_range,descr,photos,status,at_store,held_until,sold_at,created_at';
        const r=await fetch(`${S.url}/rest/v1/consign_items?select=${cols}&order=created_at.desc&limit=500`,{headers:{apikey:S.anon}});
        items=r.ok?await r.json():[]; if(!Array.isArray(items)) items=[]; }
      catch(e){ items=[]; }
      syncCart(); return items; })();
    return loading;
  }
  // 購物車裡的二手品如果已經被買走，標成售完
  function syncCart(){ (items||[]).forEach(it=>{ const p=D.products.find(x=>x.id===code(it.id)); if(p) p.soldOut=!avail(it); }); }

  /* ───────── 逛 ───────── */
  function browse(){
    setMeta(`${C.title}｜二手寶寶用品・貝多媽媽 林口`, '寶寶長大用不到的餵食用品、童裝、玩具、繪本、推車，在換齡二手市集找下一個有緣人。成交後先送到林口門市檢查，再自取、宅配或超商取貨。');
    const f=getF();
    return `<div class="page u-page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / ${esc(C.title)}</div>
      <section class="u-top">
        <div><h1>${esc(C.title)}</h1><p>寶寶長得好快，用不到的東西在這裡找下一個有緣人。</p></div>
        <a class="u-sellcard" href="secondhand/sell/"><b>家裡也有用不到的？</b><span>拍照上架到市集 ›</span></a>
      </section>
      <form class="u-search" id="uSearch" role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input id="uQ" type="search" placeholder="搜尋商品，例如：餐椅、繪本、外套" value="${esc(f.q)}" enterkeyhint="search" aria-label="搜尋換齡二手市集"><button type="button" class="u-clear" data-uclear aria-label="清除"${f.q?'':' hidden'}>×</button><button class="btn btn-rose btn-sm">搜尋</button></form>
      <nav class="u-cats" id="uCats" aria-label="分類"></nav>
      <div class="u-bar">
        <div class="u-filters">
          <label><span>寶寶年齡</span><select data-uf="age"><option value="">所有年齡</option>${Object.entries(C.ages).map(([k,t])=>`<option value="${k}"${f.age===k?' selected':''}>${esc(t)}</option>`).join('')}</select></label>
          <label><span>狀況</span><select data-uf="cond"><option value="">所有狀況</option>${Object.entries(C.conds).map(([k,t])=>`<option value="${k}"${f.cond===k?' selected':''}>${esc(t)}</option>`).join('')}</select></label>
          <label><span>排序</span><select data-uf="sort">${[['new','最新上架'],['low','價格低到高'],['high','價格高到低'],['off','最划算']].map(([k,t])=>`<option value="${k}"${f.sort===k?' selected':''}>${t}</option>`).join('')}</select></label>
          <label class="u-chk"><input type="checkbox" data-uf="all"${f.all?' checked':''}> 顯示已售出</label>
        </div>
        <span class="u-count" id="uCount"></span>
      </div>
      <div id="uGrid" class="u-grid">${Array.from({length:8},()=>'<div class="u-card sk"><div class="u-pic"></div><div class="u-body"><i></i><i></i></div></div>').join('')}</div>
      <div id="uMore"></div>
    </div></div>`;
  }
  function filtered(){
    const f=getF(), q=f.q.toLowerCase().split(/\s+/).filter(Boolean);
    let L=(items||[]).filter(it=>(f.all||!sold(it)) && (!f.cat||it.category===f.cat) && (!f.cond||it.condition===f.cond)
      && (!f.age||it.age_band===f.age||it.age_band==='all')
      && (!q.length||q.every(w=>`${it.name} ${it.descr||''} ${it.age_range||''} ${C.cats[it.category]||''} ${code(it.id)}`.toLowerCase().includes(w))));
    const t=it=>Date.parse(it.created_at);
    L.sort((a,b)=>(sold(a)-sold(b)) || (f.sort==='low'?a.price-b.price : f.sort==='high'?b.price-a.price : f.sort==='off'?off(b)-off(a) : t(b)-t(a)));
    return L;
  }
  const cardHTML = it => `<article class="u-card${sold(it)?' is-sold':''}">
    <a class="u-pic" href="secondhand/item/?id=${code(it.id)}">${it.photos&&it.photos[0]?`<img src="${esc(photo(it.photos[0]))}" alt="${esc(it.name)}" loading="lazy" width="400" height="400">`:''}${badge(it)}${off(it)>=30&&!sold(it)?`<span class="u-off">省 ${off(it)}%</span>`:''}</a>
    <div class="u-body"><div class="u-meta">${esc(C.conds[it.condition]||'')}${it.age_band&&it.age_band!=='all'?'・'+esc(C.ages[it.age_band]):''}</div>
      <h3><a href="secondhand/item/?id=${code(it.id)}">${esc(it.name)}</a></h3>
      <div class="u-price"><b class="num">$${money(it.price)}</b>${it.orig_price?`<del>$${money(it.orig_price)}</del>`:''}</div></div>
  </article>`;
  function renderList(){
    const g=$('#uGrid'); if(!g||!items) return;
    const f=getF(), pool=(items||[]).filter(it=>f.all||!sold(it));
    const n=k=>pool.filter(it=>!k||it.category===k).length;
    $('#uCats').innerHTML=[['','全部'],...Object.entries(C.cats)].filter(([k])=>!k||n(k)).map(([k,t])=>`<button class="u-cat${f.cat===k?' on':''}" data-ucat="${k}">${ico(k||'all')}<span>${esc(t)}</span><small>${n(k)}</small></button>`).join('');
    const L=filtered();
    $('#uCount').textContent=items.length?`共 ${L.length} 件`:'';
    if(!items.length){ g.innerHTML=`<div class="u-empty"><b>第一批好物整理中</b><p>很快就會上架。家裡有寶寶用不到的東西，也歡迎線上申請。</p><a class="btn btn-rose btn-sm" href="secondhand/sell/">看寄賣方式</a></div>`; $('#uMore').innerHTML=''; return; }
    if(!L.length){ g.innerHTML=`<div class="u-empty"><b>找不到符合的商品</b><p>換個關鍵字，或把篩選條件放寬一點。</p><button class="btn btn-ghost btn-sm" data-ureset>清除條件</button></div>`; $('#uMore').innerHTML=''; return; }
    g.innerHTML=L.slice(0,shown).map(cardHTML).join('');
    $('#uMore').innerHTML=L.length>shown?`<button class="btn btn-ghost u-morebtn" data-umore>再看 ${Math.min(PER,L.length-shown)} 件</button>`:'';
  }

  /* ───────── 單件商品頁 ───────── */
  function itemView(){
    setMeta(`${C.title}｜貝多媽媽`);
    return `<div class="page u-page"><div class="wrap" id="uItem"><div class="crumb"><a href="./">首頁</a> / <a href="secondhand/">${esc(C.title)}</a></div><p class="hint">載入中…</p></div></div>`;
  }
  function renderItem(){
    const box=$('#uItem'); if(!box) return;
    const id=Number((new URLSearchParams(location.search).get('id')||'').replace(/^U/i,''));
    const it=(items||[]).find(x=>x.id===id);
    if(!it){ box.innerHTML=`<div class="crumb"><a href="./">首頁</a> / <a href="secondhand/">${esc(C.title)}</a></div><div class="u-empty"><b>找不到這件商品</b><p>可能已經賣出一段時間、或賣家取回了。</p><a class="btn btn-rose btn-sm" href="secondhand/">逛其他好物</a></div>`; return; }
    setMeta(`${it.name} $${it.price}｜${C.title}・貝多媽媽`, `${C.conds[it.condition]||''}二手${it.name}，售價 $${it.price}${it.orig_price?`（原價 $${it.orig_price}）`:''}。成交後由林口門市檢查，可宅配、超商取貨或門市自取。`);
    const ph=it.photos||[], key=code(it.id), can=avail(it), here=inCart(key);
    const sameCat=(items||[]).filter(x=>x.id!==it.id&&x.category===it.category&&avail(x)).slice(0,4);
    const sh=D.shipping;
    box.innerHTML=`<div class="crumb"><a href="./">首頁</a> / <a href="secondhand/">${esc(C.title)}</a> / <a href="secondhand/?cat=${esc(it.category)}">${esc(C.cats[it.category]||'')}</a></div>
      <div class="u-pd">
        <div class="u-pd-gal">
          <div class="u-slides" id="uSlides">${ph.map((p,i)=>`<img src="${esc(photo(p))}" alt="${esc(it.name)} 照片 ${i+1}"${i?' loading="lazy"':''}>`).join('')||'<div class="u-nophoto"></div>'}${badge(it)}</div>
          ${ph.length>1?`<div class="u-thumbs">${ph.map((p,i)=>`<button data-uslide="${i}" class="${i?'':'on'}" aria-label="第 ${i+1} 張"><img src="${esc(photo(p))}" alt="" loading="lazy"></button>`).join('')}</div>`:''}
        </div>
        <div class="u-pd-info">
          <div class="u-meta">${key}・${esc(C.cats[it.category]||'')}</div>
          <h1>${esc(it.name)}</h1>
          <div class="u-price big"><b class="num">$${money(it.price)}</b>${it.orig_price?`<del>原價 $${money(it.orig_price)}</del>`:''}${off(it)?`<span class="u-offtag">省 ${off(it)}%</span>`:''}</div>
          <dl class="u-spec">
            <dt>狀況</dt><dd><b>${esc(C.conds[it.condition]||'')}</b><small>${esc((C.condNote||{})[it.condition]||'')}</small></dd>
            ${it.age_band||it.age_range?`<dt>適用</dt><dd>${esc([it.age_band&&it.age_band!=='all'?C.ages[it.age_band]:'',it.age_range||''].filter(Boolean).join('・')||'不限年齡')}</dd>`:''}
            <dt>數量</dt><dd>1 件（二手商品只有一件）</dd>
            <dt>到貨</dt><dd>${it.at_store?'現貨在林口門市':`下單後約 ${C.deliverDays} 天到門市`}<small>${it.at_store?'':'賣家送來後，店員檢查過才通知你付款取貨'}</small></dd>
          </dl>
          ${sold(it)?`<div class="u-buy"><span class="btn btn-ghost btn-block u-dis">已售出</span></div>`
            :!can?`<div class="u-buy"><span class="btn btn-ghost btn-block u-dis">已被預訂</span></div><a class="u-alt" href="${lineMsg(`如果 ${key}「${it.name}」沒有成交，請通知我`)}" target="_blank" rel="noopener">沒成交的話通知我 ›</a>`
            :`<div class="u-buy"><button class="btn btn-ghost" data-uadd="${key}"${here?' disabled':''}>${here?'已在購物車':'加入購物車'}</button><button class="btn btn-rose" data-ubuy="${key}">直接購買</button></div>`}
          <ul class="u-ship">
            <li><b>常溫宅配</b><span>$${sh.ambient.fee}${sh.ambient.freeOver?`，滿 $${money(sh.ambient.freeOver)} 免運`:''}</span></li>
            <li><b>超商取貨</b><span>$${sh.cvs.fee}${sh.cvs.freeOver?`，滿 $${money(sh.cvs.freeOver)} 免運`:''}</span></li>
            <li><b>林口門市自取</b><span>免運，到貨通知後來店看過再付款</span></li>
          </ul>
          <a class="u-ask" href="${lineMsg(`想問二手商品 ${key}「${it.name}」：`)}" target="_blank" rel="noopener">對這件有問題？用 LINE 問門市，我們幫你問賣家 ›</a>
        </div>
      </div>
      <div class="u-pd-more">
        <section><h2>商品說明</h2><p>${it.descr?esc(it.descr).replace(/\n/g,'<br>'):'沒有特別說明。狀況以照片為準，有問題可以先用 LINE 問我們。'}</p></section>
        <section><h2>退換貨</h2><ul>${(C.returns||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>
      </div>
      ${sameCat.length?`<section class="u-sec"><div class="sec-head"><div><h2>同類好物</h2></div><a class="link-more" href="secondhand/?cat=${esc(it.category)}">看全部${esc(C.cats[it.category]||'')}</a></div><div class="u-grid">${sameCat.map(cardHTML).join('')}</div></section>`:''}`;
    slideSync();
  }
  function slideSync(){ const s=$('#uSlides'); if(!s) return;
    s.addEventListener('scroll',()=>{ const i=Math.round(s.scrollLeft/s.clientWidth); $$('[data-uslide]').forEach((b,j)=>b.classList.toggle('on',i===j)); },{passive:true}); }
  function toProduct(it){ return { id:code(it.id), used:true, cat:'used', name:it.name, spec:`二手・${C.conds[it.condition]||''}`, unit:'件', price:it.price, temp:'ambient', img:photo((it.photos||[])[0]), imgFull:true, brand:'換齡二手市集' }; }
  function putCart(key, go){
    const it=(items||[]).find(x=>code(x.id)===key); if(!it) return;
    if(!avail(it)) return toast('這件已經被預訂了');
    const p=toProduct(it); const i=D.products.findIndex(x=>x.id===key); if(i>=0) D.products[i]=p; else D.products.push(p);
    try{ const snap=JSON.parse(localStorage.getItem('bdm-used')||'{}'); snap[key]=p; localStorage.setItem('bdm-used',JSON.stringify(snap)); }catch(e){}
    if(!inCart(key)) add(key); if(go) goCheckout(); else renderItem();
  }

  /* ───────── 我要寄賣（線上申請）─────────
   * 會員用 LINE 登入 → 拍照、填想賣的價格 → 送出（pending）→ 門市審核通過就上架 → 有人下單會 LINE 通知 → 送來門市
   * 沒登入：先顯示說明＋LINE 登入按鈕（登入完回到這頁） */
  const F = { photos:[], busy:false, me:null };
  const selF=(id,obj,ph)=>`<select id="${id}" required><option value="">${ph}</option>${Object.entries(obj).map(([k,t])=>`<option value="${k}">${esc(t)}</option>`).join('')}</select>`;
  function sellView(){
    setMeta(`我要寄賣｜${C.title}・貝多媽媽 林口`, '寶寶長大用不到的衣服、玩具、繪本、餐椅、推車，線上拍照申請，上架到貝多媽媽的換齡二手市集，有人買了再送來林口門市。');
    const login=S.loginOn&&S.auth.get();
    return `<div class="page u-page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / <a href="secondhand/">${esc(C.title)}</a> / 我要寄賣</div>
      <section class="u-sell">
        <div class="sec-head"><div><div class="en">CONSIGN WITH US</div><h1>把用不到的，交給下一個寶寶</h1><p>寶寶長得好快，衣服、玩具、餐椅沒用多久就換下來了。拍幾張照片線上申請，東西先留在家裡，有人買了再送來門市就好。</p></div></div>
        <div class="u-accept"><b>除了食品，寶寶用不到的大多可以賣</b><span>衣服鞋襪、玩具繪本、餐具水杯、揹巾推車餐椅……乾淨、功能正常就好。安全座椅、嬰兒床、召回商品和貼身衣物不收</span></div>
        <ol class="u-steps four">
          <li><b>線上申請</b><span>拍照、填想賣的價格，一件一張申請</span></li>
          <li><b>審核上架</b><span>通過就直接上架，東西先放家裡，不用送來</span></li>
          <li><b>有人下單</b><span>用 LINE 通知你，${C.deliverDays} 天內送到林口門市</span></li>
          <li><b>完成交易</b><span>店員檢查後交給買家，完成會再通知你</span></li>
        </ol>
        <div id="uApply">${login?applyForm():S.loginOn?`<div class="u-login panel"><b>用 LINE 登入就能線上申請</b><p>審核結果、下單通知都會傳到你的 LINE，不用另外註冊。</p><button class="btn btn-line" data-auth="line" data-ret="sell">使用 LINE 登入申請</button></div>`:''}</div>
        <p class="hint u-eg">買家有問題會由門市轉達，不會公開你的姓名、電話或 LINE。不方便填單，也可以直接用 LINE 傳照片給我們。</p>
        <div class="u-cta"><a class="btn btn-ghost" href="${lineMsg('我想寄賣二手：\n品名：\n想賣的價格：\n（附上照片）')}" target="_blank" rel="noopener">用 LINE 問寄賣</a><a class="btn btn-ghost" href="tel:${D.store.phone.replace(/-/g,'')}">打給門市 ${esc(D.store.phone)}</a></div>
      </section>
    </div></div>`;
  }
  function applyForm(){
    F.photos=[]; F.busy=false;
    return `<form class="u-form panel" id="uApplyForm" novalidate>
      <h2>寄賣申請</h2>
      <div class="field"><label>照片 <small>第一張是封面，最多 6 張，瑕疵也要拍</small></label><div class="u-ph" id="uPh"></div>
        <label class="btn btn-ghost btn-block u-phbtn">📷 拍照或選照片<input type="file" id="uFile" accept="image/*" multiple hidden></label></div>
      <div class="field"><label for="ua-name">品名</label><input id="ua-name" maxlength="40" placeholder="例如：兒童餐椅 可調高度" required></div>
      <div class="u-2"><div class="field"><label for="ua-cat">類別</label>${selF('ua-cat',C.cats,'請選擇')}</div><div class="field"><label for="ua-cond">狀況</label>${selF('ua-cond',C.conds,'請選擇')}</div></div>
      <div class="u-2"><div class="field"><label for="ua-age">寶寶年齡</label>${selF('ua-age',C.ages,'請選擇')}</div><div class="field"><label for="ua-size">尺寸・補充 <small>選填</small></label><input id="ua-size" maxlength="20" placeholder="例如：90 公分"></div></div>
      <div class="u-2"><div class="field"><label for="ua-price">想賣的價格</label><input id="ua-price" type="number" inputmode="numeric" min="${C.minPrice}" max="50000" placeholder="例如：800" required></div><div class="field"><label for="ua-orig">買的時候多少 <small>選填</small></label><input id="ua-orig" type="number" inputmode="numeric" min="1" placeholder="不知道可以空著"></div></div>
      <div class="field"><label for="ua-desc">說明 <small>用了多久、配件、哪裡有小刮痕</small></label><textarea id="ua-desc" maxlength="400" rows="3"></textarea><p class="hint" style="margin:6px 0 0">請不要寫電話、LINE 等聯絡方式，買家的問題會由門市轉達。</p></div>
      <div class="u-2"><div class="field"><label for="ua-cname">你的姓名</label><input id="ua-cname" maxlength="20" autocomplete="name" required></div><div class="field"><label for="ua-phone">手機</label><input id="ua-phone" type="tel" inputmode="numeric" maxlength="10" placeholder="09xxxxxxxx" autocomplete="tel" required></div></div>
      <p class="hint" style="margin:0 0 12px">價格門市可能會跟你討論，審核通過前都可以再調整。一件一張申請，送出後可以接著填下一件。</p>
      <div class="u-deal"><b>寄賣規則</b>
        <p id="uaGet">賣出後我們收 ${C.rate}% 手續費，沒賣出不收錢。</p>
        <ul><li>有人下單後，${C.deliverDays} 天內送到林口門市。</li><li>買家有 7 天可以退貨，賣出滿 ${C.settleDays} 天後，你可以來門市領現金或請我們匯款。</li><li>食品、安全座椅、嬰兒床、召回商品、仿冒品和貼身衣物不收。</li></ul>
        <label><input type="checkbox" id="ua-agree"> 我看過了，同意以上規則</label></div>
      <button class="btn btn-rose btn-block" id="uaSend">送出申請</button>
    </form>`;
  }
  async function sellLoad(){
    if(!$('#uApplyForm')) return;
    renderPh();
    try{ const r=await S.call('member-me'); F.me=r.member; const set=(id,v)=>{ const el=$(id); if(el&&!el.value&&v) el.value=v; };
      set('#ua-cname',r.member.contact_name||r.member.name); set('#ua-phone',r.member.contact_phone); }
    catch(e){ if(e.status===401){ const b=$('#uApply'); if(b) b.innerHTML=`<div class="u-login panel"><b>登入已過期</b><p>請再用 LINE 登入一次。</p><button class="btn btn-line" data-auth="line" data-ret="sell">使用 LINE 登入申請</button></div>`; } }
  }
  function renderPh(){ const el=$('#uPh'); if(!el) return;
    el.innerHTML=F.photos.map((p,i)=>`<span class="u-phi"><img src="${esc(p.url)}" alt="">${i?`<button type="button" data-uphfirst="${i}">設為封面</button>`:'<em>封面</em>'}<button type="button" class="x" data-uphdel="${i}" aria-label="刪除">×</button></span>`).join('');
    const b=$('.u-phbtn'); if(b) b.hidden=F.photos.length>=6; }
  // 手機原圖動輒 5MB，上傳前縮到長邊 1280 的 JPEG
  function shrink(file){ return new Promise((res,rej)=>{ const u=URL.createObjectURL(file), im=new Image();
    im.onload=()=>{ const k=Math.min(1,1280/Math.max(im.naturalWidth,im.naturalHeight)); const c=document.createElement('canvas'); c.width=Math.round(im.naturalWidth*k); c.height=Math.round(im.naturalHeight*k);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u); c.toBlob(b=>b?res(b):rej(new Error('照片處理失敗')),'image/jpeg',.82); };
    im.onerror=()=>{ URL.revokeObjectURL(u); rej(new Error('這張照片讀不到，請換一張（iPhone 請在相機設定選「最相容」）')); }; im.src=u; }); }
  async function sendApply(){
    if(F.busy) return; const btn=$('#uaSend'), v=id=>($(id)||{}).value.trim();
    const body={op:'consign_apply',name:v('#ua-name'),category:v('#ua-cat'),condition:v('#ua-cond'),age_band:v('#ua-age'),age_range:v('#ua-size'),
      price:Number(v('#ua-price')),orig_price:v('#ua-orig')===''?null:Number(v('#ua-orig')),descr:v('#ua-desc'),consignor_name:v('#ua-cname'),consignor_phone:v('#ua-phone')};
    const bad=(id,m)=>{ toast(m); const el=$(id); if(el) el.focus(); };
    if(!F.photos.length) return toast('至少拍一張照片');
    if(!body.name) return bad('#ua-name','請填品名');
    if(!body.category) return bad('#ua-cat','請選類別'); if(!body.condition) return bad('#ua-cond','請選狀況'); if(!body.age_band) return bad('#ua-age','請選寶寶年齡');
    if(!Number.isInteger(body.price)||body.price<C.minPrice||body.price>50000) return bad('#ua-price','想賣的價格請填 100 到 50,000 的整數');
    if(!body.consignor_name) return bad('#ua-cname','請填你的姓名');
    if(!/^09\d{8}$/.test(body.consignor_phone)) return bad('#ua-phone','手機是 09 開頭共 10 碼');
    if(!$('#ua-agree').checked) return bad('#ua-agree','請先看過寄賣規則並勾選同意'); body.agree=true;
    F.busy=true; btn.disabled=true;
    try{
      for(let i=0;i<F.photos.length;i++){ const p=F.photos[i]; if(p.path) continue; btn.textContent=`上傳照片 ${i+1}/${F.photos.length}…`;
        const u=await S.call('member-me',{method:'POST',body:{op:'consign_upload',type:'image/jpeg'}});
        const res=await fetch(u.url,{method:'PUT',headers:{'Content-Type':'image/jpeg'},body:p.blob}); if(!res.ok) throw new Error('照片上傳失敗，請再試一次'); p.path=u.path; }
      btn.textContent='送出中…'; body.photos=F.photos.map(p=>p.path);
      const r=await S.call('member-me',{method:'POST',body});
      F.photos.forEach(p=>URL.revokeObjectURL(p.url));
      $('#uApply').innerHTML=`<div class="u-done panel"><div class="u-done-i">✓</div><b>申請送出了（${esc(r.code)}）</b><p>門市看過照片後會用 LINE 通知你。通過就直接上架，東西先留在家裡。進度可以在會員中心查看。</p>
        <div class="u-cta"><button class="btn btn-rose" data-uagain>再申請一件</button><a class="btn btn-ghost" href="member/">看申請進度</a></div></div>`;
      scrollTo({top:$('#uApply').getBoundingClientRect().top+scrollY-90,behavior:'smooth'});
    }catch(e){ toast(e.message); btn.disabled=false; btn.textContent='送出申請'; }
    F.busy=false;
  }
  document.addEventListener('change',async e=>{ if(e.target.id!=='uFile') return; const fs=[...e.target.files]; e.target.value='';
    for(const f of fs){ if(F.photos.length>=6){ toast('最多 6 張'); break; } try{ const b=await shrink(f); F.photos.push({blob:b,url:URL.createObjectURL(b)}); renderPh(); }catch(err){ toast(err.message); } } });
  document.addEventListener('input',e=>{ if(e.target.id!=='ua-price') return; const p=Number(e.target.value), el=$('#uaGet'); if(!el) return; const fee=Math.round(p*C.rate/100);
    el.innerHTML=Number.isInteger(p)&&p>=C.minPrice?`賣 $${money(p)}，手續費 ${C.rate}% 是 $${money(fee)}，<b>你可以拿 $${money(p-fee)}</b>。沒賣出不收錢。`:`賣出後我們收 ${C.rate}% 手續費，沒賣出不收錢。`; });
  document.addEventListener('submit',e=>{ if(e.target.id!=='uApplyForm') return; e.preventDefault(); sendApply(); });
  document.addEventListener('click',e=>{
    const d=e.target.closest('[data-uphdel]'); if(d){ const [p]=F.photos.splice(+d.dataset.uphdel,1); if(p) URL.revokeObjectURL(p.url); renderPh(); return; }
    const f=e.target.closest('[data-uphfirst]'); if(f){ const [p]=F.photos.splice(+f.dataset.uphfirst,1); F.photos.unshift(p); renderPh(); return; }
    if(e.target.closest('[data-uagain]')){ $('#uApply').innerHTML=applyForm(); sellLoad(); return; }
    const c=e.target.closest('[data-ucancel]'); if(c){ if(!confirm('撤回這筆寄賣申請？')) return;
      S.call('member-me',{method:'POST',body:{op:'consign_cancel',id:+c.dataset.ucancel}}).then(()=>{ toast('已撤回'); c.closest('.mo').remove(); }).catch(err=>toast(err.message)); }
    const w=e.target.closest('[data-uwithdraw]'); if(w){ if(!confirm('確定不賣了？官網會馬上下架。')) return;
      S.call('member-me',{method:'POST',body:{op:'consign_withdraw',id:+w.dataset.uwithdraw}}).then(()=>{ toast('已下架'); const m=w.closest('.mo'); $('.st',m).textContent=ST.returned; $('.mo-i',m)?.remove(); w.remove(); }).catch(err=>toast(err.message)); }
  });

  /* ───────── 路由 ───────── */
  function view(arg){ return arg==='item' ? itemView() : arg==='sell' ? sellView() : browse(); }
  async function load(arg){
    if(arg==='sell') return sellLoad();
    await fetchItems();
    if(arg==='item') renderItem(); else renderList();
  }

  document.addEventListener('click',e=>{
    const c=e.target.closest('[data-ucat]'); if(c){ setF({cat:c.dataset.ucat}); return; }
    if(e.target.closest('[data-umore]')){ shown+=PER; renderList(); return; }
    if(e.target.closest('[data-ureset]')){ const i=$('#uQ'); if(i) i.value=''; const x=$('[data-uclear]'); if(x) x.hidden=true; history.replaceState(null,'',location.pathname); shown=PER; $$('[data-uf]').forEach(s=>{ if(s.type==='checkbox') s.checked=false; else s.value=s.dataset.uf==='sort'?'new':''; }); renderList(); return; }
    if(e.target.closest('[data-uclear]')){ $('#uQ').value=''; setF({q:''}); e.target.closest('[data-uclear]').hidden=true; $('#uQ').focus(); return; }
    const s=e.target.closest('[data-uslide]'); if(s){ const w=$('#uSlides'); w.scrollTo({left:w.clientWidth*+s.dataset.uslide,behavior:'smooth'}); return; }
    const a=e.target.closest('[data-uadd]'); if(a){ putCart(a.dataset.uadd,false); return; }
    const b=e.target.closest('[data-ubuy]'); if(b){ putCart(b.dataset.ubuy,true); return; }
  });
  document.addEventListener('input',e=>{ if(e.target.id==='uQ'){ const x=$('[data-uclear]'); if(x) x.hidden=!e.target.value; } });
  document.addEventListener('change',e=>{ const f=e.target.closest('[data-uf]'); if(!f) return; setF({[f.dataset.uf]: f.type==='checkbox'?f.checked:f.value}); });
  document.addEventListener('submit',e=>{ if(e.target.id!=='uSearch') return; e.preventDefault(); const v=$('#uQ').value.trim(); setF({q:v}); $('#uQ').blur(); });

  // 會員中心「我的寄賣」
  const ST = {pending:'審核中',approved:'已通過',rejected:'這次沒通過',listed:'上架中',held:'門市保留中',ordered:'有人下單了',sold:'已賣出',settled:'已領取',returned:'已下架'};
  function memberPanel(list){
    if(!list||!list.length) return '';
    return `<div class="panel u-mine"><h2>我的寄賣</h2>${list.map(it=>`<div class="mo">
      <div class="mo-h"><b>${esc(it.name)}</b><span class="st u-s-${esc(it.status)}">${ST[it.status]||esc(it.status)}</span></div>
      <div class="mo-m">${code(it.id)}・${['pending','approved','rejected'].includes(it.status)?'申請':'上架'} ${esc(String(it.created_at).slice(0,10))}${['listed','held'].includes(it.status)?`・到期 ${esc(it.expires_on)}`:''}</div>
      ${it.status==='listed'&&!it.at_store?`<div class="mo-i">東西先留在家裡，有人下單會用 LINE 通知你。${it.review_note?'<br>門市留言：'+esc(it.review_note):''}</div>`:''}
      ${it.status==='ordered'?`<div class="mo-i">${it.at_store?'門市收到了，等買家取貨。':`<b>請在 ${esc(String(it.deliver_by||'').slice(5).replace('-','/')||'三天內')} 前送到林口門市</b><br>${esc(C.intake)}，報手機號碼就可以。沒辦法送來請用 LINE 告訴我們。`}</div>`:''}
      ${it.status==='rejected'&&it.review_note?`<div class="mo-i">原因：${esc(it.review_note)}</div>`:''}
      <div class="mo-f"><span>${it.sold_price!=null?`成交 $${money(it.sold_price)}`:`${['pending','approved','rejected'].includes(it.status)?'想賣':'售價'} $${money(it.price)}`}</span>${it.payout_amount!=null?`<b class="num">可領 $${money(it.payout_amount)}</b>`:''}${it.status==='pending'?`<button class="btn btn-ghost btn-sm" data-ucancel="${it.id}">撤回</button>`:''}${it.status==='listed'&&!it.at_store?`<button class="btn btn-ghost btn-sm" data-uwithdraw="${it.id}">不賣了，下架</button>`:''}</div></div>`).join('')}
      <p class="hint" style="margin:10px 0 0">賣出滿 7 天後，可以到門市報手機號碼領現金，或用 LINE 請我們匯款。<a href="secondhand/sell/" style="color:var(--rose-d)">再申請一件 ›</a></p></div>`;
  }

  return { view, load, memberPanel };
};
