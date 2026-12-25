// Shared by the simulation, map picker and social service without loading a map.
export const arenaSeats=Object.freeze({foundry:12,school:4,train:2})
export const capacityFor=map=>map==='train'?arenaSeats.train:map==='school'?arenaSeats.school:arenaSeats.foundry
