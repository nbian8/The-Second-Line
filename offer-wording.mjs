// Adapt archived display text without changing recorded choices or exported JSON.
const wordings = [
  [
    "聯防提出 50 元賄賂",
    "聯防向你開價 50 元"
  ],
  [
    "司機收到聯防的 50 元賄賂",
    "聯防向你開價 50 元"
  ],
  [
    "向司機發出賄賂選擇",
    "向司機開價 50 元"
  ],
  [
    "司機收到聯防的賄賂選擇",
    "聯防向司機開價 50 元"
  ],
  [
    "司機收到賄賂提議",
    "聯防向司機開價 50 元"
  ],
  [
    "拒絕賄賂",
    "拒絕收買"
  ],
  [
    "你收下了賄賂",
    "你收下 50 元，出賣了乘客"
  ],
  [
    "賄賂收入",
    "聯防支付的款項"
  ]
]

export function offerWording(value) {
  if (typeof value !== 'string' || !/[賄贿]/.test(value)) return value
  let text = value.replaceAll('贿赂', '賄賂')
  for (const [oldText, newText] of wordings) text = text.replaceAll(oldText, newText)
  return text.replaceAll('賄賂', '收買').replace(/受[賄贿]/g, '接受收買')
}

const translated = new WeakMap()
export function offerFields(value) {
  if (!value || typeof value !== 'object') return offerWording(value)
  if (translated.has(value)) return translated.get(value)
  const result = Array.isArray(value) ? value.map(offerFields) : Object.fromEntries(Object.entries(value).map(([key, field]) => [key, offerFields(field)]))
  translated.set(value, result)
  return result
}
