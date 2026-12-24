// Wire order is fixed. Only indices travel across the network, never arbitrary
// colours, preview transforms or names. The last three sliders centre on 4.
export const looks=Object.freeze([
 '0210100444','3021111563','4133222376','6442321352','2354020454','7605202634'
])
const valid=/^[0-7]{3}[0-5][0-3][0-2]{2}[0-8]{3}$/
export const normalizeLook=(value,index=0)=>
 typeof value==='string'&&value.length===10&&valid.test(value)?value:
 Number.isInteger(index)&&index>=0&&index<looks.length?looks[index]:looks[0]

// Original fabric, coated lens and safety tape colours in display sRGB.
export const dyes=['#626d55','#84775f','#555951','#465d6b','#635449','#7c8277','#424548','#9a8b6c']
export const lenses=['#a77e49','#526f80','#777e70','#95513d','#565965','#b1b1a3']
export const piping=['#d78a33','#afc6ba','#c35b3b','#696960']
