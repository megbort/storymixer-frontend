export interface AuthUser {
  id: string
  name: string
  email: string
}

export type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'guest'; user: null }
  | { status: 'signedIn'; user: AuthUser }

export interface AccessTokenResponse {
  accessToken: string
  expiresAt: string
}

export type LoginMode = 'login' | 'signup'

export interface LoginFormValues {
  name: string
  email: string
  password: string
}

export interface LoginFormProps {
  mode: LoginMode
  onModeChange: (mode: LoginMode) => void
  onSubmit: (values: LoginFormValues) => void
  onContinueAsGuest: () => void
  error?: string | null
  isLoading?: boolean
}

export interface AccountPanelProps {
  user: AuthUser | null
  onLogin: () => void
  onLogout: () => void
  logoutError?: string | null
}

export interface GuestSaveBannerProps {
  onLogin: () => void
  onDismiss: () => void
}
