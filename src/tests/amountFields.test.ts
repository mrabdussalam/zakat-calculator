import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { evaluateExpression } from '@/lib/amount'

// Every amount a person types should go through the shared parser
// (AmountInput or evaluateExpression). parseFloat silently keeps only the
// leading digits, so "1,000" became 1 and "1500.75" became 150075 in Real Estate.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

const calculators = join(__dirname, '..', 'components', 'calculators')

test.each(sourceFiles(calculators))('%s does not parse typed amounts with parseFloat', file => {
  expect(readFileSync(file, 'utf8')).not.toMatch(/parseFloat\(/)
})

// Browsers drop the comma in a number box before the app sees the text, so
// "0,5" BTC became 5 and "1,5" shares became 15.
test.each(sourceFiles(calculators))('%s has no type="number" box', file => {
  expect(readFileSync(file, 'utf8')).not.toMatch(/type=\{?["']number["']/)
})

test.each([
  ['250,000.50', 250000.5],
  ['1500.75', 1500.75],
  ['$1,200 - 300', 900],
  ['0.5', 0.5]
])('a Real Estate entry of %s is read as %d', (text, amount) => {
  expect(evaluateExpression(text)).toBeCloseTo(amount, 10)
})
