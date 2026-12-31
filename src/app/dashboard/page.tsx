'use client'

import { useState, useEffect, useRef } from 'react'
import { AssetList, ASSETS, Calculator, Summary } from '@/components/dashboard'
import { SidebarHeader } from '@/components/dashboard/SidebarHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { buildZakatCsv } from '@/lib/zakatCsv'
import { useZakatStore } from '@/store/zakatStore'
import { cn } from '@/lib/utils'
import { Menu, X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { SidebarToggle } from '@/components/ui/sidebar-toggle'
import { LockIcon } from '@/components/ui/icons/lock'
import { RetirementValues, StockValues, ActiveStock } from '@/store/types'
import { useDashboardCurrencyConversion } from '@/hooks/dashboard/useDashboardCurrencyConversion'
import { useStoreHydration } from '@/hooks/useStoreHydration'
import { useDashboardState } from '@/hooks/dashboard/useDashboardState'
import { FeedbackFormModal } from '@/components/ui/FeedbackFormModal'
import { HomeIcon, RefreshIcon } from '@/components/ui/icons'
import Link from 'next/link'
import { trackEvent, AnalyticsEvents } from '@/lib/analytics'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { useTranslations } from 'next-intl'

// Local types not exported from the hook
interface ConvertedStock {
  symbol: string;
  company: string;
  shares: number;
  purchasePrice: number;
  currentPrice: number;
  marketValue: number;
  currency: string;
  dateAdded: string;
  notes?: string;
}

// Create a custom type for a stocks updater function since the built-in one doesn't work with arrays
type SetStocksFunction = (key: 'activeStocks', value: ActiveStock[]) => void;

const MotionScrollArea = motion(ScrollArea)

export default function DashboardPage() {
  const t = useTranslations('dashboard')
  const tc = useTranslations('common')

  // Use the custom hook to handle dashboard state
  const {
    state,
    isHydrated,
    handleAssetSelect,
    handleUpdateValues,
    handleHawlUpdate,
    handleNisabUpdate,
    handleReset,
  } = useDashboardState()

  const [resetOpen, setResetOpen] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [shouldAnimate, setShouldAnimate] = useState(false)

  // Use the currency conversion hook
  const { isConverting: isConvertingCurrency } = useDashboardCurrencyConversion({
    currency: state.currency,
    isHydrated,
    onNisabUpdated: handleNisabUpdate
  })

  // Refresh stored market holdings once after hydration. Currency changes have a separate flow.
  const canExport = useZakatStore(store => store.metalPrices.currency === store.currency &&
    store.metalPrices.gold > 0 && store.metalPrices.silver > 0)
  const hydrated = useStoreHydration()
  const refreshed = useRef(false)
  useEffect(() => {
    if (!hydrated || refreshed.current) return
    refreshed.current = true
    const store = useZakatStore.getState()
    void Promise.allSettled([store.updateStockPrices(), store.updatePrices()])
  }, [hydrated])

  // Add window size detection
  useEffect(() => {
    const handleResize = () => {
      // Auto collapse on screens smaller than 1440px
      if (window.innerWidth < 1440) {
        setIsCollapsed(true)
      } else {
        setIsCollapsed(false)
      }
    }

    // Initial check
    handleResize()

    // Add event listener
    window.addEventListener('resize', handleResize)

    // Cleanup
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Check if we're coming from the loading transition
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const transitionTime = params.get('t')

    if (transitionTime) {
      // If we have a transition timestamp, wait a bit before starting animations
      setTimeout(() => {
        setShouldAnimate(true)
      }, 100) // Small delay to ensure smooth transition
    } else {
      // If direct navigation, animate immediately
      setShouldAnimate(true)
    }
  }, [])

  // Force 'cash' to be the default selected asset when the dashboard loads
  useEffect(() => {
    // Wait for hydration to complete
    if (isHydrated) {
      // Set the selected asset to 'cash' on initial load
      handleAssetSelect('cash')
      console.log('Dashboard: Explicitly set selected asset to cash')
    }
  }, [isHydrated, handleAssetSelect])

  // Custom titles for calculators
  const CALCULATOR_TITLES = {
    stocks: 'Stocks & Investments'
  }

  // Add debug and emergency mechanism to fix any currency inconsistencies
  useEffect(() => {
    // Only run on client and after hydration
    if (!isHydrated) return;

    // Get the current state from the Zakat store
    const zakatStore = useZakatStore.getState();

    // Check if metalPrices exists and has a currency
    if (zakatStore.metalPrices && zakatStore.metalPrices.currency) {
      // If the currency doesn't match the dashboard currency
      if (zakatStore.metalPrices.currency !== state.currency) {
        console.warn('Currency inconsistency detected in Dashboard:', {
          dashboardCurrency: state.currency,
          metalPricesCurrency: zakatStore.metalPrices.currency
        });

        // If we're not in the middle of a conversion
        if (!isConvertingCurrency) {
          console.log('Attempting emergency currency fix in Dashboard');
        }
      }
    }
  }, [isHydrated, state.currency, isConvertingCurrency]);

  // CSV export functionality
  const handleExportCSV = () => {
    try {
      const zakatStore = useZakatStore.getState();

      const csvContent = buildZakatCsv(zakatStore)

      // Get formatted date for filename
      const date = new Date();
      const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

      // Create a blob and trigger download
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);

      link.setAttribute('href', url);
      link.setAttribute('download', `zakat-calculation-${formattedDate}.csv`);
      link.style.visibility = 'hidden';

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Track export event
      trackEvent({
        ...AnalyticsEvents.SUMMARY_EXPORT,
        currency: state.currency
      });
    } catch (error) {
      console.error('Error exporting CSV:', error);
    }
  };

  // Animation variants
  const containerVariants = {
    hidden: {
      opacity: 0
    },
    visible: {
      opacity: 1,
      transition: {
        when: "beforeChildren",
        staggerChildren: 0.15,
        duration: 0.2
      }
    }
  }

  const columnVariants = {
    hidden: {
      opacity: 0,
      x: -20
    },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: 0.3
      }
    }
  }

  // Remove variants from inner elements to prevent double animation
  const innerVariants = {
    hidden: { opacity: 1 },
    visible: { opacity: 1 }
  }

  // Don't render until hydration is complete
  if (!isHydrated) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 bg-white"
      />
    )
  }

  return (
    <TooltipProvider>
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{tc('resetTitle')}</DialogTitle>
            <DialogDescription>{tc('resetDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">{tc('cancel')}</Button></DialogClose>
            <Button variant="destructive" onClick={() => {
              if (handleReset()) setResetOpen(false)
            }}>{tc('resetConfirm')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {isConvertingCurrency && (
        <div className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center">
          <div className="bg-white p-6 rounded-lg shadow-lg flex flex-col items-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mb-4"></div>
            <p className="text-sm text-gray-600">{tc('convertingValues', { currency: state.currency })}</p>
          </div>
        </div>
      )}

      <motion.div
        className="h-screen w-screen overflow-hidden bg-white relative"
        initial="hidden"
        animate={shouldAnimate ? "visible" : "hidden"}
        variants={containerVariants}
      >
        {/* Mobile Top Bar */}
        <motion.div
          variants={innerVariants}
          className="lg:hidden fixed top-0 left-0 right-0 z-10 bg-white border-b border-gray-100"
        >
          <div className="px-4 py-3">
            <div className="flex items-center justify-between">
              {/* From md up, the margin clears the sidebar's collapse button */}
              <div className="flex items-center gap-1 md:ml-14">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsMobileMenuOpen(true)}
                  className="rounded-full md:hidden"
                >
                  <Menu className="h-5 w-5" />
                  <span className="sr-only">{tc('openMenu')}</span>
                </Button>
                <Button asChild variant="ghost" size="icon" className="rounded-full">
                  <Link href="/" aria-label={tc('home')}>
                    <HomeIcon size={20} />
                  </Link>
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <FeedbackFormModal />
                <Button
                  onClick={() => setResetOpen(true)}
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                >
                  {tc('reset')}
                </Button>
                <Button
                  onClick={handleExportCSV}
                  disabled={!canExport || isConvertingCurrency}
                  variant="outline"
                  size="sm"
                  className="rounded-full hidden lg:flex"
                >
                  {tc('exportCsv')}
                </Button>
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  transition={{ type: "spring", stiffness: 400, damping: 17 }}
                >
                  <Button
                    onClick={() => setIsMobileSummaryOpen(true)}
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                  >
                    {t('summary')}
                  </Button>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div
              className="md:hidden fixed inset-0 z-50 bg-black/20"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <motion.div
                className="absolute left-0 top-0 bottom-0 w-80 bg-white shadow-lg flex flex-col"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                onClick={e => e.stopPropagation()}
              >
                <div className="p-4 border-b border-gray-100">
                  <div className="flex items-center justify-between">
                    <h2 className="section-title">{t('assets')}</h2>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="rounded-full"
                    >
                      <X className="h-4 w-4" />
                      <span className="sr-only">{tc('closeMenu')}</span>
                    </Button>
                  </div>
                </div>

                <ScrollArea className="flex-1">
                  <div className="p-4">
                    {ASSETS.map(asset => (
                      <Button
                        key={asset.id}
                        variant={state.selectedAsset === asset.id ? 'default' : 'ghost'}
                        onClick={() => {
                          handleAssetSelect(asset.id)
                          setIsMobileMenuOpen(false)
                        }}
                        className="w-full justify-start text-left mb-2"
                      >
                        {asset.name}
                      </Button>
                    ))}
                  </div>
                </ScrollArea>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Summary Overlay */}
        <AnimatePresence>
          {isMobileSummaryOpen && (
            <motion.div
              className="lg:hidden fixed inset-0 z-50 bg-white"
              initial={{ opacity: 0, y: "100%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
            >
              <div className="h-full flex flex-col">
                <div className="px-4 py-3 border-b border-gray-100">
                  <div className="flex items-center justify-between">
                    <h2 className="section-title mr-auto">{t('summary')}</h2>
                    <Button variant="outline" size="sm" className="rounded-full" onClick={handleExportCSV}
                      disabled={!canExport || isConvertingCurrency}>{tc('exportCsv')}</Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setIsMobileSummaryOpen(false)}
                      className="rounded-full"
                    >
                      <X className="h-4 w-4" />
                      <span className="sr-only">{tc('closeSummary')}</span>
                    </Button>
                  </div>
                </div>
                <div className="min-w-0 flex-1 overflow-y-auto p-4">
                  <Summary currency={state.currency} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Layout */}
        <div className="w-full h-full grid lg:grid-cols-[auto_minmax(500px,1fr)_minmax(400px,1.5fr)] md:grid-cols-[auto_1fr] grid-cols-[100%] transition-all duration-200">
          {/* Left Column - Asset Selection */}
          <motion.div
            variants={innerVariants}
            className={cn(
              "group/sidebar min-h-0 md:block hidden relative transition-all duration-200 bg-gray-50/80",
              isCollapsed ? "w-[68px]" : "w-[280px]"
            )}
          >
            {/* Collapse Toggle Button */}
            <SidebarToggle
              isCollapsed={isCollapsed}
              onToggle={() => setIsCollapsed(!isCollapsed)}
              className={isCollapsed ? "lg:top-16 lg:translate-x-0.5" : undefined}
            />

            <div className="h-full flex flex-col">
              <SidebarHeader isCollapsed={isCollapsed} />
              <div className="flex-1 min-h-0">
                <MotionScrollArea
                  variants={innerVariants}
                  className="h-full"
                >
                  <div className={cn(
                    "pb-8",
                    isCollapsed ? "px-3" : "px-6",
                    "space-y-2"
                  )}>
                    <AssetList
                      selectedAsset={state.selectedAsset}
                      onAssetSelect={handleAssetSelect}
                      isCollapsed={isCollapsed}
                    />
                  </div>
                </MotionScrollArea>
              </div>
            </div>
          </motion.div>

          {/* Middle Column - Smart Calculator */}
          <motion.div
            variants={innerVariants}
            className={cn(
              "min-h-0 border-l border-gray-100 lg:pt-0 pt-16 w-full transition-all duration-200",
              isCollapsed ? "lg:pl-6" : "lg:pl-0"
            )}
          >
            <div className="h-full flex flex-col">
              <motion.div
                variants={innerVariants}
                className="p-4 sm:p-6 flex-none"
              >
                <div className="flex items-center gap-3">
                  <h2 className="section-title">
                    {state.selectedAsset
                      ? CALCULATOR_TITLES[state.selectedAsset as keyof typeof CALCULATOR_TITLES] ||
                      ASSETS.find(a => a.id === state.selectedAsset)?.name
                      : tc('selectAsset')}
                  </h2>
                </div>
              </motion.div>
              <div className="flex-1 min-h-0">
                <MotionScrollArea
                  variants={innerVariants}
                  className="h-full"
                >
                  <div className="px-4 sm:px-6 pb-8">
                    <div className="max-w-[800px] overflow-hidden rounded-lg mx-auto">
                      <div className="p-0.5">
                        <Calculator
                          selectedAsset={state.selectedAsset}
                          currency={state.currency}
                          onUpdateValues={handleUpdateValues}
                          onHawlUpdate={handleHawlUpdate}
                          onAssetSelect={handleAssetSelect}
                          onOpenSummary={() => setIsMobileSummaryOpen(true)}
                          initialValues={state.selectedAsset ? state.assetValues[state.selectedAsset] : {}}
                          initialHawlMet={state.selectedAsset ? state.hawlMet[state.selectedAsset] : true}
                        />
                      </div>
                    </div>
                  </div>
                </MotionScrollArea>
              </div>
            </div>
          </motion.div>

          {/* Right Column - Dashboard/Summary */}
          <motion.div
            variants={innerVariants}
            className="min-h-0 min-w-0 border-l border-gray-100 lg:block hidden"
          >
            <div className="h-full flex flex-col">
              <motion.div
                variants={innerVariants}
                className="p-6 flex-none"
              >
                <div className="flex items-center justify-between">
                  <h2 className="section-title">{t('summary')}</h2>
                  <div className="flex items-center gap-2">
                    {/* Temporarily commented out until testing is complete
                    <Link href="/zakat-distribution">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="rounded-full"
                      >
                        {tc('distributeZakat')}
                      </Button>
                    </Link>
                    */}
                    <FeedbackFormModal />
                    <Button
                      onClick={() => setResetOpen(true)}
                      variant="ghost"
                      size="sm"
                      className="rounded-full"
                    >
                      {tc('reset')}
                    </Button>
                    <Button
                      onClick={handleExportCSV}
                      disabled={!canExport || isConvertingCurrency}
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                    >
                      {tc('exportCsv')}
                    </Button>
                  </div>
                </div>
              </motion.div>
              <div className="flex-1 min-h-0">
                <MotionScrollArea
                  variants={innerVariants}
                  className="h-full"
                >
                  {/* Keep the scroll area's intrinsic width from clipping the summary table. */}
                  <div className="px-6 pb-8 [contain:inline-size]">
                    <div className="rounded-3xl border border-gray-100 bg-white p-6">
                      <Summary
                        currency={state.currency}
                      />
                    </div>
                  </div>
                </MotionScrollArea>
              </div>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </TooltipProvider>
  )
} 