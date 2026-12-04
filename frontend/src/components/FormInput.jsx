import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function FormInput({
  label,
  type = 'text',
  name,
  value = '',
  onChange,
  error,
  required = false,
  placeholder,
  showPassword = false,
}) {
  const [show, setShow] = useState(false)
  const [touched, setTouched] = useState(false)

  const handleBlur = () => setTouched(true)
  const showError = touched && error

  return (
    <div className="space-y-2">
      <label className="label" htmlFor={name}>
        {label}
        {required && <span className="text-[var(--danger)] ml-1">*</span>}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={showPassword && !show ? 'password' : type}
          value={value}
          onChange={(e) => { setTouched(true); onChange(e) }}
          onBlur={handleBlur}
          placeholder={placeholder}
          required={required}
          className="input"
        />
        {showPassword && (
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="absolute right-3 top-1/2 -mt-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Toggle password visibility"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {showError && (
        <p className="text-xs text-[var(--danger)] mt-1">{error}</p>
      )}
    </div>
  )
}