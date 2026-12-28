import { useEffect, useState } from 'react'
import { Form } from 'react-bootstrap'

type InlineTitleProps = {
  value: string
  disabled: boolean
  displayClassName: string
  inputClassName: string
  placeholder: string
  editLabel: string
  onSave: (value: string) => void
}

export function InlineTitle({
  value,
  disabled,
  displayClassName,
  inputClassName,
  placeholder,
  editLabel,
  onSave,
}: InlineTitleProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  if (!isEditing) {
    return (
      <button
        type="button"
        className={`inline-title-display ${displayClassName}`}
        draggable={false}
        disabled={disabled}
        aria-label={`${value || placeholder} (edit ${editLabel})`}
        onClick={() => setIsEditing(true)}
        onDragStart={(event) => event.stopPropagation()}
      >
        {value || placeholder}
      </button>
    )
  }

  return (
    <Form.Control
      autoFocus
      type="text"
      className={`inline-title-input ${inputClassName}`}
      value={draft}
      draggable={false}
      disabled={disabled}
      aria-label={editLabel}
      placeholder={placeholder}
      onDragStart={(event) => event.stopPropagation()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setIsEditing(false)
        if (draft !== value) {
          onSave(draft)
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
    />
  )
}
