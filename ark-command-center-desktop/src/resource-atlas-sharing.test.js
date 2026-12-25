import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('./ResourcePage.jsx',import.meta.url),'utf8');
const api=readFileSync(new URL('../../ark-command-center-api/src/tribe-routes.js',import.meta.url),'utf8');
test('resource atlas uses authenticated tribe pin endpoints and polls shared pins',()=>{
 assert.ok(page.includes("request('/tribe/resource-pins?map='"));
 assert.ok(page.includes("request('/tribe/resource-pins',token,'POST'"));
 assert.ok(page.includes("request('/tribe/resource-pins/'+encodeURIComponent(pin.id),token,'DELETE'"));
 assert.ok(page.includes('setInterval(()=>void refreshSharedPins(),10000)'));
 assert.ok(page.includes('token={cloud.token}')===false);
});
test('resource atlas distinguishes shared pins and local pins and exposes authorization metadata',()=>{
 assert.ok(page.includes("p.shared?'TRIBE"));
 assert.ok(page.includes('selectedPin.shared&&selectedPin.canEdit'));
 assert.ok(page.includes('Share this pin with the entire tribe'));
 assert.ok(page.includes('Natural-spawn coverage is incomplete'));
 assert.ok(api.includes('created_by===user.id||user.role===\'owner\''));
});
