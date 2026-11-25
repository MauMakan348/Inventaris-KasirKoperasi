import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { parseApiError } from '../api/errors'
import FormField from '../components/FormField'
import { useAuth } from '../context/useAuth'
import { homePathForRole, LOGIN_ROLE_LABELS } from '../utils/roles'

const ROLE_COPY = {
  MEMBER: {
    title: 'Masuk sebagai Anggota',
    subtitle: 'Gunakan akun anggota koperasi Anda untuk melanjutkan.',
  },
  CASHIER: {
    title: 'Masuk sebagai Kasir',
    subtitle: 'Gunakan akun kasir koperasi Anda untuk melanjutkan.',
  },
  ADMIN: {
    title: 'Masuk sebagai Admin',
    subtitle: 'Gunakan akun admin koperasi Anda untuk melanjutkan.',
  },
}

function safeRedirect(candidate) {
  return typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//')
    ? candidate
    : null
}

export default function LoginPage({ role }) {
  const { login, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const [form, setForm] = useState({ email: '', password: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const copy = ROLE_COPY[role]

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setMessage('')
    setFieldErrors({})

    try {
      const user = await login(form.email.trim(), form.password)

      if (user.role !== role) {
        // Pemisahan halaman login hanya untuk UX; otorisasi tetap dijaga server.
        // Token yang baru dibuat langsung dicabut dan sesi lokal tidak disimpan.
        await logout()
        setMessage(
          `Akun ini bukan akun ${LOGIN_ROLE_LABELS[role]}. Gunakan halaman login yang sesuai.`,
        )
        return
      }

      const fromLocation = location.state?.from
      const fromState = fromLocation ? `${fromLocation.pathname}${fromLocation.search || ''}` : null
      const target = safeRedirect(searchParams.get('next')) || safeRedirect(fromState)

      navigate(target || homePathForRole(user.role), { replace: true })
    } catch (error) {
      const parsed = parseApiError(error)
      setMessage(parsed.message)
      setFieldErrors(parsed.fieldErrors)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <p className="auth-eyebrow">Kudakan Koperasi</p>
        <h1>{copy.title}</h1>
        <p className="auth-subtitle">{copy.subtitle}</p>

        {message && (
          <p className="alert-error" role="alert">
            Gagal: {message}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <FormField
            id="email"
            label="Email"
            type="email"
            value={form.email}
            onChange={handleChange}
            error={fieldErrors.email}
            autoComplete="email"
            required
          />
          <FormField
            id="password"
            label="Password"
            type="password"
            value={form.password}
            onChange={handleChange}
            error={fieldErrors.password}
            autoComplete="current-password"
            required
          />

          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {submitting ? 'Memproses...' : 'Masuk'}
          </button>
        </form>

        {role === 'MEMBER' && (
          <p className="auth-footer">
            Belum punya akun? <Link to="/register">Daftar sebagai anggota</Link>
          </p>
        )}

        <p className="auth-footer">
          <Link to="/login">Pilih jenis akun lain</Link>
        </p>
      </div>
    </div>
  )
}
