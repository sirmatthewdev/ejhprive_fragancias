import type { Field, GlobalConfig } from 'payload'
import { isTeam } from '../access'

const num = (name: string, label: string, defaultValue: number, extra: { description?: string; notBelow?: string } = {}): Field => ({
  name, label, type: 'number', required: true, min: 0, defaultValue,
  admin: { description: extra.description },
  // «hasta» can't be lower than «desde»
  ...(extra.notBelow && {
    validate: (v: unknown, { siblingData }: { siblingData: unknown }) => {
      if (typeof v !== 'number' || v < 0) return 'Escribe un número.'
      const from = (siblingData as Record<string, unknown>)?.[extra.notBelow!]
      return typeof from !== 'number' || v >= from || 'No puede ser menor que el valor «desde».'
    },
  }),
}) as Field
const row = (...fields: Field[]): Field => ({ type: 'row', fields })

/** The shop's terms in numbers. The store shows them everywhere (home, product page, «Cómo comprar», legal) and in Google's data. */
export const Shipping: GlobalConfig = {
  slug: 'shipping',
  label: 'Envíos y cambios',
  admin: {
    group: 'Tienda',
    description: 'Estas cifras aparecen en toda la tienda y en lo que lee Google. Si cambias una, revisa también las respuestas de «Preguntas frecuentes»: su texto se escribe a mano.',
  },
  access: { read: () => true, update: isTeam },
  fields: [
    { name: 'carrier', label: 'Courier', type: 'text', required: true, defaultValue: 'Shalom' },
    row(num('costMin', 'Envío desde (S/)', 10), num('costMax', 'Envío hasta (S/)', 25, { notBelow: 'costMin' })),
    num('freeOver', 'Envío gratis en compras de más de (S/)', 300, { description: '0 = sin envío gratis.' }),
    row(num('prepMin', 'Preparación desde (horas hábiles)', 24), num('prepMax', 'Preparación hasta (horas hábiles)', 48, { notBelow: 'prepMin' })),
    row(num('transitMin', 'Viaje desde (días)', 2), num('transitMax', 'Viaje hasta (días)', 3, { notBelow: 'transitMin' })),
    num('returnDays', 'Días para devolver un frasco sellado', 7),
  ],
}
