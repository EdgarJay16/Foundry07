// Model codes are confined to the armory. Combat copy uses the weapon's role.
const names=[
 ['射手步枪','Marksman rifle'],['冲锋枪','SMG'],['手枪','Pistol'],['战术刀','Knife'],
 ['突击步枪','Assault rifle'],['连发霰弹枪','Repeating shotgun'],['栓动狙击枪','Bolt-action rifle'],
 ['轻机枪','Light machine gun'],['短卡宾枪','Carbine'],['战斗步枪','Battle rifle'],
 ['双管霰弹枪','Double-barrel'],['左轮手枪','Revolver'],['复合弓','Compound bow']
]
export const weaponTitle=(L,i)=>names[i]?L(...names[i]):'—'
