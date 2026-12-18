
export const MANUAL_PDF_URL='https://github.com/mMay4/GeoMax/blob/main/docs/ManualGeoMax.pdf'

export function validateManualUrl(value){
  try{
    const url=new URL(String(value||'').trim())
    if(url.protocol!=='https:'||url.username||url.password||url.port)return ''
    if(!['github.com','raw.githubusercontent.com'].includes(url.hostname))return ''
    if(!/\.pdf$/i.test(url.pathname))return ''
    return url.href
  }catch{return ''}
}
export function resolveManualUrl(envValue){
  return validateManualUrl(envValue||MANUAL_PDF_URL)
}
