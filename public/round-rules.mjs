// SI metres and seconds. Data only, shared by the browser, referee and UE exporter.
export const rounds={
 count:8,seconds:165,draft:12,report:8,win:5,circuits:2,
 stages:{draft:0,combat:1,report:2},
 radius:2.55,height:1.2,reclaim:16,passDelay:2,decoy:2,
 touch:{take:.34,seal:.7,open:1.2,deliver:.64},
 grace:1.35,return:4,soloReturn:3,rapid:2.35,
 cycles:{survey:5,blackout:8,scan:3},
 medals:[6,4,3,2,1],takeLimit:2,sealLimit:4,
 points:{take:4,seal:10,deliver:28,catch:3,kill:1,killLimit:4},
 wave:{period:29,rest:8,surgeDelay:90,start:3,max:8,sentinelShield:.44,extra:[0,1,1,2,2,2,3,3],base:.48,growth:.03},
 late:[0,0,0,0,0,2,4,6],
 // Each hand offers one mobile weapon, one medium-range and one precision.
 // Values are weapon indexes. Each weapon is issued with an optic and sidearm.
 weapons:[[1,5,8,10],[4,7,9],[0,6,12]],
 kits:{0:[2,2],1:[1,2],4:[64,2],5:[1,11],6:[2,2],7:[64,2],8:[1,11],9:[64,2],10:[1,11],12:[2,2]},
 // These modifiers are drawn once each per four rounds, with no boundary repeat.
 events:[['静默频段','Blackout'],['紧急空投','Rapid supply'],['快速增援','Rapid returns'],['脉冲扫描','Sonar']],
}

// In the final two rounds the extra attacker joins after the opening
// circuits or at 90 seconds, whichever comes first. No active bot despawns.
export function waveExtra(index,delivered,elapsed){
 const {count,circuits,wave}=rounds
 const opening=index>=count-2&&delivered<circuits&&elapsed<wave.surgeDelay
 return wave.extra[index]-Number(opening)
}
