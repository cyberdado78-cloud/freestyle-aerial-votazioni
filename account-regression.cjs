'use strict';
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const tables=new Map(),objects=new Map();
const clone=x=>JSON.parse(JSON.stringify(x));
class Query {
 constructor(table){this.table=table;this.filters=[];this.mode='select';}
 select(fields='*'){this.fields=fields;return this;}
 eq(field,value){this.filters.push(row=>row[field]===value);return this;}
 gt(field,value){this.filters.push(row=>row[field]>value);return this;}
 order(field,{ascending=true}={}){this.sort={field,ascending};return this;}
 limit(n){this.maximum=n;return this;}
 insert(rows){this.mode='insert';this.values=Array.isArray(rows)?rows:[rows];return this;}
 upsert(value){this.mode='upsert';this.value=value;return this;}
 or(expression){const cutoff=expression.split('last_test_at.lt.')[1];this.filters.push(row=>!row.last_test_at||row.last_test_at<cutoff);return this;}
 update(value){this.mode='update';this.value=value;return this;}
 delete(){this.mode='delete';return this;}
 async single(){const result=await this.run();return {...result,data:result.data?.[0]||null};}
 async maybeSingle(){return this.single();}
 then(resolve,reject){return this.run().then(resolve,reject);}
 async run(){
  let rows=tables.get(this.table)||[];tables.set(this.table,rows);
  let selected=rows.filter(row=>this.filters.every(match=>match(row)));
  if(this.mode==='upsert'){
   let existing=rows.find(row=>row.tenant_key===this.value.tenant_key);
   if(existing)Object.assign(existing,clone(this.value));else{existing=clone(this.value);rows.push(existing);}
   selected=[existing];
  }else if(this.mode==='insert'){
   if(this.table==='scoreflow_athlete_accounts'&&this.values.some(v=>rows.some(r=>r.tenant_key===v.tenant_key&&r.email===v.email)))return{data:null,error:{code:'23505'}};
   selected=this.values.map(value=>({id:crypto.randomUUID(),created_at:new Date().toISOString(),...clone(value)}));rows.push(...selected);
  }else if(this.mode==='update')selected.forEach(row=>Object.assign(row,clone(this.value)));
  else if(this.mode==='delete')tables.set(this.table,rows.filter(row=>!selected.includes(row)));
  if(this.sort)selected.sort((a,b)=>String(a[this.sort.field]).localeCompare(String(b[this.sort.field]))*(this.sort.ascending?1:-1));
  if(this.maximum)selected=selected.slice(0,this.maximum);
  const fields=this.fields?.split(',');
  return{data:selected.map(row=>fields&&this.fields!=='*'?Object.fromEntries(fields.map(k=>[k,row[k]])):clone(row)),error:null};
 }
}
const supabase={from:table=>new Query(table),storage:{from:bucket=>({
 upload:async(path,data)=>{objects.set(bucket+'/'+path,Buffer.from(data));return{data:{path},error:null};},
 createSignedUrl:async(path)=>objects.has(bucket+'/'+path)?{data:{signedUrl:'https://storage.example.invalid/test-only'},error:null}:{data:null,error:{message:'not found'}}
})}};
const assert=require('node:assert/strict');const {once}=require('node:events');
let user={id:'organizer-qa',email:'owner@example.invalid',email_confirmed_at:new Date().toISOString()}, authCalls=[], providerCalls=[], claims=0;
const session={access_token:'qa-access-token',refresh_token:'qa-refresh-token'};
supabase.auth={
 getUser:async token=>({data:{user:token==='qa-access-token'?user:null},error:token==='qa-access-token'?null:{}}),
 refreshSession:async({refresh_token})=>({data:refresh_token==='qa-refresh-token'?{session,user}:{},error:refresh_token==='qa-refresh-token'?null:{}}),
 signInWithPassword:async body=>{authCalls.push(['login',body]);return body.password==='valid-qa-password'?{data:{session,user},error:null}:{data:{},error:{}};},
 verifyOtp:async body=>{authCalls.push(['verify',body]);return body.token_hash==='a'.repeat(64)?{data:{session,user},error:null}:{data:{},error:{}};},
 updateUser:async body=>{authCalls.push(['update',body]);return{data:{user},error:null};},
 signOut:async body=>{authCalls.push(['signOut',body]);return{error:null};},
 admin:{generateLink:async body=>{authCalls.push(['link',body]);return body.email==='missing@example.invalid'?{data:{},error:{}}:{data:{properties:{hashed_token:'a'.repeat(64)}},error:null};},signOut:async()=>({error:null})}
};
supabase.rpc=async(name,body)=>{authCalls.push(['rpc',name,body]);
if(name==='scoreflow_fac2027_availability')return{data:[{discipline:'cerchio',booked:0,capacity:80}],error:null};
if(name==='scoreflow_fac2027_duo')return{data:(tables.get('scoreflow_athlete_accounts')||[]).filter(r=>r.event_id===body.event_key).flatMap(r=>(r.profile_json.athletes||[r.profile_json]).filter(profile=>profile.duoCode===body.duo_code).map(profile=>({profile}))),error:null};
if(name==='scoreflow_redeem_license'){
 const rows=tables.get('scoreflow_license_codes')||[],row=rows.find(r=>r.code_hash===body.p_hash);
 if(!row || row.owner_id && row.owner_id!==body.p_owner)return{data:null,error:{message:'scoreflow:invalid-license'}};
 Object.assign(row,{owner_id:body.p_owner,activated_at:new Date().toISOString()});
 return{data:{plan:row.plan,status:'active',expiresAt:row.expires_at,durationMonths:row.duration_months},error:null};
}
if(name==='scoreflow_claim_trial_email')return{data:++claims<=10,error:null};return{data:{tenantKey:body.p_tenant,revision:1},error:null};};
const context={require:name=>name==='./db'?{databaseConfigured:true,getSupabase:()=>supabase}:require(name),__dirname:'/qa',Buffer,URL,Date,Set,AbortSignal,console:{log(){},error(){}},process:{env:{SCOREFLOW_APP_ORIGIN:'https://scoreflow.dynamiczen.it',SCOREFLOW_MANAGED_EMAIL_ENABLED:'true',RESEND_API_KEY:'re_MOCK_ONLY',SCOREFLOW_EMAIL_FROM:'ScoreFlow <sender@example.invalid>'}},fetch:async(url,options)=>{providerCalls.push({url,options});return{ok:true,status:200,json:async()=>({id:'provider-mock'})};}};
vm.createContext(context);
const source=fs.readFileSync(process.argv[2],'utf8').replace('const port = Number(process.env.PORT) || 3000;','const port = 0;');
vm.runInContext(source+'\nthis.api={server,resolvePublicFile,deliverNotification,passwordHash,athleteRecoveryToken,newAthleteSessionToken,athleteSession,hashSecret};',context);
let origin;
async function api(method,path,body,cookie='',headers={}) {
 const response=await fetch(origin+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
 return {status:response.status,body:await response.json(),cookies:response.headers.getSetCookie()};
}
const cookie='sf_access=qa-access-token; sf_refresh=qa-refresh-token';
const owner=()=>tables.get('scoreflow_organization_accounts')[0];
const cases=[
 ['license activation requires verified account and ignores caller-supplied ownership',async()=>{
  const code='SF-QA-THREE-MONTHS';
  tables.set('scoreflow_license_codes',[{code_hash:context.api.hashSecret(code),plan:'professional',duration_months:3,active:true,expires_at:new Date(Date.now()+90*86400000).toISOString()}]);
  assert.equal((await api('POST','/api/account/license',{code})).status,401);
  assert.equal((await api('POST','/api/account/license',{code},cookie,{Origin:'https://attacker.invalid'})).status,403);
  const result=await api('POST','/api/account/license',{code,ownerId:'attacker'},cookie);
  assert.equal(result.status,200);assert.equal(result.body.durationMonths,3);assert(!JSON.stringify(result).includes(code));
  assert.equal(authCalls.filter(c=>c[1]==='scoreflow_redeem_license').at(-1)[2].p_owner,user.id);
  const session=await api('GET','/api/account/session',null,cookie);assert.equal(session.body.organization,null);assert.equal(session.body.license.status,'active');
  assert.equal((await api('POST','/api/account/license',{code:'SF-QA-INVALID'},cookie)).status,400);
  tables.set('scoreflow_license_codes',[]);
 }],
 ['licensed account email preserves the activation route without including the license code',async()=>{
  const before=providerCalls.length;await api('POST','/api/account/signup',{email:'licensed-buyer@example.invalid',password:'QA-password-123',access:'license'},'',{Origin:'https://scoreflow.dynamiczen.it'});
  assert.equal(providerCalls.length,before+1);const sent=JSON.parse(providerCalls.at(-1).options.body);
  assert.match(sent.text,/access=license/);assert.match(sent.text,/licenza acquistata/);assert(!sent.text.includes('14 giorni'));assert(!sent.text.includes('SF-QA-THREE-MONTHS'));
 }],
 ['athlete recovery is generic and sends only a tenant-bound expiring link',async()=>{
   const a={id:'athlete-recovery-qa',tenant_key:'qa-owner',event_id:'event-qa',email:'athlete@example.invalid',password_hash:context.api.passwordHash('old-password'),profile_json:{firstName:'TEST',attachments:{photo:{name:'test.png'}}}};
   tables.set('scoreflow_athlete_accounts',[a]);const before=providerCalls.length;
   const known=await api('POST','/api/athlete/recover',{tenantKey:a.tenant_key,email:a.email,language:'en'});
   const unknown=await api('POST','/api/athlete/recover',{tenantKey:a.tenant_key,email:'unknown@example.invalid'});
   assert.equal(known.status,202);assert.deepEqual(known.body,unknown.body);
   await new Promise(r=>setImmediate(r));assert.equal(providerCalls.length,before+1);
   const email=JSON.parse(providerCalls.at(-1).options.body);assert.equal(email.to[0],a.email);assert.match(email.subject,/athlete/);assert.match(email.text,/register=qa-owner#athlete-recovery=/);assert.ok(!JSON.stringify(known).includes('token'));
 }],
 ['athlete reset rejects tampered, expired and cross-tenant links without changing credentials',async()=>{
   const a=tables.get('scoreflow_athlete_accounts')[0],old=a.password_hash,t=context.api.athleteRecoveryToken(a);
   for(const [token,tenantKey] of [[t.slice(0,-1)+(t.endsWith('0')?'1':'0'),a.tenant_key],[context.api.athleteRecoveryToken(a,Date.now()-31*60000),a.tenant_key],[t,'another-tenant']]) {
     assert.equal((await api('POST','/api/athlete/reset',{token,tenantKey,password:'new-password'})).status,400);
   }
   assert.equal(a.password_hash,old);
   assert.equal((await api('POST','/api/athlete/reset',{token:t,tenantKey:a.tenant_key,password:'short'})).status,400);
   assert.equal((await api('POST','/api/athlete/reset',{token:t,tenantKey:a.tenant_key,password:'x'.repeat(129)})).status,400);
 }],
 ['athlete recovery rejects cross-site requests and throttles repeated requests',async()=>{
   const body={tenantKey:'qa-owner',email:'rate-athlete@example.invalid'};
   assert.equal((await api('POST','/api/athlete/recover',body,'',{Origin:'https://attacker.invalid'})).status,403);
   for(let i=0;i<6;i++) assert.equal((await api('POST','/api/athlete/recover',body)).status,202);
   assert.equal((await api('POST','/api/athlete/recover',body)).status,429);
 }],
 ['athlete reset is single-use, preserves profile and invalidates old sessions and password',async()=>{
   const a=tables.get('scoreflow_athlete_accounts')[0],profile=clone(a.profile_json),token=context.api.athleteRecoveryToken(a);
   const login=await api('POST','/api/athlete/access',{tenantKey:a.tenant_key,email:a.email,password:'old-password'});assert.equal(login.status,200);assert.match(login.body.token,/^v2\./);
   const oldSession=clone(tables.get('scoreflow_athlete_sessions')[0]);
   tables.get('scoreflow_athlete_sessions').push({...oldSession,id:'legacy-session',token_hash:context.api.hashSecret('legacy'.repeat(12))});
   const reset=await api('POST','/api/athlete/reset',{tenantKey:a.tenant_key,token,password:'replacement-password'});assert.equal(reset.status,200);
   assert.deepEqual(a.profile_json,profile);assert.equal(tables.get('scoreflow_athlete_sessions').length,0);
   assert.equal((await api('POST','/api/athlete/reset',{tenantKey:a.tenant_key,token,password:'replacement-password'})).status,400);
   assert.equal((await api('POST','/api/athlete/access',{tenantKey:a.tenant_key,email:a.email,password:'old-password'})).status,401);
   // A delayed insert from a concurrent old-password login must also fail.
   tables.get('scoreflow_athlete_sessions').push(oldSession);
   assert.equal(await context.api.athleteSession({headers:{authorization:'Bearer '+login.body.token}},supabase),null);
   const newLogin=await api('POST','/api/athlete/access',{tenantKey:a.tenant_key,email:a.email,password:'replacement-password'});assert.equal(newLogin.status,200);
   assert.ok(await context.api.athleteSession({headers:{authorization:'Bearer '+newLogin.body.token}},supabase));
 }],
 ['concurrent athlete resets consume the link only once',async()=>{
   const a=tables.get('scoreflow_athlete_accounts')[0],token=context.api.athleteRecoveryToken(a);
   const results=await Promise.all([1,2].map(i=>api('POST','/api/athlete/reset',{tenantKey:a.tenant_key,token,password:'parallel-password-'+i})));
   assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
 }],

 ['signup accepts an eight-character password and rejects seven characters',async()=>{const before=providerCalls.length;assert.equal((await api('POST','/api/account/signup',{email:'eight@example.invalid',password:'qa-pass8'})).status,200);assert.equal((await api('POST','/api/account/signup',{email:'seven@example.invalid',password:'1234567'})).status,400);assert.equal(providerCalls.length,before+1);providerCalls.length=0;authCalls.length=0;}],
 ['reset accepts eight characters and rejects seven before consuming a recovery token',async()=>{const before=authCalls.length;assert.equal((await api('POST','/api/account/reset',{token:'a'.repeat(64),password:'1234567'})).status,400);assert.equal(authCalls.length,before);assert.equal((await api('POST','/api/account/reset',{token:'a'.repeat(64),password:'qa-pass8'})).status,200);authCalls.length=0;}],

 ['signup rejects passwords shorter than eight characters before generating any link',async()=>{const r=await api('POST','/api/account/signup',{email:user.email,password:'short'});assert.equal(r.status,400);assert.equal(authCalls.length,0);}],
 ['signup sends confirmation through managed provider without exposing token',async()=>{const r=await api('POST','/api/account/signup',{email:user.email,password:'valid-qa-password'});assert.equal(r.status,200);assert.ok(!JSON.stringify(r).includes('a'.repeat(64)));assert.equal(providerCalls.length,1);const mail=JSON.parse(providerCalls[0].options.body);assert.ok(mail.text.includes('/#account=signup&token='));assert.ok(mail.html.includes('<a href='));assert.equal(r.cookies.length,0);}],
 ['wrong login and unconfirmed user cannot establish a session',async()=>{assert.equal((await api('POST','/api/account/login',{email:user.email,password:'wrong'})).status,401);const previous=user.email_confirmed_at;user.email_confirmed_at=null;assert.equal((await api('POST','/api/account/login',{email:user.email,password:'valid-qa-password'})).status,401);user.email_confirmed_at=previous;}],
 ['login sets protected cookies without returning auth tokens in JSON',async()=>{const r=await api('POST','/api/account/login',{email:user.email,password:'valid-qa-password'});assert.equal(r.status,200);assert.equal(r.cookies.length,2);for(const c of r.cookies){assert.match(c,/HttpOnly/);assert.match(c,/SameSite=Lax/);assert.match(c,/Secure/);}assert.ok(!JSON.stringify(r.body).includes(session.access_token));}],
 ['cross-site login and writes are rejected',async()=>{assert.equal((await api('POST','/api/account/login',{email:user.email,password:'valid-qa-password'},'',{Origin:'https://attacker.invalid'})).status,403);assert.equal((await api('POST','/api/tenants',{},cookie,{'Sec-Fetch-Site':'cross-site'})).status,403);}],
 ['confirmation only accepts valid one-time hash',async()=>{assert.equal((await api('POST','/api/account/verify',{token:'bad'})).status,400);const r=await api('POST','/api/account/verify',{token:'a'.repeat(64)});assert.equal(r.status,200);assert.equal(r.cookies.length,2);}],
 ['recovery response does not disclose unknown account',async()=>{const known=await api('POST','/api/account/recover',{email:user.email});const unknown=await api('POST','/api/account/recover',{email:'missing@example.invalid'});assert.equal(known.status,unknown.status);assert.deepEqual(known.body,unknown.body);}],
 ['password reset verifies recovery hash, updates password and revokes other sessions',async()=>{const r=await api('POST','/api/account/reset',{token:'a'.repeat(64),password:'replacement-qa-password'});assert.equal(r.status,200);assert.ok(authCalls.some(x=>x[0]==='verify'&&x[1].type==='recovery'));assert.ok(authCalls.some(x=>x[0]==='update'));assert.ok(authCalls.some(x=>x[0]==='signOut'&&x[1].scope==='others'));}],
 ['session returns no account while signed out and refreshes expired access',async()=>{assert.equal((await api('GET','/api/account/session')).body.user,null);const r=await api('GET','/api/account/session',null,'sf_refresh=qa-refresh-token');assert.equal(r.status,200);assert.equal(r.body.user.email,user.email);assert.equal(r.cookies.length,2);}],
 ['new organization requires an account rather than a local key',async()=>{const r=await api('POST','/api/tenants',{tenantKey:'qa-new',secret:'b'.repeat(48),state:{events:[]}});assert.equal(r.status,401);}],
 ['owner can restore organization; local key cannot open account-owned data',async()=>{
 tables.set('scoreflow_tenants',[{tenant_key:'qa-owner',secret_hash:'not-a-browser-key',revision:1,state_json:{id:'qa',events:[{id:'event-qa'}]}}]);
 tables.set('scoreflow_organization_accounts',[{tenant_key:'qa-owner',owner_id:user.id,trial_started_at:new Date().toISOString(),trial_ends_at:new Date(Date.now()+86400000).toISOString(),email_attempts:0}]);
 const r=await api('GET','/api/account/session',null,cookie);assert.equal(r.body.organization.tenantKey,'qa-owner');assert.equal(r.body.organization.entitlements.limits.athletes,6);assert.ok(!JSON.stringify(r).includes('not-a-browser-key'));
 assert.equal((await api('GET','/api/tenants/qa-owner/state',null,'',{'X-ScoreFlow-Key':'b'.repeat(48)})).status,401);
 assert.equal((await api('GET','/api/tenants/qa-owner/state',null,cookie)).status,200);
 }],
 ['another organizer cannot read or change owner data',async()=>{const id=user.id;user.id='other-organizer';assert.equal((await api('GET','/api/tenants/qa-owner/state',null,cookie)).status,401);user.id=id;}],
 ['expired trial permits reads but blocks updates and test sends',async()=>{owner().trial_ends_at=new Date(Date.now()-10000).toISOString();assert.equal((await api('GET','/api/tenants/qa-owner/state',null,cookie)).status,200);assert.equal((await api('PUT','/api/tenants/qa-owner/state',{state:{},revision:1},cookie)).status,403);assert.equal((await api('POST','/api/tenants/qa-owner/email-settings/test',{to:'qa@example.invalid'},cookie)).status,403);}],
 ['expired owner can still request a signed download link',async()=>{objects.set('scoreflow-files/qa-owner/file.pdf',Buffer.from('qa'));const r=await api('POST','/api/tenants/qa-owner/files/sign',{path:'qa-owner/file.pdf'},cookie);assert.equal(r.status,200);}],
 ['trial quota caps concurrent delivery attempts before provider calls',async()=>{owner().trial_ends_at=new Date(Date.now()+86400000).toISOString();const before=providerCalls.length;const result=await Promise.all(Array.from({length:15},(_,i)=>context.api.deliverNotification('qa@example.invalid',{id:'quota-'+i,subject:'QA',message:'QA'},{},{trial:true,tenantKey:'qa-owner',apiKey:'re_MOCK_ONLY',from:'sender@example.invalid'})));assert.equal(result.filter(x=>x.deliveryStatus==='sent').length,10);assert.equal(providerCalls.length-before,10);}],
 ['server files and encoded traversal cannot be downloaded',async()=>{for(const path of ['/server.js','/db.js','/scripts/license-service.js','/scripts/shop-licenses.js','/scripts/create-license.js','/scripts/extract-regulation.cjs','/package.json','/trial-schema.sql','/assets/../server.js','/assets/%2e%2e/server.js'])assert.equal(context.api.resolvePublicFile(path),null);assert.ok(context.api.resolvePublicFile('/app.js'));}],
 ['FAC minor signup and final Duo approval enforce a reference per member over HTTP',async()=>{
  const tenantKey='freestyle-academy-asd-cc67c735', eventId='qa-fac-event';
  const event={id:eventId,startsAt:'2027-04-17',endsAt:'2027-04-18',disciplines:['Cerchio'],categories:[{id:'duo',name:'Duo',discipline:'Cerchio'}],registration:{enabled:true,preRegistrationOpensAt:new Date(Date.now()-86400000).toISOString(),preRegistrationClosesAt:new Date(Date.now()+86400000).toISOString(),registrationClosesAt:new Date(Date.now()+172800000).toISOString()}};
  tables.get('scoreflow_tenants').push({tenant_key:tenantKey,state_json:{events:[event]},revision:1});
  tables.get('scoreflow_organization_accounts').push({tenant_key:tenantKey,owner_id:user.id,trial_ends_at:event.registration.registrationClosesAt});
  const athlete={firstName:'QA',lastName:'FAC',birthDate:`${new Date().getUTCFullYear()-16}-01-01`,discipline:'Cerchio',categoryId:'duo',privacyAccepted:true};
  const enroll=(email,profile)=>api('POST','/api/athlete/enroll',{tenantKey,email:email+'@example.invalid',password:'QA-fac-only-123',profile});
  assert.equal((await enroll('no-ref',athlete)).body.error,'minor-reference-required');
  assert.equal((await enroll('lead',{...athlete,coachName:'QA coach'})).status,201);
  const accounts=tables.get('scoreflow_athlete_accounts'),lead=accounts.find(a=>a.email==='lead@example.invalid');
  assert.equal((await enroll('partner',{...athlete,duoJoinCode:lead.profile_json.duoCode})).body.error,'minor-reference-required');
  assert.equal((await enroll('partner',{...athlete,schoolName:'QA school',duoJoinCode:lead.profile_json.duoCode})).status,201);
  const partner=accounts.find(a=>a.email==='partner@example.invalid');
  partner.profile_json.schoolName=''; // A legacy/incomplete entry can still be in the archive or import.
  partner.profile_json.attachments={photo:{}};
  Object.assign(lead.profile_json,{attachments:{entryVideo:{cloudPath:'test-video'},photo:{},medicalCertificate:{},music:{}},review:{videoStatus:'pending',paymentStatus:'received',paymentAmountCents:10000}});
  const review=(row,action,fields={})=>api('POST',`/api/tenants/${tenantKey}/registrations`,{registrationId:row.id,athleteId:row.profile_json.id,action,...fields},cookie);
  assert.equal((await review(lead,'approve-video',{entryVideoPath:'outdated-video'})).body.error,'registration-changed');
  const mailCount=providerCalls.length;
  const video=await review(lead,'approve-video',{entryVideoPath:'test-video'});
  assert.equal(video.status,200);
  assert.equal(video.body.registration.profile.review.videoStatus,'approved');
  assert.equal(video.body.registration.profile.review.paymentAmountCents,10000);
  assert.equal(providerCalls.length,mailCount);
  const blocked=await review(lead,'approve-roster');
  assert.equal(blocked.status,409);assert.match(blocked.body.message,/riferimento del secondo atleta/);
  assert.equal((await review(partner,'save-reference',{schoolName:'QA school'})).status,200);
  assert.match((await review(lead,'approve-roster')).body.message,/certificato del secondo atleta/);
  assert.equal((await review(partner,'set-certificate-exemption',{exempt:true})).status,200);
  assert.ok(partner.profile_json.review.medicalCertificateExemptAt);
  const paidReview=structuredClone(lead.profile_json.review);
  lead.profile_json.review.paymentStatus='pending';
  const unpaid=await review(lead,'approve-roster');
  assert.equal(unpaid.status,409);assert.match(unpaid.body.message,/pagamento/);
  lead.profile_json.review=paidReview;
  const approved=await review(lead,'approve-roster');
  assert.equal(approved.status,200);assert.equal(approved.body.registration.profile.review.status,'roster-approved');
  assert.equal(approved.body.registration.partnerName,'QA FAC');
 }],
 ['logout clears both session cookies',async()=>{const r=await api('POST','/api/account/logout',{},cookie);assert.equal(r.status,200);assert.ok(r.cookies.every(x=>x.includes('Max-Age=0')));}],
 ['repeated login attempts are rate limited',async()=>{for(let i=0;i<7;i++)await api('POST','/api/account/login',{email:'rate@example.invalid',password:'wrong'});assert.equal((await api('POST','/api/account/login',{email:'rate@example.invalid',password:'wrong'})).status,429);}]
];
(async()=>{const server=context.api.server;try{if(!server.listening)await once(server,'listening');origin='http://127.0.0.1:'+server.address().port;let failed=0;for(const[name,run]of cases){try{await run();console.log('PASS '+name);}catch(e){failed++;console.log('FAIL '+name+': '+e.stack);}}console.log(JSON.stringify({passed:cases.length-failed,failed}));process.exitCode=failed?1:0;}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});

