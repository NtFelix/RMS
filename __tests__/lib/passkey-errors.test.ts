import { getPasskeyErrorMessage, getPasskeyErrorType, isPasskeyCancelled } from '@/lib/passkey-errors'

const CANCELLED = 'Der Passkey-Vorgang wurde abgebrochen oder ist abgelaufen.'
const FALLBACK = 'Ein Fehler ist aufgetreten. Bitte versuchen Sie es erneut.'

describe('passkey-errors', () => {
  // Real NotAllowedError texts differ per browser; the name is what they have in common.
  it.each([
    ['Chrome', 'The operation either timed out or was not allowed. See: https://www.w3.org/TR/webauthn-2/#sctn-privacy-considerations-client.'],
    ['Safari', 'This request has been cancelled by the user.'],
    ['Firefox', 'The request is not allowed by the user agent or the platform in the current context.'],
  ])('recognises a cancelled prompt in %s', (_browser, message) => {
    const error = { name: 'NotAllowedError', code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', message }
    expect(isPasskeyCancelled(error)).toBe(true)
    expect(getPasskeyErrorType(error)).toBe('passkey_cancelled')
    expect(getPasskeyErrorMessage(error)).toBe(CANCELLED)
  })

  it('recognises an aborted ceremony', () => {
    expect(isPasskeyCancelled({ name: 'WebAuthnError', code: 'ERROR_CEREMONY_ABORTED', message: 'aborted' })).toBe(true)
  })

  // Documented at https://supabase.com/docs/guides/auth/passkeys#error-codes
  it.each([
    'passkey_disabled',
    'too_many_passkeys',
    'webauthn_credential_exists',
    'webauthn_credential_not_found',
    'webauthn_challenge_not_found',
    'webauthn_challenge_expired',
    'webauthn_verification_failed',
    'email_not_confirmed',
    'phone_not_confirmed',
    'user_banned',
  ])('has its own German text for the documented code %s', (code) => {
    const text = getPasskeyErrorMessage({ name: 'AuthApiError', code, message: 'raw english text' })
    expect(text).not.toContain('raw english text')
    expect(text).not.toBe(FALLBACK)
    expect(getPasskeyErrorType({ name: 'AuthApiError', code, message: '' })).toBe('passkey_error')
  })

  it('explains cases that have no code of their own', () => {
    expect(getPasskeyErrorMessage({ code: 'validation_failed', message: 'SSO users cannot register passkeys' })).toContain('SSO')
    expect(getPasskeyErrorMessage({ message: 'Browser does not support WebAuthn' })).toBe('Ihr Browser unterstützt keine Passkeys.')
    expect(getPasskeyErrorMessage({ name: 'InvalidStateError', code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED', message: 'x' })).toContain('bereits ein Passkey')
  })

  it.each([
    [{ message: 'a Non-Webauthn related error has occurred' }],
    [{ code: 'constructor', message: 'Internal Server Error' }],
    [new TypeError('x is undefined')],
    [undefined],
    ['boom'],
  ])('never shows raw text for unknown errors (%#)', (error) => {
    expect(getPasskeyErrorMessage(error)).toBe(FALLBACK)
  })
})
