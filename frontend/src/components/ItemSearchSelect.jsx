import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { filterItemsBySearch } from '../utils/items'

export default function ItemSearchSelect({ items, selectedId, onChange }) {
  const wrapperRef = useRef(null)
  const inputRef = useRef(null)
  const listboxId = useId()
  const selectedItem = items.find((item) => item.id === selectedId) || null
  const [search, setSearch] = useState(() => selectedItem?.name || '')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const filteredItems = useMemo(
    () =>
      [...filterItemsBySearch(items, search)].sort((left, right) =>
        left.name.localeCompare(right.name, 'id'),
      ),
    [items, search],
  )

  useEffect(() => {
    if (!open) {
      return undefined
    }

    function handleOutsidePointer(event) {
      if (!wrapperRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handleOutsidePointer)

    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer)
    }
  }, [open])

  function chooseItem(item) {
    onChange(item)
    setSearch(item.name)
    setOpen(false)
    setActiveIndex(0)
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((current) =>
        filteredItems.length === 0 ? 0 : (current + 1) % filteredItems.length,
      )
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((current) =>
        filteredItems.length === 0
          ? 0
          : (current - 1 + filteredItems.length) % filteredItems.length,
      )
    } else if (event.key === 'Enter' && open && filteredItems[activeIndex]) {
      event.preventDefault()
      chooseItem(filteredItems[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  function clearSearch() {
    setSearch('')
    setOpen(true)
    setActiveIndex(0)
    inputRef.current?.focus()
  }

  const activeItem = filteredItems[activeIndex]

  return (
    <div ref={wrapperRef} className="item-search-select">
      <label htmlFor="stock-item-search">Pilih barang</label>
      <div className="item-search-control">
        <input
          ref={inputRef}
          id="stock-item-search"
          className="search-input"
          type="search"
          role="combobox"
          value={search}
          placeholder="Cari nama atau SKU"
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-expanded={open}
          aria-activedescendant={open && activeItem ? `${listboxId}-option-${activeItem.id}` : undefined}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setSearch(event.target.value)
            setOpen(true)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
        />
        {search && (
          <button
            className="item-search-clear"
            type="button"
            aria-label="Hapus isian pencarian barang"
            onClick={clearSearch}
          >
            ×
          </button>
        )}
      </div>

      {open && (
        <div className="item-search-list" id={listboxId} role="listbox" aria-label="Hasil barang">
          {filteredItems.length === 0 ? (
            <p className="item-search-empty" role="status">
              Barang tidak ditemukan
            </p>
          ) : (
            filteredItems.map((item, index) => (
              <button
                key={item.id}
                id={`${listboxId}-option-${item.id}`}
                className={`item-search-option${index === activeIndex ? ' is-active' : ''}`}
                type="button"
                role="option"
                aria-selected={item.id === selectedId}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => chooseItem(item)}
              >
                <span className="item-search-option-name">{item.name}</span>
                <span className="item-search-option-meta">
                  {item.sku} · Stok: {item.stock}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
