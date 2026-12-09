import type { Messages } from '../i18n/language.ts'

// Texts of the sign-in screen and the co-producer's page, in European Portuguese and English (TP1 NFR-13).
const pt = {
  title: 'Entrar',
  intro: 'Entre com o email e a palavra-passe que a AMAP ou a FAIR lhe deu.',
  email: 'Email',
  password: 'Palavra-passe',
  submit: 'Entrar',
  signingIn: 'A entrar…',
  err_INVALID_CREDENTIALS: 'Email ou palavra-passe errados.',
  err_UNKNOWN: 'Não foi possível entrar. Tente novamente.',
  coProducerArea: 'Área do coprodutor',
  coProducerTitle: 'As minhas subscrições',
  coProducerText: 'A subscrição das ofertas (US4) ainda está a ser construída. Já é membro de: {amaps}.',
  noRoleTitle: 'Sem acesso',
  noRoleText: 'A sua conta ainda não tem nenhum papel numa AMAP ou quinta. Fale com a gestão da AMAP.',
  signOut: 'Sair',
}

export type Key = keyof typeof pt

const en: Record<Key, string> = {
  title: 'Sign in',
  intro: 'Sign in with the email and password the AMAP or FAIR gave you.',
  email: 'Email',
  password: 'Password',
  submit: 'Sign in',
  signingIn: 'Signing in…',
  err_INVALID_CREDENTIALS: 'Wrong email or password.',
  err_UNKNOWN: 'Could not sign in. Try again.',
  coProducerArea: 'Co-producer area',
  coProducerTitle: 'My subscriptions',
  coProducerText: 'Subscribing to offers (US4) is still being built. You are a member of: {amaps}.',
  noRoleTitle: 'No access',
  noRoleText: 'Your account has no role in an AMAP or farm yet. Talk to the AMAP management.',
  signOut: 'Sign out',
}

export const messages: Messages<Key> = { pt, en }
