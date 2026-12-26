import { useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import './AdminDashboardPage.css'
import StatCard from '../components/StatCard'
import ITSTable from '../components/ITSTable'
import Modal from '../components/Modal'
import Alert from '../components/Alert'
import { itsService } from '../services/itsService'
import { settingsService, extractYouTubeId } from '../services/settingsService'
import { ADMIN_CREDENTIALS } from '../config/adminConfig'
import { validateITS } from '../utils/validators'

export default function AdminDashboardPage() {
  const [records, setRecords] = useState([])
  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [newITS, setNewITS] = useState('')
  const [addError, setAddError] = useState(null)
  const [adding, setAdding] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  const [clearAllPassword, setClearAllPassword] = useState('')
  const [clearAllError, setClearAllError] = useState(null)
  const [clearingAll, setClearingAll] = useState(false)
  const [uploadingExcel, setUploadingExcel] = useState(false)
  const [excelFeedback, setExcelFeedback] = useState(null)
  const fileInputRef = useRef(null)

  // Multi-select edit mode
  const [editMode, setEditMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  
  // Settings state
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [videoLink, setVideoLink] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsError, setSettingsError] = useState(null)

  const refresh = async () => {
    const list = await itsService.list()
    setRecords(list)
    const currentVideoId = await settingsService.getVideoId()
    setVideoLink(currentVideoId ? `https://youtube.com/watch?v=${currentVideoId}` : '')
  }

  useEffect(() => {
    refresh()
  }, [])

  const stats = useMemo(() => {
    const total = records.length
    const active = records.filter((r) => r.active).length
    return { total, active, disabled: total - active }
  }, [records])

  const filtered = useMemo(() => {
    if (!query.trim()) return records
    return records.filter((r) => r.its.includes(query.trim()))
  }, [records, query])

  const handleAdd = async (event) => {
    event.preventDefault()
    
    // Split by commas, newlines, or spaces
    const rawList = newITS.split(/[\s,]+/).filter(Boolean)
    
    if (rawList.length === 0) {
      setAddError('Please enter at least one ITS number.')
      return
    }

    const validList = []
    for (const its of rawList) {
      const result = validateITS(its)
      if (!result.valid) {
        setAddError(`Invalid ITS: "${its}". ${result.error}`)
        return
      }
      validList.push(result.value)
    }

    setAdding(true)
    setAddError(null)
    try {
      await itsService.addMany(validList)
      setNewITS('')
      setModalOpen(false)
      await refresh()
    } catch (err) {
      setAddError(err.message)
    } finally {
      setAdding(false)
    }
  }

  const handleToggle = async (record) => {
    await itsService.setActive(record.id, !record.active)
    await refresh()
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    await itsService.remove(confirmDelete.id)
    setConfirmDelete(null)
    await refresh()
  }

  const openClearAllModal = () => {
    setClearAllPassword('')
    setClearAllError(null)
    setConfirmClearAll(true)
  }

  const handleClearAll = async (e) => {
    e?.preventDefault()
    if (clearAllPassword !== ADMIN_CREDENTIALS.password) {
      setClearAllError('Incorrect admin password.')
      return
    }

    setClearingAll(true)
    setClearAllError(null)
    try {
      await itsService.removeAll()
      setClearAllPassword('')
      setConfirmClearAll(false)
      setExcelFeedback(null)
      await refresh()
    } catch (err) {
      setClearAllError(err.message || 'Failed to clear all ITS numbers.')
    } finally {
      setClearingAll(false)
    }
  }

  const handleExcelUpload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setUploadingExcel(true)
    setExcelFeedback(null)
    try {
      const buffer = await file.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: 'array' })
      const found = new Set()

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName]
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
        for (const row of rows) {
          for (const cell of row) {
            const raw = String(cell ?? '').trim()
            if (!raw) continue
            const result = validateITS(raw)
            if (result.valid) {
              found.add(result.value)
            }
          }
        }
      }

      const validList = Array.from(found)
      if (validList.length === 0) {
        setExcelFeedback({ type: 'error', text: 'No valid 8-digit ITS numbers found in the uploaded file.' })
        return
      }

      await itsService.addMany(validList)
      await refresh()
      setExcelFeedback({
        type: 'success',
        text: `Imported ${validList.length} ITS number${validList.length === 1 ? '' : 's'} from ${file.name}.`
      })
    } catch (err) {
      setExcelFeedback({ type: 'error', text: err.message || 'Failed to parse Excel file.' })
    } finally {
      setUploadingExcel(false)
    }
  }

  const toggleEditMode = () => {
    setEditMode((prev) => {
      if (prev) setSelectedIds(new Set())
      return !prev
    })
  }

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleToggleSelectAll = () => {
    const allVisibleSelected =
      filtered.length > 0 && filtered.every((r) => selectedIds.has(r.id))
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allVisibleSelected) {
        for (const r of filtered) next.delete(r.id)
      } else {
        for (const r of filtered) next.add(r.id)
      }
      return next
    })
  }

  const handleBulkSetActive = async (active) => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    setBulkBusy(true)
    try {
      await itsService.setActiveMany(ids, active)
      setSelectedIds(new Set())
      await refresh()
    } catch (err) {
      setExcelFeedback({ type: 'error', text: err.message || 'Bulk update failed.' })
    } finally {
      setBulkBusy(false)
    }
  }

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    setBulkBusy(true)
    try {
      await itsService.removeMany(ids)
      setSelectedIds(new Set())
      setConfirmBulkDelete(false)
      await refresh()
    } catch (err) {
      setExcelFeedback({ type: 'error', text: err.message || 'Bulk delete failed.' })
    } finally {
      setBulkBusy(false)
    }
  }

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    setSettingsError(null)

    const trimmed = videoLink.trim()
    const videoId = trimmed ? extractYouTubeId(trimmed) : ''
    if (trimmed && !videoId) {
      setSettingsError('Could not extract a valid YouTube video ID from that link.')
      return
    }

    setSavingSettings(true)
    try {
      await settingsService.setVideoId(videoId)
      setSettingsOpen(false)
      setVideoLink(videoId ? `https://youtube.com/watch?v=${videoId}` : '')
    } catch (err) {
      setSettingsError(err.message)
    } finally {
      setSavingSettings(false)
    }
  }

  return (
    <div className="admin-dashboard">
      <div className="admin-dashboard__head">
        <div>
          <h1>Authorized access</h1>
          <p>Manage which ITS numbers can sign in to Indore Relay.</p>
        </div>
        <div className="admin-dashboard__actions">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelUpload}
            style={{ display: 'none' }}
          />
          <button type="button" className="admin-dashboard__settings" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
          <button
            type="button"
            className="admin-dashboard__settings"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingExcel}
          >
            {uploadingExcel ? 'Uploading…' : 'Upload Excel'}
          </button>
          <button
            type="button"
            className="admin-dashboard__clear"
            onClick={openClearAllModal}
            disabled={records.length === 0}
          >
            Clear All
          </button>
          <button type="button" className="admin-dashboard__add" onClick={() => setModalOpen(true)}>
            + Add ITS
          </button>
        </div>
      </div>

      <div className="admin-dashboard__stats">
        <StatCard label="Total ITS" value={stats.total} tone="accent" />
        <StatCard label="Active" value={stats.active} tone="active" />
        <StatCard label="Disabled" value={stats.disabled} tone="disabled" />
      </div>

      <div className="admin-dashboard__toolbar">
        <input
          type="text"
          inputMode="numeric"
          placeholder="Search by ITS number"
          value={query}
          onChange={(e) => setQuery(e.target.value.replace(/\D/g, '').slice(0, 8))}
          className="admin-dashboard__search"
        />
        <button
          type="button"
          className={`admin-dashboard__edit-btn ${editMode ? 'admin-dashboard__edit-btn--active' : ''}`}
          onClick={toggleEditMode}
          disabled={records.length === 0}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
          {editMode ? 'Done' : 'Edit'}
        </button>
      </div>

      {editMode && (
        <div className="admin-dashboard__bulk-bar">
          <span className="admin-dashboard__bulk-count">
            {selectedIds.size} selected
          </span>
          <div className="admin-dashboard__bulk-actions">
            <button
              type="button"
              className="its-table__btn"
              disabled={selectedIds.size === 0 || bulkBusy}
              onClick={() => handleBulkSetActive(true)}
            >
              Enable
            </button>
            <button
              type="button"
              className="its-table__btn"
              disabled={selectedIds.size === 0 || bulkBusy}
              onClick={() => handleBulkSetActive(false)}
            >
              Disable
            </button>
            <button
              type="button"
              className="its-table__btn its-table__btn--danger"
              disabled={selectedIds.size === 0 || bulkBusy}
              onClick={() => setConfirmBulkDelete(true)}
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {excelFeedback && (
        <Alert tone={excelFeedback.type === 'error' ? 'error' : 'info'}>
          {excelFeedback.text}
        </Alert>
      )}

      <ITSTable
        records={filtered}
        onToggle={handleToggle}
        onDelete={setConfirmDelete}
        editMode={editMode}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onToggleSelectAll={handleToggleSelectAll}
      />

      <Modal open={modalOpen} title="Add ITS number" onClose={() => setModalOpen(false)}>
        <form className="add-its-form" onSubmit={handleAdd}>
          <label className="add-its-form__field">
            <span>8-digit ITS (bulk add with commas/newlines)</span>
            <textarea
              autoFocus
              rows={4}
              value={newITS}
              onChange={(e) => setNewITS(e.target.value)}
              placeholder="00000000, 11111111..."
              style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--line-strong)', background: 'var(--bg-inset)', color: 'var(--text-primary)', resize: 'vertical' }}
            />
          </label>
          <Alert tone="error">{addError}</Alert>
          <button type="submit" className="add-its-form__submit" disabled={adding}>
            {adding ? 'Adding…' : 'Add ITS'}
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmDelete)}
        title="Delete this ITS?"
        onClose={() => setConfirmDelete(null)}
      >
        <div className="confirm-delete">
          <p>
            ITS <strong>{confirmDelete?.its}</strong> will lose access immediately, and any active
            session for it will be signed out. This can't be undone.
          </p>
          <div className="confirm-delete__actions">
            <button type="button" className="confirm-delete__cancel" onClick={() => setConfirmDelete(null)}>
              Cancel
            </button>
            <button type="button" className="confirm-delete__confirm" onClick={handleDelete}>
              Delete ITS
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={settingsOpen} title="App Settings" onClose={() => setSettingsOpen(false)}>
        <form className="add-its-form" onSubmit={handleSaveSettings}>
          <label className="add-its-form__field">
            <span>YouTube Video Link</span>
            <input
              type="text"
              value={videoLink}
              onChange={(e) => setVideoLink(e.target.value)}
              placeholder="https://youtube.com/watch?v=..."
              style={{ fontSize: '1rem', letterSpacing: 'normal' }}
            />
            <small style={{ color: 'var(--text-tertiary)', fontWeight: 'normal', marginTop: '0.2rem' }}>
              Paste the full YouTube URL. The app will extract the ID automatically.
            </small>
          </label>
          {settingsError && <Alert tone="error">{settingsError}</Alert>}
          <button type="submit" className="add-its-form__submit" disabled={savingSettings}>
            {savingSettings ? 'Saving…' : 'Save Settings'}
          </button>
        </form>
      </Modal>

      <Modal
        open={confirmClearAll}
        title="Warning: Clear all ITS numbers"
        onClose={() => setConfirmClearAll(false)}
      >
        <form className="confirm-delete" onSubmit={handleClearAll}>
          <Alert tone="error">
            This will permanently remove all <strong>{records.length}</strong> ITS numbers and revoke everyone&apos;s access immediately.
          </Alert>
          <label className="add-its-form__field" style={{ marginTop: '0.85rem' }}>
            <span>Enter admin password to confirm</span>
            <input
              type="password"
              autoFocus
              value={clearAllPassword}
              onChange={(e) => setClearAllPassword(e.target.value)}
              placeholder="Admin password"
              style={{ fontSize: '0.95rem', letterSpacing: 'normal' }}
            />
          </label>
          {clearAllError && <Alert tone="error">{clearAllError}</Alert>}
          <div className="confirm-delete__actions" style={{ marginTop: '1rem' }}>
            <button
              type="button"
              className="confirm-delete__cancel"
              onClick={() => setConfirmClearAll(false)}
              disabled={clearingAll}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="confirm-delete__confirm"
              disabled={clearingAll || !clearAllPassword}
            >
              {clearingAll ? 'Clearing…' : 'Clear All'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={confirmBulkDelete}
        title="Delete selected ITS numbers"
        onClose={() => setConfirmBulkDelete(false)}
      >
        <div className="confirm-delete">
          <p>
            Remove <strong>{selectedIds.size}</strong> selected ITS number{selectedIds.size === 1 ? '' : 's'}? They will lose access immediately.
          </p>
          <div className="confirm-delete__actions">
            <button
              type="button"
              className="confirm-delete__cancel"
              onClick={() => setConfirmBulkDelete(false)}
              disabled={bulkBusy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="confirm-delete__confirm"
              onClick={handleBulkDelete}
              disabled={bulkBusy}
            >
              {bulkBusy ? 'Deleting…' : 'Delete Selected'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
