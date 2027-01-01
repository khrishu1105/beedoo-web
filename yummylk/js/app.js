/* 貝多媽媽 線上訂購平台 — 原型前端
 * 路由：/ 首頁、/shop/[分類]/、/products/商品id/、/checkout/、/member/、/store/（建置時每頁預先產生 HTML）
 * 正式版會改成 Next.js 每頁獨立網址（SEO 需要），互動邏輯可沿用
 */
(function(){
  const D = window.BDM, $ = (s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)];
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => n.toLocaleString('zh-TW');
  const byId = id => D.products.find(p=>p.id===id);
  const catOf = id => D.categories.find(c=>c.id===id);
  // 口味：[代碼, 名稱, 標記, 價格]
  const flavorsOf = p => (p.flavors||[]).map(([code,name,mark,price,so])=>({code,name,mark,price,so:!!so}));
  const soldOut = (p,code) => !!(p&&(p.soldOut||(code&&(flavorOf(p,code)||{}).so)));
  const S = window.BDMS || {on:false,loginOn:false};
  const flavorOf = (p,code) => flavorsOf(p).find(f=>f.code===code);
  const priceOf = (p,code) => { const f=code&&flavorOf(p,code); return (f&&f.price)||p.price; };
  const minMax = p => { const ps=[p.price,...flavorsOf(p).map(f=>f.price||p.price)]; return [Math.min(...ps),Math.max(...ps)]; };
  const markHTML = m => m==='季'?'<span class="fm season">季節限定</span>':m==='冬'?'<span class="fm winter">冬季限定</span>':m==='new'?'<span class="fm new">NEW</span>':'';
  const store = { get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}} };
  const ss = { get(k,d){try{return JSON.parse(sessionStorage.getItem(k))??d}catch(e){return d}}, set(k,v){try{sessionStorage.setItem(k,JSON.stringify(v))}catch(e){}} };
  const LOGO_MARK = $('#tpl-mark').innerHTML;

  /* ───────── 購物車 ───────── */
  let cart = store.get('bdm-cart', {});
  const cartItems = () => Object.entries(cart).map(([key,q])=>{ const [id,code]=key.split('|'); const p=byId(id); return p&&{key,p,q,f:code?flavorOf(p,code):null,price:priceOf(p,code)}; }).filter(Boolean);
  /* 換齡二手市集和門市商品分開結帳：購物車同一個，結帳一次只處理一組（網址 checkout/?g=used），運費與免運各算各的；後端也會擋混單 */
  const GRP = { shop:'門市商品', used:'換齡二手市集' };
  const grpOf = x => x.p.used?'used':'shop';
  const inGrp = g => cartItems().filter(x=>grpOf(x)===g);
  const coGrp = () => { const q=new URLSearchParams(location.search).get('g')==='used'?'used':'shop'; return inGrp(q).length?q:(q==='used'?'shop':'used'); };
  const subtotal = (g=coGrp()) => inGrp(g).reduce((s,x)=>s+x.price*x.q,0);
  const hasFrozen = (g=coGrp()) => inGrp(g).some(x=>x.p.temp==='frozen');
  const coHref = g => g==='used'?'checkout/?g=used':'checkout/';
  // 只清掉結完帳的那一組
  function clearGrp(g){ Object.keys(cart).forEach(k=>{ if(/^U\d+$/.test(k.split('|')[0])===(g==='used')) delete cart[k]; }); if(g==='used'){ try{ localStorage.removeItem('bdm-used'); }catch(e){} } saveCart(); }
  /* 購物車數據（隱私權政策 /privacy/）：匿名代號＋加入／移除／進結帳；有登入的會員另外同步整份購物車 */
  const SID = (()=>{ let v=store.get('bdm-sid',''); if(!/^[0-9a-f]{32}$/.test(v)){ const b=new Uint8Array(16); crypto.getRandomValues(b); v=[...b].map(x=>x.toString(16).padStart(2,'0')).join(''); store.set('bdm-sid',v); } return v; })();
  let tq=[], tCart=false, tTimer=null;
  function track(ev){ if(!S.on) return; if(ev) tq.push(ev); clearTimeout(tTimer); tTimer=setTimeout(flushTrack,1500); }
  function flushTrack(){ if(!S.on||(!tq.length&&!tCart)) return; const a=S.auth.get();
    const body={sid:SID, events:tq.splice(0,30)}; if(tCart&&a){ body.cart=Object.entries(cart).filter(([k])=>!/^U\d+$/.test(k)).map(([k,q])=>{ const [p,f]=k.split('|'); return {p,f:f||null,q}; }); } tCart=false;
    try{ fetch(`${S.url}/functions/v1/track`,{method:'POST',keepalive:true,headers:Object.assign({'Content-Type':'application/json'},a?{Authorization:'Bearer '+a.token}:{}),body:JSON.stringify(body)}).catch(()=>{}); }catch(e){}
    if(tq.length) track(); }
  addEventListener('pagehide',flushTrack);
  const cartChanged=()=>{ tCart=true; track(); };
  function saveCart(bump){
    store.set('bdm-cart',cart);
    const n = cartItems().reduce((s,x)=>s+x.q,0), b=$('#cartBadge');
    b.textContent=n; b.classList.toggle('show',n>0);
    if(bump){b.classList.remove('bump');void b.offsetWidth;b.classList.add('bump')}
    renderDrawer();
    if(typeof updateListQty==='function') updateListQty();
  }
  function add(id,q=1,code){ const p=byId(id); const fs=flavorsOf(p); if(!code&&fs.length===1) code=fs[0].code; if(soldOut(p,code)) return toast(p&&p.used?'這件二手已經被預訂了':'這個品項目前售完'); const key=code?`${id}|${code}`:id;
    if(p.used){ if(cart[key]) return toast('這件已經在購物車了（二手只有一件）'); cart[key]=1; saveCart(true); cartChanged(); toast(`已加入購物車：${p.name}`); return; }
    cart[key]=(cart[key]||0)+q; saveCart(true); track({k:'add',p:id,f:code||null,q}); cartChanged(); toast(`已加入購物車：${p.name}${code&&fs.length>1?'・'+flavorOf(p,code).name:''}`); }
  // 一次加多項（一週菜單用）：items = [[商品id, 數量, 口味代碼], ...]
  function addMany(items){ let n=0; items.forEach(([id,q,code])=>{ const p=byId(id); if(!p||q<=0||p.todo||soldOut(p,code)) return; const key=code?`${id}|${code}`:id; cart[key]=(cart[key]||0)+q; n+=q; track({k:'add',p:id,f:code||null,q}); }); if(!n) return; saveCart(true); cartChanged(); toast(`已把這週份量加入購物車，共 ${n} 組`); }
  function setQty(id,q){ const was=cart[id]||0, [pid,fc]=id.split('|'), used=/^U\d+$/.test(pid); if(used) q=Math.min(q,1); const d=Math.max(q,0)-was; if(q<=0) delete cart[id]; else cart[id]=q; saveCart();
    if(used){ if(d) cartChanged(); return; }
    if(d) { track({k:d>0?'add':'remove',p:pid,f:fc||null,q:Math.abs(d)}); cartChanged(); } }

  function renderDrawer(){
    const items=cartItems(), el=$('#drawerBody'), ft=$('#drawerFoot');
    if(!items.length){
      el.innerHTML=`<div class="empty"><div style="width:110px;margin:0 auto 12px">${LOGO_MARK}</div><p>購物車還是空的</p><a class="btn btn-rose btn-sm" href="shop/meal/" data-close>打開訂購單</a></div>`;
      ft.hidden=true; return;
    }
    const line=({key,p,q,f,price})=>`
      <div class="ci">
        <div class="thumb" style="background:${ARTBG(p.cat)}">${(f&&FIMG(f.code))||p.img?`<img class="photo${p.imgFull||(f&&FIMG(f.code))?' full':''}" src="${esc((f&&FIMG(f.code))||p.img)}" alt="" loading="lazy">`:ART(p.art)}</div>
        <div><h4>${esc(p.name)}${f&&flavorsOf(p).length>1?`<br><span style="font-weight:500;color:var(--ink-2)">${esc(f.code)} ${esc(f.name)}</span>`:''}</h4><small>${esc(p.spec)}${p.used?'':`・${p.temp==='frozen'?'冷凍':'常溫'}`}</small>
          ${p.used?`<div class="mini used">${p.soldOut?'<b style="color:var(--rose-d)">已被別人買走，請移除</b>':'二手只有 1 件'}</div>`:`<div class="mini"><button data-q="${esc(key)}" data-d="-1" aria-label="減少">−</button><span class="num">${q}</span><button data-q="${esc(key)}" data-d="1" aria-label="增加">+</button><small>${esc(p.unit||'')}</small></div>`}</div>
        <div><div class="p">$${money(price*q)}</div><button class="rm" data-rm="${esc(key)}">移除</button></div>
      </div>`;
    // 免運進度：冷凍以冷凍門檻、否則以常溫門檻（每一組各算各的）
    const foot=(g,btn)=>{ const sub=subtotal(g), rule = hasFrozen(g)? D.shipping.frozen : D.shipping.ambient;
      const left = Math.max(0, (rule.freeOver||0) - sub), pct=rule.freeOver?Math.min(100, sub/rule.freeOver*100):0;
      return `${rule.todo||!rule.freeOver?`<div class="progress">門市自取免運；宅配、超商運費由門市確認</div>`:`<div class="progress">${left>0?`${esc(rule.name)}再買 <b class="num">$${money(left)}</b> 就免運`:`已達 ${esc(rule.name)} 免運門檻`}
        <div class="bar"><i style="width:${pct}%"></i></div></div>`}
      <div class="sum-row"><span>小計</span><span class="num">$${money(sub)}</span></div>
      <div class="sum-row"><span>運費</span><span>結帳時依取貨方式計算</span></div>
      <a class="btn btn-rose btn-block" href="${coHref(g)}" data-close>${btn}</a>`; };
    const gs=Object.keys(GRP).filter(g=>inGrp(g).length);
    if(gs.length===1){ el.innerHTML=items.map(line).join(''); ft.hidden=false; ft.innerHTML=foot(gs[0],'前往結帳'); return; }
    ft.hidden=true; ft.innerHTML='';
    el.innerHTML=`<p class="cg-note">門市商品和換齡二手市集要分開結帳，運費也分開算。</p>`+gs.map(g=>`<section class="cg"><h3>${GRP[g]}</h3>${inGrp(g).map(line).join('')}<div class="cg-f">${foot(g,`結帳${GRP[g]}`)}</div></section>`).join('');
  }
  document.addEventListener('click',e=>{
    const t=e.target.closest('[data-add],[data-q],[data-rm],[data-close],[data-open-cart],[data-menu]');
    if(!t) return;
    if(t.dataset.add){ e.preventDefault(); add(t.dataset.add); }
    if(t.dataset.q){ const id=t.dataset.q; setQty(id,(cart[id]||0)+(+t.dataset.d)); }
    if(t.dataset.rm){ setQty(t.dataset.rm,0); }
    if(t.hasAttribute('data-open-cart')){ openDrawer(true); }
    if(t.hasAttribute('data-close')){ openDrawer(false); $('#mnav').classList.remove('on'); }
    if(t.hasAttribute('data-menu')){ $('#mnav').classList.toggle('on'); }
  });
  function openDrawer(on){ $('#drawer').classList.toggle('on',on); $('#scrim').classList.toggle('on',on); $('#drawer').setAttribute('aria-hidden',!on); if(on) $('#drawer button').focus(); }
  $('#scrim').addEventListener('click',()=>openDrawer(false));
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'){openDrawer(false);$('#mnav').classList.remove('on')} });

  let tt; function toast(msg){ const t=$('#toast'); t.innerHTML=`<i>✓</i>${esc(msg)}`; t.classList.add('on'); clearTimeout(tt); tt=setTimeout(()=>t.classList.remove('on'),2200); }

  /* ───────── 倒數 ───────── */
  function cdHTML(id){ return `<div class="cd" id="${id}" aria-live="off">${['天','時','分','秒'].map(u=>`<div><span class="num">--</span><small>${u}</small></div>`).join('')}</div>`; }
  function tick(){
    $$('[data-cd]').forEach(el=>{
      const target = new Date(D.cnyCutoff);
      let s=Math.max(0,(target-new Date())/1000|0);
      const v=[s/86400|0,(s%86400)/3600|0,(s%3600)/60|0,s%60];
      $$('.num',el).forEach((n,i)=>n.textContent=String(v[i]).padStart(2,'0'));
    });
  }
  setInterval(tick,1000);

  /* ───────── 元件 ───────── */
  const FIMG = code => (D.flavorImg||{})[code];
  const PIC = (p,big) => p.img ? `<img class="photo${p.imgFull?' full':''}" src="${esc(p.img)}" alt="${esc((p.brand&&p.brand!=='芽米寶貝'?p.brand+' ':'')+p.name)}" width="720" height="720"${big?'':' loading="lazy"'}>` : ART(p.art);
  const VAR = p => p.cat==='water'?'顏色':'口味';
  const brandOf = p => (D.brands||[]).find(b=>b.match===(p.brand||'貝多媽媽'));
  const cardHTML = p => { const fs=flavorsOf(p), [lo,hi]=minMax(p); return `
    <article class="card rv">
      <a class="pic${p.img?' has-photo':''}" href="products/${p.id}/" style="background:${p.img?'#fff':ARTBG(p.cat)}" aria-label="${esc(p.name)}">
        ${PIC(p)}
        <div class="tags">${p.tag?`<span class="tag">${esc(p.tag)}</span>`:''}${p.temp==='frozen'?'<span class="tag cold">冷凍</span>':''}${p.own?'<span class="tag own">自家</span>':''}${p.install?'<span class="tag inst">需安裝</span>':''}</div>
        ${fs.length>1?`<span class="flv-count">${fs.length} 種${VAR(p)}</span>`:''}
      </a>
      <div class="body">
        <div class="meta">${esc(p.brand||'貝多媽媽')}${p.age?'・'+esc(p.age):''}${p.season?'・'+esc(p.season):''}</div>
        <h3><a href="products/${p.id}/">${esc(p.name)}</a></h3>
        <div class="spec">${esc(p.spec)}</div>
        <div class="price-row">${p.todo?`<div class="price ask">價格請洽門市</div><a class="add" href="products/${p.id}/" aria-label="查看：${esc(p.name)}"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></a>`:`<div class="price"><small>$</small>${money(lo)}${hi>lo?'<small> 起</small>':''}<small class="unit">／${esc(p.unit||'件')}</small>${p.list?`<del>$${money(p.list)}</del>`:''}</div>
          ${p.soldOut?`<span class="so-tag">售完</span>`:fs.length>1?`<a class="add" href="products/${p.id}/" aria-label="選擇${VAR(p)}：${esc(p.name)}"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></a>`:`<button class="add" data-add="${p.id}" aria-label="加入購物車：${esc(p.name)}"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>`}`}</div>
      </div>
    </article>`; };
  const V = {};
  // 首頁系列分段：每系列挑幾個有照片、可買的口味（輪流從各系列挑，避免全是同一系列）
  const SERIES=[['meal','寶寶泥、蔬果與雞骨魚骨高湯粥，一包一餐，退冰加熱就能吃。'],['adv','13 個月以上，從粥進階到炊飯、燴料、烏龍麵，練習咀嚼。'],['snack','米餅、凍乾、肉鬆、貝果，出門帶著走，大人也能一起吃。'],['mama','滴雞精、白木耳飲，給媽媽的補給。']];
  function pickFlavors(cat,n){
    const qs=D.products.filter(p=>p.cat===cat&&!p.todo&&!p.soldOut&&p.art!=='bag').map(p=>{ const fs=flavorsOf(p);
      return fs.length?fs.filter(f=>!f.so&&FIMG(f.code)).map(f=>[p,f]):(p.img?[[p,null]]:[]); }).filter(q=>q.length);
    const out=[]; for(let i=0;out.length<n&&qs.some(q=>q.length>i);i++) qs.forEach(q=>{ if(q[i]&&out.length<n) out.push(q[i]); });
    return out; }
  const fcardHTML = ([p,f]) => { const img=f?FIMG(f.code):p.img, key=f?`${p.id}|${f.code}`:p.id, nm=f?f.name:p.name;
    const mk=f&&f.mark?MARK[f.mark]||f.mark:'', badge=mk||p.tag||'';
    return `<article class="fcard">
      <a class="fc-pic" href="products/${p.id}/"><img src="${esc(img)}" alt="${esc(nm)}" width="360" height="360" loading="lazy">${badge?`<span class="corner${mk?' mk':''}">${esc(badge)}</span>`:''}</a>
      <div class="fc-body"><small>${esc(p.name)}・${esc(p.spec)}</small><h3><a href="products/${p.id}/">${esc(nm)}</a></h3>
        <div class="fc-row"><span class="price"><small>$</small>${money(priceOf(p,f&&f.code))}<small class="unit">／${esc(p.unit||'件')}</small></span>
        <button class="add" data-addf="${esc(key)}" aria-label="加入購物車：${esc(nm)}"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div></div>
    </article>`; };
  V.series = () => SERIES.map(([id,desc])=>{ const c=D.categories.find(x=>x.id===id); const ps=c&&pickFlavors(id,7); if(!ps||!ps.length) return '';
    const cards=ps.slice(0,4), pics=(ps.length>4?ps.slice(4):ps).concat(ps).slice(0,3);
    return `<div class="ser" id="ser-${id}">
      <a class="ser-ban bg-${c.color} rv" href="shop/${id}/"><div class="sb-txt"><small>${esc(c.en)}</small><h3>${esc(c.name)}</h3><p>${esc(desc)}</p></div>
        <div class="sb-pics" aria-hidden="true">${pics.map(([p,f])=>`<img src="${esc(f?FIMG(f.code):p.img)}" alt="" width="200" height="200" loading="lazy">`).join('')}</div></a>
      <div class="fc-rail">${cards.map(fcardHTML).join('')}</div>
      <div class="ser-more"><a class="btn btn-ghost btn-sm" href="shop/${id}/">看整份菜單</a></div>
    </div>`; }).join('');
  const SVC_ICON={
    store:'<path d="M4 10l1.5-5h13L20 10"/><path d="M4 10h16v2a3 3 0 0 1-5.3 1.9A3 3 0 0 1 12 15a3 3 0 0 1-2.7-1.1A3 3 0 0 1 4 12z"/><path d="M5.5 14.5V20h13v-5.5M10 20v-4h4v4"/>',
    line:'<path d="M12 4c-4.7 0-8.5 3-8.5 6.8 0 3.4 3 6.2 7.1 6.7l-.4 2.3 3.6-2.4c3.6-.8 6.7-3.4 6.7-6.6C20.5 7 16.7 4 12 4z"/><path d="M8.5 11l2 2 4-4"/>',
    truck:'<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/><path d="M8.5 9.5v4M6.5 11.5h4"/>',
    gift:'<path d="M4 10h16v3H4zM5.5 13h13v7h-13zM12 10v10"/><path d="M12 10c-1-3-5-4-5-1.5S10.5 10 12 10zm0 0c1-3 5-4 5-1.5S13.5 10 12 10z"/>'};
  V.svcStrip = () => `<ul class="svc-strip rv">${[['store','門市自取','林口文化三路，備好通知你'],['line','LINE 確認訂單','下單後門市用 LINE 跟你確認'],['truck','冷凍宅配','全程冷凍，滿 $2,000 免運'],['gift','寄餐 40 贈 8','放門市冷凍庫，想吃再拿']]
    .map(([ic,t,d])=>`<li><svg viewBox="0 0 24 24" aria-hidden="true">${SVC_ICON[ic]}</svg><div><b>${t}</b><small>${d}</small></div></li>`).join('')}</ul>`;
  const wave = (color,flip) => `<svg class="wave" viewBox="0 0 1440 48" preserveAspectRatio="none" style="color:${color};${flip?'transform:scaleY(-1)':''}" aria-hidden="true"><path fill="currentColor" d="M0 24c120-24 240-24 360 0s240 24 360 0 240-24 360 0 240 24 360 0v24H0z"/></svg>`;

  /* ───────── 頁面 ───────── */
  V.promoBar = () => (D.promos&&D.promos.length) ? `<section class="promo-bar" aria-label="本月推廣"><div class="wrap"><div class="pb-track" data-pb>${D.promos.map((x,i)=>`
      <a class="pb-slide bg-${esc(x.color)}" href="${esc(x.link)}" aria-label="${esc(x.title)}"><div class="pb-txt"><b>${esc(x.title)}</b><span>${esc(x.sub)}</span></div><span class="pb-cta">${esc(x.cta)} ›</span><div class="pb-pic">${x.img?`<img src="${esc(x.img)}" alt="" width="720" height="720"${i?' loading="lazy"':''}>`:ART(x.art)}</div></a>`).join('')}</div>
      <div class="pb-dots">${D.promos.map((x,i)=>`<button data-pbi="${i}" aria-label="第 ${i+1} 則"${i?'':' class="on"'}></button>`).join('')}</div></div></section>` : '';
  V.brandRail = () => { const bs=D.brands||[]; if(!bs.length) return ''; const one=bs.map(b=>`<a class="br-item" href="brands/${b.id}/"><img src="${esc(b.logo)}" alt="${esc(b.name)}" height="40"></a>`).join(''); const rep=Array(Math.max(2,Math.ceil(8/bs.length))).fill(one).join('');
    return `<section class="brand-rail" aria-label="合作品牌"><div class="wrap"><div class="sec-head rv"><div><div class="en">Our brands</div><h2>門市代理品牌</h2></div><a class="more" href="brands/everpoll/">EVERPOLL 淨水 ›</a></div></div>
      <div class="br-mask"><div class="br-run">${rep}${rep}</div></div></section>`; };
  V.brand = (id) => { const b=(D.brands||[]).find(x=>x.id===id); if(!b) return V.notfound();
    const list=D.products.filter(p=>(p.brand||'貝多媽媽')===b.match);
    setMeta(`${b.name}｜林口門市代理・貝多媽媽`, `${b.desc} 新北市林口區文化三路一段468號，芽米寶貝林口門市。`);
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / 品牌 / ${esc(b.name)}</div>
      <div class="brand-head"><img src="${esc(b.logo)}" alt="${esc(b.name)}" height="56"><div><h1>${esc(b.name)}</h1><p>${esc(b.desc)}</p></div></div>
      <div class="filters">${(D.brands||[]).map(x=>`<a class="chip ${x.id===b.id?'on':''}" href="brands/${x.id}/">${esc(x.name)}</a>`).join('')}</div>
      <div class="grid">${list.map(cardHTML).join('')}</div>
    </div></div>`; };
  V.home = () => `${V.promoBar()}
    <section class="hero">
      <div class="wrap">
        <div>
          <span class="eyebrow rv"><i>芽米寶貝</i>林口門市・寄餐 40 贈 8 活動中</span>
          <h1 class="rv">過年回家<br><em>全家的年貨<svg viewBox="0 0 200 20" preserveAspectRatio="none"><path d="M4 14C50 4 150 4 196 12"/></svg></em><br>一次幫你備好</h1>
          <p class="lead rv">寶寶泥、高湯粥、炊飯到米餅，芽米寶貝林口門市的整份菜單線上都買得到。照訂購單勾好數量，一次結帳。</p>
          <div class="hero-cta rv"><a class="btn btn-rose" href="shop/meal/">開始選購</a><a class="btn btn-ghost" href="#age">照月齡挑</a></div>
          <div class="countdown rv"><div class="lbl"><b>年前冷凍宅配</b>收單倒數</div><div data-cd="cny">${cdHTML('cd1')}</div></div>
        </div>
        <div class="hero-art">
          <div class="hero-blob"></div>
          <a class="float f1 brand-bubble ym" href="brands/yummybaby/" aria-label="芽米寶貝 林口門市"><img src="assets/yummybaby.svg" alt="芽米寶貝" width="96" height="39"><span><img src="assets/linkou.svg" alt="林口門市" width="70" height="20"></span></a>
          <a class="float f2 brand-bubble bd" href="brands/beedoo/" aria-label="貝多媽媽 Beedoomama"><img class="bb-mark" src="assets/mark.svg" alt="" width="60" height="60"><img src="assets/wordmark.svg" alt="貝多媽媽 Beedoomama" width="96" height="18"></a>
          ${/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||'')?`<a class="float f3 line-bubble" href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener" aria-label="加入貝多媽媽官方 LINE">${LINE_BUDDY}<b>${HW_JOIN}</b><span>${HW_TAP}</span></a>`:`<div class="float f3" style="background:${ARTBG('mama')};border-radius:30%;padding:8%">${ART('bottle')}</div>`}
          <div class="float f4" style="background:#fff;border-radius:50%;padding:8%">${ART('box')}</div>
          <div class="hero-mark">${LOGO_MARK}</div>
          <div class="sticker"><span>寄餐<br><b style="font-size:1.45em">40贈8</b><br>送3次外送</span></div>
        </div>
      </div>
    </section>
    ${wave('var(--paper)')}
    <section class="sec paper" style="padding-top:40px">
      <div class="wrap">
        <div class="sec-head rv"><div><div class="en">Shop online</div><h2>今天想買點什麼？</h2></div><a class="link-more" href="shop/meal/">打開訂購單</a></div>
        <nav class="filters cat-chips rv" aria-label="商品分類">${D.categories.map(c=>`<a class="chip" href="shop/${c.id}/">${esc(c.name)}</a>`).join('')}</nav>
        ${V.svcStrip()}
        ${V.series()}
      </div>
    </section>
    ${V.brandRail()}
    <section class="sec paper" style="padding-top:20px">
      <div class="wrap">
        <div class="sec-head rv"><div><div class="en">Lunar New Year</div><h2>新春年貨</h2><p>送長輩、送新手爸媽，也給自己家的寶寶備一份</p></div><a class="link-more" href="shop/cny/">看全部年貨</a></div>
        <div class="grid">${D.products.filter(p=>p.cat==='cny').slice(0,4).map(cardHTML).join('')}</div>
      </div>
    </section>
    ${wave('var(--paper)',true)}
    <section class="sec" id="age">
      <div class="wrap group">
        <div class="group-card rv">
          <div class="en" style="font-family:var(--round);letter-spacing:.14em;font-size:14px;opacity:.85">BY AGE</div>
          <h2>寶寶幾個月？<br>照月齡挑</h2>
          <p>第一次買副食品不知道從哪開始？照寶寶月齡往下找，每一階段適合的系列都整理好了。也可以讓網站照月齡，用芽米的口味幫你排好一週 7 天的菜單。</p>
          <div class="hero-cta"><a class="btn btn-ghost" style="background:#fff;border-color:#fff;box-shadow:0 4px 0 var(--rose-d)" href="menu/">幫寶寶排一週菜單</a>
          <a class="btn btn-ghost" style="background:transparent;border-color:#fff;color:#fff;box-shadow:none" href="tel:${D.store.phone.replace(/-/g,'')}">打給門市 ${esc(D.store.phone)}</a>${D.store.lineUrl?`<a class="btn btn-line" href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener">加入官方 LINE</a>`:''}</div>
          <div class="cloud">${CLOUD}</div>
        </div>
        <ol class="ages">
          ${[['4','寶寶泥','A','第一口，單一食材好觀察過敏'],['6','蔬果高湯粥','B','開始吃粥，蔬果熬高湯'],['7','雞骨・魚骨高湯粥','C','加入肉類與魚，口味最多'],['13','炊飯・燴料','D','從粥進階到飯，練習咀嚼'],['15','芽米八寶粥','G','甜粥，早餐點心都適合'],['18','烏龍麵・水餃・貝果','F','跟大人吃得差不多了']].map(([m,n,id,d])=>`
          <li class="rv"><a href="products/${id}/"><span class="m num">${m}<small>M+</small></span><span><b>${esc(n)}</b><small>${esc(d)}</small></span><i aria-hidden="true">→</i></a></li>`).join('')}
        </ol>
      </div>
    </section>
    <section class="sec" style="padding-top:0">
      <div class="wrap"><div class="promo rv">
        <div><div class="en" style="font-family:var(--round);letter-spacing:.14em;font-size:14px;color:var(--rose-d)">KEEP ＆ DELIVERY</div>
          <h2>你寄餐，我外送</h2>
          <p>寄餐買 40 組送 8 組，再送 3 次免費週四外送。買起來放在門市冷凍庫，想吃再拿，不佔家裡冰箱。</p>
          <p class="hint" style="color:var(--ink-2)">限芽米寶貝冷凍副食品，寄放與領取都在林口門市</p></div>
        <div class="promo-num"><span class="num">40</span><i>贈</i><span class="num">8</span></div>
      </div></div>
    </section>
    <section class="sec" style="padding-top:0">
      <div class="wrap"><a class="u-home rv" href="secondhand/">
        <div><div class="en">SECOND HAND</div><h2>換齡二手市集</h2>
          <p>寶寶長得好快，用不到的衣服、玩具、繪本、餐椅，在這裡找下一個有緣人。宅配、超商或林口門市自取都可以。</p>
          <span class="btn btn-rose btn-sm">逛逛市集</span></div>
        <ul aria-hidden="true"><li>宅配・超商<b>都能寄</b></li><li>林口門市<b>可自取</b></li><li>用不到的<b>拿來市集</b></li></ul>
      </a></div>
    </section>
    <section class="sec rose">
      <div class="wrap keep">
        <div>
          <div class="en rv" style="font-family:var(--round);color:var(--rose);letter-spacing:.14em;font-size:14px">MEMBER</div>
          <h2 class="rv">用 LINE 登入<br>訂單到哪自己看</h2>
          <p class="rv" style="color:var(--ink-2)">不用註冊、不用記密碼。登入後下單，門市確認、備好、出貨，都會用官方 LINE 通知你。</p>
          <ul class="rv"><li>訂單進度在會員中心隨時查得到</li><li>收件資料存一次，下次結帳自動帶入</li><li>寄餐餘額與門市點數，之後也會放在這裡</li></ul>
          <div class="rv" id="homeMember">${homeMemberBtn()}</div>
        </div>
        <div class="phone rv">
          <div class="hello">畫面示意</div><div class="who">王○○ 的訂單</div>
          <div class="balance"><div class="row"><b class="num">A0127-031</b><span class="st st-ready">可取貨</span></div>
            <div class="hint" style="margin-top:6px">雞骨高湯粥 × 6・寶寶炊飯 × 4</div>
            <ol class="demo-steps"><li class="on">已確認</li><li class="on">備好了</li><li>完成</li></ol></div>
          <div class="demo-line"><span>官方 LINE</span><p>王○○ 您好，您的訂單備好了，可以來店取貨囉 🎉</p></div>
        </div>
      </div>
    </section>
    <section class="sec paper"><div class="wrap">
      <div class="sec-head rv"><div><div class="en">REVIEWS</div><h2>爸媽怎麼說</h2></div>
        <a class="more" href="https://www.google.com/maps/search/?api=1&query=%E8%8A%BD%E7%B1%B3%E5%AF%B6%E8%B2%9D+%E6%9E%97%E5%8F%A3%E9%96%80%E5%B8%82" target="_blank" rel="noopener">看全部 Google 評論 →</a></div>
      <div class="rvw-sum rv"><b class="num">4.9</b><span class="rvw-stars" aria-hidden="true">★★★★★</span><span>Google 評論 168 則・林口門市</span></div>
      <div class="rvw rv">${[
        ['Yan ying','寶寶超愛吃芽米，每次都吃得津津有味。芽米也很友善，讓媽咪分批取貨，不用一次囤在冰箱佔空間。'],
        ['Kimberly','第一次來買芽米寶貝，服務都很親切～'],
        ['Eva tsai','之前買過常溫粥跟雞骨高湯粥，還有米餅！寶寶都很買單～！']
      ].map(([n,t])=>`<figure><div class="rvw-stars" aria-label="5 顆星">★★★★★</div><blockquote>${esc(t)}</blockquote><figcaption>${esc(n)}・Google 評論</figcaption></figure>`).join('')}</div>
    </div></section>
    ${V.storeSec()}
    <section class="sec paper"><div class="wrap">
      <div class="sec-head rv" style="justify-content:center;text-align:center"><div><div class="en">FAQ</div><h2>常見問題</h2></div></div>
      ${V.faq()}
    </div></section>`;

  function homeMemberBtn(){
    const a=S&&S.auth&&S.auth.get();
    if(a) return `<p class="hi-name">嗨，${esc(a.name||'會員')} 👋</p><a class="btn btn-rose" href="member/">看我的訂單</a>`;
    return S&&S.loginOn?`<button class="btn btn-line" data-auth="line" data-ret="member">用 LINE 登入</button>`:`<span class="btn btn-ghost" style="cursor:default">會員登入即將開放</span>`;
  }
  V.storeSec = (isPage) => `
    <section class="sec" id="store">
      <div class="wrap store">
        <div class="store-info rv">
          <div class="en" style="font-family:var(--round);color:var(--rose);letter-spacing:.14em;font-size:14px">VISIT US</div>
          ${isPage?'<h1 style="font-size:30px;margin:0 0 18px">芽米寶貝 林口門市</h1>':'<h3>芽米寶貝 林口門市</h3>'}
          <div class="svc"><span>兒童遊戲區</span><span>寄餐服務</span><span>門市自取</span><span>芽米寶貝林口門市</span></div>
          <dl>
            <dt>地址</dt><dd>${esc(D.store.address)}</dd>
            <dt>電話</dt><dd><a href="tel:${D.store.phone.replace(/-/g,'')}">${esc(D.store.phone)}</a></dd>
            ${D.store.hours?`<dt>時間</dt><dd>${esc(D.store.hours)}</dd>`:'<dt>時間</dt><dd>請來電確認</dd>'}
            ${(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||'')?D.store.lineUrl:'')?`<dt>LINE</dt><dd><a href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener">加 LINE 好友</a></dd>`:''}
          </dl>
          <a class="btn btn-rose btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(D.store.mapQuery)}">Google 地圖導航</a> ${(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||'')?D.store.lineUrl:'')?`<a class="btn btn-line btn-sm" href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener">加 LINE 好友</a>`:''}
        </div>
        <div class="map rv"><button class="map-load" data-map="https://maps.google.com/maps?q=${encodeURIComponent(D.store.address)}&z=16&output=embed"><span>📍</span><b>${esc(D.store.address)}</b><small>點一下載入地圖</small></button></div>
      </div>
    </section>`;

  V.faq = () => `<div class="faq">${[
    ['冷凍商品怎麼寄？','冷凍商品走黑貓低溫宅配，運費 $200，滿 $2,000 免運；常溫商品宅配 $120（滿 $1,200 免運），超商取貨 $70（滿 $999 免運）。也可以到林口門市自取，不收運費。'],
    ['寄餐 40 贈 8 怎麼算？','寄餐買 40 組送 8 組，再送 3 次免費週四外送。限芽米寶貝冷凍副食品，可以到店買，也可以線上下單時選「寄餐」，寄放和領取都在林口門市。'],
    ['什麼是寄餐？','一次買多比較划算，但家裡冰箱放不下？可以先寄放在門市冷凍庫，之後分次來拿。還剩幾組，目前請直接問門市。'],
    ['我是門市會員，線上要重新註冊嗎？','用 LINE 登入就可以，不用另外註冊。門市的點數和寄餐餘額還沒接到網站，想查請直接問門市。'],
    ['年前最晚什麼時候下單？','冷凍宅配 1/28 收單（以物流公告為準），門市自取與林口外送可以再晚一點，請留意 LINE 公告。'],
    ['食品可以退換貨嗎？','冷凍食品離開冷凍就不能再賣，所以不接受因為口味或喜好退貨。收到時有瑕疵、退冰或送錯，請拍照並在 24 小時內用 LINE 聯絡我們，我們會換新或退款。淨水器和二手商品的規則，請看頁面最下方的「購物說明」。']
  ].map(([q,a])=>`<details class="rv"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`;

  V.shop = (catId) => {
    const c = catOf(catId), age = ss.get('bdm-age','all');
    const ageOk = p => age==='all' || (age==='a'&&/^[4-6] 個月/.test(p.age)) || (age==='b'&&/^([7-9]|1[0-2]) 個月/.test(p.age)) || (age==='c'&&/^1[3-9] 個月/.test(p.age));
    const useAge=!c||['meal','adv','snack'].includes(c.id); const list = D.products.filter(p=>(!c||p.cat===c.id) && (!useAge||ageOk(p)));
    setMeta(c?`${c.name}｜芽米寶貝林口門市・貝多媽媽`:'全部商品｜芽米寶貝林口門市・貝多媽媽', c?`${c.name}：${c.desc}。林口門市自取、外送、冷凍宅配。`:null);
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / ${c?esc(c.name):'全部商品'}</div>
      <h1>${c?esc(c.name):'全部商品'}</h1><p style="color:var(--ink-2);margin:0 0 26px">${c?esc(c.desc):'芽米寶貝林口門市全品項，加上媽媽養生商品'}</p>
      <div class="filters">
        <a class="chip ${!c?'on':''}" href="shop/">全部</a>
        ${D.categories.map(x=>`<a class="chip ${c&&c.id===x.id?'on':''}" href="shop/${x.id}/">${esc(x.name)}</a>`).join('')}
      </div>
      ${!c||['meal','adv','snack'].includes(c.id)?`<div class="filters" role="group" aria-label="依月齡">
        ${[['all','全部月齡'],['a','4–6 個月'],['b','7–12 個月'],['c','13 個月以上']].map(([k,l])=>`<button class="chip ${age===k?'on':''}" data-age="${k}">${l}</button>`).join('')}
      </div>`:''}
      ${c&&c.id==='water'?`<a class="lst-banner" href="${esc(D.store.lineUrl||'brands/everpoll/')}"${D.store.lineUrl?' target="_blank" rel="noopener"':''}><b>EVERPOLL 愛科濾淨・林口門市代理</b><span>需要安裝的機型，請加官方 LINE 詢問 ›</span></a>`:''}
      ${(()=>{ const ls=list.filter(p=>LISTCATS.includes(p.cat)), cs=list.filter(p=>!LISTCATS.includes(p.cat));
        if(!ls.length&&!cs.length) return '<p class="empty">這個月齡目前沒有商品</p>';
        return `${ls.length?`<p class="hint lst-note">每個口味一行，按「加入」就放進購物車。依門市 ${esc(D.menuVersion||'')} 版訂購單，季節與冬季限定口味以門市現貨為準。</p>${ls.length>2?`<nav class="filters lst-jump" aria-label="跳到系列">${ls.map(p=>`<a class="chip" href="${CUR.rel}#s-${p.id}">${esc(p.id.length<=3?p.id+' ':'')}${esc(p.name)}</a>`).join('')}</nav>`:''}${ls.map(seriesHTML).join('')}`:''}
          ${cs.length?`${ls.length?'<h2 class="lst-more">其他商品</h2>':''}<div class="grid">${cs.map(cardHTML).join('')}</div>`:''}`; })()}
    </div></div>`;
  };
  document.addEventListener('click',e=>{const b=e.target.closest('[data-age]'); if(b){ss.set('bdm-age',b.dataset.age); route();}});

  V.product = (id) => {
    const p=byId(id); if(!p) return V.notfound();
    const c=catOf(p.cat);
    const fs0=flavorsOf(p);
    setMeta(`${p.brand==='芽米寶貝'?'芽米寶貝 ':''}${p.name}｜芽米寶貝林口門市・貝多媽媽`, `${p.brand==='芽米寶貝'?'芽米寶貝':''}${p.name}（${p.spec}）${fs0.length>1?'，共 '+fs0.length+' 種'+VAR(p)+'：'+fs0.slice(0,4).map(f=>f.name).join('、')+'等':''}。${p.desc||c.desc} ${p.brand==='EVERPOLL'?'EVERPOLL 愛科濾淨，林口門市代理。':'林口門市自取、冷凍宅配。'}`);
    setProductLD(p);
    const rel=D.products.filter(x=>x.cat===p.cat&&x.id!==p.id).slice(0,4);
    const fs=flavorsOf(p), sel=fs[0];
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / <a href="shop/${c.id}/">${esc(c.name)}</a> / ${esc(p.name)}</div>
      <div class="pd">
        <div class="pd-pic${p.img?' has-photo':''}" id="pdPic" style="background:${p.img?'#fff':ARTBG(p.cat)}">${PIC(p,true)}</div>
        <div>
          <div class="meta" style="color:var(--ink-3)">${esc(p.brand||'貝多媽媽')}</div>
          <h1>${esc(p.name)}</h1>
          <div class="spec">${esc(p.spec)}</div>
          ${p.todo?`<div class="price ask">價格請洽門市</div>`:`<div class="price"><small>$</small><span id="pdPrice">${money(priceOf(p,sel&&sel.code))}</span><small class="unit">／${esc(p.unit||'件')}</small>${p.list?`<del>$${money(p.list)}</del>`:''}</div>`}
          <p style="color:var(--ink-2);margin:18px 0 0">${esc(p.desc||c.desc)}</p>
          ${fs.length>1?`<div class="flv" role="radiogroup" aria-label="選擇${VAR(p)}"><div class="flv-h">選擇${VAR(p)} <small>${fs.length} 種</small></div>${fs.map((f,i)=>`<label class="flv-o${f.so?' is-so':''}"><input type="radio" name="flv" value="${esc(f.code)}" ${i===0?'checked':''}><span><em>${esc(f.code)}</em>${esc(f.name)}${markHTML(f.mark)}${f.so?'<span class="fm so">售完</span>':''}${f.price&&f.price!==p.price?`<b class="num">$${f.price}</b>`:''}</span></label>`).join('')}</div>`:''}
          <div class="facts">
            <div><small>適合</small><b>${esc(p.age||'全家')}</b></div>
            ${p.season?`<div><small>調味</small><b>${esc(p.season)}</b></div>`:''}
            <div><small>保存</small><b>${p.temp==='frozen'?'冷凍 −18°C':'常溫'}</b></div>
            <div><small>配送</small><b>${p.temp==='frozen'?'冷凍宅配／寄餐':'常溫宅配'}</b></div>
          </div>
          ${p.todo?`<div class="buy-row"><a class="btn btn-rose" style="flex:1" href="tel:${D.store.phone.replace(/-/g,'')}">打電話問門市 ${esc(D.store.phone)}</a>${(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||'')?D.store.lineUrl:'')?`<a class="btn btn-line" style="flex:1" href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener">LINE 詢問</a>`:''}</div>`:`<div class="buy-row">
            <div class="qty"><button data-qd="-1" aria-label="減少">−</button><input id="qty" value="1" inputmode="numeric" aria-label="數量"><button data-qd="1" aria-label="增加">+</button></div>
            <button class="btn btn-rose" id="addBtn" style="flex:1" ${p.soldOut?'disabled':''}>${p.soldOut?'目前售完':'加入購物車'}</button>
          </div>`}
          ${p.install?`<div class="note inst-note"><b>這台需要安裝</b><br>安裝時間與地點，請加官方 LINE 詢問。${D.store.lineUrl?`<a class="btn btn-line btn-sm" href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener">加官方 LINE 詢問安裝</a>`:''}</div>`:''}
          ${p.temp==='frozen'&&['meal','adv'].includes(p.cat)?`<div class="note">可以選「寄餐」：一次買滿 40 組送 8 組，放門市冷凍庫分次拿，再送 3 次週四外送。</div>`:''}
          ${(p.cat==='meal'||p.cat==='adv')?`<div class="note" style="background:#fff;border:1.5px solid var(--line)"><b>小提醒</b><br>${esc(D.tips)}</div>`:''}
        </div>
      </div>
      ${rel.length?`<div class="sec-head" style="margin-top:72px"><div><div class="en">You may also like</div><h2>同類推薦</h2></div></div><div class="grid">${rel.map(cardHTML).join('')}</div>`:''}
    </div></div>`;
  };
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-qd]'); if(b){const i=$('#qty'); i.value=Math.max(1,(parseInt(i.value)||1)+(+b.dataset.qd));}
    if(e.target.id==='addBtn'){ const id=CUR.arg; const r=$('[name=flv]:checked'); add(id,Math.max(1,parseInt($('#qty').value)||1),r&&r.value); }
  });

  // 線上付款（綠界）：D.live.pay 正式開；網址帶 ?paytest=1 只在這個分頁開（測試用）
  if(/[?&]paytest=1/.test(location.search)) ss.set('bdm-paytest',true);
  const PAYON=()=>!!(S.on&&coGrp()!=='used'&&(D.live.pay||ss.get('bdm-paytest',false)));
  const PAY_OPTS=()=>PAYON()?[['card','信用卡一次付清','Visa／Master／JCB，在綠界付款頁輸入，本站不經手卡號'],['atm','ATM 轉帳','綠界給你一組專屬帳號，轉帳後自動確認'],['store','到店付款','門市自取、寄餐，來店時再付']]
    :[['store','到店或取貨時付款','只限門市自取和寄餐'],['transfer','轉帳','送出後門市會用 LINE 或電話給你帳號，收到款項才出貨']];
  const ONLINE=k=>k==='card'||k==='atm';
  V.checkout = () => {
    setMeta('結帳｜貝多媽媽');
    const back=new URLSearchParams(location.search);
    if(back.get('order')&&back.get('t')){ setTimeout(()=>pollOrder(back.get('order'),back.get('t')),0);
      return `<div class="page"><div class="wrap auth"><div class="auth-mark">${LOGO_MARK}</div><div id="payBox"><h1>確認付款結果中…</h1><p style="color:var(--ink-2)">請稍等幾秒，不要關掉這一頁。</p></div></div></div>`; }
    const g=coGrp(), items=inGrp(g), other=inGrp(g==='used'?'shop':'used'); if(!items.length) return `<div class="page"><div class="wrap"><h1>結帳</h1><div class="empty"><p>購物車是空的</p><a class="btn btn-rose" href="shop/">去逛逛</a></div></div></div>`;
    const frozen=hasFrozen(), ships=Object.entries(D.shipping).filter(([k,s])=>!s.off);
    const shipDis=k=>((k==='ambient'||k==='cvs')&&frozen)?'（購物車有冷凍商品）':(k==='keep'&&!frozen)?'（只限冷凍商品）':'';
    let sel=ss.get('bdm-ship','pickup'); if(!D.shipping[sel]||D.shipping[sel].off||shipDis(sel)) sel='pickup';
    const grp=D.shipping[sel].group||'store';
    const opts=g=>ships.filter(([k,s])=>(s.group||'store')===g).map(([k,s])=>{ const dis=shipDis(k);
      return `<label class="opt ${dis?'disabled':''}"><input type="radio" name="ship" value="${k}" ${sel===k&&!dis?'checked':''} ${dis?'disabled':''}><span><b>${esc(s.name)}</b><small>${esc(s.note)}${dis}</small></span><span class="fee" data-fee="${k}"></span></label>`;
    }).join('');
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / 結帳</div><h1>結帳${g==='used'?'<small class="co-g">換齡二手市集</small>':other.length?'<small class="co-g">門市商品</small>':''}</h1>
      ${other.length?`<a class="co-other" href="${coHref(g==='used'?'shop':'used')}">購物車還有 ${other.length} 件${GRP[g==='used'?'shop':'used']}，要另外結帳 ›</a>`:''}
      <form class="two" id="coForm" novalidate>
        <div>
          <div class="panel"><h2><span class="n">1</span>怎麼拿</h2>
            <div class="sgroup" role="tablist"><button type="button" role="tab" data-sgroup="store" class="${grp==='store'?'on':''}"><b>到門市拿</b><small>自取・寄餐，免運</small></button><button type="button" role="tab" data-sgroup="home" class="${grp==='home'?'on':''}"><b>送到家</b><small>宅配・超商取貨</small></button></div>
            <div class="opts" data-sopts="store" ${grp==='store'?'':'hidden'}>${opts('store')}</div>
            <div class="opts" data-sopts="home" ${grp==='home'?'':'hidden'}>${opts('home')}</div></div>
          <div class="panel"><h2><span class="n">2</span>收件資料</h2>
            <div class="row2"><div class="field"><label for="f-name">姓名</label><input id="f-name" autocomplete="name" required maxlength="20"></div>
            <div class="field"><label for="f-tel">手機</label><input id="f-tel" type="tel" autocomplete="tel" inputmode="numeric" pattern="09[0-9]{8}" placeholder="09xxxxxxxx" required></div></div>
            <div class="field" id="addrField"><label for="f-addr">地址</label><input id="f-addr" autocomplete="street-address" maxlength="80"></div>
            <div id="cvsField" hidden><div class="row2"><div class="field"><label for="f-cvs">超商</label><select id="f-cvs"><option>7-ELEVEN</option><option>全家</option></select></div>
              <div class="field"><label for="f-cvs-store">取貨門市</label><input id="f-cvs-store" maxlength="30" placeholder="例如：林口文化門市"></div></div>
              <div class="field"><label for="f-cvs-no">門市店號（知道的話填）</label><input id="f-cvs-no" inputmode="numeric" maxlength="8"></div></div>
            <div class="field"><label for="f-date">希望取貨或到貨日</label><input id="f-date" type="date" min="${new Date(Date.now()+8*3600e3).toISOString().slice(0,10)}"></div>
            <div class="field"><label for="f-note">備註</label><textarea id="f-note" maxlength="200" placeholder="例如：送禮請不要放價格單"></textarea></div>
          </div>
          ${S.on?`<div class="panel"><h2><span class="n">3</span>付款方式</h2><div class="opts" id="payOpts">
            ${PAY_OPTS().map(([k,t,n],i)=>`<label class="opt"><input type="radio" name="pay" value="${k}" ${i===0?'checked':''}><span><b>${t}</b><small>${n}</small></span></label>`).join('')}
          </div>
          ${S.loginOn&&!S.auth.get()?`<p class="co-login">用 LINE 登入，訂單會存在會員中心，下次也不用重填資料。<button type="button" class="btn btn-line btn-sm" data-auth="line" data-ret="checkout">LINE 登入</button></p>`:''}
          </div>`:`<div class="panel" style="background:var(--butter-l);border-color:transparent"><h2><span class="n">3</span>送出訂單</h2>
            <p style="margin:0;color:var(--ink-2)">線上付款準備中。填好資料後按「複製訂單」，貼到 LINE 傳給門市，或直接打電話，門市會跟你確認取貨與付款。</p></div>`}
        </div>
        <aside>
          <div class="panel" style="position:sticky;top:100px">
            <h2>訂單內容</h2>
            ${items.map(({p,q,f,price})=>`<div class="sum-row"><span>${esc(p.name)}${f&&flavorsOf(p).length>1?'・'+esc(f.name):''} × ${q}</span><span class="num">$${money(price*q)}</span></div>`).join('')}
            <hr style="border:0;border-top:1px dashed var(--line);margin:14px 0">
            <div class="sum-row"><span>小計</span><span class="num">$${money(subtotal())}</span></div>
            <div class="sum-row"><span>運費</span><span class="num" id="shipFee"></span></div>
            <div class="sum-row total"><span>合計</span><span class="num" id="grand"></span></div>
            ${S.on?`<button class="btn btn-rose btn-block" type="submit" id="coSubmit">送出訂單</button>
            <p class="hint" style="margin:10px 0 0">送出代表同意<a href="guide/" target="_blank" rel="noopener" style="color:var(--rose-d)">購物說明與服務條款</a>${items.some(({p})=>p.temp==='frozen')?'。冷凍食品不接受因口味或喜好退貨':''}。</p>
            <p class="hint" id="coHint" style="margin:12px 0 0">${g==='used'?`現在不用付款。賣家約 ${D.consign.deliverDays} 天內送到門市，店員檢查過會通知你。`:'送出後門市會用 LINE 或電話跟你確認取貨與付款，現在不會扣款。'}</p>
            ${(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||''))?`<a class="btn btn-line btn-block" style="margin-top:12px" href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener">有問題先問官方 LINE</a>`:''}`:`<button class="btn btn-rose btn-block" type="submit">複製訂單</button>
            <a class="btn btn-ghost btn-block" style="margin-top:12px" href="tel:${D.store.phone.replace(/-/g,'')}">打電話訂購 ${esc(D.store.phone)}</a>${(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||'')?D.store.lineUrl:'')?`<a class="btn btn-line btn-block" style="margin-top:12px" href="${esc(D.store.lineUrl)}" target="_blank" rel="noopener">開啟 LINE 傳給門市</a>`:''}`}
          </div>
        </aside>
      </form>
    </div></div>`;
  };
  // 運費未定（todo）的取貨方式：不算進合計，顯示「門市確認」
  function feeFor(k){ const s=D.shipping[k], sub=subtotal(); if(!s||s.todo) return 0; return s.freeOver&&sub>=s.freeOver?0:s.fee; }
  const feeLabel=k=>{ const s=D.shipping[k]; if(s&&s.todo) return '門市確認'; const v=feeFor(k); return v?`$${v}`:'免運'; };
  function updateCheckout(){
    const f=$('#coForm'); if(!f) return;
    $$('[data-fee]').forEach(el=>{el.textContent=el.closest('.opt').classList.contains('disabled')?'':feeLabel(el.dataset.fee);});
    const k=(f.querySelector('[name=ship]:checked')||{}).value; ss.set('bdm-ship',k);
    const fee=feeFor(k); $('#shipFee').textContent=feeLabel(k); $('#grand').textContent=`$${money(subtotal()+fee)}`;
    $('#addrField').hidden = (k==='pickup'||k==='keep'||k==='cvs'); $('#cvsField').hidden = k!=='cvs';
    updatePay();
  }
  function updatePay(){
    const on=PAYON(), used=coGrp()==='used', k=($('[name=ship]:checked')||{}).value, home=(D.shipping[k]||{}).group==='home', st=$('[name=pay][value=store]');
    if(st){ st.disabled=home; st.closest('.opt').classList.toggle('disabled',home);
      if(home&&st.checked) $(`[name=pay][value=${on?'card':'transfer'}]`).checked=true; }
    const pay=($('[name=pay]:checked')||{}).value, btn=$('#coSubmit'), hint=$('#coHint');
    if(btn&&!btn.disabled) btn.textContent=ONLINE(pay)?'前往付款':'送出訂單';
    if(hint) hint.textContent=ONLINE(pay)?'下一步會到綠界付款頁，付款全程加密，本站不經手卡號。':used?`現在不用付款。賣家約 ${D.consign.deliverDays} 天內送到門市，店員檢查過會通知你${home?'轉帳，收到款項就寄出':'付款取貨'}。`:home?'宅配和超商要先轉帳。送出後門市會給你帳號，收到款項後約 3 個工作天內出貨。':'送出後門市會用 LINE 或電話跟你確認，現在不會扣款。';
  }
  document.addEventListener('change',e=>{ if(e.target.name==='ship') updateCheckout(); if(e.target.name==='pay') updatePay();
    if(e.target.name==='flv'){ const p=byId(CUR.arg); $('#pdPrice').textContent=money(priceOf(p,e.target.value)); const im=$('#pdPic img.photo'), u=FIMG(e.target.value); if(im&&u) im.src=u; } });
  document.addEventListener('submit',e=>{
    if(e.target.id!=='coForm') return; e.preventDefault();
    const tel=$('#f-tel').value.trim(), name=$('#f-name').value.trim();
    if(!name){ $('#f-name').focus(); return toast('請填寫姓名'); }
    if(!/^09\d{8}$/.test(tel)){ $('#f-tel').focus(); return toast('手機格式是 09 開頭共 10 碼'); }
    if(S.on) return submitOrder(name,tel);
    const k=($('[name=ship]:checked')||{}).value, s=D.shipping[k]||{}, fee=feeFor(k);
    const lines=inGrp(coGrp()).map(({p,q,f,price})=>`・${p.name}${f&&flavorsOf(p).length>1?`（${f.code} ${f.name}）`:''} × ${q}${p.unit||''}　$${money(price*q)}`);
    const txt=['【貝多媽媽 訂單】',...lines,`小計 $${money(subtotal())}`,`取貨：${s.name||''}${s.todo?'（運費請門市確認）':fee?`（運費 $${fee}）`:''}`,`合計 $${money(subtotal()+fee)}`,'',`姓名：${name}`,`電話：${tel}`,
      shipAddr(k)?`${k==='cvs'?'取貨門市':'地址'}：${shipAddr(k)}`:'',$('#f-date').value?`希望日期：${$('#f-date').value}`:'',$('#f-note').value?`備註：${$('#f-note').value}`:''].filter(Boolean).join('\n');
    const done=()=>toast('已複製訂單，貼到 LINE 傳給門市就完成了');
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done,()=>prompt('請複製以下訂單內容',txt)); else prompt('請複製以下訂單內容',txt);
  });

  // 寄送地址：超商取貨時組成「7-ELEVEN 林口文化門市（店號 123456）」
  function shipAddr(k){ if(k==='cvs'){ const st=$('#f-cvs-store').value.trim(), no=$('#f-cvs-no').value.trim(); return st?`${$('#f-cvs').value} ${st}${no?`（店號 ${no}）`:''}`:''; }
    return $('#addrField').hidden?'':$('#f-addr').value.trim(); }
  document.addEventListener('click',e=>{ const b=e.target.closest('[data-sgroup]'); if(!b) return; const g=b.dataset.sgroup;
    $$('[data-sgroup]').forEach(x=>x.classList.toggle('on',x===b)); $$('[data-sopts]').forEach(x=>x.hidden=x.dataset.sopts!==g);
    const first=$(`[data-sopts="${g}"] input[name=ship]:not(:disabled)`); if(first){ first.checked=true; updateCheckout(); } });
  /* ───────── 線上送出訂單（後端：order-create）───────── */
  let sending=false;
  async function submitOrder(name,tel){
    if(sending) return; const k=($('[name=ship]:checked')||{}).value; if(!k) return toast('請選擇取貨方式');
    const addr=shipAddr(k), addrOn=!!addr||!$('#addrField').hidden;
    if(k==='cvs'&&!$('#f-cvs-store').value.trim()){ $('#f-cvs-store').focus(); return toast('請填取貨的超商門市'); }
    if(k!=='cvs'&&!$('#addrField').hidden&&addr.length<6){ $('#f-addr').focus(); return toast('請填寫完整地址'); }
    if(k==='keep'&&S.loginOn&&!S.auth.get()) return toast('寄餐要先用 LINE 登入，才能查寄放的組數');
    const g=coGrp(); ss.set('bdm-paygrp',g);
    let btn=$('#coSubmit'); sending=true; if(btn){ btn.disabled=true; btn.textContent='送出中…'; }
    try{
      const r=await S.call('order-create',{method:'POST',body:{
        items:inGrp(coGrp()).map(({p,q,f})=>({product_id:p.id,flavor_code:f?f.code:null,qty:q})),
        sid:SID, ship_method:k,pay_method:($('[name=pay]:checked')||{}).value||'store',
        receiver_name:name,receiver_phone:tel,address:addrOn?addr:'',wish_date:$('#f-date').value||'',note:$('#f-note').value.trim()}});
      if(r.ecpay){ // 線上付款：購物車等付款成功才清空，顧客在綠界頁放棄時回來東西還在
        if(btn) btn.textContent='前往付款頁…';
        const f=document.createElement('form'); f.method='POST'; f.action=r.ecpay.action; f.acceptCharset='UTF-8';
        Object.entries(r.ecpay.fields).forEach(([n,v])=>{ const i=document.createElement('input'); i.type='hidden'; i.name=n; i.value=v; f.appendChild(i); });
        document.body.appendChild(f); f.submit(); btn=null; return; // 按鈕保持停用，避免重複送出
      }
      const items=inGrp(g); clearGrp(g);
      ss.set('bdm-last-order',{used:g==='used',no:r.order_no,total:r.total,pending:r.ship_fee_pending,ship:(D.shipping[k]||{}).name,items:items.map(({p,q,f})=>`${p.name}${f&&flavorsOf(p).length>1?'・'+f.name:''} × ${q}`)});
      scrollTo(0,0); $('#app').innerHTML=orderDoneHTML();
    }catch(e){ toast(e.message); }
    finally{ sending=false; if(btn&&document.body.contains(btn)){ btn.disabled=false; btn.textContent='送出訂單'; updatePay(); } }
  }
  // 從綠界回來：付款通知可能比顧客晚幾秒，最多查 6 次
  async function pollOrder(no,t,n=0){
    const box=$('#payBox'); if(!box) return;
    let o; try{ o=await S.call('order-create',{qs:`?order_no=${encodeURIComponent(no)}&view_token=${encodeURIComponent(t)}`}); }
    catch(e){ box.innerHTML=`<h1>查不到訂單</h1><p style="color:var(--ink-2)">${esc(e.message)}　有問題請打 ${esc(D.store.phone)}。</p><a class="btn btn-ghost" href="./">回首頁</a>`; return; }
    const memberBtn=S.auth&&S.auth.get()?`<a class="btn btn-ghost btn-block" style="margin-top:12px" href="member/">到會員中心看訂單</a>`:'';
    if(o.pay_status==='paid'){ clearGrp(ss.get('bdm-paygrp','shop'));
      box.innerHTML=`<h1>付款完成 🎉</h1><p style="color:var(--ink-2)">門市備好貨會用 LINE 或電話通知你。</p>
        <div class="panel done-card"><div class="sum-row"><span>訂單編號</span><b class="num">${esc(o.order_no)}</b></div><div class="sum-row total"><span>已付</span><span class="num">$${money(o.total)}</span></div></div>
        ${memberBtn}<a class="btn btn-rose btn-block" style="margin-top:12px" href="./">回首頁</a>`; return; }
    if(n<5) return setTimeout(()=>pollOrder(no,t,n+1),3000);
    box.innerHTML=`<h1>還沒收到付款結果</h1><p style="color:var(--ink-2)">訂單編號 <b class="num">${esc(o.order_no)}</b>。選 ATM 的話，轉帳後會自動確認，不用再回來。信用卡如果已經扣款，這裡卻一直沒更新，請打 ${esc(D.store.phone)}。</p>
      ${memberBtn}<a class="btn btn-ghost btn-block" style="margin-top:12px" href="checkout/">回到結帳（重新付款）</a>`;
  }
  function orderDoneHTML(){ const o=ss.get('bdm-last-order',null); if(!o) return '';
    const line=(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||''))?D.store.lineUrl:'';
    return `<div class="page"><div class="wrap auth"><div class="auth-mark">${LOGO_MARK}</div><h1>訂單送出了</h1>
      <p style="color:var(--ink-2)">${o.used?`我們通知賣家了，約 ${D.consign.deliverDays} 天內會送到門市。店員檢查過後，會用 LINE 或電話通知你付款取貨，現在不用付款。`:`門市會在營業時間（${esc(D.store.hours)}）用 LINE 或電話跟你確認取貨與付款。`}</p>
      <div class="panel done-card"><div class="sum-row"><span>訂單編號</span><b class="num">${esc(o.no)}</b></div>
        ${o.items.map(t=>`<div class="sum-row"><span>${esc(t)}</span></div>`).join('')}
        <div class="sum-row"><span>取貨</span><span>${esc(o.ship||'')}</span></div>
        <div class="sum-row total"><span>合計</span><span class="num">$${money(o.total)}${o.pending?'<small style="font-size:13px">＋運費待確認</small>':''}</span></div></div>
      ${['shop','used'].filter(g=>inGrp(g).length).map(g=>`<a class="btn btn-rose btn-block" style="margin-bottom:12px" href="${coHref(g)}">接著結帳${GRP[g]}（${inGrp(g).length} 件）</a>`).join('')}
      ${line?`<a class="btn btn-line btn-block" href="${esc(line)}" target="_blank" rel="noopener">加官方 LINE，確認更快</a>`:''}
      ${S.auth&&S.auth.get()?`<a class="btn btn-ghost btn-block" style="margin-top:12px" href="member/">到會員中心看訂單</a>`:`<p class="hint" style="text-align:center;margin-top:14px">請記下訂單編號，詢問時告訴門市就好</p>`}
      <a class="btn btn-ghost btn-block" style="margin-top:12px" href="./">回首頁</a></div></div>`; }
  // 登入會員結帳：自動帶入上次的收件資料
  async function prefillCheckout(){
    if(!S.on||!S.auth.get()||!$('#coForm')) return;
    try{ const r=await S.call('member-me'); const m=r.member, set=(id,v)=>{ const el=$(id); if(el&&!el.value&&v) el.value=v; };
      set('#f-name',m.contact_name); set('#f-tel',m.contact_phone); set('#f-addr',m.address); }catch(e){}
  }

  // 會員：LINE 登入 → 會員中心（訂單紀錄、常用收件資料）。門市點數、寄餐餘額等收銀系統串接後再開
  const ST_LABEL={new:'待確認',confirmed:'已確認',ready:'可取貨',shipped:'已出貨',done:'完成',cancelled:'已取消'};
  const SHIP_NAME=k=>(D.shipping[k]||{}).name||k;
  V.member = () => {
    setMeta('會員中心｜貝多媽媽');
    const head=`<div class="auth-mark">${LOGO_MARK}</div>`;
    const line=(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||''))?D.store.lineUrl:'';
    if(!S.loginOn) return `<div class="page"><div class="wrap auth">${head}<h1>會員中心即將開放</h1><p style="color:var(--ink-2)">之後用 LINE 登入，就能查網路訂單。現在想查寄餐，請直接問門市。</p>
      <div class="panel"><a class="btn btn-rose btn-block" href="tel:${D.store.phone.replace(/-/g,'')}">打電話問門市 ${esc(D.store.phone)}</a>${line?`<a class="btn btn-line btn-block" style="margin-top:12px" href="${esc(line)}" target="_blank" rel="noopener">LINE 問門市</a>`:''}</div></div></div>`;
    if(S.isCallback()){ setTimeout(memberCallback,0); return `<div class="page"><div class="wrap auth">${head}<h1>登入中…</h1><p style="color:var(--ink-2)" id="mbMsg">正在確認你的 LINE 帳號</p></div></div>`; }
    if(!S.auth.get()) return `<div class="page"><div class="wrap auth">${head}<h1>會員登入</h1><p style="color:var(--ink-2)">用 LINE 登入，就能查網路訂單，結帳也不用每次重填資料</p>
      <div class="panel"><button class="btn btn-line btn-block" data-auth="line">使用 LINE 登入</button>
      <p class="hint" style="text-align:center;margin:14px 0 0">我們只會取得你的 LINE 顯示名稱與識別碼，不會取得好友名單或聊天內容</p></div>
      <p class="hint" style="text-align:center">門市點數與寄餐餘額，目前請直接問門市</p></div></div>`;
    setTimeout(memberLoad,0);
    return `<div class="page"><div class="wrap"><div class="crumb"><a href="./">首頁</a> / 會員中心</div><div id="mb"><h1>會員中心</h1><p style="color:var(--ink-2)">載入中…</p></div></div></div>`;
  };
  async function memberCallback(){
    try{ const ret=await S.finishLogin(); toast('登入成功'); markLogin(); if(Object.keys(cart).length) cartChanged();
      if(ret==='admin') return location.replace(new URL('admin/',document.baseURI).href);
      if(ret==='checkout'){ history.replaceState(null,'',new URL('checkout/',document.baseURI).pathname); }
      if(ret==='sell'){ history.replaceState(null,'',new URL('secondhand/sell/',document.baseURI).pathname); }
      route(); }
    catch(e){ const m=$('#mbMsg'); if(m) m.innerHTML=`${esc(e.message)}<br><br><button class="btn btn-line" data-auth="line">再試一次</button>`; }
  }
  async function memberLoad(){
    const box=$('#mb'); if(!box) return;
    let r; try{ r=await S.call('member-me'); }catch(e){ if(e.status===401) return route(); box.innerHTML=`<h1>會員中心</h1><p>${esc(e.message)}</p>`; return; }
    const m=r.member, os=r.orders;
    const ln=(/^https:\/\/(lin\.ee|line\.me)\//.test(D.store.lineUrl||''))?D.store.lineUrl:'';
    box.innerHTML=`<h1>嗨，${esc(m.name)} 👋</h1><p style="color:var(--ink-2);margin:0 0 14px">${esc(m.since)} 加入網站會員</p>
      <div class="mb-notice"><span>訂單有變動會用官方 LINE 通知你，請確認已加好友</span>${ln?`<a class="btn btn-line btn-sm" href="${esc(ln)}" target="_blank" rel="noopener">加好友</a>`:''}</div>
      <div class="dash">
        <div class="panel"><h2>我的訂單</h2>${os.length?os.map(o=>`<div class="mo">
          <div class="mo-h"><b class="num">${esc(o.no)}</b><span class="st st-${esc(o.status)}">${ST_LABEL[o.status]||esc(o.status)}</span></div>
          <div class="mo-m">${esc(o.at.slice(0,10))}・${esc(SHIP_NAME(o.ship))}${o.wish_date?`・希望 ${esc(o.wish_date)}`:''}</div>
          <div class="mo-i">${o.items.map(i=>`${esc(i.name)} × ${i.qty}`).join('<br>')}</div>
          <div class="mo-f"><span>${o.pay_status==='paid'?'已付款':'未付款'}</span><b class="num">$${money(o.total)}${o.ship_fee_pending?'<small>＋運費待確認</small>':''}</b></div></div>`).join(''):`<p class="hint">還沒有網路訂單。<a href="shop/" style="color:var(--rose-d)">去逛逛 ›</a></p>`}</div>
        <div class="panel"><h2>常用收件資料</h2><p class="hint" style="margin-top:0">結帳時會自動帶入</p>
          <form id="mbForm"><div class="field"><label for="m-name">姓名</label><input id="m-name" maxlength="20" autocomplete="name" value="${esc(m.contact_name)}"></div>
          <div class="field"><label for="m-tel">手機</label><input id="m-tel" type="tel" inputmode="numeric" maxlength="10" placeholder="09xxxxxxxx" autocomplete="tel" value="${esc(m.contact_phone)}"></div>
          <div class="field"><label for="m-addr">地址</label><input id="m-addr" maxlength="80" autocomplete="street-address" value="${esc(m.address)}"></div>
          <button class="btn btn-rose btn-block">儲存</button></form>
          <h2 style="margin-top:26px">門市點數・寄餐</h2><p class="hint" style="margin-top:0">目前請直接問門市，之後會在這裡顯示。</p>
          ${m.is_staff?`<a class="btn btn-ghost btn-block" href="admin/">進入門市後台</a>`:''}
          <p class="hint" style="margin:18px 0 0">會員代碼 <b class="num">${esc(m.code)}</b></p></div>
        ${USED?USED.memberPanel(r.consign):''}
      </div>
      <p style="margin-top:22px"><button class="btn btn-ghost btn-sm" data-auth="logout">登出</button></p>`;
  }
  document.addEventListener('submit',async e=>{ if(e.target.id!=='mbForm') return; e.preventDefault();
    const tel=$('#m-tel').value.trim(); if(tel&&!/^09\d{8}$/.test(tel)) return toast('手機格式是 09 開頭共 10 碼');
    try{ await S.call('member-me',{method:'POST',body:{contact_name:$('#m-name').value.trim(),contact_phone:tel,address:$('#m-addr').value.trim()}}); toast('已儲存'); }catch(err){ toast(err.message); } });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-auth]'); if(!b) return;
    const a=b.dataset.auth;
    if(a==='line'){ if(!S.loginOn) return toast('會員登入即將開放'); S.lineLogin(b.dataset.ret||'member'); }
    if(a==='logout'){ await S.logout(); toast('已登出'); markLogin(); route(); }
  });

  // 一週菜單（工具本體在 js/menu.js）
  const MENU = window.MENU_TOOL ? window.MENU_TOOL({D,esc,money,byId,flavorsOf,priceOf,addMany,setMeta,toast,ss}) : null;

  // 完整菜單（照門市訂購單，每個口味一行，可直接加購物車）
  const MARK = {季:'季節限定',冬:'冬季限定',new:'NEW'};
  function listQty(key){ const q=cart[key]||0; const [lid,lc]=key.split('|'); if(!q&&soldOut(byId(lid),lc)) return '<span class="lq-so">售完</span>'; return q?`<button class="lq-b" data-q="${esc(key)}" data-d="-1" aria-label="減少">−</button><b class="num">${q}</b><button class="lq-b" data-q="${esc(key)}" data-d="1" aria-label="增加">+</button>`:`<button class="lq-add" data-addf="${esc(key)}">加入</button>`; }
  function updateListQty(){ $$('[data-lrow]').forEach(el=>{ el.innerHTML=listQty(el.dataset.lrow); }); }
  const LISTCATS=['meal','adv'];  // 冷凍副食品：用訂購單格式（每個口味一行）
  const seriesHTML = p => {
        const fs=flavorsOf(p), rows=fs.length?fs:[{code:'',name:p.name}];
        return `<div class="lst" id="s-${p.id}">
          <div class="lst-h"><span class="lst-code">${esc(p.id.length<=3?p.id:'')}</span><h3><a href="products/${p.id}/">${esc(p.name)}</a></h3>
            ${p.age?`<span class="lst-tag age">${esc(p.age.replace(' 個月以上','m+'))}</span>`:''}${p.season?`<span class="lst-tag">${esc(p.season)}</span>`:''}${p.veg?'<span class="lst-tag veg">素</span>':''}
            <span class="lst-price">${p.todo?'價格請洽門市':`${esc(p.spec)}　<b class="num">$${money(p.price)}</b>`}</span></div>
          <ul>${rows.map(f=>{ const key=f.code?`${p.id}|${f.code}`:p.id, pr=f.price||p.price;
            const im=FIMG(f.code);
            return `<li><span class="lst-c num">${im?`<a href="products/${p.id}/"><img class="lst-img" src="${esc(im)}" alt="" width="44" height="44" loading="lazy"></a>`:''}${esc(f.code)}</span><span class="lst-n">${esc(f.name)}${f.mark?`<em class="mk mk-${esc(f.mark)}">${esc(MARK[f.mark]||f.mark)}</em>`:''}</span>
              <span class="lst-p num">${p.todo?'':(f.price&&f.price!==p.price?`<b>$${money(pr)}</b>`:`$${money(pr)}`)}</span>
              <span class="lst-q">${p.todo?`<a class="lq-add" href="tel:${D.store.phone.replace(/-/g,'')}">洽門市</a>`:`<span data-lrow="${esc(key)}">${listQty(key)}</span>`}</span></li>`; }).join('')}</ul></div>`;
  };
  // 舊的 /list/ 完整菜單已併入分類頁
  V.list = () => { location.replace((document.querySelector('base')||{}).href ? 'shop/meal/' : '/shop/meal/'); return ''; };
  document.addEventListener('click',e=>{ const b=e.target.closest('[data-addf]'); if(!b) return; const [id,code]=b.dataset.addf.split('|'); add(id,1,code); });
  V.menu = (arg) => MENU ? MENU.view(arg) : V.notfound();
  // 二手寄賣（工具本體在 js/used.js）
  const USED = window.USED_TOOL ? window.USED_TOOL({D,S,esc,money,setMeta,toast,add,inCart:k=>!!cart[k],
    goCheckout:()=>{ const u=new URL('checkout/',document.baseURI); history.pushState(null,'',u.pathname+'?g=used'); route(); scrollTo(0,0); }}) : null;
  V.secondhand = (arg) => USED ? USED.view(arg) : V.notfound();

  V.store = () => { setMeta('芽米寶貝林口門市 地址電話｜貝多媽媽', '芽米寶貝林口門市位於新北市林口區文化三路一段468號，提供芽米寶貝副食品現貨、寄餐服務、林口外送，店內有兒童遊戲區。'); return `<div class="page" style="padding:0">${V.storeSec(true)}
      <section class="sec paper"><div class="wrap" style="max-width:820px">
        <h2 style="font-size:24px">門市服務</h2>
        <p>芽米寶貝林口門市由貝多媽媽經營，店裡有芽米寶貝全系列冷凍副食品現貨：寶寶泥、蔬果與雞骨魚骨高湯粥、炊飯、燴料、烏龍麵，以及米餅、凍乾、肉鬆等常溫點心。</p>
        <p><b>寄餐服務</b>：一次買多比較划算但冰箱放不下，可以寄放在門市冷凍庫分次領取。目前寄餐 40 組送 8 組，再送 3 次週四外送。</p>
        <p><b>兒童遊戲區</b>：店裡有小朋友可以玩的遊戲區，大人慢慢挑、小孩也待得住。</p>
        <p>不確定寶寶該吃哪個系列，可以先用<a href="menu/" style="color:var(--rose-d);font-weight:700">一週菜單工具</a>排排看，或直接打電話問門市。</p>
      </div></section></div>`; };
  V.privacy = () => { setMeta('隱私權政策｜貝多媽媽 芽米寶貝林口門市','貝多媽媽（芽米寶貝林口門市）官網如何收集、使用與保護你的個人資料。');
    const sec=(t,b)=>`<h2 style="font-size:20px;margin:28px 0 8px">${t}</h2>${b}`;
    return `<div class="page"><div class="wrap" style="max-width:760px"><div class="crumb"><a href="./">首頁</a> / 隱私權政策</div><h1>隱私權政策</h1>
      <p style="color:var(--ink-2)">本網站由貝多行銷有限公司（統一編號 82864762）經營（芽米寶貝林口門市，${esc(D.store.address)}）。我們只收集提供服務需要的資料，不會賣給或交換給其他公司。最後更新：2026 年 12 月 27 日。</p>
      ${sec('我們收集哪些資料',`<ul style="color:var(--ink-2)">
        <li><b>LINE 登入</b>：你的 LINE 顯示名稱與 LINE 提供的使用者識別碼。我們拿不到你的好友名單、聊天內容或電話。</li>
        <li><b>訂單</b>：收件人姓名、手機、地址或取貨門市、希望日期、備註、購買的商品與金額。</li>
        <li><b>購物車</b>：每個瀏覽器會有一組隨機代號，記錄「加入購物車、進入結帳、送出訂單」與商品數量，用來統計商品熱度，不含姓名。如果你有用 LINE 登入，購物車內容會連同會員身分保存，門市看得到你放了哪些商品還沒結帳。</li>
        <li>我們<b>不記錄</b>你瀏覽了哪些頁面，也沒有使用 Google Analytics 或廣告追蹤。</li></ul>`)}
      ${sec('用在哪裡',`<ul style="color:var(--ink-2)"><li>處理訂單、聯絡取貨與付款、出貨。</li><li>用芽米寶貝林口經銷門市官方 LINE 通知你訂單進度；如果購物車有商品沒結帳，門市可能傳<b>一次</b>提醒（同一位客人 7 天內最多一次）。</li><li>了解哪些商品受歡迎，決定進貨與活動。</li></ul>`)}
      ${sec('保存多久',`<p style="color:var(--ink-2)">訂單資料依會計與消費者保護相關規定保存。匿名購物車紀錄保存 180 天後刪除。</p>`)}
      ${sec('你的權利',`<p style="color:var(--ink-2)">你可以隨時要求查詢、更正或刪除你的資料，或不要再收到 LINE 提醒。在官方 LINE 直接告訴我們，或打電話 ${esc(D.store.phone)}。封鎖官方 LINE 帳號也會停止所有通知。</p>`)}
      ${sec('資料放在哪裡',`<p style="color:var(--ink-2)">網站資料存放在 Supabase 雲端資料庫（新加坡機房），全程加密傳輸，只有門市授權的人員能在後台查看。</p>`)}
    </div></div>`; };
  // 購物說明＋服務條款（頁尾兩個連結都到這頁）
  V.guide = () => { setMeta('購物說明與服務條款｜貝多媽媽 芽米寶貝林口門市','付款、運費、出貨時間、退換貨、寄餐與換齡二手市集的規則。');
    const sec=(t,L,id)=>`<h2${id?` id="${id}"`:''} style="font-size:20px;margin:30px 0 8px;scroll-margin-top:110px">${t}</h2><ul style="color:var(--ink-2);display:grid;gap:6px;margin:0;padding-left:20px">${L.map(x=>`<li>${x}</li>`).join('')}</ul>`, sh=D.shipping, fee=s=>`$${s.fee}，滿 $${money(s.freeOver)} 免運`;
    return `<div class="page"><div class="wrap" style="max-width:760px"><div class="crumb"><a href="./">首頁</a> / 購物說明與服務條款</div><h1>購物說明與服務條款</h1>
      <p style="color:var(--ink-2)">有任何問題，用官方 LINE 或打 <a href="tel:${D.store.phone.replace(/-/g,'')}">${esc(D.store.phone)}</a> 問我們，營業時間${esc(D.store.hours)}。</p>
      ${sec('付款',['<b>門市自取、寄餐</b>：到店付款，也可以先轉帳。','<b>宅配、超商取貨</b>：請先轉帳，我們收到款項才出貨，沒有貨到付款。','送出訂單後，門市會用 LINE 或電話跟你確認內容，並告訴你轉帳帳號。確認之前請不要先匯款。'])}
      ${sec('運費與出貨',[`<b>冷凍宅配</b>：${fee(sh.frozen)}，只送台灣本島。`,`<b>常溫宅配</b>：${fee(sh.ambient)}。`,`<b>超商取貨</b>：${fee(sh.cvs)}，只限常溫商品。`,'<b>門市自取</b>：免運費，備好會通知你。','有現貨的，收到款項後 3 個工作天內出貨。缺貨、連假或天氣影響會另外通知你。','冷凍商品收到後請馬上放冷凍庫。'])}
      ${sec('食品退換貨',['冷凍食品離開冷凍就不能再賣給別人，所以不接受因為口味、喜好或個人體質退貨。購買前有疑問，歡迎先問我們。','收到時如果有瑕疵、退冰、破損、數量不對或送錯，請先拍照，<b>24 小時內</b>用官方 LINE 傳給我們，附上訂單編號。確認後我們會換新或退款，運費由我們負擔。','收到後沒有放冷凍而退冰的，沒辦法退換。'],'returns')}
      ${sec('淨水器等非食品退換貨',['宅配或超商取貨，收到後 7 天內可以退貨。7 天是讓你檢查商品，不是試用，請保持商品、配件和包裝完整。','需要安裝的機型，請確認要留下來再安排安裝。','商品有瑕疵或送錯，運費由我們負擔。'])}
      ${sec('寄餐',[`一次買滿 ${D.keepPromo.buy} 組送 ${D.keepPromo.free} 組，再送 ${D.keepPromo.freeDelivery} 次免費週四外送。沒滿 ${D.keepPromo.buy} 組也可以寄放，但沒有送。`,'限芽米寶貝冷凍副食品，寄放和領取都在林口門市。','還剩幾組，目前請直接問門市。'])}
      ${sec('換齡二手市集：買家',[`東西平常在賣家家裡，有人下單後，賣家約 ${D.consign.deliverDays} 天內送到林口門市，店員檢查過才通知你付款取貨。`,'賣家沒送來，或狀況跟照片、說明不一樣，訂單會取消，不會跟你收錢。',...D.consign.returns.map(esc)],'used')}
      ${sec('換齡二手市集：賣家',['食品、安全座椅、嬰兒床、被召回的商品、仿冒品和貼身衣物不收。','東西要乾淨、功能正常，瑕疵要拍照並寫清楚。','手續費和付款方式寫在申請表上，看過並同意才會送出。','商品說明和照片裡請不要放聯絡方式，買家的問題由門市轉達。'])}
      ${sec('服務條款',['本網站由貝多行銷有限公司經營，統一編號 82864762，負責人胡志強，地址'+esc(D.store.address)+'。','送出訂單後，門市確認才算成立。商品售完、價格明顯標錯或資料不完整時，我們會通知你並取消，已付的款項全額退還。','商品照片因為螢幕和拍攝光線，顏色可能跟實品有一點差異。','你的個人資料怎麼使用，請看<a href="privacy/" style="color:var(--rose-d);font-weight:700">隱私權政策</a>。','這些規則不影響你依消費者保護法享有的權利。','最後更新：2027 年 1 月 1 日。'],'terms')}
    </div></div>`; };
  V.notfound = () => { setMeta('找不到這一頁｜貝多媽媽'); return `<div class="page"><div class="wrap auth"><div class="auth-mark">${LOGO_MARK}</div><h1>找不到這一頁</h1><a class="btn btn-rose" href="./">回首頁</a></div></div>`; };

  /* ───────── SEO（原型；正式版由伺服器端輸出）───────── */
  const baseTitle=document.title, baseDesc=$('meta[name=description]').content;
  const SITE='https://beedoo.com.tw/yummylk/';
  function setMeta(t,d){ document.title=t||baseTitle; $('meta[name=description]').content=d||baseDesc;
    const og=(p,v)=>{const m=$(`meta[property="${p}"]`); if(m) m.content=v;}; og('og:title',document.title); og('og:description',d||baseDesc); }
  function setCanonical(rel,noindex){
    const u=SITE+(rel||''); const c=$('link[rel=canonical]'); if(c) c.href=u; const o=$('meta[property="og:url"]'); if(o) o.content=u;
    let rb=$('meta[name=robots][data-page]'); if(noindex){ if(!rb){rb=document.createElement('meta');rb.name='robots';rb.dataset.page='1';document.head.appendChild(rb);} rb.content='noindex,follow'; } else if(rb) rb.remove();
  }
  function setProductLD(p){
    let s=$('#ld-product'); if(!s){s=document.createElement('script');s.type='application/ld+json';s.id='ld-product';document.head.appendChild(s);}
    s.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Product",name:p.name,description:p.desc||'',brand:{"@type":"Brand",name:p.brand||'貝多媽媽'},
      ...(p.todo?{}:{offers:{"@type":"Offer",priceCurrency:"TWD",price:minMax(p)[0],availability:"https://schema.org/InStock",url:`${SITE}products/${p.id}/`}}),image:p.img?`${SITE}${p.img}`:`${SITE}og.jpg`,...(p.brand?{brand:{"@type":"Brand",name:p.brand}}:{}),...(p.model?{mpn:p.model}:{})});
  }

  /* ───────── 路由（真實網址，配合 <base href>；每頁預先產生靜態 HTML）───────── */
  const BASE_PATH = new URL(document.baseURI).pathname;
  let CUR = {r:'',arg:''};
  function parsePath(){
    let rel = location.pathname.startsWith(BASE_PATH) ? location.pathname.slice(BASE_PATH.length) : location.pathname.replace(/^\//,'');
    rel = rel.replace(/index\.html$/,'');
    const [r='',arg=''] = rel.split('/').filter(Boolean);
    return {r,arg,rel};
  }
  function route(){
    const {r,arg,rel}=CUR=parsePath();
    const view = !r? V.home() : r==='shop'? V.shop(arg) : r==='products'? V.product(arg) : r==='checkout'? V.checkout() : r==='member'? V.member() : r==='store'? V.store() : r==='list'? V.list() : r==='brands'? V.brand(arg) : r==='privacy'? V.privacy() : r==='guide'? V.guide() : r==='menu'? (V.menu(arg)||V.notfound()) : r==='secondhand'? V.secondhand(arg) : V.notfound();
    if(!r) setMeta();
    setCanonical(rel, r==='checkout'||r==='member'||view===null);
    if(r!=='products'){ const s=$('#ld-product'); if(s) s.remove(); }
    $('#app').innerHTML=view; openDrawer(false);
    $$('.nav a,.tabbar a').forEach(a=>{ const h=a.getAttribute('href'); a.classList.toggle('on', h===(rel||'./') || (h==='./'&&!r)); });
    if(r==='secondhand'&&USED) USED.load(arg);
    updateCheckout(); tick(); reveal(); pbInit(); if(r==='checkout'){ prefillCheckout(); if(inGrp('shop').length&&!route.co){ route.co=1; track({k:'checkout'}); } }
    const anchor=(location.hash.match(/^#(age|store|items|sell)$/)||[])[1];
    if(anchor&&document.getElementById(anchor)){ $$('.rv').forEach(el=>el.classList.add('in')); requestAnimationFrame(()=>document.getElementById(anchor).scrollIntoView()); }
  }
  window.addEventListener('hashchange',()=>{ const m=location.hash.match(/^#(age|store|items|sell)$/); const el=m&&document.getElementById(m[1]); if(el) el.scrollIntoView({behavior:'smooth'}); });

  /* ───────── 首頁推廣輪播 ───────── */
  let pbTimer=null;
  function pbInit(){ clearInterval(pbTimer); const t=$('[data-pb]'); if(!t) return; const n=t.children.length; let i=0, paused=false;
    const dots=$$('[data-pbi]'); const go=k=>{ i=(k+n)%n; t.scrollTo({left:t.children[i].offsetLeft-t.offsetLeft,behavior:'smooth'}); dots.forEach((d,j)=>d.classList.toggle('on',j===i)); };
    t.addEventListener('scroll',()=>{ const k=Math.round(t.scrollLeft/(t.children[0].offsetWidth+12)); if(k!==i&&k>=0&&k<n){ i=k; dots.forEach((d,j)=>d.classList.toggle('on',j===i)); } },{passive:true});
    ['pointerenter','touchstart','focusin'].forEach(ev=>t.addEventListener(ev,()=>paused=true,{passive:true})); ['pointerleave','touchend','focusout'].forEach(ev=>t.addEventListener(ev,()=>setTimeout(()=>paused=false,3000),{passive:true}));
    dots.forEach(d=>d.addEventListener('click',()=>{ go(+d.dataset.pbi); paused=true; setTimeout(()=>paused=false,6000); }));
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches) pbTimer=setInterval(()=>{ if(!paused&&!document.hidden) go(i+1); },5000); }

  /* ───────── 進場動畫 ───────── */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es=>es.forEach(en=>{ if(en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target);} }),{rootMargin:'0px 0px -8% 0px'}) : null;
  function reveal(){ $$('.rv:not(.in)').forEach((el,i)=>{ el.style.transitionDelay=`${Math.min(i%6,5)*60}ms`; io?io.observe(el):el.classList.add('in'); }); }

  document.addEventListener('click',e=>{ const b=e.target.closest('[data-map]'); if(!b) return;
    const f=document.createElement('iframe'); f.title='芽米寶貝林口門市地圖'; f.loading='lazy'; f.referrerPolicy='no-referrer-when-downgrade'; f.src=b.dataset.map; b.replaceWith(f); });
  window.addEventListener('scroll',()=>$('.hdr').classList.toggle('scrolled',scrollY>8),{passive:true});
  // 點 logo 重播動畫
  $('.brand').addEventListener('mouseenter',()=>{const s=$('.brand svg'); s.classList.remove('play'); void s.getBoundingClientRect(); s.classList.add('play');});

  // 舊版後台的 bug 會把網址改成「官網首頁#訂單分頁」，打開時直接送回後台
  if(/^#(orders|products|stats|members|staff)$/.test(location.hash) && !parsePath().r){ location.replace(new URL('admin/'+location.hash,document.baseURI).href); return; }
  // 舊網址相容：beedoo.com.tw/?project=xxx 是不動產站的建案連結，轉到 /realty/
  if(new URLSearchParams(location.search).get('project')) { location.replace('/realty/'+location.search); return; }
  /* ───────── 讀後台的最新價格、售完、上下架（老闆在門市後台改的）───────── */
  async function syncLive(){
    if(!S.on||!S.anon) return;
    try{
      const h={headers:{apikey:S.anon}};
      const [ps,fs]=await Promise.all([fetch(`${S.url}/rest/v1/products?select=id,price,sold_out`,h).then(r=>r.ok?r.json():null),
        fetch(`${S.url}/rest/v1/flavors?select=code,product_id,price,sold_out`,h).then(r=>r.ok?r.json():null)]);
      if(!Array.isArray(ps)||!Array.isArray(fs)||!ps.length) return;
      const pm=new Map(ps.map(x=>[x.id,x])), fm=new Map(fs.map(x=>[x.code,x])); let changed=false;
      const put=(o,k,v)=>{ if(o[k]!==v){ o[k]=v; changed=true; } };
      D.products.forEach(p=>{ if(p.used) return; const row=pm.get(p.id);
        if(!row){ put(p,'todo',true); return; }   // 後台下架：改成「價格請洽門市」
        put(p,'todo',false); put(p,'price',row.price); put(p,'soldOut',!!row.sold_out);
        (p.flavors||[]).forEach(f=>{ const fr=fm.get(f[0]); if(!fr){ if(f[4]!==true){ f[4]=true; changed=true; } return; }
          const pr=fr.price==null?undefined:fr.price; if(f[3]!==pr){ f[3]=pr; changed=true; } if(!!f[4]!==!!fr.sold_out){ f[4]=!!fr.sold_out; changed=true; } }); });
      if(!changed) return;
      saveCart();
      if(CUR.r==='checkout'){ const x=scrollY; if(!$('#coForm')||!$('#f-name').value){ route(); scrollTo(0,x); } else updateCheckout(); }
      else if(CUR.r!=='member'){ const x=scrollY; route(); scrollTo(0,x); }
    }catch(e){}
  }
  saveCart(); route(); syncLive();
  // 有登入就把目前購物車同步一次（先加購物車、後來才登入的情況）；頂端會員圖示顯示已登入
  function markLogin(){ const a=S.auth&&S.auth.get(); $$('a.icon-btn[href="member/"]').forEach(el=>{ el.classList.toggle('in',!!a); el.title=a?`已登入：${a.name||'會員'}`:'會員登入'; });  const hm=$('#homeMember'); if(hm) hm.innerHTML=homeMemberBtn(); }
  markLogin(); if(S.auth&&S.auth.get()&&Object.keys(cart).length) cartChanged();
})();
