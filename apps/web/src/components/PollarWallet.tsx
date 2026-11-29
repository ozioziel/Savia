import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PollarProvider, usePollar, WalletButton } from '@pollar/react'
// Estilos del modal de Pollar (todos bajo .pollar-*): viajan en este chunk diferido.
import '@pollar/react/styles.css'
import { KeyRound, QrCode, ScanLine } from 'lucide-react'
import QrPayments, { type PollarBridge } from './QrPayments'
import { useQr, type QrMode } from '../data/qr'

/*
  Wallet con Google vía Pollar para quien no viene del mundo blockchain: crea una wallet de Solana
  embebida (sin extensión ni frase secreta), cobra con un QR y paga escaneando uno, en USDC de Devnet.
  Se carga en diferido solo si hay VITE_POLLAR_API_KEY.
  Límite conocido: una wallet embebida no firma instrucciones del programa de Savia; el escrow se
  firma con una wallet de navegador (Phantom/Solflare). La interfaz lo dice.

  El proveedor envuelve el menú de cuenta y el diálogo de QR y queda montado: así los modales de
  Pollar (que se abren fuera del menú) no se desmontan cuando el menú se cierra.
*/

export interface PollarSlot { node: ReactNode }

function Slot({ onAddress, render }: { onAddress: (a: string) => void; render: (slot: ReactNode) => ReactNode }) {
  const { t } = useTranslation()
  const { isAuthenticated, openLoginModal, wallets, sendPayment } = usePollar()
  const solana = wallets.find((w) => w.chain === 'SOLANA')?.address ?? null
  useEffect(() => { if (solana) onAddress(solana) }, [solana, onAddress])

  // Si el diálogo de QR pidió iniciar sesión, se cierra para dejar ver el modal de Pollar y se
  // vuelve a abrir en el mismo modo cuando la wallet ya existe.
  const resume = useRef<QrMode | null>(null)
  useEffect(() => {
    if (isAuthenticated && solana && resume.current) { useQr.getState().open(resume.current); resume.current = null }
  }, [isAuthenticated, solana])

  const bridge = useMemo<PollarBridge>(() => ({
    ready: isAuthenticated && !!solana,
    address: solana,
    login: () => { resume.current = useQr.getState().mode; useQr.getState().close(); openLoginModal() },
    pay: async (destination, baseUnits, mint) => {
      const r = await sendPayment({ chain: 'SOLANA', destination, amount: baseUnits, mint })
      if (r.status === 'success' || r.status === 'pending') return { hash: r.hash, pending: r.status === 'pending' }
      const detail = 'error' in r && r.error ? String((r.error as { message?: string }).message ?? r.error) : r.status
      throw new Error(detail)
    },
  }), [isAuthenticated, solana, openLoginModal, sendPayment])

  const qrButtons = (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <button type="button" className="chip-btn justify-center" onClick={() => useQr.getState().open('cobrar')}><QrCode size={14} aria-hidden /> {t('qr.cobrar')}</button>
      <button type="button" className="chip-btn justify-center" onClick={() => useQr.getState().open('pagar')}><ScanLine size={14} aria-hidden /> {t('qr.pagar')}</button>
    </div>
  )

  const node = !isAuthenticated ? (
    <>
      <button type="button" className="btn btn-sereno mt-2 w-full" onClick={openLoginModal}>
        <KeyRound size={16} aria-hidden />{t('nav.pollar')}
      </button>
      {qrButtons}
    </>
  ) : (
    <div className="mt-2">
      <WalletButton />
      {qrButtons}
      <p className="mt-1 text-[11px] text-[var(--color-texto-2)]">{t('nav.pollarNota')}</p>
    </div>
  )
  return <>{render(node)}<QrPayments bridge={bridge} /></>
}

export default function PollarShell({ apiKey, onAddress, render }: { apiKey: string; onAddress: (address: string) => void; render: (slot: ReactNode) => ReactNode }) {
  return (
    <PollarProvider client={{ apiKey }}>
      <Slot onAddress={onAddress} render={render} />
    </PollarProvider>
  )
}
