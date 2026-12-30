import { createContext } from 'react'
import type { AutoTcyDisplayOptions } from '../hooks/useAutoTcyDisplayOptions'

/** 本文の前の文書情報・作品の情報へ渡す、縦中横の設定。渡さなければ付けない（SMALL-FIXES2）。 */
export const DocumentInfoTcyContext = createContext<AutoTcyDisplayOptions | null>(null)
