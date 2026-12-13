function formatTimestamp(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SidebarPanel({
  activeTab,
  onTabChange,
  savedWords,
  recentWords,
  savedFilter,
  onSavedFilterChange,
  savedSort,
  onSavedSortChange,
  selectedWord,
  onSelectWord,
  onToggleSave,
  togglingWord,
}) {
  const items = activeTab === 'saved' ? savedWords : recentWords;

  return (
    <aside className="card sidebar-card" aria-label="Vocabulary lists">
      <div className="tab-bar" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'saved'}
          className={`tab-btn ${activeTab === 'saved' ? 'active' : ''}`}
          onClick={() => onTabChange('saved')}
        >
          Saved ({savedWords.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'recent'}
          className={`tab-btn ${activeTab === 'recent' ? 'active' : ''}`}
          onClick={() => onTabChange('recent')}
        >
          Recent ({recentWords.length})
        </button>
      </div>

      {activeTab === 'saved' && (
        <div className="sidebar-controls">
          <input
            type="search"
            className="filter-input"
            value={savedFilter}
            onChange={(e) => onSavedFilterChange(e.target.value)}
            placeholder="Filter saved words or notes…"
            aria-label="Filter saved vocabulary"
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onSavedSortChange(savedSort === 'recent' ? 'alpha' : 'recent')}
            title="Toggle sort order"
          >
            {savedSort === 'recent' ? 'Recent' : 'A–Z'}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty-state">
          <p>
            {activeTab === 'saved'
              ? savedFilter
                ? 'No saved words match your filter.'
                : 'No saved words yet. Bookmark a word to keep it in your notebook.'
              : 'No recent lookups yet.'}
          </p>
        </div>
      ) : (
        <ul className="word-list">
          {items.map((item) => {
            const isSelected = selectedWord === item.word;
            const preview =
              item.note ||
              item.meanings?.[0]?.definitions?.[0]?.definition ||
              '';

            return (
              <li
                key={item.word}
                className={`word-list-item ${isSelected ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="word-list-select"
                  onClick={() => onSelectWord(item.word)}
                >
                  <div className="word-list-title">
                    <span>{item.word}</span>
                    {item.phonetic && (
                      <span className="word-list-phonetic">{item.phonetic}</span>
                    )}
                  </div>
                  <p className="word-list-sub">
                    {activeTab === 'recent'
                      ? `${item.lookupCount}× · ${formatTimestamp(item.lastLookedUpAt)}`
                      : preview}
                  </p>
                </button>

                <button
                  type="button"
                  className={`icon-btn ${item.isSaved ? 'saved' : ''}`}
                  onClick={() => onToggleSave(item.word)}
                  disabled={togglingWord === item.word}
                  title={item.isSaved ? 'Remove from saved' : 'Save to notebook'}
                  aria-label={item.isSaved ? `Unsave ${item.word}` : `Save ${item.word}`}
                >
                  {item.isSaved ? '★' : '☆'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
