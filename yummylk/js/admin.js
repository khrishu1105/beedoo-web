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
    const h=(location.hash||'').slice(1); if(['orders','products','stats','members','staff'].includes(h)) st.tab=h;
    show(st.tab);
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
  function closeSheet(){ if(pendingReload) return pendingReload(); const sh=$('#sheet'); sh.classList.remove('on'); sh.setAttribute('aria-hidden','true'); document.body.style.overflow=''; cur=null; }
  function actions(o){
    const ship=DELIVERY.includes(o.ship_method);
    const A=[];   // [到哪個狀態, 按鈕字, 樣式]
    if(o.status==='new') A.push(['confirmed','確認訂單','b-main']);
    if(o.status==='confirmed') A.push(['ready', ship?'備好了，等出貨':'備好了，等客人來拿','b-main'],['new','退回待確認','b-soft']);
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
  document.addEventListener('keydown', e=>{ if(e.key==='Escape'&&cur) closeSheet(); });

  boot();
})();
