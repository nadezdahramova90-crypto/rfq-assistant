import type { RFQParams } from './types'

export const CONTACT_PLACEHOLDER = '[Contact]'

function materialEn(material: string): string {
  const m = material.trim().toLowerCase()
  if (m === 'алюминий' || m === 'al' || m === 'aluminum' || m === 'aluminium') return 'Aluminum'
  return material.trim() || '—'
}

function orderTypeEn(orderType: RFQParams['orderType']): string {
  return orderType === 'repeat' ? 'Repeat' : 'New'
}

/** English parameter list from extracted / manually edited RFQ values. */
export function formatRfqParamsEn(params: RFQParams): string {
  const lines = [
    `- Order type: ${orderTypeEn(params.orderType)}`,
    params.orderNumber.trim() ? `- Order number: ${params.orderNumber.trim()}` : '',
    `- Material: ${materialEn(params.material)}`,
    `- Layers: ${params.layers}`,
    `- Thickness: ${params.thickness} mm`,
    params.area > 0 ? `- Area: ${params.area} sq.m` : '',
    params.isIpcClass3 ? '- IPC Class 3: YES' : '',
    params.isSolderMask01 ? '- Min solder mask: 0.1' : '',
    !params.isIpcClass3 && !params.isSolderMask01 ? '- Complexity: standard' : '',
    `- X-Out: ${params.xOut ? 'YES' : 'NO'}`,
  ]
  return lines.filter(Boolean).join('\n')
}

export function buildDefaultEmailBody(params: RFQParams): string {
  return `Hi ${CONTACT_PLACEHOLDER},

Please provide RRFQ,
${formatRfqParamsEn(params)}`
}

export function personalizeEmailBody(body: string, contactName: string): string {
  const name = contactName.trim()
  const greeting = name ? `Hi ${name},` : 'Hi,'
  let next = body
  if (next.includes(CONTACT_PLACEHOLDER)) {
    next = next.replace(`Hi ${CONTACT_PLACEHOLDER},`, greeting).replaceAll(CONTACT_PLACEHOLDER, name || 'Team')
  }
  return next.replace(/^(Hi[^\n]*,)\n(?!\n)/, '$1\n\n')
}

export function depersonalizeEmailBody(body: string, contactName: string): string {
  const name = contactName.trim()
  if (!name) return body
  return body.replaceAll(name, CONTACT_PLACEHOLDER)
}
