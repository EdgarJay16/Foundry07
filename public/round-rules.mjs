// SI metres and seconds. Data only, shared by the browser, referee and UE exporter.
export const rounds={
 count:5,seconds:115,draft:11,report:4,win:1,circuits:1,
 // The middle three contracts are shuffled, with a fixed opener and finale.
 tide:[
  ['复电行动','Power Run'],['追猎小队','Manhunt'],['焰火连击','Firestorm'],
  ['过载巡游','Overcharge'],['午夜首领','Midnight Boss']],
 relay:[
  ['密函快递','Express'],['头号悬赏','Most Wanted'],['黄金车票','Golden Ticket'],
  ['赏金兑现','Cash Out'],['末班列车','Last Train']],
 goals:{hunt:3,chain:16,charge:26,bounty:9,hold:22,bank:8},

 stages:{draft:0,combat:1,report:2},
 radius:2.55,height:1.2,reclaim:10,passDelay:2,decoy:2,
 touch:{take:.34,seal:.7,open:1.2,deliver:.64},
 grace:1.35,return:4,soloReturn:3,rapid:2.35,
 cycles:{survey:5,blackout:8,scan:3},
 medals:[6,4,3,2,1],takeLimit:2,sealLimit:4,
 points:{take:4,seal:10,deliver:28,catch:3,kill:1,killLimit:4},
 wave:{period:22,rest:5,surgeDelay:38,start:3,max:8,sentinelShield:.44,extra:[0,1,2,2,3],base:.47,growth:.05},
 late:[0,0,2,4,6],
 // Each hand offers one mobile weapon, one medium-range and one precision.
 // Values are weapon indexes. Each weapon is issued with an optic and sidearm.
 weapons:[[1,5,8,10],[4,7,9],[0,6,12]],
 kits:{0:[2,2],1:[1,2],4:[64,2],5:[1,11],6:[2,2],7:[64,2],8:[1,11],9:[64,2],10:[1,11],12:[2,2]},
 // These modifiers are drawn once each per four rounds, with no boundary repeat.
 events:[['静默频段','Blackout'],['紧急空投','Rapid supply'],['快速增援','Rapid returns'],['脉冲扫描','Sonar']],
}

// Lower opening pressure before the last two objectives heat up.
export function waveExtra(index,delivered,elapsed){
 const {count,circuits,wave}=rounds
 const opening=index>=count-2&&delivered<circuits&&elapsed<wave.surgeDelay
 return wave.extra[index]-Number(opening)
}
