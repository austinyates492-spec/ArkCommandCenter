import test from 'node:test';
import assert from 'node:assert/strict';
import {astraeosCompleteResources,astraeosSpecificResources,resourcesForMap} from './atlas-resource-model.js';
import {astraeosAtlasPoints,astraeosAtlasAvailableResources} from './astraeos-resource-overlay.js';

test('Astraeos retains all 33 legacy cooked-map filter categories alongside native server-file layers',()=>{
  const resources=resourcesForMap('Astraeos');
  assert.equal(new Set(resources.map(r=>r.id)).size,resources.length,'resource IDs must be unique');
  for(const id of [
    'Metal','Rich Metal','Crystal','Silica Pearls','Obsidian','Blue Gem','Green Gem',
    'Oil','Black Pearl','Organic Polymer','Sulfur','Element Shards','Salt',
    'Rare Flower','Rare Mushroom','Bee Hive','Clay','Condensed Gas','Sap',
    'Red Crystallized Sap','Blue Crystallized Sap','Fungal Wood','Corrupted Wood',
    'Silk','Cactus Sap','Sand','Cementing Paste','Wild Crops','Oil Vein',
    'Water Vein','Gas Vein','Plant Species X','Beaver Dam'
  ]) assert.ok(resources.some(r=>r.id===id),`missing Astraeos layer: ${id}`);
  assert.ok(resources.length>33);
});

test('Astraeos native overlay exposes all 19 dedicated-server categories and real grid records',()=>{
  assert.equal(astraeosSpecificResources.length,19);
  assert.equal(astraeosAtlasAvailableResources.length,19);
  assert.equal(astraeosAtlasPoints.length,4941);
  assert.equal(astraeosAtlasPoints.reduce((sum,p)=>sum+(Number(p.count)||1),0),35493);
  for(const resource of astraeosAtlasAvailableResources)assert.ok(resourcesForMap('Astraeos').some(r=>r.id===resource),resource);
  for(const point of astraeosAtlasPoints)assert.ok(point.lat>=0&&point.lat<=100&&point.lon>=0&&point.lon<=100,point.id);
});

test('all Astraeos resource categories have usable marker colors',()=>{
  assert.equal(astraeosCompleteResources.length,resourcesForMap('Astraeos').length);
  for(const resource of astraeosCompleteResources)assert.match(resource.color,/^#[0-9a-f]{6}$/i);
});
