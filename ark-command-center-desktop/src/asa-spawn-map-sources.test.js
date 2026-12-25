import test from 'node:test';
import assert from 'node:assert/strict';
import {maps,asaSpawnMapUrl} from './data.js';

test('every Resource Atlas map links to its matching cooked-file spawn map',()=>{
 const expected={
  'The Island':'the-island',
  'Scorched Earth':'scorched-earth',
  'The Center':'the-center',
  'Aberration':'aberration',
  'Extinction':'extinction',
  'Ragnarok':'ragnarok',
  'Valguero':'valguero',
  'Astraeos':'astraeos',
  'Lost Colony':'lost-colony',
  'Genesis: Part 1':'genesis-part-1'
 };
 assert.equal(maps.length,10);
 for(const [name,slug] of Object.entries(expected)){
  assert.ok(maps.includes(name),name+' should be supported in the local atlas');
  assert.equal(asaSpawnMapUrl(name),'https://cynickalsoftware.com/asa-spawn-map-'+slug+'.html');
 }
});

test('Dragontopia is discoverable from the external all-map source without pretending local terrain is integrated',()=>{
 assert.equal(asaSpawnMapUrl('Dragontopia'),'https://cynickalsoftware.com/asa-spawn-map-dragontopia.html');
 assert.equal(maps.includes('Dragontopia'),false);
});
