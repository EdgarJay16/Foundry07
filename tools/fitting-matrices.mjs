// Run in the project root with the same three alias as armory-check.mjs.
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {install,accessory} from '../public/furniture.mjs'
import {attachments,gunSlots} from '../public/loadout.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const loader=new GLTFLoader()
async function model(key){
 const bytes=await readFile('public/assets/'+key+'.glb')
 return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
}
const weapons=await Promise.all(gunSlots.map(i=>model(i<6?i:'w'+i)))
const parts=await model(6)
install(weapons,parts)
const table=weapons.map((weapon,i)=>{
 weapon.updateMatrixWorld(true)
 return Object.fromEntries(attachments.filter(a=>a.allow.includes(i)).map(a=>[a.key,accessory(weapon,a).matrixWorld.toArray()]))
})
await writeFile(join(process.env.F07_DEV_CACHE,'fitting-matrices.json'),JSON.stringify(table))
