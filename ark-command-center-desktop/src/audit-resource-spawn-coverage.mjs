import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const datasets={
 'The Island':'island-asa-wiki-resources.json',
 'Scorched Earth':'scorched-asa-wiki-resources.json',
 'The Center':'center-asa-wiki-resources.json',
 'Aberration':'aberration-wiki-resources.json',
 'Extinction':'extinction-wiki-resources.json',
 'Ragnarok':'ragnarok-wiki-resources.json',
 'Valguero':'valguero-wiki-resources.json',
 'Astraeos':'astraeos-resource-hotspots.json',
 'Lost Colony':'lost-colony-wiki-resources.json',
 'Genesis: Part 1':'genesis-part-1-wiki-resources.json'
};
const expected=[['Bee Hive',/bee.?hive|hive/i],['Beaver Dam',/beaver.?dam|dam/i]];
const report=[];
for(const [map,file] of Object.entries(datasets)){
 const data=JSON.parse(readFileSync(join(import.meta.dirname,file),'utf8'));
 const points=Array.isArray(data)?data:(data.points||[]);
 const counts=Object.fromEntries(expected.map(([name,re])=>[name,points.filter(p=>re.test(String(p.resource||p.type||''))).length]));
 report.push({map,totalSourcePoints:points.length,source:data.source||data.sourceName||'unknown',revision:data.revision??null,naturalSpawnCounts:counts,missingNaturalSpawnLayers:expected.filter(([name])=>counts[name]===0).map(([name])=>name)});
}
console.log(JSON.stringify({audit:'resource-spawn-source-coverage',maps:report.length,results:report},null,2));
