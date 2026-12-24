// Lightweight user-interface regression. Omits 3D and audio.
if(process.argv.includes('--file-controls'))require('./file-controls.cjs')
else if(process.argv.includes('--friends-public'))require('./friend-pages.cjs')
else require('./night.cjs')
