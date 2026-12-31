// The browser shows its own balloon on an invalid field. This replaces it, on every form, with a message under the
// field, in the language of the interface (NFR-13).
const texts = {
  pt: { missing: 'Preencha este campo.', email: 'Escreva um email válido, por exemplo nome@dominio.pt.', short: 'Escreva pelo menos {n} caracteres.', invalid: 'Verifique este campo.' },
  en: { missing: 'Fill in this field.', email: 'Enter a valid email, for example name@domain.com.', short: 'Enter at least {n} characters.', invalid: 'Check this field.' },
}

export function fieldMessage(field: { type: string; minLength?: number; validity: { valueMissing: boolean; typeMismatch: boolean; tooShort: boolean } }, lang: string) {
  const t = texts[lang.startsWith('en') ? 'en' : 'pt']
  if (field.validity.valueMissing) return t.missing
  if (field.validity.typeMismatch && field.type === 'email') return t.email
  if (field.validity.tooShort) return t.short.replace('{n}', String(field.minLength))
  return t.invalid
}

export function showFieldErrorsInline(doc: Document = document) {
  doc.addEventListener('invalid', (e) => {
    const field = e.target as HTMLInputElement
    e.preventDefault()
    const holder = field.closest('label') ?? field.parentElement
    if (!holder) return
    holder.querySelector('[data-field-error]')?.remove()
    const message = doc.createElement('span')
    message.className = 'ui-field-error'
    message.setAttribute('data-field-error', '')
    message.setAttribute('role', 'alert')
    message.textContent = fieldMessage(field, doc.documentElement.lang)
    holder.append(message)
    field.setAttribute('aria-invalid', 'true')
    // the first invalid field of the form gets the focus, as the browser would do
    if (field.form?.querySelector(':invalid') === field) field.focus()
    const clear = () => {
      message.remove()
      field.removeAttribute('aria-invalid')
    }
    field.addEventListener('input', clear, { once: true })
    field.addEventListener('change', clear, { once: true })
  }, true)
}
