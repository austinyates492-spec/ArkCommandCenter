import test from 'node:test';
import assert from 'node:assert/strict';
import {astraeosCompleteResources,resourcesForMap} from './atlas-resource-model.js';

test('Astraeos exposes all 33 cooked-file resource categories',()=>{
  const resources=resourcesForMap('Astraeos');
  assert.equal(resources.length,33);
  assert.equal(new Set(resources.map(r=>r.id)).size,33,'resource IDs must be unique');
  for(const id of [
    'Metal','Rich Metal','Crystal','Silica Pearls','Obsidian','Blue Gem','Green Gem',
    'Oil','Black Pearl','Organic Polymer','Sulfur','Element Shards','Salt',
    'Rare Flower','Rare Mushroom','Bee Hive','Clay','Condensed Gas','Sap',
    'Red Crystallized Sap','Blue Crystallized Sap','Fungal Wood','Corrupted Wood',
    'Silk','Cactus Sap','Sand','Cementing Paste','Wild Crops','Oil Vein',
    'Water Vein','Gas Vein','Plant Species X','Beaver Dam'
  ]) assert.ok(resources.some(r=>r.id===id),`missing Astraeos layer: ${id}`);
});

test('Astraeos resource categories have usable marker colors',()=>{
  assert.equal(astraeosCompleteResources.length,33);
  for(const resource of astraeosCompleteResources){
    assert.match(resource.color,/^#[0-9a-f]{6}$/i);
  }
});
