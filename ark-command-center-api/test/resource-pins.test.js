import assert from 'node:assert/strict';
import test from 'node:test';
import {handleTribe,parseTribeEvent} from '../src/tribe-routes.js';

const TRIBE='66ed0d9e-27c0-476d-90e9-d73ae8f345e7';
const OTHER='ad02e92f-1398-4790-89f1-8fd59bd430b2';
const OWNER='8d36979a-ec54-4a0d-9fdb-75d0ab40ea18';
const MEMBER='99ecf7f1-e96c-4834-9cf1-1472a16db0c7';
const PIN='eaf47cda-1f98-42ad-a6df-ab773c713e26';

function harness({role='member',memberId=MEMBER,body={},rows=[]}={}){
 const queries=[],replies=[];
 return {queries,replies,options:{
  pool:{query:async(sql,params)=>{queries.push({sql,params});return {rows};}},
  authorize:async()=>({id:memberId,tribe_id:TRIBE,display_name:'Tribe member',role}),
  bodyJson:async()=>body,
  json:(res,status,value)=>replies.push({status,value})
 }};
}

test('shared pin reads are restricted to the authenticated tribe and selected map',async()=>{
 const h=harness({rows:[{id:PIN,map:'The Island',resource:'Custom',title:'Base',latitude:'25.5',longitude:'40.2',note:'',created_by:MEMBER,updated_by:MEMBER,creator_name:'Tribe member'}]});
 await handleTribe({url:'/api/v1/tribe/resource-pins?map=The%20Island',method:'GET'}, {},h.options);
 assert.equal(h.replies[0].status,200);
 assert.equal(h.replies[0].value.pins[0].lat,25.5);
 assert.equal(h.replies[0].value.pins[0].canEdit,true);
 assert.match(h.queries[0].sql,/p\.tribe_id=\$1 AND p\.map=\$2/);
 assert.deepEqual(h.queries[0].params,[TRIBE,'The Island']);
});

test('shared pin creation validates and stores coordinates within the tribe',async()=>{
 const h=harness({body:{map:'The Island',resource:'Custom',title:'Base',lat:25.55,lon:40.24,note:'Gate'}});
 await handleTribe({url:'/api/v1/tribe/resource-pins',method:'POST'}, {},h.options);
 assert.equal(h.replies[0].status,201);
 assert.match(h.queries[0].sql,/INSERT INTO tribe_resource_pins/);
 assert.deepEqual(h.queries[0].params.slice(0,2),[h.replies[0].value.id,TRIBE]);
 assert.equal(h.queries[0].params[5],25.6);
 assert.equal(h.queries[0].params[6],40.2);
 assert.deepEqual(h.queries[1].params,['tribe_updates',JSON.stringify({tribeId:TRIBE,topic:'resource-pins'})]);
});

test('shared pin creation rejects out-of-range coordinates',async()=>{
 const h=harness({body:{map:'The Island',resource:'Custom',title:'Bad',lat:101,lon:5}});
 await assert.rejects(handleTribe({url:'/api/v1/tribe/resource-pins',method:'POST'}, {},h.options),e=>e.status===400);
 assert.equal(h.queries.length,0);
});

test('only pin creator or tribe owner may edit or delete shared pins',async()=>{
 const denied=harness({role:'member',rows:[{id:PIN,created_by:OWNER}]});
 await assert.rejects(handleTribe({url:'/api/v1/tribe/resource-pins/'+PIN,method:'DELETE'}, {},denied.options),e=>e.status===403);
 const owner=harness({role:'owner',memberId:MEMBER,rows:[{id:PIN,created_by:OWNER}]});
 await handleTribe({url:'/api/v1/tribe/resource-pins/'+PIN,method:'DELETE'}, {},owner.options);
 assert.equal(owner.replies[0].status,200);
 assert.deepEqual(owner.queries[1].params,[PIN,TRIBE]);
 assert.deepEqual(owner.queries[2].params,['tribe_updates',JSON.stringify({tribeId:TRIBE,topic:'resource-pins'})]);
});

test('resource pin live events are accepted but remain tribe-scoped',()=>{
 assert.deepEqual(parseTribeEvent(JSON.stringify({tribeId:TRIBE,topic:'resource-pins'})),{tribeId:TRIBE,topic:'resource-pins'});
 assert.equal(parseTribeEvent(JSON.stringify({tribeId:OTHER,topic:'resource-pins'})).tribeId,OTHER);
 assert.equal(parseTribeEvent(JSON.stringify({tribeId:TRIBE,topic:'resource-pins-global'})),null);
});
