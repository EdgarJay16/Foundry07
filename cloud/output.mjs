// The checkout owns its own runtime, test screenshots and private reports.
import {basename,dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const base=resolve(dirname(fileURLToPath(import.meta.url)),'..')
export const output=resolve(base,'..',basename(base)+'-cloud')
