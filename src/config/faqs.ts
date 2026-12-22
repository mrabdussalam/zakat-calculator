import type { SourceKey } from './sources'

export interface FAQItem {
  question: string
  answer: string
  sources?: SourceKey[]
}

function question(question: string, answer: string, ...sources: SourceKey[]): FAQItem {
  return { question, answer, sources }
}

// The assistant has the same guidance as the visible Help sections. Sources
// describe the topic and may follow a different method from the calculator.
export const helpTopics = {
  cash: [
    question('Which cash balances should I include?', 'Include the portion of cash, checking, savings and digital wallets you count for this zakat year. If only part of a balance qualifies, enter that part once.', 'basics'),
    question('How is foreign currency calculated?', 'Select the currency for each balance. The calculator converts it to your base currency before adding it to your other holdings.'),
    question('Do I subtract nisab from my cash?', 'No. Nisab is the threshold for the combined qualifying balance. Once you reach it, the rate applies to the full qualifying balance.', 'nisab')
  ],
  metals: [
    question('How are gold and silver valued?', 'Enter the weight and purity of each holding. The calculator prices the pure metal content and includes the qualifying value with your other assets.', 'metals'),
    question('Is personal jewelry subject to zakat?', 'Scholars differ. This calculator excludes regularly worn jewelry and includes occasional and investment pieces. The Hanafi view generally includes personal gold and silver jewelry. Ask a qualified scholar which approach applies to you.'),
    question('What about mixed metals and precious stones?', 'Enter the metal weight without stones. Select the fineness for each metal. For example, sterling silver is 92.5% silver.')
  ],
  active: [
    question('How are actively traded stocks handled?', 'This calculator includes the full current market value of shares held for resale. Enter your share count and ticker.', 'shares')
  ],
  passive: [
    question('How are passive investments estimated?', 'Quick Estimate counts 30% of the long-term investment value as qualifying wealth. This is an estimate, not the zakat rate. Other methods use different percentages or company accounts. The detailed CRI option is unavailable.', 'shares')
  ],
  dividend: [
    question('How are dividends handled?', 'Enter qualifying dividend income once. Leave out dividends you have already included in cash or another balance. The calculator combines them with your other qualifying assets.')
  ],
  funds: [
    question('How are investment funds calculated?', 'This calculator includes 30% of passive funds as an estimate and the full market value of actively traded funds. The appropriate treatment depends on how the investment is held.', 'shares')
  ],
  crypto: [
    question('How is cryptocurrency valued?', 'Enter the quantity you are including for this year. Its market value counts toward nisab. Treatment of tokens can depend on their purpose and what they represent.', 'crypto'),
    question('Which coins are supported?', 'Enter a ticker such as BTC or ETH. Check the asset name because several tokens can share a symbol.'),
    question('How do I update prices?', 'Use Refresh prices above the holdings. Review any previous or backup prices flagged in the summary.')
  ],
  retirement: [
    question('When are retirement funds included?', 'The calculator uses the estimated amount you can withdraw after taxes and penalties. Treatment of restricted accounts varies. The Fiqh Council describes an annual approach.', 'retirement'),
    question('How do I enter taxes and penalties?', 'Enter your estimated percentages separately. Use zero for any deduction that does not apply. For restricted funds, choose Annual Payment to include the net withdrawal or Defer Payment to exclude it.'),
    question('What if I cannot pay from other funds?', 'A withdrawal can carry tax or penalty consequences. Discuss your circumstances with a qualified scholar and an appropriate financial professional.', 'retirement')
  ],
  primary: [
    question('Is my primary home included?', 'A home you live in is exempt here. Its value is recorded for your reference and does not count toward nisab.', 'property'),
    question('What if I have multiple homes?', 'Consider how each property is used. A rental and a property held for resale receive different treatment.', 'rental', 'property')
  ],
  rental: [
    question('How are rentals calculated?', 'The calculator counts net rental income, excluding the rental property itself. Avoid counting income already included in a cash balance.', 'property', 'rental'),
    question('What expenses can I deduct?', 'Enter qualifying expenses directly related to the rental, such as maintenance and management fees. Avoid deducting the same payment again as a liability.', 'rental')
  ],
  sale: [
    question('When is a property for sale included?', 'The calculator includes the market value when you mark the property as actively for sale. Intention and circumstances can affect the ruling.', 'property'),
    question('How do I estimate the property value?', 'Use a recent appraisal or comparable sales to estimate the current market value of your share.'),
    question('What if I am not actively selling?', 'The sale field is excluded here until marked active. If you bought the property for resale, ask a scholar how to treat it before listing.', 'property')
  ],
  vacant: [
    question('How is vacant land treated?', 'This calculator includes sale proceeds once marked sold. Land held for trading may require different treatment before sale. Ask a qualified scholar about your intention and use.', 'property'),
    question('How do I determine the value?', 'Use an appraisal or comparable land prices for record keeping and the actual sale price for sold land.')
  ],
  receivables: [
    question('Which debts owed to me count?', 'Enter money you reasonably expect to collect. If repayment is doubtful, seek advice on when to include it.', 'receivables', 'debts'),
    question('What if a loan is repaid?', 'Move the repaid portion into cash if you still hold it. Remove the same amount from receivables so it is counted once.', 'receivables')
  ],
  liabilities: [
    question('How are long-term debts handled?', 'The annual field is for eligible principal payments due within the next lunar year. Exclude interest and later payments. Scholars differ on which deductions apply.', 'debts'),
    question('Are all liabilities deductible?', 'Only enter obligations you consider deductible. The calculator subtracts short-term debt and the annual portion of long-term debt once. Some guidance limits deductions to payments you may struggle to afford.', 'debts'),
    question('Can I deduct my student loan?', 'If repayments have started, consider only qualifying principal installments due in the coming lunar year. Check your circumstances with a scholar.', 'loans', 'debts'),
    question('Can I deduct my mortgage?', 'Enter only eligible principal due within the coming lunar year. Leave out interest and the remaining long-term balance.', 'debts'),
    question('Are business loans deductible?', 'Treatment depends on the purpose and repayment terms. Enter only eligible principal due in the relevant period.', 'loans'),
    question('What about monthly bills?', 'Include eligible outstanding bills or rent already due. Leave out future expenses that have not been incurred.', 'debts')
  ]
} satisfies Record<string, FAQItem[]>

export type HelpTopic = keyof typeof helpTopics

export const commonGuidance = [
  question('How does this calculator check nisab?', 'It uses the lower current value of 85 grams of gold and 612.36 grams of silver. It compares the combined qualifying balance after deductions with that threshold at display precision. Below it, nothing is due. At or above it, 2.5% applies to the whole qualifying amount.', 'nisab'),
  question('How do I handle a mixed balance?', 'Enter just the portion that qualifies for your zakat year. The app does not decide how long you have held each amount. Ask a qualified scholar if unsure how the lunar year applies.', 'basics')
]
