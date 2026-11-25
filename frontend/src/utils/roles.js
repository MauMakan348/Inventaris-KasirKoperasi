export const ROLE_LABELS = {
  ADMIN: 'Admin',
  CASHIER: 'Kasir',
  MEMBER: 'Member',
}

// Nama role pada halaman login sengaja memakai bahasa Indonesia.
export const LOGIN_ROLE_LABELS = {
  ADMIN: 'Admin',
  CASHIER: 'Kasir',
  MEMBER: 'Anggota',
}

export const LOGIN_PATH_BY_ROLE = {
  ADMIN: '/login/admin',
  CASHIER: '/login/cashier',
  MEMBER: '/login/member',
}

export const HOME_PATH_BY_ROLE = {
  ADMIN: '/admin/items',
  CASHIER: '/pos',
  MEMBER: '/catalog',
}

export function homePathForRole(role) {
  return HOME_PATH_BY_ROLE[role] || '/login'
}
