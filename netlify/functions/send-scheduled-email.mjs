// named here so Netlify packs them with the function
import 'nodemailer'
import lib from '../lib/send-scheduled-email.js'
import modern from '../lib/modern.js'
export default modern(lib)
