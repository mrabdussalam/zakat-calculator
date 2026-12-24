import { evaluateExpression } from '../amount'

test.each([
  ['0500', 500], ['$1,000.50', 1000.5], ['€1,000 + 250', 1250], ['1,000,000', 1000000],
  ['1 000', 1000], ['1\u00a0000', 1000], ['1\u202f000.50', 1000.5], ['1 000 000 + 500', 1000500],
  ['2*(100+50)', 300], ['(100+50)*2', 300], ['3x200', 600], ['5 - -3', 8],
  ['2 + 3 * 4', 14], ['.001 + 0.001', .002], ['2×3÷2',3], ['', 0]
])('evaluates the entire entry %s', (text, result) => {
  expect(evaluateExpression(text)).toBeCloseTo(result, 10)
})

test.each(['1e3', '5k', '2^3', '2**10', '5000+', '10/0', '2/(4-4)', '(100', '1 2', '1,00', '1 00', '1,000 000', '1 000,000', '1 0000',
  '1000.00.00', '1.2.3', '-5', '1-2', 'abc', '9007199254740992', '999999999*999999999', '5)'])(
  'rejects %s without discarding characters', input => expect(() => evaluateExpression(input)).toThrow()
)
test('weight calculations reject currency symbols', () => {
  expect(() => evaluateExpression('$10', 'weight')).toThrow()
})
