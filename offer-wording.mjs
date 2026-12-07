// Compatibility with wording saved by earlier game versions.
const wordings = [
  [
    "聯防要求你承認載客。收下 50 元，男孩會失去司機庇護；拒絕，則繼續守約送他到交付區。",
    "聯防要你透露男孩是否在車上。收下這筆錢，男孩就會失去你的庇護。你也可以拒絕，照約定送他到交付區。"
  ],
  [
    "聯防提出 50 元賄賂，司機待決定是否守約。",
    "聯防試圖用 50 元收買司機，等待司機回覆。"
  ],
  [
    "收下後男孩會失去司機庇護；拒絕則繼續守約。",
    "聯防要你透露男孩是否在車上。收下這筆錢，男孩就會失去你的庇護。你也可以拒絕，照約定送他到交付區。"
  ],
  [
    "聯防向你開價 50 元",
    "聯防想用 50 元收買你"
  ],
  [
    "聯防提出 50 元賄賂",
    "聯防想用 50 元收買你"
  ],
  [
    "司機收到聯防的 50 元賄賂",
    "聯防想用 50 元收買你"
  ],
  [
    "向司機發出賄賂選擇",
    "向司機提出收買條件"
  ],
  [
    "聯防已向司機開價 50 元",
    "聯防試圖用 50 元收買司機"
  ],
  [
    "聯防向司機開價 50 元",
    "聯防試圖用 50 元收買司機"
  ],
  [
    "司機收到聯防的賄賂選擇",
    "聯防試圖用 50 元收買司機"
  ],
  [
    "司機收到賄賂提議",
    "聯防試圖用 50 元收買司機"
  ],
  [
    "向司機開價 50 元",
    "向司機提出收買條件"
  ],
  [
    "收下 50 元，承認載客",
    "收下 50 元，透露男孩在車上"
  ],
  [
    "拒絕並守約",
    "拒絕，繼續送男孩"
  ],
  [
    "你收下那筆錢，也承認了載客。",
    "你收下了聯防的錢，透露男孩在車上。"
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
  if (typeof value !== 'string' || !/賄|贿|開價|載客|守約|司機庇護/.test(value)) return value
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
