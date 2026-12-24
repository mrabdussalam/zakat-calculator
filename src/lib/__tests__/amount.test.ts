import { evaluateExpression, readQuantity } from '../amount'

test.each([
  ['0500', 500], ['$1,000.50', 1000.5], ['€1,000 + 250', 1250], ['1,000,000', 1000000],
  ['1,00,000', 100000], ['₹12,34,567.50', 1234567.5], ['10,00,00,000', 100000000], ['1,00,000 + 50,000', 150000],
  ['1 000', 1000], ['1\u00a0000', 1000], ['1\u202f000.50', 1000.5], ['1 000 000 + 500', 1000500],
  ['2*(100+50)', 300], ['(100+50)*2', 300], ['3x200', 600], ['5 - -3', 8],
  ['2 + 3 * 4', 14], ['.001 + 0.001', .002], ['2×3÷2',3], ['', 0]
])('evaluates the entire entry %s', (text, result) => {
  expect(evaluateExpression(text)).toBeCloseTo(result, 10)
})

test.each(['1e3', '5k', '2^3', '2**10', '5000+', '10/0', '2/(4-4)', '(100', '1 2', '1,00', '1 00', '1,00,00', '1,00,000,000', '100,00,000', '1,00,0000', '1 00 000', '1,000 000', '1 000,000', '1 0000',
  '1000.00.00', '1.2.3', '-5', '1-2', 'abc', '9007199254740992', '999999999*999999999', '5)'])(
  'rejects %s without discarding characters', input => expect(() => evaluateExpression(input)).toThrow()
)
test('weight calculations reject currency symbols', () => {
  expect(() => evaluateExpression('$10', 'weight')).toThrow()
})

test.each([
  ['1 000,50', 1000.5], ['1\u00a0000,50', 1000.5], ['1\u202f000', 1000], ['1,5', 1.5], ['1,500', 1.5],
  ['1 000 ₽', 1000], ['1 000,50 ₽ + 250', 1250.5], ['1 000.50', 1000.5], [',5', .5], ['(1,5+2,5)*2', 8]
])('in Russian reads %s as %d', (text, result) => {
  expect(evaluateExpression(text, 'money', 'ru')).toBeCloseTo(result, 10)
})

test.each(['1,000,000', '1,00,000', '1 000,000,5', '1 2', '1,5,5'])('in Russian rejects %s', input =>
  expect(() => evaluateExpression(input, 'money', 'ru')).toThrow()
)

test.each([['1 000,50', 1000.5], ['100 €', 100], ['1,500', 1500]])('in English reads %s as %d', (text, result) => {
  expect(evaluateExpression(text)).toBeCloseTo(result, 10)
})

// A group can't start with 0, so these are decimals written with a comma.
// English used to read them a thousand times too large, with no message.
test.each(['0,125', '0,500', '0,50,000', '0 500'])('in English rejects %s', input =>
  expect(() => evaluateExpression(input)).toThrow()
)

const quantityMessage = 'Enter a number or use +, −, ×, ÷ and parentheses.'

test.each([
  ['0.5', 'en', .5], ['1.5', 'en', 1.5], ['.5', 'en', .5], ['0.00000001', 'en', 1e-8],
  ['0.123456789012', 'en', .123456789012], ['21', 'en', 21], ['1,000', 'en', 1000], ['1,000.25', 'en', 1000.25],
  ['1,00,000', 'en', 100000], ['0.5 + 0.25', 'en', .75], ['', 'en', 0],
  ['0,5', 'ru', .5], ['1,5', 'ru', 1.5], ['0,125', 'ru', .125], ['0,00000001', 'ru', 1e-8], ['0.5', 'ru', .5], ['1 000,25', 'ru', 1000.25]
])('a quantity of %s in %s is read as %d', (text, locale, amount) => {
  expect(readQuantity(text, locale)).toEqual({ amount, message: '' })
})

test.each([
  ['0,5', 'en'], ['1,5', 'en'], ['0,125', 'en'], ['1,00', 'en'], ['0,00000001', 'en'], ['1e-8', 'en'], ['$5', 'en'], ['abc', 'en'],
  ['1,000,000', 'ru'], ['1,00,000', 'ru']
])('a quantity of %s in %s shows a message and has no amount', (text, locale) => {
  expect(readQuantity(text, locale)).toEqual({ amount: 0, message: quantityMessage })
})

test('a negative quantity shows a message', () => {
  expect(readQuantity('-5')).toEqual({ amount: 0, message: 'Enter a non-negative value.' })
})
