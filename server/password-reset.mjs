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
let transportPromise
function config() {
  return {user:normalizeEmail(process.env.GEOMAX_SMTP_USER),pass:String(process.env.GEOMAX_SMTP_APP_PASSWORD||'').replace(/\s/g,'')}
}
export async function prepareMailer() {
  const {user,pass}=config()
  if(!user||!pass)throw new Error('SMTP no configurado')
  if(!transportPromise) transportPromise=import('nodemailer').then(m=>m.default.createTransport({
    host:'smtp.gmail.com',port:465,secure:true,auth:{user,pass},
    connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
    tls:{minVersion:'TLSv1.2'}
  })).catch(e=>{transportPromise=null;throw e})
  return transportPromise
}
export async function sendResetCode(email,code) {
  const transport=await prepareMailer()
  const {user}=config()
  await transport.sendMail({from:{name:'GeoMax · MAX Inversiones',address:user},to:email,
    subject:'GeoMax — Código de recuperación de contraseña',
    text:`Tu código de recuperación de GeoMax es: ${code}\n\nEs válido durante 10 minutos y solo se puede utilizar una vez. No lo compartas. Si no solicitaste el cambio, ignora este mensaje.`})
}
