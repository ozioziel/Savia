import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Loader2, PenLine, TriangleAlert, X } from 'lucide-react'
import { useDemo } from '../data/store'
import { explorerTx } from '../data/solana'
import { money } from '../lib/format'

/**
 * Estado real de cada transacción, en una región aria-live. Firma, envío y confirmación son
 * fases distintas: la UI no anima saldos hasta que la red confirma. Debajo, el último error de una
 * acción, con su mensaje en claro (nunca un fallo silencioso).
 */
export default function TxToast() {
  const { t } = useTranslation()
  const tx = useDemo((s) => s.tx)
  const error = useDemo((s) => s.error)
  const clearError = useDemo((s) => s.clearError)
  useEffect(() => {
    if (!error) return
    const id = setTimeout(clearError, 7000)
    return () => clearTimeout(id)
  }, [error, clearError])
  const real = tx?.signature && !tx.signature.startsWith('demo')
  return (
    <div className="tx-toast-wrap" aria-live="polite" aria-atomic="true">
      {tx && (
        <div className={`tx-toast is-${tx.status}`} data-no-halo>
          <span className="tx-icon" aria-hidden>
            {tx.status === 'firmando' && <PenLine size={18} />}
            {tx.status === 'pendiente' && <Loader2 size={18} className="animate-spin" />}
            {tx.status === 'confirmada' && <Check size={18} />}
            {tx.status === 'fallida' && <TriangleAlert size={18} />}
          </span>
          <span className="min-w-0">
            <strong className="block text-sm">
              {t(`tx.${tx.kind}`)} · <span className="tabular">{money(tx.amountMinor)}</span>
            </strong>
            <span className="block text-sm opacity-80">{t(`tx.${tx.status}${!tx.onchain && tx.status !== 'fallida' ? 'Demo' : ''}`)}</span>
            {real && <a className="block text-xs underline underline-offset-2" href={explorerTx(tx.signature!)} target="_blank" rel="noopener noreferrer">{t('tx.verExplorer')}</a>}
          </span>
          <span className="demo-tag ml-auto">{tx.onchain ? t('comun.devnet') : t('tx.simulada')}</span>
        </div>
      )}
      {error && !tx && (
        <div className="tx-toast is-fallida" role="alert" data-no-halo>
          <span className="tx-icon" aria-hidden><TriangleAlert size={18} /></span>
          <span className="min-w-0">
            <strong className="block text-sm">{t('tx.noSePudo')}</strong>
            <span className="block text-sm opacity-90">{error}</span>
          </span>
          <button type="button" className="icon-btn ml-auto !h-9 !w-9" aria-label={t('comun.cerrar')} onClick={clearError}><X size={16} aria-hidden /></button>
        </div>
      )}
    </div>
  )
}
