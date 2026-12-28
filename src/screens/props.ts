import type { GroupData } from '../types'

export interface ScreenProps {
  secret: string
  data: GroupData
  reload: () => Promise<void>
  readOnly: boolean
  myMemberId: string | null
  myMemberName: string | null
  onToast: (message: string) => void
  onSecretRotated?: (newSecret: string) => void
}
