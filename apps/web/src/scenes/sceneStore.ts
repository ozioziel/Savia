import { create } from 'zustand'
import type { AssetKey } from '../data/types'

export type SceneMode = 'mundo' | 'negocio' | 'crear'

interface SceneState {
  mode: SceneMode
  focusId: string | null
  selected: AssetKey | null
  /** La intro entre nubes se ve una vez por sesión; después se entra directo. */
  introPlayed: boolean
  flying: boolean
  hoverId: string | null
  setHover: (id: string | null) => void
  setView: (mode: SceneMode, focusId?: string | null) => void
  select: (a: AssetKey | null) => void
  setIntroPlayed: () => void
  setFlying: (f: boolean) => void
}

export const useScene = create<SceneState>((set) => ({
  mode: 'mundo',
  focusId: null,
  selected: null,
  introPlayed: typeof sessionStorage !== 'undefined' && sessionStorage.getItem('savia-intro') === '1',
  flying: false,
  hoverId: null,
  setHover: (hoverId) => set({ hoverId }),
  setView: (mode, focusId = null) => set({ mode, focusId, selected: null }),
  select: (selected) => set({ selected }),
  setIntroPlayed: () => {
    sessionStorage.setItem('savia-intro', '1')
    set({ introPlayed: true })
  },
  setFlying: (flying) => set({ flying }),
}))
