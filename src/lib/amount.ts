// Parse only decimal amounts and arithmetic. Never delete unknown characters
// (for example, interpreting "1e3" as "13" changes the user's balance).
export function evaluateExpression(input: string, kind: 'money' | 'weight' = 'money'): number {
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
    const match = /^(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)/.exec(source.slice(pos))
    if (!match) throw new Error(invalid)
    pos += match[0].length
    return checked(Number(match[0].replace(/,/g, '')))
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
