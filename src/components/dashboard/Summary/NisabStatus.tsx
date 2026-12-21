import { cn, formatCurrency } from "@/lib/utils";
import { ChevronDown, WifiOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { RefreshIcon } from "@/components/ui/icons";
import { useNisabStatus } from "@/hooks/useNisabStatus";
import { Skeleton } from '@/components/ui/skeleton';
import { useLocale, useTranslations } from 'next-intl';

interface NisabStatusProps {
  noQualifyingBalance: boolean
  nisabStatus: {
    meetsNisab: boolean;
    totalValue: number;
    nisabValue: number;
    thresholds: {
      gold: number;
      silver: number;
    };
    currency: string;
  };
  currency: string;
}

export function NisabStatus({ nisabStatus, currency, noQualifyingBalance }: NisabStatusProps) {
  const t = useTranslations('summary');
  const locale = useLocale();
  const [isExpanded, setIsExpanded] = useState(false);
  const { thresholds, loading, isOfflineMode, errorMessage, meetsNisab, handleRefresh,
    message, metalPrices, isFetchingNisab } = useNisabStatus(nisabStatus, currency);
  // Animation variants for parent and child elements
  const containerVariants = {
    hidden: {
      height: 0,
      opacity: 0
    },
    visible: {
      height: "auto",
      opacity: 1,
      transition: {
        duration: 0.2,
        ease: "easeOut",
        when: "beforeChildren",
        staggerChildren: 0.02
      }
    },
    exit: {
      height: 0,
      opacity: 0,
      transition: {
        duration: 0.15,
        ease: "easeInOut",
        when: "afterChildren",
        staggerChildren: 0.01,
        staggerDirection: -1
      }
    }
  };

  const itemVariants = {
    hidden: {
      opacity: 0,
      y: 5
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.15,
        ease: "easeOut"
      }
    },
    exit: {
      opacity: 0,
      y: -2,
      transition: {
        duration: 0.1
      }
    }
  };

  if (loading) {
    return (
      <div className="space-y-1 p-2">
        <Skeleton className="h-4 w-20" />
        <div className="flex justify-between">
          <Skeleton className="h-8 w-32" />
          <div className="h-8 w-32 rounded-md bg-gray-200 animate-pulse"></div>
        </div>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="p-2 text-red-500">
        <p>{t('metalsUnavailable', { currency })}</p>
        <button onClick={handleRefresh} className="underline">{t('retryMetals')}</button>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-gray-50/80">
      {/* Status Header - Always Visible */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-4 flex items-center justify-between group"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <motion.div
            className={cn(
              "h-2 w-2 rounded-full",
              errorMessage
                ? "bg-amber-500"
                : meetsNisab
                  ? "bg-green-500"
                  : "bg-gray-300",
            )}
            animate={{
              scale: meetsNisab ? [1, 1.1, 1] : undefined,
              transition: { duration: 0.2, ease: "easeInOut" }
            }}
          />
          <div className="font-medium text-gray-900">
            {noQualifyingBalance ? t('noneEligible') : meetsNisab ? t('meetsNisab') : t('belowNisabStatus')}
          </div>
          {isFetchingNisab && (
            <div className="h-3 w-3 ml-1 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600"></div>
          )}
          {isOfflineMode && (
            <div className="flex items-center gap-1 text-amber-600">
              <WifiOff className="h-3 w-3" />
              <span className="text-[10px]">{t('backupPrices')}</span>
            </div>
          )}
        </div>
        <motion.div
          initial={false}
          animate={{
            rotate: isExpanded ? 180 : 0,
            scale: isExpanded ? 1.05 : 1
          }}
          transition={{
            duration: 0.2,
            ease: "easeInOut"
          }}
          className="text-gray-400 group-hover:text-gray-500"
        >
          <ChevronDown className="h-4 w-4" />
        </motion.div>
      </button>

      {/* Collapsible Content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-4">
              {/* Explanation */}
              <motion.div
                variants={itemVariants}
                className="text-sm text-gray-600 leading-relaxed"
              >
                {t('nisabTooltip')}
              </motion.div>

              {/* Nisab threshold breakdown */}
              <motion.div
                variants={itemVariants}
                className="grid grid-cols-2 gap-3"
              >
                <motion.div
                  className="rounded-lg p-3 bg-white/50 backdrop-blur-sm"
                >
                  <div className="text-xs text-gray-500 mb-1 flex items-center">
                    {t('goldNisab')}
                  </div>
                  <div className="font-medium text-gray-700 [overflow-wrap:anywhere]">
                    {formatCurrency(thresholds.gold, currency)}
                  </div>
                </motion.div>
                <motion.div
                  className="rounded-lg p-3 bg-white/50 backdrop-blur-sm"
                >
                  <div className="text-xs text-gray-500 mb-1 flex items-center">
                    {t('silverNisab')}
                  </div>
                  <div className="font-medium text-gray-700 [overflow-wrap:anywhere]">
                    {formatCurrency(thresholds.silver, currency)}
                  </div>
                </motion.div>
              </motion.div>

              <motion.div
                key={`nisab-status-${meetsNisab ? 'meets' : 'below'}`}
                variants={itemVariants}
                className={cn(
                  "text-sm font-medium rounded-lg p-3",
                  errorMessage
                    ? "bg-gray-100 text-gray-700"
                    : meetsNisab
                      ? "bg-green-500/10 text-green-700"
                      : "bg-gray-500/5 text-gray-700",
                )}
              >
                <div className="flex items-center gap-1.5">
                  {noQualifyingBalance ? t('noQualifyingBalance') : message}
                </div>
              </motion.div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                <span>
                  {t(isOfflineMode ? 'backupAsOf' : 'metalsAsOf', {
                    date: new Date(metalPrices.lastUpdated).toLocaleString(locale)
                  })}
                </span>
                <button type="button" onClick={handleRefresh} disabled={isFetchingNisab}
                  className="inline-flex items-center gap-1 text-gray-700 hover:underline disabled:opacity-50">
                  <RefreshIcon className="h-3 w-3" />
                  {t('refreshMetals')}
                </button>
              </div>
              {/* Offline Indicator */}
              {isOfflineMode && (
                <motion.div
                  variants={itemVariants}
                  className="flex items-center mt-2 text-amber-600 text-sm border border-amber-200 bg-amber-50 p-2 rounded-md"
                >
                  <WifiOff className="h-4 w-4 mr-2" />
                  <span>
                    {t('offlineMode')}
                  </span>
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
} 