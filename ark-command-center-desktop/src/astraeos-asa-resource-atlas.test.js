import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {resourcesForMap,checkAtlasPin} from './atlas-resource-model.js';
import {astraeosAtlasPoints,astraeosAtlasAvailableResources,astraeosAtlasSource,astraeosWikiVeins,astraeosHotspots,astraeosWikiVeinSource} from './astraeos-resource-overlay.js';
import {candidateFarmingSites,generateFarmingRoute} from './island-area-route-planner.js';

test('Astraeos native layer uses genuine local terrain and dedicated-server extraction',()=>{
 assert.ok(statSync(new URL('../public/maps/astraeos-asa.jpg',import.meta.url)).size>1000000);
 assert.equal(astraeosAtlasSource.verifiedASA,true);
 assert.equal(astraeosAtlasSource.recordCount,4941);
 assert.equal(astraeosAtlasPoints.length,4941);
 assert.equal(astraeosAtlasAvailableResources.length,19);
 for(const p of astraeosAtlasPoints)assert.ok(p.lat>=0&&p.lat<=100&&p.lon>=0&&p.lon<=100,p.id);
});

test('previous wiki explorer data remains available separately for cross-checking',()=>{
 assert.equal(astraeosWikiVeinSource.revision,601078);
 assert.equal(astraeosWikiVeinSource.verifiedASA,true);
 assert.equal(astraeosWikiVeinSource.omittedOutOfBoundsCount,6);
 assert.equal(astraeosWikiVeins.length,102);
 assert.equal(astraeosHotspots.length,72);
});

test('Astraeos server-file categories normalize pumpable veins and preserve manual scouting filters',()=>{
 const count=type=>astraeosAtlasPoints.filter(p=>p.resource===type).length;
 assert.equal(count('Oil Vein / Oil Well'),58);
 assert.equal(count('Water Vein'),20);
 assert.equal(count('Gas Vein'),24);
 for(const resource of ['Blue Gem','Green Gem','Oil','Black Pearl','Organic Polymer','Element Shards','Rare Flower','Rare Mushroom','Bee Hive','Clay','Condensed Gas','Sap','Silk','Cactus Sap','Sand','Cementing Paste','Wild Crops','Plant Species X'])assert.ok(resourcesForMap('Astraeos').some(r=>r.id===resource),resource);
 assert.equal(checkAtlasPin({resource:'Gas Vein',lat:63.5,lon:61.9},'Astraeos').resource,'Gas Vein');
});

test('Astraeos area route planner uses only source-referenced oil and gas vein grid pins',()=>{
 const polygon=[{lat:0,lon:0},{lat:0,lon:100},{lat:100,lon:100},{lat:100,lon:0}];
 const eligible=candidateFarmingSites(astraeosAtlasPoints,polygon,['Oil Vein / Oil Well','Gas Vein']);
 assert.equal(eligible.length,82);
 const route=generateFarmingRoute({points:astraeosAtlasPoints,polygon,types:['Oil Vein / Oil Well','Gas Vein'],maxStops:12,mode:'shortest'});
 assert.equal(route.stops.length,12);
 for(const p of route.stops)assert.ok(eligible.some(e=>e.id===p.id&&e.lat===p.lat&&e.lon===p.lon));
});

test('Astraeos native map preserves GPS inspection, resource filters, routes and custom pins',()=>{
 const page=readFileSync(new URL('./ResourcePage.jsx',import.meta.url),'utf8');
 const viewer=readFileSync(new URL('./IslandNativeMap.jsx',import.meta.url),'utf8');
 assert.ok(page.includes("map==='Astraeos'?astraeosAtlasPoints"));
 assert.ok(page.includes("map==='Astraeos'?'/maps/astraeos-asa.jpg'"));
 assert.ok(page.includes("map==='Astraeos'?'Authentic Astraeos ASA terrain"));
 assert.ok(page.includes('savedPlans.filter(p=>p.map===map)'));
 assert.ok(page.includes('plannedStops={generated?.stops||[]}'));
 assert.ok(page.includes('enabledResources={mapEnabled}'));
 assert.ok(viewer.includes("mapName==='Astraeos'"));
 assert.ok(viewer.includes('onSaveAt(inspected)'));
});
