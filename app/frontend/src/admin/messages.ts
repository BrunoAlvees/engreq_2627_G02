import type { Messages } from '../i18n/language.ts'

// Texts of the FAIR administration screen (task T6), in European Portuguese and English (TP1 NFR-13).
const pt = {
  kicker: 'Administração FAIR',
  title: 'AMAP e quintas',
  amapsTitle: 'AMAP na plataforma',
  amapsHint: 'A FAIR cria as AMAP. A gestão de cada AMAP define os períodos e os produtores que a fornecem.',
  noAmaps: 'Ainda não há AMAP.',
  colName: 'Nome',
  newAmap: 'Nome da nova AMAP',
  addAmap: 'Criar AMAP',
  farmsTitle: 'Quintas (produtores)',
  farmsHint: 'A FAIR cria as quintas. As pessoas de cada quinta definem o catálogo e as ofertas.',
  noFarms: 'Ainda não há quintas.',
  colEmail: 'Email de contacto',
  noEmail: '—',
  newFarm: 'Nome da nova quinta',
  farmEmail: 'Email de contacto (opcional)',
  addFarm: 'Criar quinta',
  accountsHint: 'As contas das pessoas (gestão, quintas, coprodutores) são criadas com o script de contas (README da app).',
  saved: 'Guardado.',
  err_INVALID_FIELD: 'Preencha o nome.',
  err_INVALID_EMAIL: 'O email não é válido.',
  err_UNAUTHENTICATED: 'A sessão terminou. Recarregue a página e entre de novo.',
  err_FORBIDDEN: 'Não tem permissão para fazer isto.',
  err_UNKNOWN: 'Ocorreu um erro. Tente novamente.',
}

export type Key = keyof typeof pt

const en: Record<Key, string> = {
  kicker: 'FAIR administration',
  title: 'AMAPs and farms',
  amapsTitle: 'AMAPs on the platform',
  amapsHint: 'FAIR creates the AMAPs. Each AMAP management sets the periods and the producers that supply it.',
  noAmaps: 'No AMAP yet.',
  colName: 'Name',
  newAmap: 'Name of the new AMAP',
  addAmap: 'Create AMAP',
  farmsTitle: 'Farms (producers)',
  farmsHint: 'FAIR creates the farms. Each farm\u2019s people define its catalogue and offers.',
  noFarms: 'No farm yet.',
  colEmail: 'Contact email',
  noEmail: '—',
  newFarm: 'Name of the new farm',
  farmEmail: 'Contact email (optional)',
  addFarm: 'Create farm',
  accountsHint: 'People\u2019s accounts (management, farms, co-producers) are created with the account script (app README).',
  saved: 'Saved.',
  err_INVALID_FIELD: 'Fill in the name.',
  err_INVALID_EMAIL: 'The email is not valid.',
  err_UNAUTHENTICATED: 'Your session has ended. Reload the page and sign in again.',
  err_FORBIDDEN: 'You are not allowed to do this.',
  err_UNKNOWN: 'Something went wrong. Try again.',
}

export const messages: Messages<Key> = { pt, en }
