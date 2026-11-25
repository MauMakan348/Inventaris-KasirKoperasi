import { useMemo, useState } from 'react'
import { formatRupiah } from '../utils/format'
import { buildImageUrl } from '../utils/images'
import ErrorAlert from './ErrorAlert'
import Loading from './Loading'

function ItemImagePlaceholder() {
  return (
    <svg
      className="catalog-placeholder"
      viewBox="0 0 100 100"
      role="img"
      aria-label="Gambar barang belum tersedia"
      focusable="false"
    >
      <rect width="100" height="100" className="catalog-placeholder-bg" />
      <circle cx="34" cy="32" r="9" className="catalog-placeholder-shape" />
      <path
        d="M18 76l20-24 14 16 10-11 20 19z"
        className="catalog-placeholder-shape"
      />
    </svg>
  )
}

export default function CatalogGrid({ items, loading, error, onReload, onAdd }) {
  const [search, setSearch] = useState('')

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase()

    if (term === '') {
      return items
    }

    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(term) || item.sku.toLowerCase().includes(term),
    )
  }, [items, search])

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Daftar Barang</h2>
        <button className="btn btn-ghost btn-small" type="button" onClick={onReload} disabled={loading}>
          {loading ? 'Memuat...' : 'Muat ulang stok'}
        </button>
      </div>

      <label className="sr-only" htmlFor="catalog-search">
        Cari barang
      </label>
      <input
        id="catalog-search"
        className="search-input"
        type="search"
        placeholder="Cari nama atau SKU"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {loading && <Loading label="Memuat barang..." />}
      {error && (
        <ErrorAlert error={error}>
          <button className="btn btn-ghost btn-small" type="button" onClick={onReload}>
            Coba lagi
          </button>
        </ErrorAlert>
      )}

      {!loading && !error && filteredItems.length === 0 && (
        <p className="muted-text">Tidak ada barang yang cocok.</p>
      )}

      <ul className="catalog-grid">
        {filteredItems.map((item) => {
          const imageUrl = buildImageUrl(item.image_url)
          const soldOut = item.stock <= 0

          return (
            <li className={`catalog-card${soldOut ? ' catalog-card-soldout' : ''}`} key={item.id}>
              <div className="catalog-media">
                {imageUrl ? (
                  <img src={imageUrl} alt={item.name} loading="lazy" />
                ) : (
                  <ItemImagePlaceholder />
                )}
              </div>
              <div className="catalog-body">
                <h3 className="catalog-name" title={item.name}>
                  {item.name}
                </h3>
                <p className="catalog-price">{formatRupiah(item.price)}</p>
                <span className={`stock-badge${soldOut ? ' stock-badge-empty' : ''}`}>
                  {soldOut ? 'Habis' : `Stok: ${item.stock}`}
                </span>
                <button
                  className="btn btn-primary btn-small catalog-add"
                  type="button"
                  disabled={soldOut}
                  onClick={() => onAdd(item)}
                >
                  Tambah
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
