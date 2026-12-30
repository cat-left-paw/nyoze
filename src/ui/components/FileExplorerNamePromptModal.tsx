import { useEffect, useRef, useState } from 'react'
import type { FileExplorerNamePromptState } from '../hooks/useFileExplorer'
import { useFocusTrap } from '../hooks/useFocusTrap'

type FileExplorerNamePromptModalProps = {
  prompt: FileExplorerNamePromptState | null
  onCancel: () => void
  onSubmit: (value: string) => void
}

export function FileExplorerNamePromptModal({
  prompt,
  onCancel,
  onSubmit,
}: FileExplorerNamePromptModalProps) {
  const [value, setValue] = useState('')
  // 使えない名前の理由（SMALL-FIXES1）。画面を閉じずに出し、打ち直したら消す。
  const [problem, setProblem] = useState<string | null>(null)
  const promptRef = useRef(prompt)
  promptRef.current = prompt
  const inputRef = useRef<HTMLInputElement | null>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  useFocusTrap(overlayRef, prompt !== null)

  useEffect(() => {
    setValue(prompt?.initialValue ?? '')
    setProblem(null)
  }, [prompt])

  useEffect(() => {
    if (!prompt) return
    const timer = window.setTimeout(() => {
      const input = inputRef.current
      if (!input) return
      input.focus()
      if (prompt.selectAllOnOpen) input.select()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [prompt])

  if (!prompt) return null

  const submit = async () => {
    // 確かめに失敗したら閉じる側へ任せる（閉じた後にも同じ確かめがある）。
    const found = prompt.validate ? await prompt.validate(value).catch(() => null) : null
    // 待っている間に閉じた・別の入力に替わった・打ち直した（欄の今の値と違う）ときは、何もしない。
    if (promptRef.current !== prompt || inputRef.current?.value !== value) return
    if (found === null) {
      onSubmit(value)
      return
    }
    setProblem(found)
    inputRef.current?.focus()
  }

  return (
    <div ref={overlayRef} className='prompt-overlay' onClick={onCancel}>
      <form
        className='prompt-dialog'
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <label className='prompt-title'>{prompt.title}</label>
        <input
          ref={inputRef}
          className='prompt-input'
          value={value}
          aria-invalid={problem !== null}
          aria-describedby={problem !== null ? 'file-explorer-name-problem' : undefined}
          onChange={(event) => {
            setValue(event.target.value)
            setProblem(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel()
          }}
          autoFocus
        />
        {problem !== null && (
          <p id='file-explorer-name-problem' className='prompt-problem' role='alert'>
            {problem}
          </p>
        )}
        <div className='prompt-buttons'>
          <button type='button' onClick={onCancel}>
            {prompt.cancelLabel}
          </button>
          <button type='submit' disabled={value.trim().length === 0}>
            {prompt.confirmLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
