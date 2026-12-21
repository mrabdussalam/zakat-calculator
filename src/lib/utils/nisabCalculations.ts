import { NISAB } from '@/store/constants';
import { useCurrencyStore } from '@/lib/services/currency';
import { CurrencyConversionService } from '@/lib/services/currencyConversion';
import { CacheValidationService } from '@/lib/services/cacheValidation';
import { FALLBACK_METAL_PRICES } from '@/lib/constants/metals';
import { FALLBACK_RATES } from '@/lib/constants/currency';

// Minimum acceptable metal prices per gram in USD to detect suspicious data
const MIN_ACCEPTABLE_PRICES = {
    gold: 50,  // Minimum acceptable gold price per gram in USD
    silver: 0.5 // Minimum acceptable silver price per gram in USD
};

/**
 * Calculate nisab thresholds based on metal prices and target currency
 * This is a pure function that doesn't rely on state management for calculated values
 */
export function calculateNisabThresholds(
    metalPrices: {
        gold: number;
        silver: number;
        currency: string;
        goldUSD?: number;
        silverUSD?: number;
        exchangeRate?: number;
        lastUpdated?: Date | string;
        isCache?: boolean;
        source?: string;
        timestamp?: string | number;
    },
    targetCurrency: string
): {
    goldThreshold: number;
    silverThreshold: number;
    nisabValue: number;
    metalUsed: 'gold' | 'silver';
    isDirectGoldPrice: boolean;
    isDirectSilverPrice: boolean;
    usedFallback: boolean;
} {
    // Initialize flags for direct price availability
    let isDirectGoldPrice = false;
    let isDirectSilverPrice = false;
    let usedFallback = false;

    // Get the source currency from the metal prices
    const sourceCurrency = metalPrices.currency || 'USD';

    // Initialize prices in target currency
    let goldPriceInTargetCurrency = 0;
    let silverPriceInTargetCurrency = 0;

    console.log('calculateNisabThresholds input:', {
        metalPrices,
        targetCurrency,
        sourceCurrency,
        timestamp: metalPrices.timestamp || new Date().toISOString(),
        isCached: !!metalPrices.isCache,
        source: metalPrices.source || 'unknown'
    });

    // IMPORTANT: Always prioritize USD prices as the base for conversion
    // This is the key change to fix the currency issues

    // Check if we have USD prices available (either directly or via goldUSD/silverUSD)
    const hasUSDPrices = (
        (metalPrices.currency === 'USD' && metalPrices.gold > 0 && metalPrices.silver > 0) ||
        (metalPrices.goldUSD !== undefined && metalPrices.goldUSD > 0 &&
            metalPrices.silverUSD !== undefined && metalPrices.silverUSD > 0)
    );

    // If target currency is USD and we have USD prices, use them directly
    if (targetCurrency === 'USD' && hasUSDPrices) {
        // Use direct USD prices if available
        if (metalPrices.currency === 'USD') {
            goldPriceInTargetCurrency = metalPrices.gold;
            silverPriceInTargetCurrency = metalPrices.silver;
        } else {
            // Use the USD prices stored in goldUSD/silverUSD
            goldPriceInTargetCurrency = metalPrices.goldUSD !== undefined ? metalPrices.goldUSD : 0;
            silverPriceInTargetCurrency = metalPrices.silverUSD !== undefined ? metalPrices.silverUSD : 0;
        }

        isDirectGoldPrice = true;
        isDirectSilverPrice = true;

        console.log('Using direct USD prices:', {
            goldPriceInTargetCurrency,
            silverPriceInTargetCurrency,
            currency: 'USD'
        });
    }
    // If we have USD prices but need to convert to another currency
    else if (hasUSDPrices) {
        // Get the USD prices with null checks
        const goldUSD = metalPrices.currency === 'USD' ?
            metalPrices.gold : (metalPrices.goldUSD !== undefined ? metalPrices.goldUSD : 0);
        const silverUSD = metalPrices.currency === 'USD' ?
            metalPrices.silver : (metalPrices.silverUSD !== undefined ? metalPrices.silverUSD : 0);

        // Convert from USD to target currency using our currency service
        goldPriceInTargetCurrency = CurrencyConversionService.convert(
            goldUSD,
            'USD',
            targetCurrency,
            { logPrefix: 'NisabCalc-Gold' }
        );

        silverPriceInTargetCurrency = CurrencyConversionService.convert(
            silverUSD,
            'USD',
            targetCurrency,
            { logPrefix: 'NisabCalc-Silver' }
        );

        console.log('Converted from USD to target currency:', {
            goldUSD,
            silverUSD,
            goldPriceInTargetCurrency,
            silverPriceInTargetCurrency,
            targetCurrency
        });
    }
    // If we don't have USD prices but source and target currencies match
    else if (sourceCurrency === targetCurrency) {
        // Use the prices directly since currencies match
        goldPriceInTargetCurrency = metalPrices.gold;
        silverPriceInTargetCurrency = metalPrices.silver;

        isDirectGoldPrice = true;
        isDirectSilverPrice = true;

        console.log('Using direct prices (same currency):', {
            goldPriceInTargetCurrency,
            silverPriceInTargetCurrency,
            currency: targetCurrency
        });

        // For specific currencies known to have issues, validate the prices
        if (['AED', 'INR', 'PKR', 'SAR'].includes(targetCurrency)) {
            // Check if the prices seem reasonable based on USD conversion
            const expectedGoldPrice = getExpectedPriceInCurrency(50, 'USD', targetCurrency, 'gold');
            const expectedSilverPrice = getExpectedPriceInCurrency(0.5, 'USD', targetCurrency, 'silver');

            const goldPriceRatio = goldPriceInTargetCurrency / expectedGoldPrice;
            const silverPriceRatio = silverPriceInTargetCurrency / expectedSilverPrice;

            // If prices are significantly off from expected values, use fallback conversion
            if (goldPriceRatio < 0.1 || goldPriceRatio > 10 ||
                silverPriceRatio < 0.1 || silverPriceRatio > 10) {

                console.warn(`Prices for ${targetCurrency} seem incorrect, using fallback conversion`, {
                    actual: { gold: goldPriceInTargetCurrency, silver: silverPriceInTargetCurrency },
                    expected: { gold: expectedGoldPrice, silver: expectedSilverPrice },
                    ratio: { gold: goldPriceRatio, silver: silverPriceRatio }
                });

                // Use fallback conversion
                goldPriceInTargetCurrency = expectedGoldPrice;
                silverPriceInTargetCurrency = expectedSilverPrice;
                usedFallback = true;
            }
        }
    }
    // If we need to convert from source currency to target currency
    else {
        // First try to convert to USD, then to target currency
        // This two-step conversion is more reliable than direct conversion for some currency pairs

        // Step 1: Convert from source to USD
        const goldUSD = CurrencyConversionService.convert(
            metalPrices.gold,
            sourceCurrency,
            'USD',
            { logPrefix: 'NisabCalc-ToUSD-Gold' }
        );

        const silverUSD = CurrencyConversionService.convert(
            metalPrices.silver,
            sourceCurrency,
            'USD',
            { logPrefix: 'NisabCalc-ToUSD-Silver' }
        );

        // Step 2: Convert from USD to target
        goldPriceInTargetCurrency = CurrencyConversionService.convert(
            goldUSD,
            'USD',
            targetCurrency,
            { logPrefix: 'NisabCalc-FromUSD-Gold' }
        );

        silverPriceInTargetCurrency = CurrencyConversionService.convert(
            silverUSD,
            'USD',
            targetCurrency,
            { logPrefix: 'NisabCalc-FromUSD-Silver' }
        );

        console.log('Two-step conversion via USD:', {
            source: { gold: metalPrices.gold, silver: metalPrices.silver, currency: sourceCurrency },
            usd: { gold: goldUSD, silver: silverUSD },
            target: { gold: goldPriceInTargetCurrency, silver: silverPriceInTargetCurrency, currency: targetCurrency }
        });
    }

    // Calculate nisab thresholds using the weights and prices
    const goldGrams = NISAB.GOLD.GRAMS; // 85g
    const silverGrams = NISAB.SILVER.GRAMS; // 612.36g

    const goldThreshold = goldPriceInTargetCurrency * goldGrams;
    const silverThreshold = silverPriceInTargetCurrency * silverGrams;

    // The nisab value is the lower of the two thresholds
    const nisabValue = Math.min(goldThreshold, silverThreshold);
    const metalUsed = nisabValue === goldThreshold ? 'gold' : 'silver';

    // Log the calculated values
    console.log('calculateNisabThresholds result:', {
        goldThreshold,
        silverThreshold,
        nisabValue,
        metalUsed,
        targetCurrency,
        isDirectGoldPrice,
        isDirectSilverPrice,
        usedFallback
    });

    // Perform validation for specific currencies
    const validationResult = validateNisabValues(goldThreshold, silverThreshold, targetCurrency);

    // If validation fails and we haven't already used fallback values, recalculate with fallbacks
    if (!validationResult.isValid && !usedFallback) {
        console.warn('Validation failed for calculated nisab values. Using fallback values.', validationResult.reason);

        const backup = FALLBACK_METAL_PRICES[targetCurrency]
        if (backup) {
            const gold = backup.gold * goldGrams
            const silver = backup.silver * silverGrams
            return {
                goldThreshold: gold, silverThreshold: silver, nisabValue: Math.min(gold, silver),
                metalUsed: gold <= silver ? 'gold' : 'silver',
                isDirectGoldPrice: false, isDirectSilverPrice: false, usedFallback: true
            }
        }
    }

    return {
        goldThreshold,
        silverThreshold,
        nisabValue,
        metalUsed,
        isDirectGoldPrice,
        isDirectSilverPrice,
        usedFallback
    };
}

// Helper function to get expected price in a currency based on USD reference price
function getExpectedPriceInCurrency(usdPrice: number, fromCurrency: string, toCurrency: string, metal: 'gold' | 'silver'): number {
    try {
        // First try to use the currency conversion service
        return CurrencyConversionService.convert(
            usdPrice,
            fromCurrency,
            toCurrency,
            { logPrefix: `NisabCalc-Min${metal.charAt(0).toUpperCase() + metal.slice(1)}Check` }
        );
    } catch (error) {
        console.warn(`Failed to convert ${metal} price from ${fromCurrency} to ${toCurrency}:`, error);

        // Fallback to canonical conversion rates for common currencies
        const toCurrencyUpper = toCurrency.toUpperCase();
        if (FALLBACK_RATES[toCurrencyUpper]) {
            const convertedPrice = usdPrice * FALLBACK_RATES[toCurrencyUpper];
            console.log(`Using canonical fallback conversion: ${usdPrice} USD → ${convertedPrice.toFixed(2)} ${toCurrency}`);
            return convertedPrice;
        }

        // If no hardcoded rate, return the original price as a last resort
        return usdPrice;
    }
}

/**
 * Validate nisab values against expected ranges for common currencies
 * This helps detect conversion issues
 */
export function validateNisabValues(
    goldThreshold: number,
    silverThreshold: number,
    currency: string
): { isValid: boolean; reason?: string } {
    // Use a broad sanity check in USD, independent of any one day's quote.
    const rate = FALLBACK_RATES[currency]
    if (!rate) return { isValid: true }
    const gold = goldThreshold / NISAB.GOLD.GRAMS / rate
    const silver = silverThreshold / NISAB.SILVER.GRAMS / rate
    return gold >= 50 && gold <= 350 && silver >= 0.5 && silver <= 8
        ? { isValid: true }
        : { isValid: false, reason: 'Metal prices outside expected range for ' + currency }
}

/**
 * Force refresh the Nisab calculations by clearing any cached data
 * and recalculating with fresh exchange rates
 */
export async function refreshNisabCalculations(
    metalPrices: {
        gold: number;
        silver: number;
        currency: string;
        goldUSD?: number;
        silverUSD?: number;
    },
    targetCurrency: string
): Promise<{
    goldThreshold: number;
    silverThreshold: number;
    nisabValue: number;
    metalUsed: 'gold' | 'silver';
    refreshed: boolean;
}> {
    console.log('Refreshing Nisab calculations...', {
        sourceCurrency: metalPrices.currency,
        targetCurrency,
        goldPrice: metalPrices.gold,
        silverPrice: metalPrices.silver
    });

    // First, try to refresh the exchange rates
    const currencyStore = useCurrencyStore.getState();
    let refreshed = false;
    const refreshErrors = [];

    try {
        // Force refresh the rates for both the source and target currencies
        if (metalPrices.currency !== targetCurrency) {
            console.log(`Refreshing exchange rates for source currency: ${metalPrices.currency}`);
            try {
                await currencyStore.forceRefreshRates(metalPrices.currency);
                console.log(`Successfully refreshed rates for ${metalPrices.currency}`);
            } catch (sourceError) {
                console.error(`Failed to refresh rates for ${metalPrices.currency}:`, sourceError);
                refreshErrors.push(`Source currency refresh failed: ${sourceError instanceof Error ? sourceError.message : String(sourceError)}`);
            }

            console.log(`Refreshing exchange rates for target currency: ${targetCurrency}`);
            try {
                await currencyStore.forceRefreshRates(targetCurrency);
                console.log(`Successfully refreshed rates for ${targetCurrency}`);
                refreshed = true;
            } catch (targetError) {
                console.error(`Failed to refresh rates for ${targetCurrency}:`, targetError);
                refreshErrors.push(`Target currency refresh failed: ${targetError instanceof Error ? targetError.message : String(targetError)}`);
            }
        } else {
            console.log(`Refreshing exchange rates for currency: ${targetCurrency}`);
            await currencyStore.forceRefreshRates(targetCurrency);
            console.log(`Successfully refreshed rates for ${targetCurrency}`);
            refreshed = true;
        }
    } catch (error) {
        console.error('Failed to refresh exchange rates:', error);
        refreshErrors.push(`General refresh error: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Define currencies that need special handling
    const currenciesNeedingSpecialHandling = ['AED', 'INR', 'PKR', 'SAR'];

    // Special handling for currencies that have shown issues with direct conversion
    if (currenciesNeedingSpecialHandling.includes(targetCurrency) ||
        currenciesNeedingSpecialHandling.includes(metalPrices.currency)) {
        const currencyWithIssue = currenciesNeedingSpecialHandling.includes(targetCurrency)
            ? targetCurrency
            : metalPrices.currency;

        console.log(`Special handling for ${currencyWithIssue} currency detected`);

        // For these currencies, ensure we have USD rates as a reference
        try {
            await currencyStore.forceRefreshRates('USD');
            console.log(`Successfully refreshed USD rates as reference for ${currencyWithIssue}`);

            // For certain currencies, also refresh EUR as an additional reference point
            if (['INR', 'PKR'].includes(currencyWithIssue)) {
                try {
                    await currencyStore.forceRefreshRates('EUR');
                    console.log(`Successfully refreshed EUR rates as additional reference for ${currencyWithIssue}`);
                } catch (eurError) {
                    console.warn('Failed to refresh EUR rates as additional reference:', eurError);
                }
            }
        } catch (usdError) {
            console.warn('Failed to refresh USD rates as reference:', usdError);
        }
    }

    // Now recalculate the Nisab thresholds with the refreshed rates
    const result = calculateNisabThresholds(
        {
            ...metalPrices,
            // Force a fresh timestamp to bypass any caching
            timestamp: Date.now()
        },
        targetCurrency
    );

    // Log the result for debugging
    console.log('Refreshed Nisab calculations result:', {
        goldThreshold: result.goldThreshold,
        silverThreshold: result.silverThreshold,
        nisabValue: result.nisabValue,
        metalUsed: result.metalUsed,
        refreshed,
        refreshErrors: refreshErrors.length > 0 ? refreshErrors : 'None'
    });

    return {
        ...result,
        refreshed
    };
} 