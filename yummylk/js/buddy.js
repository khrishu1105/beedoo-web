// 右下角 LINE 按鈕（吉祥物重新設計中，先用圖示）：輪流提醒加官方 LINE／用 LINE 登入，上方疊購物車按鈕
// 獨立元件：自己掛到 body，不依賴 app.js 內部變數（只讀 window.BDM、window.BDMS 與頁面上的 #cartBadge、[data-open-cart]）
(function(){
  'use strict';
  if(window.__bdBuddy) return; window.__bdBuddy=true;
  function init(){
  document.querySelectorAll('#bdBuddy').forEach(n=>n.remove());   // 預先渲染的 HTML 裡可能已有一份
  const D=window.BDM||{}, S=window.BDMS||{};
  const lineUrl=(/^https:\/\/(lin\.ee|line\.me)\//.test((D.store||{}).lineUrl||''))?D.store.lineUrl:'';
  const KEY='bdm-buddy-min';
  const get=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } };
  const set=(k,v)=>{ try{ v==null?localStorage.removeItem(k):localStorage.setItem(k,v); }catch(e){} };
  const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

  const POSES=['wave','point','jump'];
  const el=document.createElement('div');
  el.className='bd'; el.id='bdBuddy';
  el.innerHTML=
    `<button type="button" class="bd-cart" aria-label="購物車"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg><span class="bd-n">0</span></button>`+
    `<div class="bd-say" role="status" aria-live="polite"><a class="bd-msg" href="member/"></a><button type="button" class="bd-x" aria-label="收起提示">×</button></div>`+
    `<button type="button" class="bd-pal bd-ic" aria-label="官方 LINE"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 6C11.2 6 4 11.7 4 18.7c0 6.3 5.6 11.6 13.2 12.6.5.1 1.2.4 1.4.8.2.4.1 1 .1 1.4l-.2 1.4c-.1.4-.3 1.6 1.4.9 1.7-.7 9.2-5.4 12.5-9.3C34.8 23.9 36 21.4 36 18.7 36 11.7 28.8 6 20 6z" fill="#fff"/><text x="20" y="22.6" text-anchor="middle" font-family="Arial Black,Arial,Helvetica,sans-serif" font-weight="900" font-size="8.6" letter-spacing=".2" fill="#06C755">LINE</text></svg></button>`;
  document.body.appendChild(el);
  const $=s=>el.querySelector(s);
  const say=$('.bd-say'), msg=$('.bd-msg'), cartBtn=$('.bd-cart'), num=$('.bd-n'), pal=$('.bd-pal');

  // 兩句輪播
  function lines(){
    const a=S.auth&&S.auth.get&&S.auth.get();
    const L=[];
    if(lineUrl) L.push({t:'加官方 LINE 問門市 💬',h:lineUrl,ext:true});
    L.push(a?{t:`嗨，${a.name||'你好'}！看看你的訂單`,h:'member/'}:{t:'LINE 登入查訂單 📦',h:'member/'});
    return L;
  }
  let li=0, pi=0, timer=null;
  function show(i){
    const L=lines(); li=i%L.length; const x=L[li];
    msg.textContent=x.t; msg.setAttribute('href',x.h);
    if(x.ext){ msg.target='_blank'; msg.rel='noopener'; } else { msg.removeAttribute('target'); msg.removeAttribute('rel'); }
    say.classList.remove('pop'); void say.offsetWidth; say.classList.add('pop');
  }
  function pose(i){
    pi=i%POSES.length;
    el.querySelectorAll('.bd-p').forEach((im,k)=>im.classList.toggle('on',k===pi));
  }
  function tick(){ pose(pi+1); if(!el.classList.contains('min')) show(li+1); }
  function start(){ if(timer||reduce) return; timer=setInterval(tick,4500); }
  function stop(){ clearInterval(timer); timer=null; }

  // 收起／展開
  function setMin(on){ el.classList.toggle('min',on); pal.setAttribute('aria-label',on?'打開提示':'官方 LINE'); set(KEY,on?'1':null); if(!on) show(li); }
  $('.bd-x').addEventListener('click',()=>setMin(true));
  pal.addEventListener('click',()=>{ if(el.classList.contains('min')) setMin(false); else if(lineUrl) window.open(lineUrl,'_blank','noopener'); else show(li+1); });

  // 購物車：件數跟著 #cartBadge
  function syncCart(){
    const b=document.getElementById('cartBadge'); const n=b?parseInt(b.textContent,10)||0:0;
    num.textContent=n>99?'99+':n; el.classList.toggle('has-cart',n>0);
  }
  cartBtn.addEventListener('click',()=>{ const b=document.querySelector('.hdr [data-open-cart]')||document.querySelector('[data-open-cart]'); if(b) b.click(); });
  const badge=document.getElementById('cartBadge');
  if(badge) new MutationObserver(syncCart).observe(badge,{childList:true,characterData:true,subtree:true});

  // 結帳頁、後台不顯示；購物車抽屜或手機選單開著時藏起來
  function where(){
    const p=location.pathname;
    el.classList.toggle('off',/\/(checkout|admin)\//.test(p));
  }
  function overlay(){
    const d=document.getElementById('drawer'), m=document.getElementById('mnav');
    el.classList.toggle('hide',!!((d&&d.classList.contains('on'))||(m&&m.classList.contains('on'))));
  }
  ['drawer','mnav'].forEach(id=>{ const n=document.getElementById(id); if(n) new MutationObserver(overlay).observe(n,{attributes:true,attributeFilter:['class']}); });
  ['pushState','replaceState'].forEach(k=>{ const o=history[k]; history[k]=function(){ const r=o.apply(this,arguments); setTimeout(()=>{ where(); show(li); },0); return r; }; });
  addEventListener('popstate',()=>setTimeout(where,0));
  document.addEventListener('visibilitychange',()=>document.hidden?stop():start());

  where(); overlay(); syncCart();
  if(get(KEY)==='1') el.classList.add('min');
  show(0); start();
  // 進場：稍等一下再出現，避免跟首頁動畫搶
  setTimeout(()=>el.classList.add('in'),reduce?0:900);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
