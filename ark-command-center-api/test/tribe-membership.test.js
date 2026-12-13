import assert from 'node:assert/strict';
import test from 'node:test';
import {handleTribe} from '../src/tribe-routes.js';

const OWNER='8d36979a-ec54-4a0d-9fdb-75d0ab40ea18';
const MEMBER='99ecf7f1-e96c-4834-9cf1-1472a16db0c7';
const TRIBE='66ed0d9e-27c0-476d-90e9-d73ae8f345e7';
const INVITE='TRIBE-0123456789ABCDEF0123456789ABCDEF';

function harness({role='owner',sqlResult={rows:[]},memberId=OWNER}={}){
 const queries=[],replies=[];
 return {queries,replies,options:{
  pool:{query:async(sql,params)=>{queries.push({sql,params});return sqlResult;}},
  authorize:async()=>({id:memberId,tribe_id:TRIBE,display_name:'Survivor',role}),
  bodyJson:async()=>({}),
  json:(res,status,value)=>{replies.push({status,value});}
 }};
}

test('only the owner can read the tribe member roster',async()=>{
 const h=harness({sqlResult:{rows:[{id:OWNER,email:'owner@example.test',display_name:'Owner',role:'owner',created_at:'2026-01-01'}]}});
 await handleTribe({url:'/api/v1/tribe/members',method:'GET'}, {},h.options);
 assert.equal(h.replies[0].status,200);
 assert.equal(h.replies[0].value.members[0].role,'owner');
 assert.deepEqual(h.queries[0].params,[TRIBE]);
});

test('regular members cannot read the member roster or rotate invite codes',async()=>{
 for(const [url,method] of [['/api/v1/tribe/members','GET'],['/api/v1/tribe/invite','POST']]){
  const h=harness({role:'member',memberId:MEMBER});
  await assert.rejects(handleTribe({url,method}, {},h.options),e=>e.status===403);
  assert.equal(h.queries.length,0);
 }
});

test('owner invite rotation persists a fresh code for only their tribe',async()=>{
 const h=harness({sqlResult:{rows:[{invite_code:INVITE}]}});
 await handleTribe({url:'/api/v1/tribe/invite',method:'POST'}, {},h.options);
 assert.equal(h.replies[0].status,200);
 assert.equal(h.replies[0].value.inviteCode,INVITE);
 assert.deepEqual(h.queries[0].params.slice(1),[TRIBE,OWNER]);
 assert.match(h.queries[0].sql,/owner_member_id=\$3/);
});

test('owner can remove a non-owner member only from their own tribe',async()=>{
 const h=harness({sqlResult:{rows:[{id:MEMBER}]}});
 await handleTribe({url:'/api/v1/tribe/members/'+MEMBER,method:'DELETE'}, {},h.options);
 assert.deepEqual(h.replies[0],{status:200,value:{ok:true,memberId:MEMBER}});
 assert.deepEqual(h.queries[0].params,[MEMBER,TRIBE]);
 assert.match(h.queries[0].sql,/tribe_id=\$2 AND role<>'owner'/);
});

test('owner cannot remove themselves and members cannot remove anyone',async()=>{
 const self=harness();
 await assert.rejects(handleTribe({url:'/api/v1/tribe/members/'+OWNER,method:'DELETE'}, {},self.options),e=>e.status===400);
 const member=harness({role:'member',memberId:MEMBER});
 await assert.rejects(handleTribe({url:'/api/v1/tribe/members/'+OWNER,method:'DELETE'}, {},member.options),e=>e.status===403);
});
