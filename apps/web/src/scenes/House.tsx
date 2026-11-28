import type { ReactNode } from 'react'
import { Machiya, type Stage } from './buildings'

export { FLOOR_Y, WALL_H } from './buildings'

/** Casa de la cafetería piloto (machiya). Ver `buildings.tsx` para las tres arquitecturas. */
export default function House(props: { W?: number; D?: number; accent?: string; open?: number; reduced?: boolean; stage?: Stage; children?: ReactNode }) {
  return <Machiya {...props} stage={props.stage ?? 4} />
}
