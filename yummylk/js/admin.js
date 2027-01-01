/* 貝多媽媽 門市後台
 * 店員、老闆用自己的 LINE 登入；後端 admin-api 會檢查是不是店員
 * 訂單：待確認 → 已確認 → 可取貨（或已出貨）→ 完成；可以取消、標記收款、補運費、寫備註
 * 商品（老闆）：改價格、售完、上下架，官網下次開頁就會更新
 */
(function(){
  const D = window.BDM, S = window.BDMS;
  const $ = (s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)];
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => Number(n||0).toLocaleString('zh-TW');
  const main = $('#main');
  const ST = {new:'待確認',confirmed:'已確認',ready:'可取貨',shipped:'已出貨',done:'完成',cancelled:'已取消'};
  const PAY = {store:'到店付款',transfer:'轉帳',card:'信用卡',atm:'ATM'};
  const SHIP = k => (D.shipping[k]||{}).name || k;
  const DELIVERY = ['thu','frozen','ambient','cvs'];   // 這些是送出去的，「可取貨」之後是「已出貨」
  const tel = p => p ? `${p.slice(0,4)}-${p.slice(4,7)}-${p.slice(7)}` : '';
  const when = iso => { const d=new Date(iso); const p=n=>String(n).padStart(2,'0'); const t=new Date(); const same=d.toDateString()===t.toDateString();
    return same ? `今天 ${p(d.getHours())}:${p(d.getMinutes())}` : `${d.getMonth()+1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  let tt; function toast(m){ const t=$('#toast'); t.textContent=m; t.classList.add('on'); clearTimeout(tt); tt=setTimeout(()=>t.classList.remove('on'),2400); }
  const api = (qs) => S.call('admin-api', {qs});
  const post = (body) => S.call('admin-api', {method:'POST', body});

  // 自動更新：比對線上 admin/ver.json，版本不同就重新整理（打開訂單時先不動，等關掉再更新）
  const MY_VER = (()=>{ const v=s=>{ const el=document.querySelector(`script[src*="${s}"],link[href*="${s}"]`); const u=el&&(el.src||el.href)||''; return (u.match(/[?&]v=([0-9a-f]+)/)||[])[1]||''; };
    return v('js/admin.js')+v('css/admin.css')+v('js/session.js')+v('js/data.js'); })();
  let pendingReload=false;
  async function checkVersion(){
    if(!MY_VER) return;
    try{ const r=await fetch(new URL('admin/ver.json?t='+Date.now(),document.baseURI),{cache:'no-store'}); if(!r.ok) return;
      const j=await r.json(); if(!j.v||j.v===MY_VER) return;
      // 同一個新版本只自動更新一次（防止快取還沒更新時一直重新整理）；網址帶 ?v= 才拿得到新的頁面
      const k='bdm-upd-'+j.v; try{ if(sessionStorage.getItem(k)) return; sessionStorage.setItem(k,'1'); }catch(e){ return; }
      const go=()=>location.replace(location.pathname+'?v='+j.v+location.hash);
      if(cur) pendingReload=go; else go(); }catch(e){}
  }
  const st = { me:null, tab:'orders', filter:'new', q:'', orders:[], counts:{}, lastNew:null, products:null };

  /* ───────── 開始 ───────── */
  // LINE 通知的連結帶 ?o=訂單編號：登入後直接打開那一筆
  const wantO=(()=>{ let o=new URLSearchParams(location.search).get('o')||''; try{ if(o) sessionStorage.setItem('bdm-o',o); else o=sessionStorage.getItem('bdm-o')||''; }catch(e){} return /^BDM[0-9A-Z]{6,16}$/.test(o)?o:''; })();
  async function boot(){
    if(!S.loginOn){ main.innerHTML=`<div class="login"><h1>門市後台尚未開通</h1><p class="muted">後端設定完成後就能使用。</p></div>`; return; }
    if(!S.auth.get()){ return showLogin(); }
    try{ st.me = await api('?op=me'); }
    catch(e){
      if(e.status===401) return showLogin();
      if(e.code==='not_staff') return showNotStaff();
      main.innerHTML=`<p class="center pad">${esc(e.message)}</p>`; return;
    }
    $('#me').innerHTML=`<button class="me-name" data-rename title="改我的稱呼">${esc(st.me.name)}${st.me.role==='owner'?'（老闆）':''} ✎</button><a href="./" style="font-size:13px">官網</a><button data-logout>登出</button>`;
    $('#tabs').hidden=false; $('#staffTab').hidden = st.me.role!=='owner';
    const h=(location.hash||'').slice(1); if(['orders','consign','products','stats','members','staff'].includes(h)) st.tab=h;
    show(st.tab);
    if(wantO){ try{ sessionStorage.removeItem('bdm-o'); }catch(e){} openOrder(wantO); }
    poll(); setInterval(poll, 30000);
    document.addEventListener('visibilitychange',()=>{ if(!document.hidden) poll(); });
  }
  function showLogin(){
    main.innerHTML=`<div class="login"><img src="assets/mark.svg" alt="" width="64" height="64" style="margin:0 auto"><h1>貝多媽媽 門市後台</h1>
      <p class="muted">用你自己的 LINE 登入。第一次登入後，請老闆幫你開通權限。</p>
      <button class="b b-line b-block" data-login>使用 LINE 登入</button></div>`;
  }
  async function showNotStaff(){
    let code=''; try{ code=(await S.call('member-me')).member.code; }catch(e){}
    main.innerHTML=`<div class="login"><h1>還沒有後台權限</h1>
      <p class="muted">請把下面這組會員代碼給老闆，老闆在後台「店員」頁加入你之後，重新整理這頁就可以用了。</p>
      <div class="code num">${esc(code)}</div>
      <button class="b b-soft b-block" data-reload>我已經被加入了，重新整理</button>
      <p><button class="b b-soft b-sm" data-logout style="margin-top:20px">換一個 LINE 帳號</button></p></div>`;
  }

  /* ───────── 新訂單提醒（每 30 秒）───────── */
  async function poll(){
    checkVersion();
    try{
      st.counts = await api('?op=counts');
      const n = st.counts.new||0;
      const b=$('#newBadge'); b.hidden=!n; b.textContent=n;
      const cp=st.counts.consign_pending||0, cb=$('#cBadge'); if(cb){ cb.hidden=!cp; cb.textContent=cp; }
      document.title = n ? `(${n}) 待確認｜門市後台` : '門市後台｜貝多媽媽';
      if(st.lastNew!==null && n>st.lastNew){
        const a=$('#alert'); a.hidden=false; a.textContent=`🛒 有 ${n-st.lastNew} 筆新訂單，點這裡查看`;
        beep();
        if(st.tab==='orders') loadOrders();
      }
      st.lastNew = n;
      if(st.tab==='orders') renderChips();
    }catch(e){ if(e.status===401||e.status===403) location.reload(); }
  }
  let actx=null;
  function beep(){ try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); [0,0.22].forEach(t=>{ const o=actx.createOscillator(), g=actx.createGain(); o.frequency.value=880; g.gain.setValueAtTime(.25,actx.currentTime+t); g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+t+.18); o.connect(g).connect(actx.destination); o.start(actx.currentTime+t); o.stop(actx.currentTime+t+.2); }); }catch(e){} }
  document.addEventListener('click',()=>{ try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); actx.resume(); }catch(e){} },{once:true});

  /* ───────── 分頁 ───────── */
  function show(tab){
    st.tab=tab; history.replaceState(null,'',location.pathname+'#'+tab);  // 要帶 pathname：頁面有 <base href>，只寫 #tab 會變成官網首頁網址
    $$('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
    if(tab==='orders') return ordersView();
    if(tab==='consign') return consignView();
    if(tab==='products') return productsView();
    if(tab==='stats') return statsView();
    if(tab==='members') return membersView();
    if(tab==='staff') return staffView();
  }

  /* ───────── 訂單 ───────── */
  const FILTERS=[['new','待確認'],['confirmed','已確認'],['ready','可取貨'],['shipped','已出貨'],['open','全部進行中'],['done','完成'],['cancelled','已取消']];
  function ordersView(){
    main.innerHTML=`<div class="chips" id="chips"></div>
      <form class="search" id="searchForm"><input id="q" type="search" placeholder="搜尋單號、姓名或手機" value="${esc(st.q)}" enterkeyhint="search"><button class="b b-soft b-sm">搜尋</button></form>
      <div id="olist"><p class="muted center pad">載入中…</p></div>`;
    renderChips(); loadOrders();
  }
  function renderChips(){
    const c=$('#chips'); if(!c) return; const n=st.counts||{};
    const open=(n.new||0)+(n.confirmed||0)+(n.ready||0)+(n.shipped||0);
    c.innerHTML=FILTERS.map(([k,t])=>{ const v=k==='open'?open:(n[k]||0); return `<button data-filter="${k}" class="${st.filter===k&&!st.q?'on':''}">${t}${v&&k!=='done'&&k!=='cancelled'?`<b>${v}</b>`:''}</button>`; }).join('');
  }
  async function loadOrders(more){
    const box=$('#olist'); if(!box) return;
    const qs=new URLSearchParams({op:'orders'});
    if(st.q) qs.set('q',st.q); else qs.set('status',st.filter);
    if(more&&st.orders.length) qs.set('before',st.orders[st.orders.length-1].at);
    try{
      const r=await api('?'+qs);
      st.orders = more ? st.orders.concat(r.orders) : r.orders;
      box.innerHTML = st.orders.length ? st.orders.map(cardHTML).join('') + (r.orders.length===50?`<button class="more" data-more>載入更多</button>`:'')
        : `<p class="muted center pad">${st.q?'找不到符合的訂單':'這裡沒有訂單'}</p>`;
    }catch(e){ box.innerHTML=`<p class="center pad">${esc(e.message)}</p>`; }
  }
  function cardHTML(o){
    return `<button class="oc" data-order="${esc(o.no)}">
      <div class="oc-h"><span class="tag st-${o.status}">${ST[o.status]}</span><span class="who">${esc(o.name)}</span><span class="amt num">$${money(o.total)}${o.fee_pending?'<small class="muted" style="font-size:12px">＋運費</small>':''}</span></div>
      <div class="oc-m"><span>${when(o.at)}</span><span>${esc(SHIP(o.ship))}</span><span>${o.qty} 件</span>${o.wish_date?`<span>希望 ${esc(o.wish_date.slice(5).replace('-','/'))}</span>`:''}<span class="tag ${o.pay_status==='paid'?'paid':'unpaid'}">${o.pay_status==='paid'?'已收款':'未收款'}</span></div>
      ${o.note?`<div class="oc-n">備註：${esc(o.note)}</div>`:''}</button>`;
  }

  /* 單筆訂單 */
  let cur=null;
  async function openOrder(no){
    const sh=$('#sheet'), box=$('#sheetIn'); sh.classList.add('on'); sh.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
    box.innerHTML=`<div class="sh-top"><h2>${esc(no)}</h2><button class="sh-x" data-close aria-label="關閉">×</button></div><p class="muted center pad">載入中…</p>`;
    try{ cur=await api('?op=order&no='+encodeURIComponent(no)); renderOrder(); }
    catch(e){ box.innerHTML=`<div class="sh-top"><h2>${esc(no)}</h2><button class="sh-x" data-close>×</button></div><p class="center pad">${esc(e.message)}</p>`; }
  }
  function closeSheet(){ if(pendingReload) return pendingReload(); const sh=$('#sheet'); sh.classList.remove('on'); sh.setAttribute('aria-hidden','true'); document.body.style.overflow=''; cur=null; CS.open=null; }
  const waiting=o=>(o.order_items||[]).map(i=>i.consign_items).filter(c=>c&&c.status==='ordered'&&c.order_no===o.order_no&&!c.at_store);
  function actions(o){
    const ship=DELIVERY.includes(o.ship_method);
    const A=[];   // [到哪個狀態, 按鈕字, 樣式]
    if(o.status==='new') A.push(['confirmed','確認訂單','b-main']);
    if(o.status==='confirmed') A.push(...(waiting(o).length?[]:[['ready', ship?'備好了，等出貨':'備好了，等客人來拿','b-main']]),['new','退回待確認','b-soft']);
    if(o.status==='ready'){ if(ship) A.push(['shipped','已出貨','b-main']); A.push(['done', ship?'客人已收到，完成':'客人拿走了，完成', ship?'b-soft':'b-ok'],['confirmed','退回已確認','b-soft']); }
    if(o.status==='shipped') A.push(['done','客人已收到，完成','b-ok'],['ready','退回可取貨','b-soft']);
    return A;
  }
  function renderOrder(){
    const o=cur, box=$('#sheetIn'); const A=actions(o);
    const canCancel=['new','confirmed','ready'].includes(o.status);
    const line=(D.store.lineUrl||'');
    box.innerHTML=`<div class="sh-top"><h2>${esc(o.order_no)} <span class="tag st-${o.status}">${ST[o.status]}</span></h2><button class="sh-x" data-close aria-label="關閉">×</button></div>
      ${A.length?`<div class="sec no-print"><div class="row">${A.map(([to,t,c])=>`<button class="b ${c}" data-to="${to}">${t}</button>`).join('')}</div></div>`:''}
      ${waiting(o).length&&['new','confirmed'].includes(o.status)?`<div class="sec no-print"><h3>等賣家送來</h3><p class="muted" style="font-size:14px;margin:0 0 8px">東西到門市、核對過，才能改成備好了。還沒到之前先不要跟客人收錢。</p>${waiting(o).map(c=>`<button class="b b-soft b-block" style="margin-bottom:6px" data-citem="${c.id}">${esc(c.name)}（${esc(md(c.deliver_by))} 前）›</button>`).join('')}</div>`:''}
      <div class="sec"><h3>顧客</h3>
        <div class="big">${esc(o.receiver_name)}</div>
        <div class="row no-print" style="margin:8px 0"><a class="b b-soft b-sm" href="tel:${esc(o.receiver_phone)}">📞 ${esc(tel(o.receiver_phone))}</a><button class="b b-soft b-sm" data-copy="${esc(o.receiver_phone)}">複製手機</button></div>
        <div class="kv"><span>取貨方式</span><b>${esc(o.shipping_methods?.name||SHIP(o.ship_method))}</b></div>
        ${o.address?`<div class="kv"><span>${o.ship_method==='cvs'?'取貨門市':'地址'}</span><span>${esc(o.address)}</span></div>`:''}
        ${o.wish_date?`<div class="kv"><span>希望日期</span><b>${esc(o.wish_date)}</b></div>`:''}
        <div class="kv"><span>付款方式</span><span>${PAY[o.pay_method]||esc(o.pay_method)}</span></div>
        <div class="kv"><span>下單時間</span><span>${new Date(o.created_at).toLocaleString('zh-TW',{hour12:false})}</span></div>
        ${o.members?.line_display_name?`<div class="kv"><span>LINE 會員</span><span>${esc(o.members.line_display_name)}${o.member_order_count>1?`（第 ${o.member_order_count} 次下單）`:'（第一次）'}</span></div>`:`<div class="kv"><span>會員</span><span class="muted">訪客下單</span></div>`}
        ${o.note?`<div class="oc-n" style="margin-top:10px">顧客備註：${esc(o.note)}</div>`:''}
      </div>
      <div class="sec"><h3>品項</h3>
        ${o.order_items.map(i=>`<div class="kv"><span>${esc(i.name_snapshot)} × <b>${i.qty}</b></span><span class="num">$${money(i.price_snapshot*i.qty)}</span></div>`).join('')}
        <div class="kv"><span>小計</span><span class="num">$${money(o.subtotal)}</span></div>
        <div class="kv"><span>運費</span><span class="num">${o.ship_fee_pending?'<b style="color:var(--rose-d)">待確認</b>':'$'+money(o.ship_fee)}</span></div>
        <div class="kv total"><span>合計</span><b class="num">$${money(o.total)}</b></div>
        ${o.ship_fee_pending&&o.pay_status!=='paid'?`<div class="row no-print" style="margin-top:10px;align-items:center"><input class="in" id="feeIn" type="number" inputmode="numeric" min="0" max="5000" placeholder="跟客人確認後填運費" style="flex:1 1 160px"><button class="b b-soft b-sm" data-fee>補上運費</button></div>`:''}
      </div>
      ${DELIVERY.includes(o.ship_method)?`<div class="sec no-print"><h3>物流單號</h3>
        <div class="row" style="align-items:center"><input class="in" id="trackIn" maxlength="40" placeholder="寄出後填，客人會在 LINE 收到" value="${esc(o.tracking_no||'')}" style="flex:1 1 180px" autocapitalize="characters"><button class="b b-soft b-sm" data-track>儲存單號</button></div>
        <p class="muted" style="font-size:13px;margin:6px 0 0">先填單號再按「已出貨」，通知裡就會附上單號。</p></div>`:''}
      <div class="sec no-print"><h3>收款</h3>
        <div class="row" style="align-items:center"><span class="tag ${o.pay_status==='paid'?'paid':'unpaid'}" style="font-size:15px;padding:6px 14px">${o.pay_status==='paid'?'已收款':'未收款'}</span>
        ${o.pay_status==='paid'?`<button class="b b-soft b-sm" data-paid="0">改回未收款</button>`:`<button class="b b-ok" data-paid="1">已收到錢</button>`}</div>
      </div>
      <div class="sec no-print"><h3>門市備註（只有店裡看得到）</h3>
        <textarea id="noteIn" maxlength="500" placeholder="例如：媽媽說週六下午來拿">${esc(o.admin_note||'')}</textarea>
        <button class="b b-soft b-sm" data-note style="margin-top:8px">儲存備註</button></div>
      <div class="sec no-print"><h3>聯絡與列印</h3><div class="row">
        <button class="b b-soft b-sm" data-copyorder>複製訂單內容</button>
        <button class="b b-soft b-sm" data-print>列印出貨單</button>
        ${/^https:\/\//.test(line)?`<a class="b b-line b-sm" href="https://chat.line.biz/" target="_blank" rel="noopener">開 LINE 官方帳號聊天</a>`:''}</div></div>
      ${canCancel?`<div class="sec no-print"><h3>取消訂單</h3><input class="in" id="cancelIn" maxlength="200" placeholder="取消原因（必填，例如：客人說不要了）"><button class="b b-danger b-sm" data-cancel style="margin-top:8px">取消這筆訂單</button></div>`:''}
      ${o.cancel_reason?`<div class="sec"><h3>取消原因</h3>${esc(o.cancel_reason)}</div>`:''}
      <div class="sec"><h3>紀錄</h3>${(o.order_events||[]).slice().sort((a,b)=>a.created_at<b.created_at?-1:1).map(ev=>`<div class="log">${new Date(ev.created_at).toLocaleString('zh-TW',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}　<b>${esc(ev.actor_name||'顧客')}</b> ${evText(ev)}</div>`).join('')}</div>`;
  }
  function evText(e){
    if(e.action==='created') return '送出訂單';
    if(e.action==='status') return `改成「${ST[e.to_value]||e.to_value}」${e.note?'：'+esc(e.note):''}`;
    if(e.action==='pay') return e.to_value==='paid'?`標記已收款${e.note?'（'+esc(e.note)+'）':''}`:'改回未收款';
    if(e.action==='note') return '更新門市備註';
    if(e.action==='tracking') return e.to_value?`物流單號 ${esc(e.to_value)}`:'清除物流單號';
    if(e.action==='fee') return `運費改成 $${esc(e.to_value)}`;
    return esc(e.action);
  }
  function orderText(o){
    return [`【貝多媽媽 訂單 ${o.order_no}】`, ...o.order_items.map(i=>`・${i.name_snapshot} × ${i.qty}　$${money(i.price_snapshot*i.qty)}`),
      `運費：${o.ship_fee_pending?'待確認':'$'+money(o.ship_fee)}`, `合計：$${money(o.total)}`, '',
      `取貨：${o.shipping_methods?.name||SHIP(o.ship_method)}`, `姓名：${o.receiver_name}`, `電話：${tel(o.receiver_phone)}`,
      o.address?`${o.ship_method==='cvs'?'取貨門市':'地址'}：${o.address}`:'', o.tracking_no?`物流單號：${o.tracking_no}`:'', o.wish_date?`希望日期：${o.wish_date}`:'', o.note?`備註：${o.note}`:''].filter(Boolean).join('\n');
  }
  async function act(body, msg){
    try{ await post(body); toast(msg); const no=cur.order_no; cur=await api('?op=order&no='+no); renderOrder(); poll(); loadOrders(); }
    catch(e){ toast(e.message); }
  }
  function copy(t,msg){ if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>toast(msg||'已複製'),()=>prompt('請複製',t)); else prompt('請複製',t); }

  /* ───────── 商品 ───────── */
  async function productsView(){
    main.innerHTML=`<p class="muted center pad">載入中…</p>`;
    try{ st.products=await api('?op=products'); }catch(e){ main.innerHTML=`<p class="center pad">${esc(e.message)}</p>`; return; }
    renderProducts();
  }
  function renderProducts(){
    const {products, flavors, can_edit}=st.products; const q=(st.pq||'').trim();
    const fby={}; flavors.forEach(f=>(fby[f.product_id]=fby[f.product_id]||[]).push(f));
    const cats=[]; products.forEach(p=>{ if(q&&!(p.name+p.id+(fby[p.id]||[]).map(f=>f.name+f.code).join('')).includes(q)) return;
      let c=cats.find(x=>x.id===p.category_id); if(!c) cats.push(c={id:p.category_id,name:p.categories?.name||p.category_id,list:[]}); c.list.push(p); });
    const dis=can_edit?'':'disabled';
    main.innerHTML=`<div class="box"><b>${can_edit?'改了會馬上生效':'只有老闆可以修改'}</b><div class="muted" style="font-size:14px">${can_edit?'價格、售完、上下架改完，顧客重新整理官網就會看到。下架的商品官網會顯示「價格請洽門市」，不能下單。':'這裡可以查價格和售完狀態。'}</div></div>
      <form class="search" id="pSearch"><input id="pq" type="search" placeholder="搜尋商品或口味" value="${esc(q)}"><button class="b b-soft b-sm">搜尋</button></form>
      ${cats.map(c=>`<div class="cat-h">${esc(c.name)}</div>${c.list.map(p=>{ const fs=fby[p.id]||[]; const soN=fs.filter(f=>f.sold_out).length;
        return `<div class="pc ${p.is_active?'':'off'}">
          <div class="pc-h"><div class="nm">${esc(p.name)}<small>${esc(p.id)}・${esc(p.spec||'')}</small></div>
            <label class="price-in">$<input type="number" inputmode="numeric" min="0" value="${p.price}" data-price="${esc(p.id)}" data-old="${p.price}" ${dis} aria-label="${esc(p.name)} 價格"></label></div>
          <div class="row" style="margin-top:8px">
            <button class="tg ${p.sold_out?'on-so':''}" data-tg="sold_out" data-id="${esc(p.id)}" data-v="${p.sold_out}" ${dis}>${p.sold_out?'售完中':'有貨'}</button>
            <button class="tg ${p.is_active?'on-act':''}" data-tg="is_active" data-id="${esc(p.id)}" data-v="${p.is_active}" ${dis}>${p.is_active?'上架中':'已下架'}</button></div>
          ${fs.length>1?`<details class="flist"${q?' open':''}><summary>${fs.length} 種口味${soN?`，<b style="color:#B03A48">${soN} 種售完</b>`:''}</summary>
            ${fs.map(f=>`<div class="fr"><span class="fn"><em>${esc(f.code)}</em>${esc(f.name)}</span>
              <label class="price-in">$<input type="number" inputmode="numeric" min="0" value="${f.price??''}" placeholder="${p.price}" data-price="${esc(p.id)}" data-flavor="${esc(f.code)}" data-old="${f.price??''}" ${dis} aria-label="${esc(f.name)} 價格"></label>
              <button class="tg ${f.sold_out?'on-so':''}" data-tg="sold_out" data-id="${esc(p.id)}" data-flavor="${esc(f.code)}" data-v="${f.sold_out}" ${dis}>${f.sold_out?'售完':'有貨'}</button></div>`).join('')}</details>`:''}
        </div>`; }).join('')}`).join('')}`;
  }
  async function setProduct(id, flavor, field, value){
    try{ await post({op:'product', id, flavor:flavor||'', field, value});
      const P=st.products; if(flavor){ const f=P.flavors.find(x=>x.code===flavor); f[field]= field==='price'?Number(value):value; } else { const p=P.products.find(x=>x.id===id); p[field]= field==='price'?Number(value):value; }
      toast(field==='price'?`價格改成 $${money(value)}`:field==='sold_out'?(value?'已設為售完':'已恢復有貨'):(value?'已上架':'已下架')); renderProducts();
    }catch(e){ toast(e.message); renderProducts(); }
  }

  /* ───────── 數據：購物車統計＋會員購物車 ───────── */
  const ago = iso => { const m=Math.round((Date.now()-Date.parse(iso))/60000); return m<60?`${Math.max(m,1)} 分鐘前`:m<1440?`${Math.round(m/60)} 小時前`:`${Math.round(m/1440)} 天前`; };
  async function statsView(days){
    st.days=days||st.days||7;
    main.innerHTML=`<div class="chips">${[[1,'今天'],[7,'近 7 天'],[30,'近 30 天'],[90,'近 90 天']].map(([d,t])=>`<button data-days="${d}" class="${st.days===d?'on':''}">${t}</button>`).join('')}</div>
      <div id="funnel"><p class="muted center pad">載入中…</p></div>
      <div class="box"><h2>會員購物車（還沒結帳）</h2><p class="muted" style="font-size:14px;margin-top:0">有用 LINE 登入的客人，購物車放了什麼都看得到。按「LINE 提醒」會從官方帳號傳一則訊息給他，同一位 7 天內只能提醒一次。</p><div id="carts"><p class="muted">載入中…</p></div></div>
      <div class="box"><h2>商品熱度</h2><p class="muted" style="font-size:14px;margin-top:0">「加入」是有幾個人把它放進購物車（不分有沒有登入），「實際賣出」是同期間下單的數量。</p><div id="items"><p class="muted">載入中…</p></div></div>`;
    try{
      const [s,c]=await Promise.all([api('?op=stats&days='+st.days), api('?op=carts')]);
      const f=s.funnel, pct=(a,b)=>b?Math.round(a/b*100)+'%':'—';
      $('#funnel').innerHTML=`<div class="kpis">
        <div class="kpi"><small>加入購物車</small><b class="num">${f.add}</b><span>人</span></div>
        <div class="kpi"><small>進到結帳頁</small><b class="num">${f.checkout}</b><span>人・${pct(f.checkout,f.add)}</span></div>
        <div class="kpi"><small>送出訂單</small><b class="num">${f.order}</b><span>人・${pct(f.order,f.add)}</span></div>
        <div class="kpi"><small>有效訂單</small><b class="num">${f.orders}</b><span>筆</span></div></div>`;
      $('#carts').innerHTML=c.carts.length?c.carts.map(x=>{ const can=c.line_on&&(!x.reminded_at||Date.now()-Date.parse(x.reminded_at)>7*86400000);
        return `<div class="cartc"><div class="cartc-h"><b>${esc(x.name||x.line_name||'會員')}</b>${x.name&&x.line_name&&x.name!==x.line_name?`<span class="muted">（LINE：${esc(x.line_name)}）</span>`:''}<span class="muted" style="margin-left:auto">${ago(x.updated_at)}</span></div>
          <div class="cartc-i">${x.items.map(i=>`${esc(i.name)} × ${i.q}`).join('、')}</div>
          <div class="row" style="align-items:center;margin-top:8px"><b class="num">約 $${money(x.total)}</b>${x.phone?`<a class="b b-soft b-sm" href="tel:${esc(x.phone)}">📞 ${esc(tel(x.phone))}</a>`:''}
          <button class="b b-line b-sm" data-remind="${esc(x.member_id)}" ${can?'':'disabled'}>${x.reminded_at?`已提醒（${ago(x.reminded_at)}・${esc(x.reminded_by||'')}）`:'LINE 提醒'}</button></div></div>`; }).join('')
        :`<p class="muted">目前沒有會員把東西放在購物車沒結帳。</p>`;
      const items=s.items.filter(i=>i.adds||i.ordered);
      $('#items').innerHTML=items.length?`<div class="tbl"><div class="tr th"><span>商品</span><span>加入</span><span>數量</span><span>實際賣出</span></div>${items.map(i=>`<div class="tr${i.people>=2&&!i.ordered?' warn':''}"><span>${esc(i.name)}</span><span class="num">${i.people} 人</span><span class="num">${i.units}</span><span class="num">${i.ordered}</span></div>`).join('')}</div>
        <p class="muted" style="font-size:13px">黃底：2 人以上加進購物車，但這段期間一份都沒賣出，可以想想是價格、運費還是缺貨。</p>`:`<p class="muted">這段期間還沒有資料。官網開放線上下單後才開始記錄。</p>`;
    }catch(e){ $('#funnel').innerHTML=`<p class="center pad">${esc(e.message)}</p>`; }
  }

  /* ───────── 會員 ───────── */
  async function membersView(q){
    main.innerHTML=`<form class="search" id="mSearch"><input id="mq" type="search" placeholder="搜尋 LINE 名稱、姓名或手機" value="${esc(q||'')}"><button class="b b-soft b-sm">搜尋</button></form><div id="mlist"><p class="muted center pad">載入中…</p></div>`;
    try{ const r=await api('?op=members'+(q?'&q='+encodeURIComponent(q):''));
      $('#mlist').innerHTML = r.members.length ? `<p class="muted" style="font-size:14px">共 ${r.members.length} 位${r.members.length===100?'（只列最新 100 位，請用搜尋）':''}</p>`+r.members.map(m=>`<div class="mc"><div><div class="nm">${esc(m.line_name||m.name||'會員')}</div>
        <div class="muted" style="font-size:13px">${m.name&&m.name!==m.line_name?esc(m.name)+'・':''}${m.phone?esc(tel(m.phone)):'沒留手機'}・代碼 ${esc(m.code)}</div></div>
        <div class="r">${m.orders} 筆・<b class="num">$${money(m.spent)}</b><br><span style="font-size:12px">${esc((m.since||'').slice(0,10))} 加入</span></div></div>`).join('')
        : `<p class="muted center pad">還沒有會員</p>`;
    }catch(e){ $('#mlist').innerHTML=`<p class="center pad">${esc(e.message)}</p>`; }
  }

  /* ───────── 店員（老闆）───────── */
  async function staffView(){
    main.innerHTML=`<div class="box"><h2>新增店員</h2><p class="muted" style="font-size:14px;margin-top:0">請店員先用自己的 LINE 登入「${esc(new URL('admin/',document.baseURI).href.replace(/^https?:\/\//,''))}」，畫面會出現 8 碼會員代碼，把代碼填在這裡。</p>
      <form id="staffForm" class="row"><input class="in" id="sCode" placeholder="會員代碼（8 碼）" maxlength="36" autocomplete="off" style="flex:1 1 160px"><input class="in" id="sName" placeholder="稱呼，例如：小美" maxlength="20" style="flex:1 1 120px"><button class="b b-main">加入</button></form></div>
      <div id="slist"><p class="muted center pad">載入中…</p></div>`;
    try{ const r=await api('?op=staff');
      $('#slist').innerHTML=r.staff.map(s=>`<div class="mc"><div><div class="nm">${esc(s.display_name)}${s.role==='owner'?'（老闆）':''}</div><div class="muted" style="font-size:13px">LINE：${esc(s.members?.line_display_name||'')}</div></div>
        <div class="r"><button class="b b-soft b-sm" data-rename-staff="${esc(s.member_id)}" data-name="${esc(s.display_name)}">改稱呼</button> ${s.role==='owner'?'':`<button class="tg ${s.active?'on-act':''}" data-staff="${esc(s.member_id)}" data-v="${s.active}">${s.active?'可以使用':'已停用'}</button>`}</div></div>`).join('');
    }catch(e){ $('#slist').innerHTML=`<p class="center pad">${esc(e.message)}</p>`; }
  }

  /* ───────── 事件 ───────── */
  document.addEventListener('click', async e=>{
    const t=e.target.closest('button,a,[data-close],.alert'); if(!t) return;
    if(t.id==='alert'){ t.hidden=true; st.filter='new'; st.q=''; show('orders'); return; }
    if(t.hasAttribute('data-login')) return S.lineLogin('admin');
    if(t.hasAttribute('data-logout')){ await S.logout(); location.reload(); return; }
    if(t.hasAttribute('data-reload')) return location.reload();
    if(t.dataset.tab) return show(t.dataset.tab);
    if(t.dataset.filter){ st.filter=t.dataset.filter; st.q=''; const q=$('#q'); if(q) q.value=''; renderChips(); return loadOrders(); }
    if(t.hasAttribute('data-more')) return loadOrders(true);
    if(t.dataset.order) return openOrder(t.dataset.order);
    if(t.hasAttribute('data-close')) return closeSheet();
    if(cur){
      if(t.dataset.to){ const to=t.dataset.to; return act({op:'status',no:cur.order_no,to}, `已改成「${ST[to]}」`); }
      if(t.dataset.paid) return act({op:'paid',no:cur.order_no,paid:t.dataset.paid==='1'}, t.dataset.paid==='1'?'已標記收款':'已改回未收款');
      if(t.hasAttribute('data-track')) return act({op:'tracking',no:cur.order_no,tracking:$('#trackIn').value.trim()}, '物流單號已儲存');
      if(t.hasAttribute('data-note')) return act({op:'note',no:cur.order_no,note:$('#noteIn').value.trim()}, '備註已儲存');
      if(t.hasAttribute('data-fee')){ const v=$('#feeIn').value.trim(); if(!/^\d+$/.test(v)) return toast('請填運費金額'); return act({op:'fee',no:cur.order_no,fee:Number(v)}, `運費 $${v} 已補上`); }
      if(t.hasAttribute('data-cancel')){ const r=$('#cancelIn').value.trim(); if(!r){ $('#cancelIn').focus(); return toast('請寫取消原因'); } if(!confirm('確定取消這筆訂單？')) return; return act({op:'status',no:cur.order_no,to:'cancelled',note:r}, '訂單已取消'); }
      if(t.dataset.copy) return copy(t.dataset.copy,'已複製手機');
      if(t.hasAttribute('data-copyorder')) return copy(orderText(cur),'已複製訂單內容');
      if(t.hasAttribute('data-print')) return window.print();
    }
    if(t.dataset.tg){ const v=t.dataset.v!=='true'; if(t.dataset.tg==='is_active'&&!v&&!confirm('下架後官網不能下單，確定？')) return; return setProduct(t.dataset.id, t.dataset.flavor, t.dataset.tg, v); }
    if(t.hasAttribute('data-rename')||t.dataset.renameStaff){
      const self=t.hasAttribute('data-rename'); const old=self?st.me.name:t.dataset.name;
      const v=(prompt(self?'你的稱呼（店裡看到的名字，例如：老闆、陳先生）':'這位店員的稱呼',old)||'').trim();
      if(!v||v===old) return; if(v.length>20) return toast('稱呼最多 20 個字');
      try{ await post(self?{op:'rename',name:v}:{op:'rename',name:v,member_id:t.dataset.renameStaff}); toast('稱呼已更新');
        if(self){ st.me.name=v; $('.me-name').textContent=`${v}${st.me.role==='owner'?'（老闆）':''} ✎`; }
        if(st.tab==='staff') staffView(); }catch(err){ toast(err.message); }
      return; }
    if(t.dataset.days) return statsView(Number(t.dataset.days));
    if(t.dataset.remind){ if(!confirm('用官方 LINE 傳一則購物車提醒給這位客人？')) return; t.disabled=true;
      try{ await post({op:'remind',member_id:t.dataset.remind}); toast('已用 LINE 提醒'); statsView(); }catch(err){ toast(err.message); t.disabled=false; } return; }
    if(t.dataset.staff){ const v=t.dataset.v!=='true'; try{ await post({op:'staff_set',member_id:t.dataset.staff,active:v}); toast(v?'已恢復':'已停用'); staffView(); }catch(err){ toast(err.message); } }
  });
  document.addEventListener('change', e=>{
    const i=e.target.closest('[data-price]'); if(!i) return;
    const v=i.value.trim(); if(v===String(i.dataset.old)) return;
    if(!/^\d{1,6}$/.test(v)){ toast('價格請填整數'); i.value=i.dataset.old; return; }
    setProduct(i.dataset.price, i.dataset.flavor, 'price', Number(v));
  });
  document.addEventListener('submit', async e=>{
    e.preventDefault();
    if(e.target.id==='searchForm'){ st.q=$('#q').value.trim(); renderChips(); return loadOrders(); }
    if(e.target.id==='pSearch'){ st.pq=$('#pq').value; return renderProducts(); }
    if(e.target.id==='mSearch') return membersView($('#mq').value.trim());
    if(e.target.id==='staffForm'){ try{ await post({op:'staff_add',code:$('#sCode').value.trim(),name:$('#sName').value.trim()}); toast('已加入店員'); staffView(); }catch(err){ toast(err.message); } }
  });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape'&&(cur||CS.open)) closeSheet(); });

  /* ───────── 二手寄賣 ─────────
   * 官網申請 → 審核通過直接上架（東西在賣家家裡）→ 有人下單，賣家送來門市 → 按「賣家送來了」→ 訂單才能備好、出貨
   * 店員也可以自己新增：拍照 → 填品名售價、賣家手機 → 上架
   * 有人 LINE 預約 → 保留；客人來買 → 售出（自動算抽成，賣家有綁 LINE 會收到通知）→ 賣家來領 → 結算
   */
  const CC = D.consign || {cats:{},conds:{},rates:{cash:{rate:25,min:50},credit:{rate:15,min:30}},days:45};
  const CST = {pending:'待審核',approved:'舊：待送來',rejected:'已婉拒',listed:'上架中',held:'保留中',ordered:'已下單',sold:'已售出・待領',settled:'已結算',returned:'已下架'};
  const CFILTERS=[['pending','待審核'],['waiting','等賣家送來'],['active','上架中'],['ordered','已下單'],['held','保留中'],['sold','待領款'],['expired','已到期'],['settled','已結算'],['returned','已下架']];
  const CS = { filter:'active', q:'', items:[], counts:{}, today:'', open:null, photos:[], busy:false };
  const cphoto = p => `${S.url}/storage/v1/object/public/consign/${p}`;
  const cfee = (price,payout) => { const r=CC.rates[payout]; const fee=Math.min(price,Math.max(r.min,Math.round(price*r.rate/100))); return {fee, get:price-fee}; };

  function consignView(){
    main.innerHTML=`<div class="row" style="margin-bottom:10px"><button class="b b-main" data-cnew>＋ 新增商品</button><a class="b b-soft" href="secondhand/" target="_blank" rel="noopener">看官網頁面</a></div>
      <div class="chips" id="cchips"></div>
      <form class="search" id="cSearch"><input id="cq" type="search" placeholder="搜尋編號 U0012、品名、賣家或手機" value="${esc(CS.q)}"><button class="b b-soft b-sm">搜尋</button></form>
      <div id="clist"><p class="muted center pad">載入中…</p></div>`;
    loadConsign();
  }
  function renderCChips(){
    const c=$('#cchips'); if(!c) return; const n=CS.counts||{};
    const v={pending:n.pending||0,waiting:n.waiting||0,active:(n.listed||0)+(n.held||0)+(n.ordered||0),ordered:n.ordered||0,held:n.held||0,sold:n.sold||0,expired:n.expired||0};
    c.innerHTML=CFILTERS.map(([k,t])=>`<button data-cfilter="${k}" class="${CS.filter===k&&!CS.q?'on':''}${(k==='pending'||k==='waiting')&&v[k]?' hot':''}">${t}${v[k]?`<b>${v[k]}</b>`:''}</button>`).join('');
  }
  async function loadConsign(){
    const box=$('#clist'); if(!box) return;
    const qs=new URLSearchParams({op:'consign'}); if(CS.q) qs.set('q',CS.q); else qs.set('status',CS.filter);
    try{ const r=await api('?'+qs); CS.items=r.items; CS.counts=r.counts; CS.today=r.today; renderCChips();
      const cap=r.counts.at_store||0;
      box.innerHTML=(CS.filter==='active'&&!CS.q&&cap?`<p class="muted" style="font-size:14px;margin:0 0 8px">目前放在門市的有 ${cap} 件，其他都在賣家家裡</p>`:'')
        +(r.items.length?r.items.map(ccardHTML).join(''):`<p class="muted center pad">${CS.q?'找不到符合的寄賣品':'這裡沒有寄賣品'}</p>`);
    }catch(e){ box.innerHTML=`<p class="center pad">${esc(e.message)}</p>`; }
  }
  const md=d=>d?String(d).slice(5).replace('-','/'):'';
  function ccardHTML(it){
    const exp=['listed','held'].includes(it.status)&&it.expires_on<CS.today;
    return `<button class="oc cc" data-citem="${it.id}">
      ${it.photos&&it.photos[0]?`<img src="${esc(cphoto(it.photos[0]))}" alt="" loading="lazy">`:'<span class="cc-noimg"></span>'}
      <span class="cc-b"><span class="oc-h"><span class="tag cst-${it.status}">${CST[it.status]}</span>${exp?'<span class="tag unpaid">已到期</span>':''}<span class="who">${esc(it.name)}</span></span>
      <span class="oc-m"><span>${esc(it.code)}</span><span class="num">$${money(it.sold_price??it.price)}</span><span>${esc(it.consignor_name)}・${esc(tel(it.consignor_phone))}</span>${['listed','held'].includes(it.status)?`<span>到期 ${esc(it.expires_on.slice(5).replace('-','/'))}</span>`:''}${it.status==='sold'?`<span><b>應付 $${money(it.payout_amount)}</b>（${it.payout==='cash'?'現金':'購物金'}）</span>`:''}</span>
      ${it.status==='pending'?`<span class="oc-n">官網申請，看照片決定要不要上架</span>`:''}
      ${it.status==='held'&&it.held_note?`<span class="oc-n">保留給：${esc(it.held_note)}</span>`:''}${it.status==='ordered'?`<span class="oc-n">${it.at_store?'東西在門市，訂單完成後自動變售出':`等賣家 ${esc(md(it.deliver_by))} 前送來${it.deliver_by&&it.deliver_by<CS.today?'（已超過，請打電話問）':''}`}</span>`:''}</span></button>`;
  }

  async function openConsign(id){
    const sh=$('#sheet'), box=$('#sheetIn'); sh.classList.add('on'); sh.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
    box.innerHTML=`<div class="sh-top"><h2>寄賣品</h2><button class="sh-x" data-close aria-label="關閉">×</button></div><p class="muted center pad">載入中…</p>`;
    try{ CS.open=await api('?op=consign_item&id='+id); renderConsign(); }
    catch(e){ box.innerHTML=`<div class="sh-top"><h2>寄賣品</h2><button class="sh-x" data-close>×</button></div><p class="center pad">${esc(e.message)}</p>`; }
  }
  function renderConsign(){
    const it=CS.open, box=$('#sheetIn'), s=it.status;
    const exp=['listed','held'].includes(s)&&it.expires_on<it.today;
    const f=cfee(it.price,it.payout);
    const A=[];
    if(s==='pending') A.push(['listed','通過，直接上架','b-ok'],['rejected','婉拒','b-soft']);
    if(s==='approved') A.push(['listed','直接上架','b-ok'],['rejected','婉拒','b-soft']);
    if(s==='rejected') A.push(['listed','改成通過，上架','b-soft']);
    if(['listed','held','ordered'].includes(s)&&!it.at_store) A.push(['arrived','賣家送來了',s==='ordered'?'b-ok':'b-soft']);
    if(s==='ordered') A.push(['noshow',it.at_store?'狀況不符，取消訂單':'賣家交不出來','b-soft']);
    if(s==='listed') A.push(...(it.at_store?[['sold','客人買走了','b-ok']]:[]),['held','有人預約，先保留','b-soft']);
    if(s==='held') A.push(...(it.at_store?[['sold','客人買走了','b-ok']]:[]),['listed','取消保留','b-soft']);
    if(s==='sold') A.push(['settled',`賣家已領 $${money(it.payout_amount)}`,'b-main'],['listed','取消售出','b-soft']);
    if(s==='returned') A.push(['listed','重新上架','b-soft']);
    const orderBox = s==='ordered'?`<div class="sec"><h3>官網訂單</h3><p style="margin:0 0 8px">${it.at_store?'東西已經在門市，可以備貨了。訂單完成時會自動變成已售出並通知賣家。':`等賣家 <b>${esc(md(it.deliver_by))}</b> 前送來。東西到了，核對跟照片一樣再按「賣家送來了」，訂單才能改成可取貨。`}</p><button class="b b-main b-block" data-order="${esc(it.order_no||'')}">打開訂單 ${esc(it.order_no||'')}</button></div>`:'';
    box.innerHTML=`<div class="sh-top"><h2>${esc(it.code)} <span class="tag cst-${s}">${CST[s]}</span>${exp?' <span class="tag unpaid">已到期</span>':''}</h2><button class="sh-x" data-close aria-label="關閉">×</button></div>
      ${A.length?`<div class="sec"><div class="row">${A.map(([to,t,c])=>`<button class="b ${c}" data-cto="${to}">${t}</button>`).join('')}</div>
        ${(s==='listed'||s==='held')&&it.at_store?`<div class="kv" style="margin-top:8px"><span>成交價（有議價再改）</span><span class="price-in">$<input id="cSoldPrice" type="number" inputmode="numeric" min="0" max="50000" value="${it.price}"></span></div>`:''}</div>`:''}
      ${orderBox}
      ${s==='pending'||s==='approved'?`<div class="sec"><p class="muted" style="margin:0;font-size:14px">${s==='pending'?'通過就直接上架，東西先留在賣家家裡。通過或婉拒都會用 LINE 通知。價格想調整，先按下面「修改內容」改好再通過；留意照片裡有沒有電話或 LINE。':'這是舊流程留下的，可以直接上架。'}</p></div>`:''}
      ${it.review_note&&['pending','approved','rejected'].includes(s)?`<div class="sec"><div class="kv"><span>給申請人的留言</span><span>${esc(it.review_note)}</span></div></div>`:''}
      <div class="sec"><div class="cph">${(it.photos||[]).map(p=>`<a href="${esc(cphoto(p))}" target="_blank" rel="noopener"><img src="${esc(cphoto(p))}" alt=""></a>`).join('')}</div>
        <div class="big" style="margin-top:8px">${esc(it.name)}</div>
        <div class="kv"><span>${s==='pending'||s==='approved'?'賣家想賣':'售價'}</span><b class="num">$${money(it.price)}</b></div>
        ${it.orig_price?`<div class="kv"><span>原價</span><span class="num">$${money(it.orig_price)}</span></div>`:''}
        <div class="kv"><span>類別・狀況</span><span>${esc(CC.cats[it.category]||it.category)}・${esc(CC.conds[it.condition]||it.condition)}</span></div>
        ${it.age_band?`<div class="kv"><span>適用年齡</span><span>${esc((CC.ages||{})[it.age_band]||it.age_band)}</span></div>`:''}
        ${it.age_range?`<div class="kv"><span>適用</span><span>${esc(it.age_range)}</span></div>`:''}
        ${it.descr?`<div class="oc-n" style="background:#F7F2F0;color:var(--ink-2)">${esc(it.descr)}</div>`:''}
        ${s!=='settled'?`<div class="row" style="margin-top:10px"><button class="b b-soft b-sm" data-cedit>修改內容</button></div>`:''}</div>
      <div class="sec"><h3>賣家</h3><div class="big">${esc(it.consignor_name)}</div>
        <div class="row" style="margin:8px 0"><a class="b b-soft b-sm" href="tel:${esc(it.consignor_phone)}">📞 ${esc(tel(it.consignor_phone))}</a><button class="b b-soft b-sm" data-copy-c="${esc(it.consignor_phone)}">複製手機</button></div>
        <div class="kv"><span>LINE 通知</span><span>${it.has_line?`有綁定${it.line_name?'（'+esc(it.line_name)+'）':''}，賣出會自動通知`:'<span class="muted">沒有綁定，賣出要打電話通知</span>'}</span></div>
        <div class="kv"><span>結算方式</span><b>${it.payout==='cash'?`領現金（抽 ${CC.rates.cash.rate}%）`:`換購物金（抽 ${CC.rates.credit.rate}%）`}</b></div>
        ${it.sold_price!=null?`<div class="kv"><span>成交價</span><span class="num">$${money(it.sold_price)}</span></div><div class="kv"><span>手續費</span><span class="num">$${money(it.fee)}</span></div><div class="kv total"><span>給賣家</span><b class="num">$${money(it.payout_amount)}</b></div>`
          :`<div class="kv"><span>照售價賣出可拿</span><span class="num">$${money(f.get)}（手續費 $${money(f.fee)}）</span></div>`}
        ${['listed','held','ordered'].includes(s)?`<div class="kv"><span>東西在哪</span><b>${it.at_store?`門市（${esc(md(it.received_on))} 收到）`:'賣家家裡'}</b></div>`:''}
        <div class="kv"><span>刊登到期</span><span>${esc(it.expires_on)}</span></div>
        ${it.held_until&&s==='held'?`<div class="kv"><span>保留到</span><span>${new Date(it.held_until).toLocaleString('zh-TW',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}${it.held_note?'・'+esc(it.held_note):''}</span></div>`:''}
        ${it.admin_note?`<div class="oc-n">門市備註：${esc(it.admin_note)}</div>`:''}</div>
      ${['listed','held'].includes(s)?`<div class="sec"><button class="b b-danger b-block" data-cto="returned">${it.at_store?'賣家取回（下架）':'下架'}</button></div>`:''}
      <div class="sec"><h3>紀錄</h3>${(it.consign_events||[]).sort((a,b)=>a.created_at<b.created_at?1:-1).map(e=>`<div class="log"><b>${esc(e.actor_name||'')}</b> ${esc(e.action)}${e.note?'：'+esc(e.note):''}<br><span class="muted">${new Date(e.created_at).toLocaleString('zh-TW',{hour12:false})}</span></div>`).join('')||'<p class="muted">沒有紀錄</p>'}</div>`;
  }
  async function consignStatus(to){
    const it=CS.open; const body={op:'consign_status',id:it.id,to};
    if(to==='arrived'){ if(!confirm(`「${it.name}」跟照片、說明一樣，也檢查過了？`)) return; try{ await post({op:'consign_arrived',id:it.id}); toast(it.order_no?'收到了，可以打開訂單改成備好了':'已記錄在門市'); await openConsign(it.id); loadConsign(); }catch(e){ toast(e.message); } return; }
    if(to==='noshow'){ if(!confirm(`整張訂單 ${it.order_no} 會取消並通知買家，「${it.name}」會下架。確定？`)) return; try{ const r=await post({op:'consign_noshow',id:it.id}); if(r.refund) alert('這張訂單已經收款，記得退錢給買家。'); toast('訂單已取消，商品已下架'); await openConsign(it.id); loadConsign(); }catch(e){ toast(e.message); } return; }
    const review=to==='listed'&&['pending','rejected','approved'].includes(it.status);
    if(review){ const n=prompt('要給賣家的留言？（選填，例如：記得附配件。直接按確定就好）',''); if(n===null) return; body.note=n.trim(); }
    if(to==='rejected'){ const n=prompt('婉拒原因？（會用 LINE 告訴申請人，例如：這類商品目前太多、安全座椅不收）',''); if(n===null) return; body.note=n.trim(); }
    if(to==='held'){ const n=prompt(`保留給誰？（例如：王小姐 0912…，預設保留 ${CC.holdHours||48} 小時）`,''); if(n===null) return; body.note=n.trim(); body.hours=CC.holdHours||48; }
    if(to==='sold'){ const v=($('#cSoldPrice')||{}).value; const p=v===undefined||v===''?it.price:Number(v);
      if(!Number.isInteger(p)||p<0) return toast('成交價請填整數'); const f=cfee(p,it.payout);
      if(!confirm(`確認賣出「${it.name}」？\n成交 $${money(p)}，手續費 $${money(f.fee)}\n賣家可${it.payout==='cash'?'領現金':'換購物金'} $${money(f.get)}${it.has_line?'\n\n會用 LINE 通知賣家':''}`)) return; body.price=p; }
    if(to==='settled'&&!confirm(`賣家已經領走 $${money(it.payout_amount)}（${it.payout==='cash'?'現金':'購物金'}）？`)) return;
    if(to==='returned'){ if(!confirm(it.at_store?'賣家已經把東西取回？官網會下架。':'確定下架？官網會看不到這件。')) return; }
    if(to==='listed'&&it.status==='sold'&&!confirm('取消售出，改回上架中？')) return;
    try{ const r=await post(body);
      toast(review||to==='rejected'?(r.pushed?`已${review?'上架':'婉拒'}，已用 LINE 通知`:`已${review?'上架':'婉拒'}，LINE 沒傳成功，請打電話通知`):to==='sold'?(r.pushed?'已售出，已用 LINE 通知賣家':it.has_line?'已售出，但 LINE 沒傳成功，請打電話通知':'已售出，請打電話通知賣家'):`已改成「${CST[to]}」`);
      await openConsign(it.id); loadConsign(); }
    catch(e){ toast(e.message); }
  }

  /* 收件上架／修改 */
  function consignForm(it){
    it=it||null; CS.photos=it?(it.photos||[]).map(p=>({path:p})):[];
    const sh=$('#sheet'), box=$('#sheetIn'); sh.classList.add('on'); sh.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
    CS.open=it||{new:true};
    const v=k=>esc(it&&it[k]!=null?it[k]:'');
    const sel=(id,obj,val)=>`<select class="in" id="${id}">${val?'':'<option value="">請選擇</option>'}${Object.entries(obj).map(([k,t])=>`<option value="${k}"${val===k?' selected':''}>${esc(t)}</option>`).join('')}</select>`;
    box.innerHTML=`<div class="sh-top"><h2>${it?esc(it.code)+' 修改':'新增商品'}</h2><button class="sh-x" data-close aria-label="關閉">×</button></div>
      <form id="cForm">
      <div class="sec"><h3>照片（第一張是封面，最多 6 張）</h3><div class="cph edit" id="cPh"></div>
        <label class="b b-soft b-block" style="margin-top:8px">📷 拍照或選照片<input type="file" id="cFile" accept="image/*" multiple hidden></label>
        <p class="muted" style="font-size:13px;margin:6px 0 0">瑕疵也要拍。不要拍到小孩的臉、門牌。</p></div>
      <div class="sec"><h3>商品</h3>
        <div class="fld"><label for="cName">品名</label><input class="in" id="cName" maxlength="40" placeholder="例如：副食品調理機 九成新" value="${v('name')}" required></div>
        <div class="fld2"><div class="fld"><label for="cCat">類別</label>${sel('cCat',CC.cats,it&&it.category)}</div><div class="fld"><label for="cCond">狀況</label>${sel('cCond',CC.conds,it&&it.condition)}</div></div>
        <div class="fld2"><div class="fld"><label for="cPrice">售價</label><input class="in" id="cPrice" type="number" inputmode="numeric" min="50" max="50000" value="${v('price')}" required></div><div class="fld"><label for="cOrig">原價（選填）</label><input class="in" id="cOrig" type="number" inputmode="numeric" min="1" value="${v('orig_price')}"></div></div>
        <div class="fld2"><div class="fld"><label for="cBand">寶寶年齡</label>${sel('cBand',CC.ages||{},it&&it.age_band)}</div><div class="fld"><label for="cAge">尺寸・補充（選填）</label><input class="in" id="cAge" maxlength="20" placeholder="例如：90 公分、15 公斤內" value="${v('age_range')}"></div></div>
        <div class="fld"><label for="cDesc">說明・瑕疵</label><textarea id="cDesc" maxlength="400" placeholder="配件、使用多久、哪裡有小刮痕…">${v('descr')}</textarea></div></div>
      <div class="sec"><h3>賣家</h3>
        <div class="fld2"><div class="fld"><label for="cCname">姓名</label><input class="in" id="cCname" maxlength="20" value="${v('consignor_name')}" required></div><div class="fld"><label for="cPhone">手機</label><input class="in" id="cPhone" type="tel" inputmode="numeric" maxlength="10" placeholder="09xxxxxxxx" value="${v('consignor_phone')}" required></div></div>
        <div class="fld"><label>賣出後</label><div class="row">
          <label class="radio"><input type="radio" name="cPay" value="credit"${!it||it.payout==='credit'?' checked':''}> 換購物金（抽 ${CC.rates.credit.rate}%）</label>
          <label class="radio"><input type="radio" name="cPay" value="cash"${it&&it.payout==='cash'?' checked':''}> 領現金（抽 ${CC.rates.cash.rate}%）</label></div></div>
        <p class="muted" id="cCalc" style="font-size:13.5px;margin:4px 0 0"></p>
        <div class="fld"><label for="cNote">門市備註（客人看不到）</label><input class="in" id="cNote" maxlength="300" placeholder="例如：放在 A 層架、有附說明書" value="${v('admin_note')}"></div>
        <p class="muted" style="font-size:13px;margin:6px 0 0">手機跟官網 LINE 會員一樣的話，有人下單、賣出都會自動用 LINE 通知。刊登期 ${CC.days} 天。</p>${it?'':'<label class="radio" style="margin-top:8px"><input type="checkbox" id="cHere"> 東西已經在門市（沒勾：有人下單才請賣家送來）</label>'}</div>
      <div class="sec"><button class="b b-main b-block" id="cSave">${it?'儲存修改':'上架'}</button></div>
      </form>`;
    renderCPhotos(); calcC();
  }
  function renderCPhotos(){
    const el=$('#cPh'); if(!el) return;
    el.innerHTML=CS.photos.map((p,i)=>`<span class="cph-i"><img src="${esc(p.blob?p.url:cphoto(p.path))}" alt="">${i?`<button type="button" data-cfirst="${i}" title="設成封面">★</button>`:'<em>封面</em>'}<button type="button" class="x" data-cdel="${i}" aria-label="刪除">×</button></span>`).join('')||'<p class="muted" style="margin:0">還沒有照片</p>';
  }
  function calcC(){ const el=$('#cCalc'); if(!el) return; const p=Number($('#cPrice').value); const pay=($('input[name=cPay]:checked')||{}).value||'credit';
    el.textContent=Number.isInteger(p)&&p>=50?`照售價賣出：手續費 $${money(cfee(p,pay).fee)}，賣家可${pay==='cash'?'領現金':'換購物金'} $${money(cfee(p,pay).get)}`:''; }
  // 縮圖：長邊 1280、JPEG，手機原圖動輒 5MB，上傳前先壓小
  function shrink(file){ return new Promise((res,rej)=>{ const u=URL.createObjectURL(file), im=new Image();
    im.onload=()=>{ const k=Math.min(1,1280/Math.max(im.naturalWidth,im.naturalHeight)); const c=document.createElement('canvas'); c.width=Math.round(im.naturalWidth*k); c.height=Math.round(im.naturalHeight*k);
      c.getContext('2d').drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u); c.toBlob(b=>b?res(b):rej(new Error('照片處理失敗')),'image/jpeg',.82); };
    im.onerror=()=>{ URL.revokeObjectURL(u); rej(new Error('這張照片讀不到，請換一張（iPhone 請用「最相容」格式）')); }; im.src=u; }); }
  async function uploadPhoto(blob){
    const r=await post({op:'consign_upload',type:'image/jpeg'});
    const res=await fetch(r.url,{method:'PUT',headers:{'Content-Type':'image/jpeg'},body:blob});
    if(!res.ok) throw new Error('照片上傳失敗，請再試一次');
    return r.path;
  }
  async function saveConsign(){
    if(CS.busy) return; const btn=$('#cSave');
    const it=CS.open&&!CS.open.new?CS.open:null;
    const body={op:'consign_save',id:it?it.id:null,name:$('#cName').value.trim(),category:$('#cCat').value,condition:$('#cCond').value,
      price:Number($('#cPrice').value),age_band:$('#cBand').value,orig_price:$('#cOrig').value.trim()===''?null:Number($('#cOrig').value),age_range:$('#cAge').value.trim(),descr:$('#cDesc').value.trim(),
      consignor_name:$('#cCname').value.trim(),consignor_phone:$('#cPhone').value.trim(),payout:($('input[name=cPay]:checked')||{}).value,admin_note:$('#cNote').value.trim(),at_store:!!($('#cHere')||{}).checked};
    if(!CS.photos.length) return toast('至少拍一張照片');
    if(!body.category) return toast('請選類別'); if(!body.condition) return toast('請選狀況');
    if(!/^09\d{8}$/.test(body.consignor_phone)) return toast('賣家手機是 09 開頭共 10 碼');
    CS.busy=true; btn.disabled=true;
    try{
      for(let i=0;i<CS.photos.length;i++){ const p=CS.photos[i]; if(p.blob){ btn.textContent=`上傳照片 ${i+1}/${CS.photos.length}…`; p.path=await uploadPhoto(p.blob); URL.revokeObjectURL(p.url); delete p.blob; } }
      btn.textContent='儲存中…'; body.photos=CS.photos.map(p=>p.path);
      const r=await post(body);
      toast(it?'已儲存':`已上架 ${r.code}${r.has_line?'（賣家有綁 LINE）':''}`);
      CS.busy=false; await openConsign(r.id); loadConsign();
    }catch(e){ toast(e.message); btn.disabled=false; btn.textContent=it?'儲存修改':'上架'; CS.busy=false; }
  }
  document.addEventListener('click', e=>{
    const t=e.target.closest('[data-cnew],[data-cfilter],[data-citem],[data-cto],[data-cedit],[data-cdel],[data-cfirst],[data-copy-c]'); if(!t) return;
    if(t.hasAttribute('data-cnew')) return consignForm();
    if(t.dataset.cfilter){ CS.filter=t.dataset.cfilter; CS.q=''; const q=$('#cq'); if(q) q.value=''; renderCChips(); return loadConsign(); }
    if(t.dataset.citem) return openConsign(t.dataset.citem);
    if(t.dataset.cto) return consignStatus(t.dataset.cto);
    if(t.hasAttribute('data-cedit')) return consignForm(CS.open);
    if(t.dataset.cdel){ const [p]=CS.photos.splice(+t.dataset.cdel,1); if(p&&p.blob) URL.revokeObjectURL(p.url); return renderCPhotos(); }
    if(t.dataset.cfirst){ const [p]=CS.photos.splice(+t.dataset.cfirst,1); CS.photos.unshift(p); return renderCPhotos(); }
    if(t.dataset.copyC) return copy(t.dataset.copyC,'已複製手機');
  });
  document.addEventListener('change', async e=>{
    if(e.target.id==='cFile'){ const fs=[...e.target.files]; e.target.value='';
      for(const f of fs){ if(CS.photos.length>=6){ toast('最多 6 張'); break; } try{ const b=await shrink(f); CS.photos.push({blob:b,url:URL.createObjectURL(b)}); renderCPhotos(); }catch(err){ toast(err.message); } } }
    if(e.target.name==='cPay') calcC();
  });
  document.addEventListener('input', e=>{ if(e.target.id==='cPrice') calcC(); });
  document.addEventListener('submit', e=>{
    if(e.target.id==='cForm'){ e.preventDefault(); saveConsign(); }
    if(e.target.id==='cSearch'){ e.preventDefault(); CS.q=$('#cq').value.trim(); renderCChips(); loadConsign(); }
  });

  boot();
})();
