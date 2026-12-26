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
  function lineLogin(ret){
    const st=rand(), nonce=rand();
    ss.set('bdm-line', {st, nonce, ret: ret||'member'});
    const redirect = new URL('member/', document.baseURI).href;   // 要跟 LINE 後台的 Callback URL 一字不差
    location.href = 'https://access.line.me/oauth2/v2.1/authorize?' + new URLSearchParams({
      response_type:'code', client_id:A.lineChannelId, redirect_uri:redirect, state:st, scope:'openid profile', nonce, bot_prompt:'aggressive' });  // 登入後接著邀請加官方帳號好友
  }
  // 從 LINE 導回 /member/?code=…&state=… 時呼叫；回傳 ret，失敗丟錯
  async function finishLogin(){
    const q = new URLSearchParams(location.search), code=q.get('code'), state=q.get('state'), saved=ss.get('bdm-line');
    history.replaceState(null, '', location.pathname);
    if(q.get('error')) throw new Error('你取消了 LINE 登入');
    if(!code || !saved || saved.st !== state) throw new Error('登入逾時，請再按一次 LINE 登入');
    ss.del('bdm-line');
    const r = await call('line-login-callback', {method:'POST', body:{code, nonce:saved.nonce}});
    auth.set({token:r.token, exp:r.expires_at, name:r.name, staff:!!r.is_staff});
    return saved.ret;
  }
  async function logout(){ try{ await call('member-me', {method:'DELETE'}); }catch(e){} auth.clear(); }
  window.BDMS = { on: !!URL0, loginOn: !!(URL0 && A.lineChannelId), url: URL0, anon: A.anon||'', auth, call, lineLogin, finishLogin, logout,
    isCallback: () => /[?&](code|error)=/.test(location.search) };
})();
