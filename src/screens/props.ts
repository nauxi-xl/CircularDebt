import type { GroupData } from '../types'
export interface ScreenProps { secret: string; data: GroupData; reload: () => Promise<void> }
