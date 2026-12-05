/** Contactos internacionales para cotizaciones y enlaces de WhatsApp. */
export const QUOTE_CONTACT_COUNTRIES = {
  BO: { label: 'Bolivia (+591)', prefix: '591', length: 8, example: '70000000' },
  CL: { label: 'Chile (+56)', prefix: '56', length: 9, example: '912345678' },
  AR: { label: 'Argentina (+54)', prefix: '549', length: 10, example: '1123456789' }
}

// El 9 internacional de los móviles argentinos es necesario para WhatsApp.
export function splitQuoteContact(value, country = 'BO') {
  const raw = String(value ?? '').trim()
  if (!raw.startsWith('+') && !raw.startsWith('00')) return { country, number: raw }
  const digits = raw.replace(/^\+|^00/, '').replace(/[ ()-]/g, '')
  if (!/^\d+$/.test(digits)) return { country, number: raw }
  for (const [key, config] of Object.entries(QUOTE_CONTACT_COUNTRIES)) {
    if (digits.startsWith(config.prefix)) return { country: key, number: digits.slice(config.prefix.length) }
  }
  // Admite un número argentino pegado con +54 y sin el 9 internacional.
  if (digits.startsWith('54') && digits.length === 12) return { country: 'AR', number: digits.slice(2) }
  return { country, number: raw }
}

export function formatQuoteContact(country, value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const parsed = splitQuoteContact(raw, country)
  const config = QUOTE_CONTACT_COUNTRIES[parsed.country]
  if (!config || !/^[0-9 ()-]+$/.test(parsed.number)) throw new Error('Introduce un número de contacto válido de Bolivia, Chile o Argentina.')
  let digits = parsed.number.replace(/\D/g, '')
  // Acepta el 9 adicional si se introduce manualmente en el campo argentino.
  if (parsed.country === 'AR' && digits.length === 11 && digits.startsWith('9')) digits = digits.slice(1)
  if (digits.length !== config.length || digits.startsWith('0')) {
    throw new Error(parsed.country === 'AR' ? 'Argentina: introduce 10 dígitos con código de área, sin 0 inicial ni 15.' : `${config.label}: introduce ${config.length} dígitos sin el prefijo internacional.`)
  }
  return `+${config.prefix}${digits}`
}
