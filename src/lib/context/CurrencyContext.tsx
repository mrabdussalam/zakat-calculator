'use client'

import { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { useZakatStore } from '@/store/zakatStore';
import { useCurrencyStore } from '@/lib/services/currency';

interface CurrencyContextType {
  isConverting: boolean;
  setIsConverting: (value: boolean) => void;
  lastCurrencyReset: Date | null;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

export function useCurrencyContext() {
  const context = useContext(CurrencyContext);
  if (context === undefined) {
    throw new Error('useCurrencyContext must be used within a CurrencyProvider');
  }
  return context;
}

interface CurrencyProviderProps {
  children: ReactNode;
}

export function CurrencyProvider({ children }: CurrencyProviderProps) {
  const [isConverting, setIsConverting] = useState(false);
  // Track the last time we reset due to currency change
  const [lastCurrencyReset, setLastCurrencyReset] = useState<Date | null>(null);

  // Initialize currency rates on startup
  useEffect(() => {
    const initializeCurrencyRates = async () => {
      try {
        // Get the current currency from the store
        const zakatStore = useZakatStore.getState();
        const currencyStore = useCurrencyStore.getState();
        const currentCurrency = zakatStore.currency || 'USD';

        console.log('CurrencyProvider: Initializing currency rates for', currentCurrency);

        // Check if we already have rates
        const hasRates = Object.keys(currencyStore.rates || {}).length > 0;

        if (!hasRates) {
          // Fetch exchange rates for the current currency
          await currencyStore.fetchRates(currentCurrency);
          console.log('CurrencyProvider: Successfully fetched exchange rates');
        } else {
          console.log('CurrencyProvider: Exchange rates already available');
        }
      } catch (error) {
        console.error('CurrencyProvider: Failed to initialize currency rates:', error);
      }
    };

    // Initialize rates after a short delay to ensure store is hydrated
    const timer = setTimeout(() => {
      initializeCurrencyRates();
    }, 1000);

    return () => clearTimeout(timer);
  }, []);

  // Track currency change events without silently clearing user data
  useEffect(() => {
    const handleCurrencyChange = (event: CustomEvent) => {
      console.log('Currency changed event received', event.detail);

      // Save the newly selected currency for later use
      if (event.detail?.to) {
        try {
          localStorage.setItem('selected-currency', event.detail.to);
          console.log(`Saved selected currency preference: ${event.detail.to}`);
        } catch (error) {
          console.error('Failed to save currency preference:', error);
        }
      }

      const isInitialLoad = !event.detail?.from || event.detail.isInitialLoad;
      if (isInitialLoad) {
        return;
      }

      // Only record the timestamp when an explicit reset has already been confirmed by the caller
      if (event.detail?.confirmedReset) {
        const now = new Date();
        setLastCurrencyReset(now);
        console.log(`Confirmed currency reset recorded at ${now.toISOString()}`);
      }
    };

    window.addEventListener('currency-changed', handleCurrencyChange as EventListener);

    return () => {
      window.removeEventListener('currency-changed', handleCurrencyChange as EventListener);
    };
  }, []);

  const value = {
    isConverting,
    setIsConverting,
    lastCurrencyReset
  };

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
} 