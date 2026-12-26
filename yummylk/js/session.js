/* 貝多媽媽 登入狀態與後端呼叫（官網、門市後台共用）
 * 後端：Supabase Edge Functions（backend/supabase/functions）
 * 登入：LINE Login（網頁導轉）。session token 放 localStorage，24 小時後失效
 */
(function(){
  const D = window.BDM || {}, A = D.api || {};
  const URL0 = /^https?:\/\//.test(A.url||'') ? A.url.replace(/\/$/,'') : '';
  const ls = { get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } }, set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }, del(k){ try{ localStorage.removeItem(k); }catch(e){} } };
  const ss = { get(k){ try{ return JSON.parse(sessionStorage.getItem(k)); }catch(e){ return null; } }, set(k,v){ try{ sessionStorage.setItem(k,JSON.stringify(v)); }catch(e){} }, del(k){ try{ sessionStorage.removeItem(k); }catch(e){} } };
  const auth = {
    get(){ const a=ls.get('bdm-session'); return a && a.token && a.exp*1000 > Date.now()+60000 ? a : null; },
    set(v){ ls.set('bdm-session', v); },
    clear(){ ls.del('bdm-session'); }
  };
  async function call(fn, opt){
    opt = opt || {};
    if(!URL0) throw new Error('線上功能準備中');
    const a = auth.get();
    let r;
    try{
      r = await fetch(`${URL0}/functions/v1/${fn}${opt.qs||''}`, { method: opt.method||'GET',
        headers: Object.assign({'Content-Type':'application/json'}, a?{Authorization:'Bearer '+a.token}:{}),
        body: opt.body ? JSON.stringify(opt.body) : undefined });
    }catch(e){ throw Object.assign(new Error('網路連線不穩，請再試一次'), {status:0}); }
    let j = null; try{ j = await r.json(); }catch(e){}
    if(r.status === 401) auth.clear();
    if(!r.ok) throw Object.assign(new Error((j&&j.message)||'系統忙碌，請稍後再試'), {status:r.status, code:j&&j.error});
    return j;
  }
  const rand = () => { const b=new Uint8Array(16); crypto.getRandomValues(b); return [...b].map(x=>x.toString(16).padStart(2,'0')).join(''); };
  // ret：登入後要回到哪裡（'member' 或 'admin'）
  // state 格式：隨機碼.nonce.ret。
  // 手機按 LINE 登入常會跳到 LINE App，回來時可能開在新分頁或 LINE 內建瀏覽器，原分頁存的資料拿不到。
  // 所以先存 localStorage（同瀏覽器的新分頁也讀得到）；真的換了瀏覽器，再從 state 本身取回 nonce 與去處。
  function lineLogin(ret){
    const nonce=rand(), r=(ret||'member').replace(/[^a-z]/g,''), st=rand()+'.'+nonce+'.'+r;
    ls.set('bdm-line', {st, nonce, ret: r, at: Date.now()});
    ss.set('bdm-line', {st, nonce, ret: r});   // 舊版頁面（快取）讀的是這裡
    const redirect = new URL('member/', document.baseURI).href;   // 要跟 LINE 後台的 Callback URL 一字不差
    location.href = 'https://access.line.me/oauth2/v2.1/authorize?' + new URLSearchParams({
      response_type:'code', client_id:A.lineChannelId, redirect_uri:redirect, state:st, scope:'openid profile', nonce, bot_prompt:'aggressive' });  // 登入後接著邀請加官方帳號好友
  }
  // 從 LINE 導回 /member/?code=…&state=… 時呼叫；回傳 ret，失敗丟錯
  async function finishLogin(){
    const q = new URLSearchParams(location.search), code=q.get('code'), state=q.get('state')||'', saved=ls.get('bdm-line')||ss.get('bdm-line');
    history.replaceState(null, '', location.pathname);
    if(q.get('error')) throw new Error(q.get('error')==='access_denied'?'你取消了 LINE 登入':'LINE 登入沒有完成，請再試一次');
    let parts = state.split('.');
    // 舊版格式（只有隨機碼）：從這個瀏覽器的存檔拿 nonce
    if(parts.length!==3 && saved && saved.st===state && saved.nonce) parts=[state, saved.nonce, saved.ret||'member'];
    if(!code || parts.length!==3 || !/^[0-9a-f]{32}$/.test(parts[1])) throw new Error('登入資料不完整，請再按一次 LINE 登入');
    // 同一個瀏覽器：一定要對得上（防止別人把他的登入塞給你）；換了瀏覽器（拿不到存檔）才用 state 裡的 nonce
    const fresh = saved && Date.now()-(saved.at||0) < 15*60000;
    if(fresh && saved.st !== state) throw new Error('登入逾時，請再按一次 LINE 登入');
    ls.del('bdm-line'); ss.del('bdm-line');
    let r;
    try{ r = await call('line-login-callback', {method:'POST', body:{code, nonce:parts[1]}}); }
    catch(e){ throw new Error(e.status===401?'LINE 登入驗證沒通過，請再按一次 LINE 登入':e.message); }
    auth.set({token:r.token, exp:r.expires_at, name:r.name, staff:!!r.is_staff});
    return parts[2]||'member';
  }
  async function logout(){ try{ await call('member-me', {method:'DELETE'}); }catch(e){} auth.clear(); }
  window.BDMS = { on: !!URL0, loginOn: !!(URL0 && A.lineChannelId), url: URL0, anon: A.anon||'', auth, call, lineLogin, finishLogin, logout,
    isCallback: () => /[?&](code|error)=/.test(location.search) };
})();
