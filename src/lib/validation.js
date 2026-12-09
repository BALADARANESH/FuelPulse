/**
 * Shared input & password validation rules for FuelPulse.
 * Password policy: >= 6 chars, 1 uppercase letter, 1 digit, 1 special symbol.
 */
export const PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/

export const validateStrongPassword = (password = '') => {
  const value = String(password)
  const checks = {
    minLength: value.length >= 6,
    hasUppercase: /[A-Z]/.test(value),
    hasNumber: /\d/.test(value),
    hasSpecial: /[^A-Za-z0-9]/.test(value),
  }

  const isValid = PASSWORD_REGEX.test(value)
  const missing = []
  if (!checks.minLength) missing.push('at least 6 characters')
  if (!checks.hasUppercase) missing.push('1 uppercase letter (A-Z)')
  if (!checks.hasNumber) missing.push('1 number (0-9)')
  if (!checks.hasSpecial) missing.push('1 special symbol (!@#$...)')

  return {
    isValid,
    checks,
    errorMessage: isValid ? '' : `Password must include ${missing.join(', ')}.`,
  }
}
