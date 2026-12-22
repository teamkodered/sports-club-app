// Lets every handler in this folder run as a modern Netlify function.
// Why: old-style functions ("exports.handler") stop EVERY deploy once all Netlify settings together pass 4KB.
// Modern ones have no such limit. The handlers themselves are unchanged: they still get (event) and return
// { statusCode, headers, body }.
//
// TO ADD A FUNCTION: put the code in netlify/lib/NAME.js (exports.handler = async event => ...) and add
// netlify/functions/NAME.mjs with these lines (copy any existing one):
//   import lib from '../lib/NAME.js'
//   import modern from '../lib/modern.js'
//   export default modern(lib)
// If it uses npm packages (imapflow, nodemailer...), also add  import 'PACKAGE'  at the top of the .mjs, or Netlify
// leaves the package out and the function fails when called.
// Don't put a plain .js "exports.handler" file in netlify/functions: it brings the 4KB limit back.
module.exports = lib => async (req) => {
  const url = new URL(req.url)
  const hasBody = !['GET', 'HEAD'].includes(req.method)
  const res = await lib.handler({
    httpMethod: req.method,
    path: url.pathname,
    rawUrl: req.url,
    headers: Object.fromEntries(req.headers),
    queryStringParameters: Object.fromEntries(url.searchParams),
    body: hasBody ? await req.text() : null,
    isBase64Encoded: false,
  })
  const status = res?.statusCode || 200
  const empty = [101, 204, 205, 304].includes(status) || res?.body == null || res.body === ''
  return new Response(empty ? null : res.isBase64Encoded ? Buffer.from(res.body, 'base64') : res.body, { status, headers: res?.headers || {} })
}
