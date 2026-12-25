import {randomBytes,randomUUID} from 'node:crypto';
import {Client} from 'pg';
import {normalizeScoutingNote,serializeScoutingNote} from './scouting-notes.js';
import {normalizeTimer,normalizeTimerAdjustment,normalizeTimerEdit,normalizeTimerSound,normalizeCrafting,normalizeServer,serializeTimer,serializeServer,serializeCraft} from './tribe-logic.js';

// Every stream is bound to its authenticated tribe. Never broadcast other tribes' events.
const clients=new Map();
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const send=(res,event,data)=>res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

export function parseTribeEvent(raw){
 let event;try{event=JSON.parse(raw);}catch{return null;}
 if(!event||typeof event.tribeId!=='string'||typeof event.topic!=='string')return null;
 if(!UUID.test(event.tribeId)||!['timers','timer-sounds','crafting','servers','resource-pins'].includes(event.topic))return null;
 return {tribeId:event.tribeId,topic:event.topic};
}

export async function initializeTribeTables(pool){
 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_timers (
   id UUID PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL,
   created_ms BIGINT NOT NULL, end_ms BIGINT NOT NULL,
   created_by UUID REFERENCES members(id) ON DELETE SET NULL
 )`);
 await pool.query(`CREATE TABLE IF NOT EXISTS member_timer_sounds (
   member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
   timer_id UUID NOT NULL REFERENCES tribe_timers(id) ON DELETE CASCADE,
   enabled BOOLEAN NOT NULL DEFAULT TRUE,
   PRIMARY KEY(member_id,timer_id)
 )`);
 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_crafting (
   name TEXT PRIMARY KEY, quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
   updated_by UUID REFERENCES members(id) ON DELETE SET NULL,
   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 )`);
 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_servers (
   id UUID PRIMARY KEY, server_key TEXT UNIQUE NOT NULL,
   map TEXT NOT NULL,name TEXT NOT NULL,status TEXT NOT NULL,notes TEXT NOT NULL,
   updated_ms BIGINT NOT NULL,
   updated_by UUID REFERENCES members(id) ON DELETE SET NULL
 )`);
 await pool.query('CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_timers_v2 (
   id UUID PRIMARY KEY, tribe_id UUID NOT NULL REFERENCES tribes(id),
   name TEXT NOT NULL,type TEXT NOT NULL,created_ms BIGINT NOT NULL,end_ms BIGINT NOT NULL,
   created_by UUID REFERENCES members(id) ON DELETE SET NULL
 )`);
 await pool.query('CREATE INDEX IF NOT EXISTS tribe_timers_v2_by_tribe ON tribe_timers_v2(tribe_id,end_ms)');
 await pool.query(`CREATE TABLE IF NOT EXISTS member_timer_sounds_v2 (
   member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
   timer_id UUID NOT NULL REFERENCES tribe_timers_v2(id) ON DELETE CASCADE,
   enabled BOOLEAN NOT NULL DEFAULT TRUE,PRIMARY KEY(member_id,timer_id)
 )`);
 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_crafting_v2 (
   tribe_id UUID NOT NULL REFERENCES tribes(id),name TEXT NOT NULL,
   quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 1000000),
   updated_by UUID REFERENCES members(id) ON DELETE SET NULL,
   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(tribe_id,name)
 )`);
 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_servers_v2 (
   id UUID PRIMARY KEY,tribe_id UUID NOT NULL REFERENCES tribes(id),
   server_key TEXT NOT NULL,map TEXT NOT NULL,name TEXT NOT NULL,status TEXT NOT NULL,
   notes TEXT NOT NULL,updated_ms BIGINT NOT NULL,
   updated_by UUID REFERENCES members(id) ON DELETE SET NULL,UNIQUE(tribe_id,server_key)
 )`);

 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_scouting_notes (
   id UUID PRIMARY KEY, tribe_id UUID NOT NULL REFERENCES tribes(id) ON DELETE CASCADE,
   server_id UUID NOT NULL REFERENCES tribe_servers_v2(id) ON DELETE CASCADE,
   type TEXT NOT NULL CHECK(type IN ('Major Tribe','Dangerous Area','General Intel')),
   text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 1500),
   created_ms BIGINT NOT NULL,updated_by UUID REFERENCES members(id) ON DELETE SET NULL
 )`);
 await pool.query('CREATE INDEX IF NOT EXISTS tribe_scouting_notes_server ON tribe_scouting_notes(tribe_id,server_id,created_ms)');
 await pool.query(`CREATE TABLE IF NOT EXISTS tribe_resource_pins (
  id UUID PRIMARY KEY,tribe_id UUID NOT NULL REFERENCES tribes(id) ON DELETE CASCADE,
  map TEXT NOT NULL,resource TEXT NOT NULL,title TEXT NOT NULL,
  latitude NUMERIC(5,2) NOT NULL CHECK(latitude BETWEEN 0 AND 100),
  longitude NUMERIC(5,2) NOT NULL CHECK(longitude BETWEEN 0 AND 100),
  note TEXT NOT NULL DEFAULT '',created_by UUID REFERENCES members(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 )`);
 await pool.query('CREATE INDEX IF NOT EXISTS tribe_resource_pins_by_map ON tribe_resource_pins(tribe_id,map,created_at)');


 // Import the old shared server snapshot exactly once; repeated deploys never resurrect deleted entries.
 const client=await pool.connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(728312)');
  const marker=await client.query("SELECT key FROM schema_meta WHERE key='migrate-servers-live-v1'");
  if(!marker.rows.length){
   const old=await client.query("SELECT data FROM tribe_state WHERE name='servers'");
   const legacy=old.rows[0]?.data?.servers||[];
   if(Array.isArray(legacy))for(const entry of legacy){
    let data;try{data=normalizeServer(entry);}catch{continue;}
    const id=UUID.test(entry.id||'')?entry.id:randomUUID();
    await client.query(`INSERT INTO tribe_servers(id,server_key,map,name,status,notes,updated_ms)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(server_key) DO NOTHING`,
      [id,data.serverKey,data.map,data.name,data.status,data.notes,Number(entry.updated)||Date.now()]);
   }
   await client.query("INSERT INTO schema_meta(key) VALUES('migrate-servers-live-v1')");
  }
   const v2=await client.query("SELECT key FROM schema_meta WHERE key='migrate-tribes-v2'");
   if(!v2.rows.length){
    const {rows}=await client.query('SELECT id FROM tribes WHERE legacy=TRUE LIMIT 1');
    if(!rows.length)throw new Error('Original tribe migration record missing.');
    const tribeId=rows[0].id;
    await client.query(`INSERT INTO tribe_timers_v2(id,tribe_id,name,type,created_ms,end_ms,created_by)
       SELECT id,$1,name,type,created_ms,end_ms,created_by FROM tribe_timers WHERE TRUE ON CONFLICT(id) DO NOTHING`,[tribeId]);
    await client.query(`INSERT INTO member_timer_sounds_v2(member_id,timer_id,enabled)
       SELECT m.member_id,m.timer_id,m.enabled FROM member_timer_sounds m
       WHERE EXISTS(SELECT 1 FROM tribe_timers_v2 t WHERE t.id=m.timer_id)
       ON CONFLICT(member_id,timer_id) DO NOTHING`);
    await client.query(`INSERT INTO tribe_crafting_v2(tribe_id,name,quantity,updated_by,updated_at)
       SELECT $1,name,quantity,updated_by,updated_at FROM tribe_crafting WHERE TRUE
       ON CONFLICT(tribe_id,name) DO NOTHING`,[tribeId]);
    await client.query(`INSERT INTO tribe_servers_v2(id,tribe_id,server_key,map,name,status,notes,updated_ms,updated_by)
       SELECT id,$1,server_key,map,name,status,notes,updated_ms,updated_by FROM tribe_servers WHERE TRUE
       ON CONFLICT(id) DO NOTHING`,[tribeId]);
    await client.query(`INSERT INTO tribe_server_snapshots(tribe_id,data,version,updated_at)
       SELECT $1,data,version,updated_at FROM tribe_state WHERE name='servers'
       ON CONFLICT(tribe_id) DO NOTHING`,[tribeId]);
    await client.query("INSERT INTO schema_meta(key) VALUES('migrate-tribes-v2')");
   }
   await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}

export async function startTribeBroadcast(databaseUrl){
 let reconnectTimer=null;
 async function connect(){
  const listener=new Client({connectionString:databaseUrl});
  listener.on('notification',message=>{
   if(message.channel!=='tribe_updates')return;
   const event=parseTribeEvent(message.payload);
   if(!event)return;
   for(const [res,tribeId] of clients){
    if(tribeId!==event.tribeId)continue;
    try{send(res,'tribe',{topic:event.topic});}catch{clients.delete(res);}
   }
  });
  listener.on('error',error=>console.error('Tribe live listener error:',error.code||error.message));
  listener.on('end',()=>{if(!reconnectTimer)reconnectTimer=setTimeout(()=>{reconnectTimer=null;void connect();},2500);});
  try{await listener.connect();await listener.query('LISTEN tribe_updates');console.info('Tribe live events connected');}
  catch(error){console.error('Tribe live listener unavailable:',error.code||error.message);await listener.end().catch(()=>{});if(!reconnectTimer)reconnectTimer=setTimeout(()=>{reconnectTimer=null;void connect();},2500);}
 }
 await connect();
}

async function notify(pool,tribeId,topic){await pool.query('SELECT pg_notify($1,$2)',['tribe_updates',JSON.stringify({tribeId,topic})]);}
function bad(message){throw Object.assign(new Error(message),{status:400});}
function validated(fn,input){try{return fn(input);}catch(e){bad(e.message);}}
function listOf(rows,serializer){return rows.map(serializer);}

export async function handleTribe(req,res,options){
 const {pool,authorize,bodyJson,json}=options;
 const path=new URL(req.url,'http://localhost').pathname;
 const method=req.method;
 if(path==='/api/v1/events'&&method==='GET'){
  const user=await authorize(req);
  res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
  send(res,'connected',{ok:true});clients.set(res,user.tribe_id);
  const heartbeat=setInterval(()=>{if(!res.writableEnded)res.write(': heartbeat\n\n');},20000);
  res.on('close',()=>{clients.delete(res);clearInterval(heartbeat);});
  return true;
 }
 if(!path.startsWith('/api/v1/tribe/'))return false;
 const user=await authorize(req);

 if(path==='/api/v1/tribe/members'&&method==='GET'){
  if(user.role!=='owner')throw Object.assign(new Error('Only the tribe owner can manage members.'),{status:403});
  const {rows}=await pool.query(`SELECT id,email,display_name,role,created_at FROM members
    WHERE tribe_id=$1 ORDER BY CASE WHEN role='owner' THEN 0 ELSE 1 END,created_at ASC,id ASC`,[user.tribe_id]);
  json(res,200,{members:rows.map(row=>({id:row.id,email:row.email,displayName:row.display_name,role:row.role,createdAt:row.created_at}))});return true;
 }
 if(path==='/api/v1/tribe/invite'&&method==='POST'){
  if(user.role!=='owner')throw Object.assign(new Error('Only the tribe owner can regenerate the invite code.'),{status:403});
  const inviteCode='TRIBE-'+randomBytes(16).toString('hex').toUpperCase();
  const {rows}=await pool.query('UPDATE tribes SET invite_code=$1 WHERE id=$2 AND owner_member_id=$3 RETURNING invite_code',[inviteCode,user.tribe_id,user.id]);
  if(!rows.length)throw Object.assign(new Error('Tribe ownership could not be verified.'),{status:403});
  json(res,200,{inviteCode:rows[0].invite_code});return true;
 }
 const memberMatch=/^\/api\/v1\/tribe\/members\/([a-f0-9-]{36})$/i.exec(path);
 if(method==='DELETE'&&memberMatch){
  if(user.role!=='owner')throw Object.assign(new Error('Only the tribe owner can remove members.'),{status:403});
  const memberId=memberMatch[1];if(!UUID.test(memberId))bad('Invalid member ID.');
  if(memberId===user.id)throw Object.assign(new Error('The tribe owner cannot remove their own account.'),{status:400});
  const {rows}=await pool.query(`DELETE FROM members WHERE id=$1 AND tribe_id=$2 AND role<>'owner' RETURNING id`,[memberId,user.tribe_id]);
  if(!rows.length)throw Object.assign(new Error('Member not found in your tribe.'),{status:404});
  json(res,200,{ok:true,memberId});return true;
 }


 if(path==='/api/v1/tribe/resource-pins'){
  if(method==='GET'){
   const mapFilter=new URL(req.url,'http://localhost').searchParams.get('map');
   const values=[user.tribe_id];let where='p.tribe_id=$1';
   if(mapFilter){if(mapFilter.length>60)bad('Invalid map.');values.push(mapFilter);where+=' AND p.map=$2';}
   const {rows}=await pool.query(`SELECT p.*,c.display_name AS creator_name,u.display_name AS editor_name
    FROM tribe_resource_pins p LEFT JOIN members c ON c.id=p.created_by
    LEFT JOIN members u ON u.id=p.updated_by WHERE ${where} ORDER BY p.created_at,p.id`,values);
   json(res,200,{pins:rows.map(p=>({id:p.id,map:p.map,resource:p.resource,title:p.title,lat:Number(p.latitude),lon:Number(p.longitude),note:p.note,createdBy:p.created_by,creatorName:p.creator_name||'Former member',updatedBy:p.updated_by,editorName:p.editor_name||'Former member',createdAt:p.created_at,updatedAt:p.updated_at,canEdit:p.created_by===user.id||user.role==='owner'}))});return true;
  }
  if(method==='POST'){
   const input=await bodyJson(req);
   const map=String(input.map||'').trim(),resource=String(input.resource||'').trim();
   const title=String(input.title||'').trim(),note=String(input.note||'').trim();
   const lat=Number(input.lat),lon=Number(input.lon);
   if(!map||map.length>60||!resource||resource.length>80)bad('Choose a valid map and resource category.');
   if(!title||title.length>60)bad('Pin name must be 1–60 characters.');
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<0||lat>100||lon<0||lon>100)bad('GPS coordinates must be between 0 and 100.');
   if(note.length>180)bad('Scouting note must be 180 characters or fewer.');
   const id=randomUUID();
   await pool.query(`INSERT INTO tribe_resource_pins(id,tribe_id,map,resource,title,latitude,longitude,note,created_by,updated_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,[id,user.tribe_id,map,resource,title,Math.round(lat*10)/10,Math.round(lon*10)/10,note,user.id]);
   await notify(pool,user.tribe_id,'resource-pins');json(res,201,{ok:true,id});return true;
  }
 }
 const resourcePinMatch=/^\\/api\\/v1\\/tribe\\/resource-pins\\/([a-f0-9-]{36})$/i.exec(path);
 if(resourcePinMatch&&(method==='PUT'||method==='DELETE')){
  const id=resourcePinMatch[1];if(!UUID.test(id))bad('Invalid pin ID.');
  const found=await pool.query('SELECT id,created_by FROM tribe_resource_pins WHERE id=$1 AND tribe_id=$2',[id,user.tribe_id]);
  if(!found.rows.length)throw Object.assign(new Error('Pin not found in your tribe.'),{status:404});
  if(found.rows[0].created_by!==user.id&&user.role!=='owner')throw Object.assign(new Error('You can only edit or delete pins you created. Tribe owners can manage every shared pin.'),{status:403});
  if(method==='DELETE'){
   await pool.query('DELETE FROM tribe_resource_pins WHERE id=$1 AND tribe_id=$2',[id,user.tribe_id]);
   await notify(pool,user.tribe_id,'resource-pins');json(res,200,{ok:true});return true;
  }
  const input=await bodyJson(req),map=String(input.map||'').trim(),resource=String(input.resource||'').trim(),title=String(input.title||'').trim(),note=String(input.note||'').trim(),lat=Number(input.lat),lon=Number(input.lon);
  if(!map||map.length>60||!resource||resource.length>80||!title||title.length>60)bad('Map, resource, and a 1–60 character pin name are required.');
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<0||lat>100||lon<0||lon>100)bad('GPS coordinates must be between 0 and 100.');
  if(note.length>180)bad('Scouting note must be 180 characters or fewer.');
  await pool.query(`UPDATE tribe_resource_pins SET map=$3,resource=$4,title=$5,latitude=$6,longitude=$7,note=$8,updated_by=$9,updated_at=NOW() WHERE id=$1 AND tribe_id=$2`,[id,user.tribe_id,map,resource,title,Math.round(lat*10)/10,Math.round(lon*10)/10,note,user.id]);
  await notify(pool,user.tribe_id,'resource-pins');json(res,200,{ok:true});return true;
 }

 if(path==='/api/v1/tribe/timers'){
  if(method==='GET'){
   const {rows}=await pool.query(`SELECT t.*,m.display_name FROM tribe_timers_v2 t LEFT JOIN members m ON m.id=t.created_by
     WHERE t.tribe_id=$1 ORDER BY t.end_ms ASC LIMIT 1000`,[user.tribe_id]);
   return json(res,200,{timers:listOf(rows,serializeTimer),serverTime:Date.now()})||true;
  }
  if(method==='POST'){
   const input=await bodyJson(req),timer=validated(normalizeTimer,input),id=randomUUID();
   const soundEnabled=input.soundEnabledForCreator===undefined?true:validated(normalizeTimerSound,{enabled:input.soundEnabledForCreator}).enabled;
   const client=await pool.connect();let row;
   try{
    await client.query('BEGIN');
    const {rows}=await client.query(`INSERT INTO tribe_timers_v2(id,tribe_id,name,type,created_ms,end_ms,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[id,user.tribe_id,timer.name,timer.type,timer.created,timer.end,user.id]);
    row=rows[0];
    if(!soundEnabled)await client.query('INSERT INTO member_timer_sounds_v2(member_id,timer_id,enabled) VALUES($1,$2,FALSE)',[user.id,id]);
    await client.query('COMMIT');
   }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
   await notify(pool,user.tribe_id,'timers');
   if(!soundEnabled)await notify(pool,user.tribe_id,'timer-sounds');
   json(res,201,{timer:serializeTimer({...row,display_name:user.display_name})});return true;
  }
 }
 if(path==='/api/v1/tribe/timers/sounds'&&method==='GET'){
  const {rows}=await pool.query(`SELECT s.timer_id,s.enabled FROM member_timer_sounds_v2 s
    JOIN tribe_timers_v2 t ON t.id=s.timer_id WHERE s.member_id=$1 AND t.tribe_id=$2`,[user.id,user.tribe_id]);
  json(res,200,{sounds:Object.fromEntries(rows.map(row=>[row.timer_id,row.enabled]))});return true;
 }
 const soundMatch=/^\/api\/v1\/tribe\/timers\/([a-f0-9-]{36})\/sound$/i.exec(path);
 if(method==='PUT'&&soundMatch){
  if(!UUID.test(soundMatch[1]))bad('Invalid timer ID.');
  const {enabled}=validated(normalizeTimerSound,await bodyJson(req));
  const {rows}=await pool.query(`INSERT INTO member_timer_sounds_v2(member_id,timer_id,enabled)
    SELECT $1,$2,$3 FROM tribe_timers_v2 WHERE id=$2 AND tribe_id=$4
    ON CONFLICT(member_id,timer_id) DO UPDATE SET enabled=EXCLUDED.enabled
    RETURNING timer_id,enabled`,[user.id,soundMatch[1],enabled,user.tribe_id]);
  if(!rows.length)throw Object.assign(new Error('This timer has been removed.'),{status:404});
  await notify(pool,user.tribe_id,'timer-sounds');json(res,200,{timerId:rows[0].timer_id,enabled:rows[0].enabled});return true;
 }
 const timerMatch=/^\/api\/v1\/tribe\/timers\/([a-f0-9-]{36})$/i.exec(path);
 if(method==='PUT'&&timerMatch){
  if(!UUID.test(timerMatch[1]))bad('Invalid timer ID.');
  const input=await bodyJson(req);
  if(input?.mode){
   const edit=validated(normalizeTimerEdit,input);
   const client=await pool.connect();let row;
   try{
    await client.query('BEGIN');
    const found=await client.query('SELECT * FROM tribe_timers_v2 WHERE id=$1 AND tribe_id=$2 FOR UPDATE',[timerMatch[1],user.tribe_id]);
    if(!found.rows.length)throw Object.assign(new Error('Timer not found.'),{status:404});
    const previous=found.rows[0],now=Date.now();
    if(Number(previous.end_ms)!==edit.expectedEnd)throw Object.assign(new Error('Timer changed on another device. Refresh before saving.'),{status:409});
    if(Number(previous.end_ms)<=now&&!edit.reopen)throw Object.assign(new Error('Completed timers require explicit reopen confirmation.'),{status:409});
    const delta=Math.round(edit.minutes*60000);
    const created=edit.reopen&&Number(previous.end_ms)<=now?now:Number(previous.created_ms);
    const end=edit.mode==='total'?created+delta:edit.mode==='extend'?Math.max(now,Number(previous.end_ms))+delta:now+delta;
    if(end<=now&&!edit.reopen)throw Object.assign(new Error('New duration has already completed. Choose more time.'),{status:400});
    const updated=await client.query('UPDATE tribe_timers_v2 SET name=$1,type=$2,created_ms=$3,end_ms=$4 WHERE id=$5 AND tribe_id=$6 RETURNING *',[edit.name,edit.type,created,end,timerMatch[1],user.tribe_id]);
    row=updated.rows[0];
    await client.query('COMMIT');
   }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
   await notify(pool,user.tribe_id,'timers');
   json(res,200,{timer:serializeTimer({...row,display_name:user.display_name})});return true;
  }
  const adjustment=validated(normalizeTimerAdjustment,input);
  const client=await pool.connect();let row;
  try{
   await client.query('BEGIN');
   const found=await client.query('SELECT * FROM tribe_timers_v2 WHERE id=$1 AND tribe_id=$2 FOR UPDATE',[timerMatch[1],user.tribe_id]);
   if(!found.rows.length)throw Object.assign(new Error('Timer not found.'),{status:404});
   const previous=found.rows[0];
   if(Number(previous.end_ms)!==adjustment.expectedEnd)throw Object.assign(new Error('Timer changed on another device. Refresh before saving.'),{status:409});
   const now=Date.now();
   const duration=Math.max(1000,Number(previous.end_ms)-Number(previous.created_ms));
   const remaining=Math.round(adjustment.remainingMinutes*60000);
   const elapsed=Math.max(0,duration-Math.min(duration,remaining));
   const updated=await client.query('UPDATE tribe_timers_v2 SET created_ms=$1,end_ms=$2 WHERE id=$3 AND tribe_id=$4 RETURNING *',[now-elapsed,now+remaining,timerMatch[1],user.tribe_id]);
   row=updated.rows[0];
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  await notify(pool,user.tribe_id,'timers');
  json(res,200,{timer:serializeTimer({...row,display_name:user.display_name})});return true;
 }
 if(method==='DELETE'&&timerMatch){
  if(!UUID.test(timerMatch[1]))bad('Invalid timer ID.');
  await pool.query('DELETE FROM tribe_timers_v2 WHERE id=$1 AND tribe_id=$2',[timerMatch[1],user.tribe_id]);
  await notify(pool,user.tribe_id,'timers');json(res,200,{ok:true});return true;
 }

 if(path==='/api/v1/tribe/crafting'){
  if(method==='GET'){
   const {rows}=await pool.query(`SELECT c.*,m.display_name FROM tribe_crafting_v2 c LEFT JOIN members m ON m.id=c.updated_by
     WHERE c.tribe_id=$1 ORDER BY c.name`,[user.tribe_id]);
   json(res,200,{items:listOf(rows,serializeCraft)});return true;
  }
  if(method==='POST'||method==='PUT'){
   const input=await bodyJson(req);
   const item=validated(normalizeCrafting,input);
   if(method==='POST'){
    await pool.query(`INSERT INTO tribe_crafting_v2(tribe_id,name,quantity,updated_by) VALUES($1,$2,$3,$4)
     ON CONFLICT(tribe_id,name) DO UPDATE SET quantity=tribe_crafting_v2.quantity+EXCLUDED.quantity,
     updated_by=$4,updated_at=NOW()`,[user.tribe_id,item.name,item.quantity,user.id]);
   }else{
     const expected=Number(input.expectedQuantity);
     if(!Number.isSafeInteger(expected)||expected<0||expected>1000000)bad('Invalid previous quantity. Refresh and retry.');
     const result=expected===0
       ?await pool.query(`INSERT INTO tribe_crafting_v2(tribe_id,name,quantity,updated_by)
         VALUES($1,$2,$3,$4) ON CONFLICT(tribe_id,name) DO NOTHING RETURNING name`,
         [user.tribe_id,item.name,item.quantity,user.id])
       :await pool.query(`UPDATE tribe_crafting_v2 SET quantity=$3,updated_by=$4,updated_at=NOW()
         WHERE tribe_id=$1 AND name=$2 AND quantity=$5 RETURNING name`,
         [user.tribe_id,item.name,item.quantity,user.id,expected]);
     if(!result.rows.length)throw Object.assign(new Error('Another member changed this quantity. Refresh and retry.'),{status:409});
   }
   await notify(pool,user.tribe_id,'crafting');json(res,200,{ok:true});return true;
  }
  if(method==='DELETE'){
   await pool.query('DELETE FROM tribe_crafting_v2 WHERE tribe_id=$1',[user.tribe_id]);await notify(pool,user.tribe_id,'crafting');json(res,200,{ok:true});return true;
  }
 }
 if(method==='DELETE'&&path.startsWith('/api/v1/tribe/crafting/')){
  let name;try{name=decodeURIComponent(path.slice('/api/v1/tribe/crafting/'.length));}catch{bad('Invalid recipe name.');}
  if(!name||name.length>160)bad('Invalid recipe name.');
  await pool.query('DELETE FROM tribe_crafting_v2 WHERE tribe_id=$1 AND name=$2',[user.tribe_id,name]);
  await notify(pool,user.tribe_id,'crafting');json(res,200,{ok:true});return true;
 }

 if(path==='/api/v1/tribe/servers/live'){
  if(method==='GET'){
   const {rows}=await pool.query(`SELECT s.*,m.display_name FROM tribe_servers_v2 s LEFT JOIN members m ON m.id=s.updated_by
     WHERE s.tribe_id=$1 ORDER BY s.updated_ms DESC`,[user.tribe_id]);
   const {rows:noteRows}=await pool.query(`SELECT n.*,m.display_name FROM tribe_scouting_notes n
     LEFT JOIN members m ON m.id=n.updated_by WHERE n.tribe_id=$1 ORDER BY n.created_ms ASC,n.id ASC`,[user.tribe_id]);
   const byServer=new Map();for(const note of noteRows){const list=byServer.get(note.server_id)||[];list.push(serializeScoutingNote(note));byServer.set(note.server_id,list);}
   json(res,200,{servers:rows.map(row=>({...serializeServer(row),scoutingNotes:byServer.get(row.id)||[]}))});return true;
  }
  if(method==='POST'){
   const input=validated(normalizeServer,await bodyJson(req));const id=randomUUID();
   await pool.query(`INSERT INTO tribe_servers_v2(id,tribe_id,server_key,map,name,status,notes,updated_ms,updated_by)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(tribe_id,server_key) DO UPDATE SET
     status=EXCLUDED.status,notes=EXCLUDED.notes,updated_ms=EXCLUDED.updated_ms,updated_by=EXCLUDED.updated_by`,
     [id,user.tribe_id,input.serverKey,input.map,input.name,input.status,input.notes,Date.now(),user.id]);
   await notify(pool,user.tribe_id,'servers');json(res,200,{ok:true});return true;
  }
 }
 const noteCollection=/^\/api\/v1\/tribe\/servers\/live\/([a-f0-9-]{36})\/notes$/i.exec(path);
 if(noteCollection&&method==='POST'){
  const serverId=noteCollection[1];if(!UUID.test(serverId))bad('Invalid server ID.');
  const input=validated(normalizeScoutingNote,await bodyJson(req));
  const id=randomUUID();
  const result=await pool.query(`INSERT INTO tribe_scouting_notes(id,tribe_id,server_id,type,text,created_ms,updated_by)
    SELECT $1,$2,s.id,$4,$5,$6,$7 FROM tribe_servers_v2 s WHERE s.id=$3 AND s.tribe_id=$2
    RETURNING id`,[id,user.tribe_id,serverId,input.type,input.text,Date.now(),user.id]);
  if(!result.rows.length)throw Object.assign(new Error('Server not found in your tribe.'),{status:404});
  await notify(pool,user.tribe_id,'servers');json(res,201,{ok:true,id});return true;
 }
 const noteItem=/^\/api\/v1\/tribe\/servers\/live\/([a-f0-9-]{36})\/notes\/([a-f0-9-]{36})$/i.exec(path);
 if(noteItem&&method==='DELETE'){
  const [,serverId,noteId]=noteItem;
  if(!UUID.test(serverId)||!UUID.test(noteId))bad('Invalid note ID.');
  const result=await pool.query('DELETE FROM tribe_scouting_notes WHERE id=$1 AND server_id=$2 AND tribe_id=$3 RETURNING id',[noteId,serverId,user.tribe_id]);
  if(!result.rows.length)throw Object.assign(new Error('Note not found in your tribe.'),{status:404});
  await notify(pool,user.tribe_id,'servers');json(res,200,{ok:true});return true;
 }
 const serverMatch=/^\/api\/v1\/tribe\/servers\/live\/([a-f0-9-]{36})$/i.exec(path);
 if(method==='DELETE'&&serverMatch){
  if(!UUID.test(serverMatch[1]))bad('Invalid server ID.');
  await pool.query('DELETE FROM tribe_servers_v2 WHERE id=$1 AND tribe_id=$2',[serverMatch[1],user.tribe_id]);
  await notify(pool,user.tribe_id,'servers');json(res,200,{ok:true});return true;
 }
 return false;
}
