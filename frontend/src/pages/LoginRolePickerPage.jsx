import { Link, useLocation } from 'react-router'
import { LOGIN_PATH_BY_ROLE } from '../utils/roles'

const ROLE_OPTIONS = [
  {
    role: 'MEMBER',
    label: 'Anggota',
    description: 'Belanja dari katalog dan lihat pesanan Anda sendiri.',
  },
  {
    role: 'CASHIER',
    label: 'Kasir',
    description: 'Layani pembayaran tunai di halaman POS.',
  },
  {
    role: 'ADMIN',
    label: 'Admin',
    description: 'Kelola barang, stok, dan laporan penjualan.',
  },
]

export default function LoginRolePickerPage() {
  const location = useLocation()

  return (
    <div className="auth-page">
      <div className="auth-card role-picker">
        <p className="auth-eyebrow">Kudakan Koperasi</p>
        <h1>Masuk</h1>
        <p className="auth-subtitle">Pilih jenis akun yang akan digunakan.</p>

        <ul className="role-picker-list">
          {ROLE_OPTIONS.map((option) => (
            <li key={option.role}>
              <Link
                className="role-card"
                to={{ pathname: LOGIN_PATH_BY_ROLE[option.role], search: location.search }}
                state={location.state}
              >
                <span className="role-card-title">{option.label}</span>
                <span className="role-card-description">{option.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
