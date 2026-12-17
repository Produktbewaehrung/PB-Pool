/* Datenablage: Supabase mit gemeinsamem Team-Login */
(function(){
  const Pool=window.Pool, conf=window.POOL_CONFIG||{};
  if(!window.supabase||!conf.url||!conf.key||/DEIN/.test(conf.url+conf.key)){Pool.update({mode:'setup'});return}
  const sb=window.supabase.createClient(conf.url,conf.key,{auth:{experimental:{passkey:true}}});
  const ART={boxen:'box',werkzeuge:'werkzeug'};
  const TABLE=col=>col==='fahrzeuge'?'fahrzeuge':'geraete';
  const now=()=>new Date().toISOString();
  const veh=r=>({id:r.id,kennz:r.kennz,kurz:r.kurz||'',intern:r.intern||'',kraft:r.kraft||'',tags:r.tags||[],reifen:r.reifen||'',hu:r.hu||'',huErledigt:r.hu_erledigt||'',notiz:r.notiz||'',zusatz:r.zusatz||''});
  const item=r=>({id:r.id,name:r.name,info:r.info||'',status:r.status,projekt:r.projekt||'',person:r.person||'',seit:r.seit||'',zuletzt:r.zuletzt||'',merkmale:r.merkmale||[],qr:r.qr||'',lagerort:r.lagerort||'',bis:r.bis||'',ausleihNotiz:r.ausleih_notiz||'',abteilung:r.abteilung||''});
  function row(col,id,o){
    if(col==='fahrzeuge')return{id,kennz:o.kennz,kurz:o.kurz||'',intern:o.intern||'',kraft:o.kraft||'',tags:o.tags||[],reifen:o.reifen||'',hu:o.hu||null,hu_erledigt:o.huErledigt||null,notiz:o.notiz||'',zusatz:o.zusatz||'',updated_at:now()};
    return{id,art:ART[col],name:o.name,info:o.info||'',status:o.status||'frei',projekt:o.projekt||null,person:o.person||null,seit:o.seit||null,zuletzt:o.zuletzt||null,merkmale:o.merkmale||[],qr:o.qr||null,lagerort:o.lagerort||null,bis:o.bis||null,ausleih_notiz:o.ausleihNotiz||null,abteilung:o.abteilung||null,updated_at:now()};
  }
  async function fresh(){let{data:{session}}=await sb.auth.getSession();if(!session||session.expires_at*1000<Date.now()+60000){const r=await sb.auth.refreshSession();session=r.data.session}if(!session){sb.auth.signOut()}return session}
  const ok=({error})=>{if(error)throw new Error(error.code==='23505'?'Dieser QR-Code ist schon einem anderen Gegenstand zugeordnet.':'Speichern hat nicht geklappt: '+error.message)};
  async function load(t){
    const{data,error}=await sb.from(t).select('*');
    if(error){Pool.update({stale:true});return}
    if(t==='merkmale'){Pool.update({data:{merkmale:data}});return}
    Pool.update({mode:'db',stale:false,data:t==='fahrzeuge'?{fahrzeuge:data.map(veh)}:{boxen:data.filter(r=>r.art==='box').map(item),werkzeuge:data.filter(r=>r.art==='werkzeug').map(item)}});
  }
  const loadAll=async()=>{if(!await fresh())return;await Promise.all([load('fahrzeuge'),load('geraete'),load('merkmale')])};
  let chan=null;
  function live(on){
    if(chan){sb.removeChannel(chan);chan=null}
    if(on)chan=sb.channel('pool').on('postgres_changes',{event:'*',schema:'public',table:'fahrzeuge'},()=>load('fahrzeuge')).on('postgres_changes',{event:'*',schema:'public',table:'geraete'},()=>load('geraete')).on('postgres_changes',{event:'*',schema:'public',table:'merkmale'},()=>load('merkmale')).subscribe();
  }
  Pool.store={
    async save(col,id,o){ok(await sb.from(TABLE(col)).upsert(row(col,id,o)));await load(TABLE(col))},
    async del(col,id){ok(await sb.from(TABLE(col)).delete().eq('id',id));await load(TABLE(col))},
    async book(col,id,f){
      const{data,error}=await sb.from('geraete').update({status:'weg',person:f.person,projekt:f.projekt||null,abteilung:f.abteilung||null,seit:f.seit,bis:f.bis||null,ausleih_notiz:f.notiz||null,updated_at:now()}).eq('id',id).eq('status','frei').select();
      if(error)throw new Error('Speichern hat nicht geklappt: '+error.message);
      await load('geraete');return data.length?'ok':'taken';
    },
    async login(email,password){const{error}=await sb.auth.signInWithPassword({email,password});return error||null},
    logout(){sb.auth.signOut()},
    async addMerkmal(art,name){const{error}=await sb.from('merkmale').insert({art,name});if(error&&error.code!=='23505')throw new Error('Merkmal konnte nicht angelegt werden: '+error.message);await load('merkmale')},
    passkeyOk:!!(window.PublicKeyCredential&&navigator.credentials),
    async passkeyLogin(){const{error}=await sb.auth.signInWithPasskey();return error||null},
    async passkeyAdd(){const sess=await fresh();if(!sess)throw new Error('Deine Anmeldung ist abgelaufen. Bitte melde dich ab und mit Passwort neu an, dann klappt Face ID.');const{data,error}=await sb.auth.registerPasskey();if(error){if(error.code==='webauthn_credential_exists')return 'exists';if(/abort|cancel|NotAllowed/i.test(error.name+error.message))return 'cancel';throw new Error(error.code==='passkey_disabled'?'Face ID ist in Supabase noch nicht eingeschaltet.':'Face ID konnte nicht eingerichtet werden: '+error.message)}return 'ok'},
    async passkeyList(){try{const{data}=await sb.auth.passkey.list();return data||[]}catch(_){return []}},
    async profile(name,pw){if(!await fresh())throw new Error('Deine Anmeldung ist abgelaufen. Bitte neu anmelden.');const u={data:{name}};if(pw)u.password=pw;const{data,error}=await sb.auth.updateUser(u);if(error)throw new Error(/password/i.test(error.message)?'Das Passwort ist zu kurz oder zu einfach (mindestens 8 Zeichen).':'Speichern hat nicht geklappt: '+error.message);setMe(data.user)},
    async history(id){if(!await fresh())return [];const{data,error}=await sb.from('protokoll').select('zeit,aktion,wer,alt,neu').eq('datensatz',id).order('zeit',{ascending:false}).limit(200);if(error)throw new Error('Verlauf konnte nicht geladen werden: '+error.message);return data||[]},
    reload(){loadAll()}
  };
  const nameOf=u=>u.user_metadata?.name||String(u.email||'').split('@')[0].split(/[._-]/).filter(Boolean).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
  const setMe=u=>Pool.update({me:u?{email:u.email,name:nameOf(u),rolle:u.app_metadata?.rolle||''}:null});
  let current;
  sb.auth.onAuthStateChange((ev,session)=>{
    const uid=session?.user?.id||null;if(uid===current)return;current=uid;
    if(uid){setMe(session.user);Pool.update({mode:'load'});setTimeout(()=>{loadAll();live(true)},0)}
    else{live(false);Pool.update({me:null,mode:'login',data:{fahrzeuge:[],boxen:[],werkzeuge:[]}})}
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current)loadAll()});
})();
