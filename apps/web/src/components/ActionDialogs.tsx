import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from './ui'

/*
  Diálogos de acción con formularios breves. Cada uno valida en el cliente lo evidente (montos
  positivos, textos no vacíos); la regla final la aplica el dominio (local o en la API).
*/

const toMinor = (v: string) => Math.round(Number(v.replace(',', '.')) * 100)
const validMinor = (v: string) => { const n = toMinor(v); return Number.isFinite(n) && n > 0 }

function Field({ id, label, value, onChange, prefix, inputMode, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; prefix?: string; inputMode?: 'decimal' | 'text' | 'numeric'; hint?: string }) {
  return (
    <div className="mt-4">
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="field">
        {prefix && <span aria-hidden>{prefix}</span>}
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} inputMode={inputMode} className={inputMode === 'decimal' ? 'tabular' : ''} />
      </div>
      {hint && <p className="mt-1 text-xs text-[var(--color-texto-2)]">{hint}</p>}
    </div>
  )
}

function Shell({ open, onClose, title, intro, submit, disabled, onSubmit, children }: { open: boolean; onClose: () => void; title: string; intro?: string; submit: string; disabled?: boolean; onSubmit: () => void; children: ReactNode }) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      {intro && <p className="text-sm text-[var(--color-texto-2)]">{intro}</p>}
      <form onSubmit={(e) => { e.preventDefault(); if (!disabled) { onSubmit(); onClose() } }}>
        {children}
        <button type="submit" className="btn btn-tinta mt-6 w-full" disabled={disabled}>{submit}</button>
      </form>
    </Dialog>
  )
}

/** Proveedor: oferta para una necesidad compartida. */
export function OfferDialog({ open, onClose, need, onSend }: { open: boolean; onClose: () => void; need: string; onSend: (priceMinor: number, shippingMinor: number, days: number) => void }) {
  const { t } = useTranslation()
  const [price, setPrice] = useState('80')
  const [ship, setShip] = useState('5')
  const [days, setDays] = useState('2')
  useEffect(() => { if (open) { setPrice('80'); setShip('5'); setDays('2') } }, [open])
  const ok = validMinor(price) && Number(ship) >= 0 && Number(days) > 0
  return (
    <Shell open={open} onClose={onClose} title={t('acciones.ofertaT', { need })} intro={t('acciones.ofertaP')} submit={t('prov.ofertar')} disabled={!ok} onSubmit={() => onSend(toMinor(price), Math.max(0, toMinor(ship || '0')), Math.round(Number(days)))}>
      <Field id="of-precio" label={t('chat.precio')} value={price} onChange={setPrice} prefix="$" inputMode="decimal" />
      <Field id="of-envio" label={t('chat.envio')} value={ship} onChange={setShip} prefix="$" inputMode="decimal" />
      <Field id="of-dias" label={t('chat.plazoT')} value={days} onChange={setDays} inputMode="numeric" hint={t('acciones.dias')} />
    </Shell>
  )
}

/** Proveedor: publicar un producto en su catálogo de Savia. */
export function ProductDialog({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (p: { title: string; priceMinor: number; location: string; stock: string; itemHint?: string }) => void }) {
  const { t } = useTranslation()
  const [title, setTitle] = useState('')
  const [price, setPrice] = useState('')
  const [location, setLocation] = useState('La Paz')
  const [stock, setStock] = useState('En stock')
  const [hint, setHint] = useState('')
  useEffect(() => { if (open) { setTitle(''); setPrice(''); setHint('') } }, [open])
  return (
    <Shell open={open} onClose={onClose} title={t('prov.nuevoProducto')} intro={t('acciones.productoP')} submit={t('acciones.publicar')} disabled={title.trim().length < 3 || !validMinor(price)} onSubmit={() => onSave({ title: title.trim(), priceMinor: toMinor(price), location, stock, itemHint: hint || undefined })}>
      <Field id="pr-nombre" label={t('acciones.nombre')} value={title} onChange={setTitle} />
      <Field id="pr-precio" label={t('chat.precio')} value={price} onChange={setPrice} prefix="$" inputMode="decimal" />
      <Field id="pr-zona" label={t('market.zona')} value={location} onChange={setLocation} />
      <Field id="pr-stock" label={t('prov.stock')} value={stock} onChange={setStock} />
      <Field id="pr-necesidad" label={t('acciones.necesidad')} value={hint} onChange={setHint} hint={t('acciones.necesidadP')} />
    </Shell>
  )
}

/** Proveedor: registrar el envío con su referencia de seguimiento. */
export function ShipDialog({ open, onClose, onShip }: { open: boolean; onClose: () => void; onShip: (ref: string) => void }) {
  const { t } = useTranslation()
  const [ref, setRef] = useState('')
  useEffect(() => { if (open) setRef('') }, [open])
  return (
    <Shell open={open} onClose={onClose} title={t('prov.marcarEnviado')} intro={t('acciones.envioP')} submit={t('prov.marcarEnviado')} onSubmit={() => onShip(ref)}>
      <Field id="env-ref" label={t('acciones.referencia')} value={ref} onChange={setRef} hint={t('acciones.referenciaP')} />
    </Shell>
  )
}

/** Emprendedor: compra hecha fuera de Savia (no es un pago verificado on-chain). */
export function PurchaseDialog({ open, onClose, item, suggestedMinor, onSave }: { open: boolean; onClose: () => void; item: string; suggestedMinor?: number | null; onSave: (minor: number) => void }) {
  const { t } = useTranslation()
  const [amount, setAmount] = useState('')
  useEffect(() => { if (open) setAmount(suggestedMinor ? String(suggestedMinor / 100) : '') }, [open, suggestedMinor])
  return (
    <Shell open={open} onClose={onClose} title={t('acciones.compraT', { item })} intro={t('acciones.compraP')} submit={t('market.registrar')} disabled={!validMinor(amount)} onSubmit={() => onSave(toMinor(amount))}>
      <Field id="cm-monto" label={t('acciones.montoReal')} value={amount} onChange={setAmount} prefix="$" inputMode="decimal" />
    </Shell>
  )
}

/** Contraoferta: nueva versión de la oferta; la anterior queda visible como rechazada. */
export function CounterDialog({ open, onClose, current, onSend }: { open: boolean; onClose: () => void; current: number; onSend: (minor: number) => void }) {
  const { t } = useTranslation()
  const [amount, setAmount] = useState('')
  useEffect(() => { if (open) setAmount(String(Math.round(current * 0.9) / 100)) }, [open, current])
  return (
    <Shell open={open} onClose={onClose} title={t('chat.negociar')} intro={t('acciones.contraP')} submit={t('acciones.enviarContra')} disabled={!validMinor(amount)} onSubmit={() => onSend(toMinor(amount))}>
      <Field id="co-monto" label={t('chat.precio')} value={amount} onChange={setAmount} prefix="$" inputMode="decimal" />
    </Shell>
  )
}
