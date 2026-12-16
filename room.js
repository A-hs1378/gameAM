const Room = {
 state:null, key:'', busy:false,
 async request(path,body,token){
  const headers={apikey:GAME_PUBLIC_KEY,'Content-Type':'application/json'};
  if(token) headers.Authorization='Bearer '+token;
  const res=await fetch(GAME_URL.replace(/\/$/,'')+path,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(22000)});
  const data=await res.json();
  if(!res.ok) throw Error(data.message||data.msg||'auth');
  return data;
 },
 async rpc(op,arg={}){
  if(Date.now()>this.until) this.session(await this.request('/auth/v1/token?grant_type=refresh_token',{refresh_token:this.auth.refresh_token}));
  return this.request('/rest/v1/rpc/gameam',{op,arg:{...arg,key:this.key}},this.auth.access_token);
 },
 session(data){this.auth=data;this.until=Date.now()+1000*(data.expires_in-90)},
 assign(g){const s=this.state;g.players=s.players;g.shopItems=s.shop;g.currentPlayer=s.slot},
 start(run){
  const screen=document.querySelector('#loadingScreen');
  screen.style.overflow='auto';
  screen.innerHTML=`<form style="background:#13223b;padding:24px;border-radius:20px;width:min(92%,390px);display:grid;gap:14px;margin:auto" dir="rtl"><h2>GameAM · بازی دونفره</h2><div id="fields" style="display:grid;gap:12px"></div><p role="status"></p></form>`;
  const form=screen.querySelector('form'),fields=form.querySelector('#fields'),msg=form.querySelector('p');
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(GAME_URL)||!GAME_PUBLIC_KEY||GAME_PUBLIC_KEY.startsWith('sb_secret_')){msg.textContent='برای شروع، اتصال Supabase را در config.js طبق راهنما تنظیم کنید.';return}
  fields.innerHTML=`<input class="form-control" name="email" type="email" placeholder="ایمیل" required dir="ltr"><input class="form-control" name="pass" type="password" minlength="8" required placeholder="رمز عبور (حداقل ۸ کاراکتر)" dir="ltr"><button class="primary-btn" value="login">ورود</button><button class="secondary-btn" value="signup">ساخت حساب جدید</button>`;
  form.onsubmit=async e=>{
   e.preventDefault();if(this.busy)return;this.busy=true;msg.textContent='در حال اتصال…';
   const action=e.submitter?.value||'login',f=new FormData(form);
   try{
    let s;
    if(action==='login'||action==='signup'){
     const data=await this.request('/auth/v1/'+(action==='login'?'token?grant_type=password':'signup'),{email:f.get('email').trim(),password:f.get('pass')});
     if(!data.access_token){msg.textContent='ایمیل تأیید را بررسی کنید و سپس وارد شوید.';return}
     this.session(data);s=await this.rpc('read');
     if(s.empty){
      fields.innerHTML=`<input name="code" class="form-control" placeholder="کد دعوت یک‌بارمصرف" dir="ltr"><button value="join" class="primary-btn">پیوستن با کد</button><button value="create" class="secondary-btn">ساخت اتاق جدید به‌عنوان مدیر</button><button type="button" class="secondary-btn" onclick="location.reload()">خروج</button>`;msg.textContent='هر حساب فقط عضو یک اتاق می‌شود.';return;
     }
    }else if(action==='create'){
     const key=crypto.randomUUID();
     prompt('کلید خصوصی مدیریت را کپی و نگهداری کنید. این کلید، کد دعوت نیست.',key);
     if(!confirm('کلید را ذخیره کردید؟ اتاق ساخته شود؟')){msg.textContent='';return}
     this.key=key;const g=GameManager.prototype,p=g.getDefaultPlayers();
     s=await this.rpc('create',{1:p[1].locations,2:p[2].locations,shop:g.getDefaultShopItems()});
    }else{s=await this.rpc('join',{code:f.get('code').trim()})}
    this.state=s;form.remove();this.panel();run();
    setInterval(()=>{if(!document.hidden&&!this.busy)this.change('read')},10000);
   }catch(err){this.key='';msg.textContent=action==='join'?'کد دعوت یا اتصال را بررسی کنید.':'اتصال، تنظیمات سرور و اطلاعات حساب را بررسی کنید. '+err.message}
   finally{this.busy=false}
  };
 },
 panel(){
  document.querySelectorAll('.switch-player-btn,.profile-container .danger-btn,#playerSwitchModal').forEach(n=>n.remove());
  const box=document.createElement('section');box.className='admin-hint';box.innerHTML=`<strong>اتاق دونفره</strong><p></p><small></small><input readonly class="form-control" dir="ltr" aria-label="کد دعوت"><button class="secondary-btn" id="unlock">باز کردن مدیریت</button> <button class="secondary-btn" id="logout">خروج</button>`;
  document.querySelector('.profile-container').prepend(box);this.box=box;
  box.querySelector('input').onclick=e=>e.target.select();
  box.querySelector('#logout').onclick=()=>location.reload();
  box.querySelector('#unlock').onclick=()=>{const key=prompt('کلید خصوصی مدیریت');if(key)this.change('unlock',{secret:key.trim()})};this.draw();
 },
 draw(){
  const s=this.state,b=this.box,q=s.players[3-s.slot];
  b.querySelector('p').textContent=s.invite?'کد دعوت نفر دوم (فقط برای هم‌بازی بفرستید)':`${q.name} · ${q.points} سکه · ${q.done} مأموریت کامل`;
  const input=b.querySelector('input');input.value=s.invite||'';input.style.display=s.invite?'block':'none';
  b.querySelector('#unlock').style.display=s.slot===1&&!s.admin?'inline-block':'none';
  document.querySelector('[data-tab="adminTab"]').style.display=s.admin?'':'none';
 },
 profile(values){const {name,guideVoice,avatar}=this.state.players[this.state.slot];return this.change('profile',{name,guideVoice,avatar,...values})},
 async product(item){if(await this.change('add',{target:'shop',item}))gameManager.clearShopItemForm()},
 async change(op,arg={}){
  if(this.busy){alert('چند لحظه بعد دوباره تلاش کنید.');return false}
  this.busy=true;const old=this.key;
  try{
   if(op==='unlock'){this.key=arg.secret;arg={}}
   const s=await this.rpc(op,{...arg,rev:this.state.rev});
   this.box.querySelector('small').textContent='';
   if(!s.same){this.state=s;this.assign(gameManager);this.draw();gameManager.updateUI()}
   return true;
  }catch(e){this.key=old;this.box.querySelector('small').textContent='همگام‌سازی انجام نشد. ';
   if(op!=='read')alert(({stale:'اطلاعات تغییر کرده؛ پس از همگام‌سازی دوباره تلاش کنید.',key:'کلید مدیریت نادرست است.',position:'فاصله یا دقت GPS مناسب نیست.',image:'عکس کوچک‌تر انتخاب کنید.'})[e.message]||'ثبت تأیید نشد. اتصال و اطلاعات را بررسی کنید.');return false
  }finally{this.busy=false}
 }
};
