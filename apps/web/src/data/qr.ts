import { create } from 'zustand'

/*
  Estado del diálogo de pagos con QR (Pollar + Solana Pay). Cualquier pantalla lo abre con
  `useQr.getState().open('cobrar' | 'pagar')`; el encabezado monta Pollar y el diálogo.
*/

export type QrMode = 'cobrar' | 'pagar'

interface QrState {
  mode: QrMode | null
  amount: string
  memo: string
  open: (mode: QrMode, preset?: { amount?: number; memo?: string }) => void
  close: () => void
}

export const useQr = create<QrState>((set) => ({
  mode: null,
  amount: '',
  memo: '',
  open: (mode, preset) => set({ mode, amount: preset?.amount ? String(preset.amount) : '', memo: preset?.memo ?? '' }),
  close: () => set({ mode: null }),
}))
