/** Recuperación de GeoMax: desafíos efímeros, limitados y de un solo uso. */
import crypto from 'node:crypto'
const secret = crypto.randomBytes(32)
const challenges = new Map()
const limits = new Map()
const TTL = 10 * 60_000
const MAX_ATTEMPTS = 5
const digest = (challenge, code) => crypto.createHmac('sha256', secret).update(`${challenge}:${code}`).digest()
export function normalizeEmail(value) {
  const email = String(value ?? '').trim().toLowerCase()
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)) return ''
  return email
}
function prune() {
  const t=Date.now()
  for (const [key,r] of challenges) if(r.expires<=t) challenges.delete(key)
  for (const [key,r] of limits) if(r.expires<=t) limits.delete(key)
}
export function takeLimit(key, max, duration) {
  prune()
  const r=limits.get(key)
  if(r && r.count>=max) return false
  if(r) r.count++
  else {if(limits.size>=10000)return false; limits.set(key,{count:1,expires:Date.now()+duration})}
  return true
}
export function invalidateResets(userId) {
  for(const [key,r] of challenges) if(r.userId===userId) challenges.delete(key)
}
export const newChallengeId=()=>crypto.randomBytes(24).toString('hex')
export function issueReset(challenge,user) {
  prune(); invalidateResets(user.id)
  const code=String(crypto.randomInt(0,1_000_000)).padStart(6,'0')
  challenges.set(challenge,{userId:user.id,email:user.email,digest:digest(challenge,code),expires:Date.now()+TTL,attempts:0})
  return code
}
export function consumeReset(challenge,code,users) {
  prune()
  const r=challenges.get(challenge)
  if(!r)return null
  r.attempts++
  const match=/^\d{6}$/.test(code)&&crypto.timingSafeEqual(r.digest,digest(challenge,code))
  if(!match){if(r.attempts>=MAX_ATTEMPTS)challenges.delete(challenge);return null}
  challenges.delete(challenge)
  return users.find(u=>u.id===r.userId&&u.activo!==false&&u.email===r.email)||null
}
// Gmail SMTP (local o servidor compatible) y Brevo HTTPS (Render).
let transportPromise
function config() {
  const provider=String(process.env.GEOMAX_MAIL_PROVIDER||'smtp').trim().toLowerCase()
  if(provider==='brevo') {
    const key=String(process.env.GEOMAX_BREVO_API_KEY||'').trim()
    const sender=normalizeEmail(process.env.GEOMAX_MAIL_FROM)
    if(!key||!sender)throw new Error('Brevo no configurado')
    return {provider,key,sender}
  }
  if(provider!=='smtp')throw new Error('Proveedor de correo no reconocido')
  const user=normalizeEmail(process.env.GEOMAX_SMTP_USER)
  const pass=String(process.env.GEOMAX_SMTP_APP_PASSWORD||'').replace(/\s/g,'')
  if(!user||!pass)throw new Error('SMTP no configurado')
  return {provider,user,pass}
}
export async function prepareMailer() {
  const settings=config()
  if(settings.provider==='brevo')return {provider:'brevo'}
  const {user,pass}=settings
  if(!transportPromise) transportPromise=import('nodemailer').then(m=>m.default.createTransport({
    host:'smtp.gmail.com',port:465,secure:true,auth:{user,pass},
    connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
    tls:{minVersion:'TLSv1.2'}
  })).catch(e=>{transportPromise=null;throw e})
  return transportPromise
}
export async function sendResetCode(email,code) {
  const settings=config()
  const recipient=normalizeEmail(email)
  if(!recipient||!/^\d{6}$/.test(String(code)))throw new Error('Datos de recuperación inválidos')
  const subject='GeoMax — Código de recuperación de contraseña'
  const text=`Tu código de recuperación de GeoMax es: ${code}\n\nEs válido durante 10 minutos y solo se puede utilizar una vez. No lo compartas. Si no solicitaste el cambio, ignora este mensaje.`
  const name='GeoMax · MAX Inversiones'
  if(settings.provider==='brevo') {
    let response
    try {
      response=await fetch('https://api.brevo.com/v3/smtp/email',{
        method:'POST',
        headers:{'api-key':settings.key,'Content-Type':'application/json',Accept:'application/json'},
        body:JSON.stringify({sender:{name,email:settings.sender},to:[{email:recipient}],subject,textContent:text}),
        signal:AbortSignal.timeout(12000),redirect:'error'
      })
    } catch {
      console.error('[GeoMax correo] Brevo: conexión HTTPS fallida o tiempo de espera agotado.')
      throw new Error('No se pudo conectar con el servicio de correo')
    }
    // No registrar códigos, destinatarios, credenciales ni cuerpos de respuesta.
    if(!response.ok) {
      console.error(`[GeoMax correo] Brevo: HTTP ${response.status}. Revisar configuración y cuenta del proveedor.`)
      throw new Error('Servicio de correo rechazó la solicitud')
    }
    const result=await response.json().catch(()=>null)
    if(!result||typeof result.messageId!=='string'||!result.messageId) {
      console.error('[GeoMax correo] Brevo: respuesta sin identificador de mensaje.')
      throw new Error('Respuesta de correo inesperada')
    }
    console.info('[GeoMax correo] Brevo: solicitud aceptada por el proveedor.')
    return
  }
  const transport=await prepareMailer()
  await transport.sendMail({from:{name,address:settings.user},to:recipient,subject,text})
}
