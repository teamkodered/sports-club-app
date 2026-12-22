// named here so Netlify packs them with the function
import 'node-ical'
import lib from '../lib/calendar-events.js'
import modern from '../lib/modern.js'
export default modern(lib)
