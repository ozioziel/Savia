import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PollarProvider, usePollar, WalletButton } from '@pollar/react'
// Estilos del modal de Pollar (todos bajo .pollar-*): viajan en este chunk diferido.
import '@pollar/react/styles.css'
import { KeyRound } from 'lucide-react'

/*
  Wallet con Google vía Pollar para quien no tiene Phantom: crea una wallet de Solana administrada
  y permite recibir USDC de Devnet. Se carga en diferido solo si hay VITE_POLLAR_API_KEY.
  Límite conocido: una wallet administrada no firma instrucciones del programa de Savia; el escrow
  se firma con una wallet de navegador (Phantom/Solflare). La interfaz lo dice.

  El proveedor envuelve todo el menú de cuenta y queda montado: así el modal de Pollar (que se
  abre fuera del menú) no se desmonta cuando el menú se cierra.
*/

export interface PollarSlot { node: ReactNode }

function Slot({ onAddress, render }: { onAddress: (a: string) => void; render: (slot: ReactNode) => ReactNode }) {
  const { t } = useTranslation()
  const { isAuthenticated, openLoginModal, wallets } = usePollar()
  const solana = wallets.find((w) => w.chain === 'SOLANA')?.address
  useEffect(() => { if (solana) onAddress(solana) }, [solana, onAddress])
  const node = !isAuthenticated ? (
    <button type="button" className="btn btn-sereno mt-2 w-full" onClick={openLoginModal}>
      <KeyRound size={16} aria-hidden />{t('nav.pollar')}
    </button>
  ) : (
    <div className="mt-2">
      <WalletButton />
      <p className="mt-1 text-[11px] text-[var(--color-texto-2)]">{t('nav.pollarNota')}</p>
    </div>
  )
  return <>{render(node)}</>
}

export default function PollarShell({ apiKey, onAddress, render }: { apiKey: string; onAddress: (address: string) => void; render: (slot: ReactNode) => ReactNode }) {
  return (
    <PollarProvider client={{ apiKey }}>
      <Slot onAddress={onAddress} render={render} />
    </PollarProvider>
  )
}
