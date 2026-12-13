import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { parseApiError } from '../api/errors'
import {
  createItem,
  deleteItem,
  deleteItemImage,
  listItems,
  updateItem,
  uploadItemImage,
} from '../api/items'
import ErrorAlert from '../components/ErrorAlert'
import ConfirmDialog from '../components/ConfirmDialog'
import FormField from '../components/FormField'
import Loading from '../components/Loading'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { formatRupiah } from '../utils/format'
import { buildImageUrl } from '../utils/images'
import { filterItemsBySearch } from '../utils/items'

const EMPTY_FORM = { sku: '', name: '', price: '', stock: '' }
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

function toInteger(value) {
  return value === '' ? undefined : Number(value)
}

export default function AdminItemsPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')
  const [warningMessage, setWarningMessage] = useState('')
  const [deleteError, setDeleteError] = useState(null)
  const [search, setSearch] = useState('')

  const [formMode, setFormMode] = useState(null)
  const [editingItem, setEditingItem] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const [imageError, setImageError] = useState('')

  const imageInputRef = useRef(null)
  const formPanelRef = useRef(null)
  const deleteCancelRef = useRef(null)
  const { submitting, run } = useSubmitGuard()
  const [deleteCandidate, setDeleteCandidate] = useState(null)
  const [formScrollRequest, setFormScrollRequest] = useState(0)

  const editingId = editingItem?.id ?? null
  const isEditing = formMode === 'edit'
  const filteredItems = useMemo(() => filterItemsBySearch(items, search), [items, search])

  const loadItems = useCallback(async () => {
    try {
      setItems(await listItems())
      setError(null)
    } catch (loadError) {
      setError(parseApiError(loadError))
    } finally {
      setLoading(false)
    }
  }, [])

  function retryLoad() {
    setLoading(true)
    setError(null)
    loadItems()
  }

  useEffect(() => {
    let active = true

    listItems()
      .then((data) => {
        if (active) {
          setItems(data)
          setError(null)
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(parseApiError(loadError))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!imagePreview) {
      return undefined
    }

    return () => {
      URL.revokeObjectURL(imagePreview)
    }
  }, [imagePreview])

  useEffect(() => {
    if (!formMode || !formPanelRef.current) {
      return
    }

    const panel = formPanelRef.current
    const bounds = panel.getBoundingClientRect()
    const fullyVisible = bounds.top >= 0 && bounds.bottom <= window.innerHeight
    const firstEditable = panel.querySelector(
      'input:not([readonly]):not([disabled]), textarea:not([readonly]):not([disabled]), select:not([disabled])',
    )

    if (!fullyVisible) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      panel.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    }

    firstEditable?.focus()
  }, [editingId, formMode, formScrollRequest])

  function resetImageInput() {
    setImageFile(null)
    setImagePreview(null)
    setImageError('')

    if (imageInputRef.current) {
      imageInputRef.current.value = ''
    }
  }

  function openCreateForm() {
    setFormMode('create')
    setEditingItem(null)
    setForm(EMPTY_FORM)
    setFormError(null)
    setFieldErrors({})
    setSuccessMessage('')
    setWarningMessage('')
    resetImageInput()
    setFormScrollRequest((current) => current + 1)
  }

  function openEditForm(item) {
    setFormMode('edit')
    setEditingItem(item)
    setForm({
      sku: item.sku,
      name: item.name,
      price: String(item.price),
      stock: String(item.stock),
    })
    setFormError(null)
    setFieldErrors({})
    setSuccessMessage('')
    setWarningMessage('')
    resetImageInput()
    setFormScrollRequest((current) => current + 1)
  }

  function closeForm() {
    setFormMode(null)
    setEditingItem(null)
    setFormError(null)
    setFieldErrors({})
    resetImageInput()
  }

  function setField(name, value) {
    setForm((current) => ({ ...current, [name]: value }))
  }

  function handleImageChange(event) {
    const file = event.target.files?.[0] ?? null

    setImageError('')

    if (!file) {
      setImageFile(null)
      setImagePreview(null)

      return
    }

    // Client-side checks are UX only; the server re-validates the file.
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageError('Gambar harus berformat JPG, PNG, atau WebP.')
      event.target.value = ''
      setImageFile(null)
      setImagePreview(null)

      return
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setImageError('Ukuran gambar maksimal 2 MB.')
      event.target.value = ''
      setImageFile(null)
      setImagePreview(null)

      return
    }

    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  function applyFormError(saveError) {
    const parsed = parseApiError(saveError)

    if (parsed.status === 422 && Object.keys(parsed.fieldErrors).length > 0) {
      setFieldErrors(parsed.fieldErrors)
    } else {
      setFormError(parsed)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()

    run(async () => {
      setFormError(null)
      setFieldErrors({})
      setSuccessMessage('')
      setWarningMessage('')

      if (isEditing) {
        try {
          await updateItem(editingId, {
            sku: form.sku,
            name: form.name,
            price: toInteger(form.price),
          })
        } catch (saveError) {
          applyFormError(saveError)

          return
        }

        closeForm()
        setSuccessMessage('Barang berhasil diubah.')
        await loadItems()

        return
      }

      let created

      try {
        created = await createItem({
          sku: form.sku,
          name: form.name,
          price: toInteger(form.price),
          stock: toInteger(form.stock),
        })
      } catch (saveError) {
        applyFormError(saveError)

        return
      }

      const pendingImage = imageFile

      closeForm()
      setSuccessMessage('Barang berhasil ditambahkan.')
      await loadItems()

      if (!pendingImage) {
        return
      }

      // Second step: the item already exists, so a failed upload must not
      // pretend the item creation failed.
      try {
        await uploadItemImage(created.id, pendingImage)
        setSuccessMessage('Barang berhasil ditambahkan beserta gambarnya.')
        await loadItems()
      } catch (uploadError) {
        setWarningMessage(
          `Barang berhasil ditambahkan, tetapi gambar gagal diunggah: ${parseApiError(uploadError).message} Buka tombol Ubah untuk mengunggah ulang.`,
        )
      }
    })
  }

  function handleUploadImage() {
    if (!imageFile || !editingId) {
      return
    }

    const file = imageFile

    run(async () => {
      setImageError('')
      setFormError(null)
      setSuccessMessage('')
      setWarningMessage('')

      try {
        const updated = await uploadItemImage(editingId, file)
        setEditingItem(updated)
        resetImageInput()
        setSuccessMessage('Gambar barang berhasil disimpan.')
        await loadItems()
      } catch (uploadError) {
        const parsed = parseApiError(uploadError)

        if (parsed.fieldErrors.image) {
          setImageError(parsed.fieldErrors.image)
        } else {
          setImageError(parsed.message)
        }
      }
    })
  }

  function openDeleteDialog(item) {
    setDeleteError(null)
    setSuccessMessage('')
    setWarningMessage('')
    setDeleteCandidate(item)
  }

  function handleDeleteConfirm() {
    if (!deleteCandidate) {
      return
    }

    const item = deleteCandidate

    run(async () => {
      setDeleteError(null)
      setSuccessMessage('')
      setWarningMessage('')

      try {
        await deleteItem(item.id)
        setSuccessMessage('Barang berhasil dihapus.')
        if (editingId === item.id) {
          closeForm()
        }
        setDeleteCandidate(null)
        await loadItems()
      } catch (deleteItemError) {
        setDeleteError({ ...parseApiError(deleteItemError), itemId: item.id })
        setDeleteCandidate(null)
      }
    })
  }

  function handleDeleteImage() {    if (!editingId) {
      return
    }

    run(async () => {
      setImageError('')
      setFormError(null)
      setSuccessMessage('')
      setWarningMessage('')
      resetImageInput()

      try {
        const updated = await deleteItemImage(editingId)
        setEditingItem(updated)
        setSuccessMessage('Gambar barang berhasil dihapus.')
        await loadItems()
      } catch (deleteError) {
        const parsed = parseApiError(deleteError)
        setImageError(parsed.fieldErrors.image || parsed.message)
      }
    })
  }

  const existingImageUrl = editingItem ? buildImageUrl(editingItem.image_url) : null
  const shownImageUrl = imagePreview || existingImageUrl

  return (
    <div className="stack">
      {(successMessage || warningMessage || deleteError) && (
        <div className="feedback-banner">
          {successMessage && (
            <p className="alert-success" role="status">
              {successMessage}
            </p>
          )}
          {warningMessage && (
            <p className="alert-warning" role="alert">
              {warningMessage}
            </p>
          )}
          {deleteError && (
            <ErrorAlert error={deleteError}>
              {deleteError.code === 'ITEM_HAS_STOCK' && (
                <Link className="btn btn-ghost btn-small" to={`/admin/stock?item=${deleteError.itemId}`}>
                  Buka menu Stok
                </Link>
              )}
            </ErrorAlert>
          )}
        </div>
      )}

      {deleteCandidate && (
        <ConfirmDialog
          title="Hapus barang?"
          cancelRef={deleteCancelRef}
          submitting={submitting}
          confirmLabel="Hapus barang"
          busyLabel="Menghapus..."
          onCancel={() => setDeleteCandidate(null)}
          onConfirm={handleDeleteConfirm}
        >
          <p>
            Hapus barang <strong>{deleteCandidate.name}</strong>? Barang akan hilang dari daftar dan
            katalog.
          </p>
        </ConfirmDialog>
      )}

      {formMode && (
        <section ref={formPanelRef} className="panel item-form-panel">
          <div className="panel-head">
            <h2>{isEditing ? 'Ubah Barang' : 'Tambah Barang'}</h2>
          </div>

          <form className="admin-form" onSubmit={handleSubmit}>
            {formError && <ErrorAlert error={formError} />}

            <div className="form-grid">
              <FormField
                id="item-sku"
                label="SKU"
                value={form.sku}
                onChange={(event) => setField('sku', event.target.value)}
                error={fieldErrors.sku}
              />
              <FormField
                id="item-name"
                label="Nama"
                value={form.name}
                onChange={(event) => setField('name', event.target.value)}
                error={fieldErrors.name}
              />
              <FormField
                id="item-price"
                label="Harga"
                type="number"
                value={form.price}
                onChange={(event) => setField('price', event.target.value)}
                error={fieldErrors.price}
              />

              {isEditing ? (
                <div className="form-field">
                  <label htmlFor="item-stock">Stok</label>
                  <input id="item-stock" type="text" value={form.stock} readOnly />
                  <p className="field-help">Ubah stok lewat menu Stok.</p>
                </div>
              ) : (
                <FormField
                  id="item-stock"
                  label="Stok awal"
                  type="number"
                  value={form.stock}
                  onChange={(event) => setField('stock', event.target.value)}
                  error={fieldErrors.stock}
                />
              )}
            </div>

            <div className="item-image-editor">
              <div className="item-image-preview">
                {shownImageUrl ? (
                  <img src={shownImageUrl} alt={`Pratinjau gambar ${form.name || 'barang'}`} />
                ) : (
                  <span className="muted-text">Belum ada gambar.</span>
                )}
              </div>

              <div className="item-image-controls">
                <label htmlFor="item-image">
                  Gambar barang{isEditing ? '' : ' (opsional)'}
                </label>
                <input
                  ref={imageInputRef}
                  id="item-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                />
                <p className="field-help">Format JPG, PNG, atau WebP. Maksimal 2 MB.</p>
                {imageError && <p className="field-error">{imageError}</p>}

                <div className="button-row">
                  {imageFile && (
                    <button
                      className="btn btn-primary btn-small"
                      type="button"
                      onClick={handleUploadImage}
                      disabled={submitting}
                    >
                      {submitting ? 'Mengunggah...' : existingImageUrl ? 'Ganti Gambar' : 'Unggah Gambar'}
                    </button>
                  )}
                  {isEditing && existingImageUrl && !imageFile && (
                    <button
                      className="btn btn-ghost btn-small"
                      type="button"
                      onClick={handleDeleteImage}
                      disabled={submitting}
                    >
                      Hapus Gambar
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="button-row">
              <button className="btn btn-primary" type="submit" disabled={submitting}>
                {submitting ? 'Menyimpan...' : 'Simpan'}
              </button>
              <button className="btn btn-ghost" type="button" onClick={closeForm} disabled={submitting}>
                Batal
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>Daftar Barang</h2>
          <button className="btn btn-primary btn-small" type="button" onClick={openCreateForm}>
            Tambah Barang
          </button>
        </div>

        {loading && <Loading label="Memuat barang..." />}

        {error && (
          <ErrorAlert error={error}>
            <button className="btn btn-ghost btn-small" type="button" onClick={retryLoad}>
              Coba lagi
            </button>
          </ErrorAlert>
        )}

        {!loading && !error && items.length === 0 && <p className="muted-text">Belum ada barang.</p>}

        {!loading && !error && items.length > 0 && (
          <>
            <label className="sr-only" htmlFor="admin-items-search">
              Cari barang
            </label>
            <input
              id="admin-items-search"
              className="search-input"
              type="search"
              placeholder="Cari nama atau SKU"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            {filteredItems.length === 0 ? (
              <p className="muted-text">Tidak ada barang yang cocok.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Gambar</th>
                  <th scope="col">SKU</th>
                  <th scope="col">Nama</th>
                  <th scope="col">Harga</th>
                  <th scope="col">Stok</th>
                  <th scope="col">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => {
                  const thumbnail = buildImageUrl(item.image_url)

                  return (
                    <tr key={item.id}>
                      <td>
                        {thumbnail ? (
                          <img className="item-thumbnail" src={thumbnail} alt="" loading="lazy" />
                        ) : (
                          <span className="item-thumbnail item-thumbnail-empty" aria-hidden="true" />
                        )}
                      </td>
                      <td>{item.sku}</td>
                      <td>{item.name}</td>
                      <td>{formatRupiah(item.price)}</td>
                      <td>{item.stock}</td>
                      <td>
                        <div className="button-row">
                          <button
                            className="btn btn-ghost btn-small"
                            type="button"
                            onClick={() => openEditForm(item)}
                          >
                            Ubah
                          </button>
                          <button
                            className="btn btn-ghost btn-small"
                            type="button"
                            onClick={() => openDeleteDialog(item)}
                            disabled={submitting}
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
