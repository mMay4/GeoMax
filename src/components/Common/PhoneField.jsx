import {useId} from 'react'
import {QUOTE_CONTACT_COUNTRIES,splitQuoteContact} from '../../utils/quote-contact'

export default function PhoneField({value='',onChange}){
  const uid=useId()
  const {country,number}=splitQuoteContact(value)
  const config=QUOTE_CONTACT_COUNTRIES[country]
  return <div style={{display:'grid',gap:'6px',minWidth:0}}>
    <label htmlFor={uid}>Número de WhatsApp (obligatorio)</label>
    <div style={{display:'grid',gridTemplateColumns:'minmax(105px, 42%) minmax(0,1fr)',gap:'8px',alignItems:'center'}}>
      <select aria-label="Prefijo del país" value={country} onChange={e=>onChange('+'+QUOTE_CONTACT_COUNTRIES[e.target.value].prefix)} style={{width:'100%',minWidth:0}}>{Object.entries(QUOTE_CONTACT_COUNTRIES).map(([key,c])=><option key={key} value={key}>{c.label}</option>)}</select>
      <input id={uid} type="tel" inputMode="numeric" autoComplete="tel-national" required pattern={`[0-9]{${config.length}}`} maxLength={config.length} placeholder={config.example} value={number} onChange={e=>onChange('+'+config.prefix+e.target.value.replace(/\D/g,'').slice(0,config.length))} style={{width:'100%',minWidth:0}}/>
    </div>
  </div>
}
