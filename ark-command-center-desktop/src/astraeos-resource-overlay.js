import data from './astraeos-server-resource-map.json' with {type:'json'};
import veins from './astraeos-wiki-explorer-veins.json' with {type:'json'};
import hotspots from './astraeos-resource-hotspots.json' with {type:'json'};

/**
 * Dedicated-server resource survey (build 27350881). Each displayed marker is
 * the real node nearest the centre of a 1-degree GPS grid square. The count
 * reports all nodes in that square; it is not a per-node coordinate export.
 */
const strings=Array.isArray(data.s)?data.s:[];
const categories=Array.isArray(data.c)?data.c:[];
const stride=Number(data.stride)||6;
const fields=Array.isArray(data.fields)?data.fields:[];
const fieldIndex=Object.fromEntries(fields.map((name,index)=>[name,index]));
const at=(record,name)=>record[fieldIndex[name]];
const resourceLabels={
 'Oil veins':'Oil Vein / Oil Well',
 'Water veins':'Water Vein',
 'Gas veins':'Gas Vein',
 'Beaver dams':'Beaver Dam',
 'Orbital supply drops':'OSD (Orbital Supply Drop)'
};
const categoryNames=categories.map(category=>resourceLabels[category[1]]||category[1]);
const categoryColors=Object.fromEntries(categories.map(category=>[resourceLabels[category[1]]||category[1],category[2]]));
const raw=Array.isArray(data.p)?data.p:[];
export const astraeosAtlasPoints=[];
for(let offset=0,index=0;offset+stride<=raw.length;offset+=stride,index++){
 const record=raw.slice(offset,offset+stride);
 const category=categories[Number(at(record,'cat'))];
 if(!category)continue;
 const lat=Number(at(record,'lat')),lon=Number(at(record,'lon'));
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<0||lat>100||lon<0||lon>100)continue;
 const label=strings[Number(at(record,'label'))]||category[1];
 const note=strings[Number(at(record,'note'))]||'';
 const match=label.match(/(\d[\d,]*)\s+nodes?/i);
 const count=match?Number(match[1].replace(/,/g,'')):1;
 astraeosAtlasPoints.push({
  id:'astraeos-grid-'+index,resource:resourceLabels[category[1]]||category[1],lat,lon,
  name:label,note,count:Number.isFinite(count)?count:1,
  kind:'server-file-grid',categoryId:category[0],
  source:'ARK Crossplay ASA dedicated-server resource extraction',
  sourceUrl:'https://arkcrossplay.com/maps/astraeos/resource-map/'
 });
}
export const astraeosAtlasAvailableResources=[...new Set(categoryNames)];
export const astraeosAtlasSource={
 url:'https://arkcrossplay.com/maps/astraeos/resource-map/',
 revision:'Dedicated-server build 27350881',
 verifiedASA:true,
 gridSize:'1-degree GPS grid squares',
 recordCount:astraeosAtlasPoints.length,
 nodeCount:astraeosAtlasPoints.reduce((sum,point)=>sum+(Number(point.count)||1),0),
};

// Preserve the earlier, separately attributed wiki explorer references for
// compatibility and source comparison; they are not mixed into the new layer.
const veinTypes={'oil-vein':'Oil Vein / Oil Well','water-vein':'Water Vein','gas-vein':'Gas Vein'};
export const astraeosWikiVeinSource={
 url:veins.source,revision:veins.revision,verifiedASA:veins.verifiedASA,
 omittedOutOfBoundsCount:veins.omittedOutOfBoundsCount
};
export const astraeosHotspotSource={url:hotspots.source,verifiedASA:hotspots.verifiedASA};
export const astraeosWikiVeins=veins.points.map(p=>({
 id:p.id,lat:p.lat,lon:p.lon,category:p.category,
 resource:veinTypes[p.category],name:p.name||'',kind:'wiki',
 source:'ARK Official Community Wiki — Astraeos ASA Explorer Map',
 sourceUrl:veins.source,verifiedASA:true
})).filter(p=>Boolean(p.resource));
export const astraeosHotspots=hotspots.points.map(p=>({
 ...p,kind:'hotspot',source:hotspots.sourceName,
 name:p.name||'Published approximate farming hotspot',verifiedASA:false
}));
export const astraeosAtlasCategoryColors=categoryColors;
