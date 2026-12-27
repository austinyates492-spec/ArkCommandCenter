import data from './astraeos-server-resource-map.json' with {type:'json'};

/**
 * Astraeos ASA resource survey extracted from dedicated-server files
 * (build 27350881). Each coordinate is the real resource node nearest the
 * centre of a 1-degree GPS grid square; count is the number of nodes in that
 * square, not a set of individually located node coordinates.
 */
const strings=Array.isArray(data.s)?data.s:[];
const categories=Array.isArray(data.c)?data.c:[];
const stride=Number(data.stride)||6;
const fields=Array.isArray(data.fields)?data.fields:[];
const fieldIndex=Object.fromEntries(fields.map((name,index)=>[name,index]));
const at=(record,name)=>record[fieldIndex[name]];
const categoryNames=categories.map(category=>category[1]);
const categoryColors=Object.fromEntries(categories.map(category=>[category[1],category[2]]));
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
  id:'astraeos-grid-'+index,resource:category[1],lat,lon,
  name:label,note,count:Number.isFinite(count)?count:1,
  kind:'server-file-grid',categoryId:category[0],
  source:'ARK Crossplay ASA dedicated-server resource extraction',
  sourceUrl:'https://arkcrossplay.com/maps/astraeos/resource-map/'
 });
}
export const astraeosAtlasAvailableResources=categoryNames;
export const astraeosAtlasSource={
 url:'https://arkcrossplay.com/maps/astraeos/resource-map/',
 revision:'Dedicated-server build 27350881',
 verifiedASA:true,
 gridSize:'1-degree GPS grid squares',
 recordCount:astraeosAtlasPoints.length,
};
export const astraeosAtlasCategoryColors=categoryColors;
