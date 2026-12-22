// named here so Netlify packs them with the function
import '@aws-sdk/client-s3'
import '@aws-sdk/s3-request-presigner'
import '@ffmpeg-installer/ffmpeg'
import lib from '../lib/trim-footage-clip.js'
import modern from '../lib/modern.js'
export default modern(lib)
