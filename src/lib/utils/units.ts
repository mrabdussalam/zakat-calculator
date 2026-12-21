// Weight unit conversion utilities

export type WeightUnit = 'gram' | 'tola' | 'ounce'

export interface WeightUnitConfig {
  value: WeightUnit
  label: string
  symbol: string
  conversionFactor: number
}

// Define weight units and their conversion factors (to grams)
export const WEIGHT_UNITS: Record<WeightUnit, WeightUnitConfig> = {
  gram: {
    value: 'gram',
    label: 'Grams',
    symbol: 'g',
    conversionFactor: 1
  },
  tola: {
    value: 'tola',
    label: 'Tola',
    symbol: 't',
    conversionFactor: 11.6638 // 1 tola = 11.6638 grams
  },
  ounce: {
    value: 'ounce',
    label: 'Ounces',
    symbol: 'oz',
    conversionFactor: 31.1034768 // 1 troy ounce = 31.1034768 grams
  }
}

/**
 * Convert a weight from one unit to another
 * @param value The weight value to convert
 * @param fromUnit The unit to convert from
 * @param toUnit The unit to convert to
 * @returns The converted weight value
 */
export const convertWeight = (
  value: number,
  fromUnit: WeightUnit,
  toUnit: WeightUnit
): number => {
  // Handle edge cases
  if (value === 0 || isNaN(value)) return 0;
  if (fromUnit === toUnit) return value;

  // First convert to grams (our base unit)
  const valueInGrams = value * WEIGHT_UNITS[fromUnit].conversionFactor;

  // Then convert from grams to target unit
  const result = valueInGrams / WEIGHT_UNITS[toUnit].conversionFactor;

  // Return the result (rounding will be handled by the calling function if needed)
  return result;
}

/**
 * Convert a weight from a specific unit to grams
 * @param value The weight value to convert
 * @param fromUnit The unit to convert from
 * @returns The weight in grams
 */
export const toGrams = (value: number, fromUnit: WeightUnit): number => {
  // Handle edge cases
  if (value === 0 || isNaN(value)) return 0;

  return convertWeight(value, fromUnit, 'gram')
}

// Keep grams as the source of truth. Only the editable display rounds formatting noise.
export const fromGrams = (grams: number, unit: WeightUnit) => convertWeight(grams, 'gram', unit)

export function weightText(grams: number, unit: WeightUnit): string {
  return fromGrams(grams, unit).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 12 })
}

/**
 * Format a weight value with its unit symbol
 * @param value The weight value
 * @param unit The weight unit
 * @param fractionDigits Number of decimal places to show
 * @returns Formatted weight string with unit symbol
 */
export const formatWeight = (
  value: number,
  unit: WeightUnit,
  fractionDigits: number = 2
): string => {
  if (value === 0) return `-${WEIGHT_UNITS[unit].symbol}`
  return `${value.toFixed(fractionDigits)}${WEIGHT_UNITS[unit].symbol}`
} 