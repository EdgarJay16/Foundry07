// Shared by the simulation, map picker and social service without loading a map.
export const arenaSeats=Object.freeze({foundry:12,school:4,train:2,tide:4,relay:8})
export const capacityFor=map=>Object.hasOwn(arenaSeats,map)?arenaSeats[map]:arenaSeats.foundry
