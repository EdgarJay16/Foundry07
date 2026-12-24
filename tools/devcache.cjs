// Process-local cache policy. Never change the user's profile or the OS temp directory.
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..','.cache')
for(const line of fs.readFileSync(path.join(__dirname,'cache.env'),'utf8').trim().split(/\r?\n/)){
 const [name,value]=line.split('=')
 const dir=path.join(root,value)
 fs.mkdirSync(dir,{recursive:true})
 process.env[name]=dir
}
process.env.F07_DEV_CACHE=root
module.exports={root,tmp:process.env.TEMP}
