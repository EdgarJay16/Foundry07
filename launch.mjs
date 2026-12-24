import {openGame} from './tools/open-web.mjs'
import {server} from './server.mjs'
function launch(){
 const url=process.env.F07_PRIVATE_HOST==='1'?'http://127.0.0.1:'+server.address().port+'/?friends=1':'http://localhost:'+server.address().port+'/'
 openGame(url)
}
if(server.listening)launch()
else server.once('listening',launch)
