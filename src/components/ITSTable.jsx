import './ITSTable.css'

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return iso
  }
}

export default function ITSTable({
  records,
  onToggle,
  onDelete,
  editMode = false,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll
}) {
  if (records.length === 0) {
    return (
      <div className="its-table__empty">
        <p>No ITS numbers yet.</p>
        <span>Add one to get started — it will appear here immediately.</span>
      </div>
    )
  }

  const allSelected =
    editMode && records.length > 0 && records.every((r) => selectedIds?.has(r.id))

  return (
    <div className={`its-table ${editMode ? 'its-table--edit' : ''}`}>
      <div className="its-table__row its-table__row--head" role="row">
        {editMode && (
          <span className="its-table__check-cell">
            <input
              type="checkbox"
              className="its-table__checkbox"
              checked={allSelected}
              onChange={onToggleSelectAll}
              aria-label="Select all visible ITS numbers"
            />
          </span>
        )}
        <span>ITS</span>
        <span>Status</span>
        <span>Added</span>
        <span className="its-table__actions-head">Actions</span>
      </div>
      {records.map((record) => {
        const isSelected = editMode && selectedIds?.has(record.id)
        return (
          <div
            className={`its-table__row ${isSelected ? 'its-table__row--selected' : ''}`}
            role="row"
            key={record.id}
            onClick={editMode ? () => onToggleSelect(record.id) : undefined}
          >
            {editMode && (
              <span className="its-table__check-cell" onClick={(e) => e.stopPropagation()}>
                <input
                  type="checkbox"
                  className="its-table__checkbox"
                  checked={Boolean(isSelected)}
                  onChange={() => onToggleSelect(record.id)}
                  aria-label={`Select ITS ${record.its}`}
                />
              </span>
            )}
            <span className="its-table__its">{record.its}</span>
          <span>
            <span className={`badge ${record.active ? 'badge--ok' : 'badge--off'}`}>
              {record.active ? 'Active' : 'Disabled'}
            </span>
            {record.activeSession && (
              <span className="badge badge--session" title="Currently signed in">
                Signed in
              </span>
            )}
          </span>
          <span className="its-table__date">{formatDate(record.createdAt)}</span>
            <span className="its-table__actions" onClick={(e) => editMode && e.stopPropagation()}>
              <button type="button" className="its-table__btn" onClick={() => onToggle(record)}>
                {record.active ? 'Disable' : 'Enable'}
              </button>
              <button
                type="button"
                className="its-table__btn its-table__btn--danger"
                onClick={() => onDelete(record)}
              >
                Delete
              </button>
            </span>
          </div>
        )
      })}
    </div>
  )
}
