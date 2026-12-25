// Precise ASA breeding baselines from DinoIndex's reviewed ARK Smart Breeding
// snapshot. Previously supplied approximate wiki baselines remain as a backup.
import {breedingRoster} from './breeding-roster.js';
import {breedingVariants} from './breeding-variants.js';
import {asaBaseCreatures,asaReferenceCounts} from './asa-official-catalog.js';
import asaBreeding from './asa-breeding-source.json' with {type:'json'};
const hr=(d,h,m)=>(d*24+h+m/60);
const baseSpecies={
  Rex:{mature:hr(3,20,35),hatch:hr(0,4,59),category:'Carnivore'},
  Argentavis:{mature:hr(2,6,27),hatch:hr(0,2,56),category:'Carnivore'},
  Ankylosaurus:{mature:hr(2,0,43),hatch:hr(0,2,37),category:'Herbivore'},
  Allosaurus:{mature:hr(1,22,17),hatch:hr(0,1,39),category:'Carnivore'},
  Baryonyx:{mature:hr(1,22,17),hatch:hr(0,1,59),category:'Piscivore'},
  Brontosaurus:{mature:hr(3,20,35),hatch:hr(0,4,59),category:'Herbivore'},
  Carbonemys:{mature:hr(0,23,8),hatch:hr(0,1,14),category:'Herbivore'},
  Bulbdog:{mature:hr(2,0,43),gestation:hr(0,4,10),category:'Omnivore'},
  Raptor:{mature:hr(1,13,2),hatch:hr(0,1,59),category:'Carnivore'},
  Pteranodon:{mature:hr(1,13,2),hatch:hr(0,1,39),category:'Carnivore'},
  Quetzal:{mature:hr(5,12,16),hatch:hr(0,16,39),category:'Carnivore'},
  'Rock Drake':{mature:hr(3,20,35),hatch:hr(0,6,14),category:'Carnivore'},
  Sarcosuchus:{mature:hr(1,22,17),hatch:hr(0,2,29),category:'Carnivore'},
  Sinomacrops:{mature:hr(1,13,2),hatch:hr(0,2,37),category:'Omnivore'},
  'Direwolf':{mature:hr(2,0,43),gestation:hr(0,4,10),category:'Carnivore'},
  'Direbear':{mature:hr(1,22,17),gestation:hr(0,3,58),category:'Omnivore'},
  Doedicurus:{mature:hr(2,9,52),gestation:hr(0,4,57),category:'Herbivore'},
  Castoroides:{mature:hr(2,13,43),gestation:hr(0,7,56),category:'Herbivore'},
  Daeodon:{mature:hr(2,0,43),gestation:hr(0,7,56),category:'Omnivore'},
  Basilosaurus:{mature:hr(4,19,44),gestation:hr(0,7,56),category:'Carnivore'},
  Chalicotherium:{mature:hr(3,10,18),gestation:hr(0,7,56),category:'Herbivore'},
  Desmodus:{mature:hr(2,23,13),gestation:hr(0,7,56),category:'Carnivore'},
  Dunkleosteus:{mature:hr(3,10,18),gestation:hr(0,7,56),category:'Carnivore'},
  Equus:{mature:hr(1,22,17),gestation:hr(0,7,56),category:'Herbivore'},
  Gacha:{mature:hr(4,19,44),gestation:hr(0,7,56),category:'Omnivore'},
  Gasbags:{mature:hr(1,22,17),gestation:hr(0,7,56),category:'Herbivore'},
  Mammoth:{mature:hr(3,10,18),gestation:hr(0,7,56),category:'Herbivore'},
  Hyaenodon:{mature:hr(1,22,17),gestation:hr(0,3,58),category:'Carnivore'},
  Ichthyosaurus:{mature:hr(2,9,52),gestation:hr(0,7,56),category:'Carnivore'},
  Gigantopithecus:{mature:hr(3,5,9),gestation:hr(0,6,36),category:'Herbivore'},
  Achatina:{mature:hr(3,20,35),gestation:hr(0,7,56),category:'Herbivore'},
  Andrewsarchus:{mature:hr(2,9,52),gestation:hr(0,4,57),category:'Omnivore'},
  Astrodelphis:{mature:hr(2,6,27),gestation:hr(0,7,56),category:'Carnivore'},
  Ferox:{mature:hr(3,20,35),gestation:hr(0,9,55),category:'Omnivore'}
};
const mainSpecies=Object.fromEntries(Object.entries(breedingRoster).map(([name,record])=>{
  const previous=baseSpecies[name]||{};
  const aliases={Direbear:'Dire Bear',Sarcosuchus:'Sarco'};
  const asa=asaBreeding.creatures[aliases[name]||name];
  const kind=record.method==='Egg'?'hatch':record.method==='Gestation'?'gestation':null;
  return [name,{
    ...record,
    category:previous.category||'Unknown',
    ...(kind&&Number.isFinite(previous[kind])?{[kind]:previous[kind]}:{}),
    ...(asa?{
      method:asa.method,
      mature:asa.matureSeconds/3600,
      [asa.method==='Egg'?'hatch':'gestation']:asa.preSeconds/3600,
      cooldownMin:asa.cooldownMinSeconds/3600,
      cooldownMax:asa.cooldownMaxSeconds/3600,
      ...(asa.eggTempC?{eggTempC:asa.eggTempC}:{}) ,
      sourceReview:asaBreeding.reviewedAt,
      sourceDatasetVersion:asaBreeding.asaVersion
    }:{})
  }];
}));
export const species={...mainSpecies,...Object.fromEntries(Object.entries(breedingVariants).filter(([,base])=>mainSpecies[base]).map(([name,base])=>[name,{...mainSpecies[base],variantOf:base}]))};
export const maps=['The Island','Scorched Earth','The Center','Aberration','Extinction','Ragnarok','Valguero','Astraeos','Lost Colony','Genesis: Part 1'];
// Resource Atlas includes the additional official ASA map supported by the cooked-file spawn provider.
export const resourceAtlasMaps=[...maps,'Dragontopia'];
export const asaSpawnMapUrl=(map)=>{
 const slugs={'The Island':'the-island','Scorched Earth':'scorched-earth','The Center':'the-center','Aberration':'aberration','Extinction':'extinction','Ragnarok':'ragnarok','Valguero':'valguero','Astraeos':'astraeos','Lost Colony':'lost-colony','Genesis: Part 1':'genesis-part-1','Dragontopia':'dragontopia'};
 return 'https://cynickalsoftware.com/asa-spawn-map-'+(slugs[map]||'the-island')+'.html';
};
// Creature picker options, not a claim that every species has a built-in taming formula.
const baseTameCreatures = [
  'Achatina','Allosaurus','Amargasaurus','Anglerfish','Ankylosaurus','Araneo','Archaeopteryx','Argentavis','Arthropluera','Baryonyx','Basilosaurus','Beelzebufo','Bloodstalker','Brontosaurus','Bulbdog','Carbonemys','Carnotaurus','Castoroides','Carcharodontosaurus','Chalicotherium','Compy','Daeodon','Deinonychus','Desmodus','Dilophosaur','Dimetrodon','Dimorphodon','Diplocaulus','Diplodocus','Direbear','Direwolf','Dodo','Doedicurus','Dung Beetle','Equus','Featherlight','Gallimimus','Gasbags','Giganotosaurus','Gigantopithecus','Griffin','Hyaenodon','Ichthyosaurus','Iguanodon','Kairuku','Kaprosuchus','Karkinos','Kentrosaurus','Lymantria','Mammoth','Managarmr','Mantis','Megalania','Megaloceros','Megalodon','Megalosaurus','Megatherium','Mesopithecus','Microraptor','Morellatops','Moschops','Mosasaurus','Oviraptor','Ovis','Pachy','Pachyrhinosaurus','Paraceratherium','Parasaur','Pegomastax','Pelagornis','Phiomia','Plesiosaur','Procoptodon','Pteranodon','Pulmonoscorpius','Purlovia','Quetzal','Raptor','Ravager','Rex','Rock Drake','Rock Elemental','Roll Rat','Sabertooth','Sarcosuchus','Shadowmane','Shinehorn','Snow Owl','Spinosaurus','Stegosaurus','Tapejara','Terror Bird','Therizinosaurus','Thorny Dragon','Thylacoleo','Titanoboa','Triceratops','Troodon','Tusoteuthis','Velonasaur','Woolly Rhino','Wyvern','Yutyrannus'
];
// The UI's official-only picker uses the ASA category roster, not the broader
// ASE/modded list above. Ferox is additionally in the ASA breeding roster.
export const tameCreatures=[...new Set([...asaBaseCreatures,'Ferox',...Object.keys(breedingVariants)])].sort();
export const asaCoverage={reference:asaReferenceCounts,baseInApp:asaBaseCreatures.length+1,variantsInApp:Object.keys(breedingVariants).length};
// Confirmed NomadARK rates: taming 10x, egg hatch 25x, maturation 8x,
// mating interval 0.2x. Cuddle 0.1x and dino food drain 1x remain assumptions.
export const defaults={taming:10,hatch:25,mature:8,cuddle:0.1,breeding:0.2,food:1};
export const hoursText=(hours)=>{const minutes=Math.round(hours*60);const days=Math.floor(minutes/1440),h=Math.floor(minutes%1440/60),m=minutes%60;return [days?`${days}d`:null,h?`${h}h`:null,`${m}m`].filter(Boolean).join(' ')};
export const durationText=(seconds)=>{
 const total=Math.max(0,Math.round(Number(seconds)||0));
 const days=Math.floor(total/86400),hours=Math.floor(total%86400/3600),minutes=Math.floor(total%3600/60),secs=total%60;
 return [days?`${days}d`:null,hours?`${hours}h`:null,minutes?`${minutes}m`:null,`${secs}s`].filter(Boolean).join(' ');
};
// The Wiki spawn selector supports location-hash creature preselection on page load.
// See https://ark.wiki.gg/wiki/Talk:Spawn_Map_instruction_manual (2020 map maintainer reply).
export const wikiSpawn=(map)=>`https://ark.wiki.gg/wiki/Spawn_Map_(${encodeURIComponent(map.replaceAll(' ','_'))})`;
export const creatureSpawnUrl=(map,creature)=>`${wikiSpawn(map)}#${encodeURIComponent(({Rex:'T-Rex',Triceratops:'Trike'}[creature]||creature))}`;
export const resources=['Metal','Rich Metal','Crystal','Obsidian','Oil','Silica Pearls','Black Pearls','Rare Flowers','Rare Mushrooms','Sulfur','Salt','Cactus Sap','Red Gems','Blue Gems','Green Gems','Element'];
const mapSlugs={'The Island':'the-island','Scorched Earth':'scorched-earth','The Center':'the-center','Aberration':'aberration','Extinction':'extinction','Ragnarok':'ragnarok','Valguero':'valguero','Astraeos':'astraeos','Lost Colony':'lost-colony','Genesis: Part 1':'genesis-part-1'};
// The map provider does not document a stable resource query-string filter.
export const resourceMapUrl=(map)=>`https://wikily.gg/ark-survival-ascended/maps/${mapSlugs[map]||'the-island'}`;
export const wikiResourceMapUrl=(map)=>`https://ark.wiki.gg/wiki/Resource_Map/${encodeURIComponent(map.replaceAll(' ','_'))}`;
