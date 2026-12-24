// Parse only decimal amounts and arithmetic. Never delete unknown characters
// (for example, interpreting "1e3" as "13" changes the user's balance).
const SPACES = ' \u00A0\u202F'

// Read one unsigned number at the start of text. Thousands are grouped in
// threes with one kind of separator. English: commas or spaces, decimal point
// (a decimal comma is accepted only after space groups, as in "1 000,50").
// English also reads South Asian lakh and crore commas, as in "1,00,000".
// A group never starts with 0, so an English "0,125" is rejected, not read as 125.
// Russian: spaces only, and a decimal point or comma ("1 000,50", "1,5").
function readNumber(text: string, decimalComma: boolean): { value: number, length: number } | null {
  const whole = /^\d+/.exec(text)?.[0]
  if (!whole) {
    const fraction = (decimalComma ? /^[.,]\d+/ : /^\.\d+/).exec(text)?.[0]
    return fraction ? { value: Number('0.' + fraction.slice(1)), length: fraction.length } : null
  }
  // Lakh grouping: pairs of digits, then a final group of three.
  const lakh = decimalComma ? undefined : /^(?!0)\d{1,2}(?:,\d{2})+,\d{3}(?!\d)/.exec(text)?.[0]
  let digits = lakh?.replaceAll(',', '') ?? whole
  let i = (lakh ?? whole).length
  let separator = lakh ? ',' : undefined
  if (!lakh && whole.length <= 3 && whole[0] !== '0') {
    while (true) {
      const char = text[i]
      const allowed = separator ? char === separator : SPACES.includes(char) || (char === ',' && !decimalComma)
      if (!char || !allowed || !/^\d{3}(?!\d)/.test(text.slice(i + 1))) break
      separator = char
      digits += text.slice(i + 1, i + 4)
      i += 4
    }
  }
  // In English, "1 000,50" has cents but "1 000,000" is ambiguous, so a
  // decimal comma there takes one or two digits.
  const commaPattern = decimalComma ? /^,\d+/ : /^,\d{1,2}(?!\d)/
  const commaFraction = text[i] === ',' && (decimalComma || (separator !== undefined && separator !== ',')) &&
    commaPattern.test(text.slice(i))
  if (text[i] === '.' || commaFraction) {
    const fraction = (commaFraction ? commaPattern : /^\.\d*/).exec(text.slice(i))?.[0] ?? ''
    digits += '.' + fraction.slice(1)
    i += fraction.length
  }
  return { value: Number(digits), length: i }
}

// locale 'ru' reads a comma as the decimal mark, so "1,5" is 1.5.
// Only money may carry a currency sign.
export type AmountKind = 'money' | 'weight' | 'quantity'

export function evaluateExpression(input: string, kind: AmountKind = 'money', locale = 'en'): number {
  const source = input.trim()
  if (!source) return 0
  const invalid = 'Enter a number or use +, −, ×, ÷ and parentheses.'
  if (source.length > 256) throw new Error('This expression is too long.')
  let pos = 0
  const peek = () => {
    while (pos < source.length && /\s/.test(source[pos])) pos++
    return source[pos]
  }
  const checked = (value: number) => {
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
      throw new Error('This value is too large.')
    }
    return value
  }
  function factor(): number {
    const token = peek()
    if (token === '+' || token === '-' || token === '−') {
      pos++
      return (token === '+' ? 1 : -1) * factor()
    }
    if (token === '(') {
      pos++
      const result = sum()
      if (peek() !== ')') throw new Error('Check the parentheses.')
      pos++
      return result
    }
    if (kind === 'money' && token && /\p{Sc}/u.test(token)) {
      pos++
      peek()
    }
    const number = readNumber(source.slice(pos), locale === 'ru')
    if (!number) throw new Error(invalid)
    pos += number.length
    // A currency sign may also follow the number, as in "1 000 ₽" or "100 €".
    const after = peek()
    if (kind === 'money' && after && /\p{Sc}/u.test(after)) pos++
    return checked(number.value)
  }
  function product(): number {
    let value = factor()
    while (true) {
      const op = peek()
      if (!op || !'*/xX×÷'.includes(op)) return value
      pos++
      const right = factor()
      const divide = op === '/' || op === '÷'
      if (divide && right === 0) throw new Error('Cannot divide by zero.')
      value = checked(divide ? value / right : value * right)
    }
  }
  function sum(): number {
    let value = product()
    while (true) {
      const op = peek()
      if (!op || !'+-−'.includes(op)) return value
      pos++
      const right = product()
      value = checked(op === '+' ? value + right : value - right)
    }
  }
  const result = sum()
  if (peek()) throw new Error(invalid)
  if (result < 0) throw new Error('Enter a non-negative value.')
  return result
}

// Read a coin or share quantity as typed. A quantity that can't be read has a
// message and no amount, so it can't be added by mistake.
export function readQuantity(text: string, locale = 'en'): { amount: number, message: string } {
  try {
    return { amount: evaluateExpression(text, 'quantity', locale), message: '' }
  } catch (error) {
    return { amount: 0, message: error instanceof Error ? error.message : 'Check this value.' }
  }
}
