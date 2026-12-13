import { useEffect, useState } from 'react';

export function WordEntry({
  entry,
  loading,
  togglingWord,
  onToggleSave,
  onSaveNote,
  onSelectWord,
}) {
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteSavedNotice, setNoteSavedNotice] = useState('');
  const [playingAudio, setPlayingAudio] = useState(false);

  useEffect(() => {
    setNoteDraft(entry?.note || '');
    setNoteSavedNotice('');
  }, [entry?.word, entry?.note]);

  if (loading && !entry) {
    return (
      <section className="card empty-state">
        <h2>Looking up word…</h2>
        <p>Fetching definitions and recording your lookup.</p>
      </section>
    );
  }

  if (!entry) {
    return (
      <section className="card empty-state">
        <h2>Your vocabulary notebook awaits</h2>
        <p>
          Search for any English word above to inspect phonetics, meanings, usage examples, and
          save it to your personal notebook.
        </p>
      </section>
    );
  }

  const audioUrl = entry.phonetics?.find((p) => p.audio)?.audio || '';

  function handlePlayAudio() {
    if (!audioUrl || playingAudio) return;
    const audio = new Audio(audioUrl);
    setPlayingAudio(true);
    audio.onended = () => setPlayingAudio(false);
    audio.onerror = () => setPlayingAudio(false);
    audio.play().catch(() => setPlayingAudio(false));
  }

  async function handleNoteSubmit(event) {
    event.preventDefault();
    setNoteSaving(true);
    setNoteSavedNotice('');
    try {
      await onSaveNote(entry.word, noteDraft);
      setNoteSavedNotice('Note saved');
    } finally {
      setNoteSaving(false);
    }
  }

  const isToggling = togglingWord === entry.word;
  const noteDirty = noteDraft.trim() !== (entry.note || '').trim();

  return (
    <article className="card" aria-live="polite">
      <div className="entry-header">
        <div>
          <h2 className="entry-word">{entry.word}</h2>
          <div className="entry-meta">
            {entry.phonetic && <span className="phonetic-tag">{entry.phonetic}</span>}
            <span className="meta-badge">
              {entry.lookupCount === 1 ? '1 lookup' : `${entry.lookupCount} lookups`}
            </span>
            {entry.cached && <span className="meta-badge">Cached entry</span>}
          </div>
        </div>

        <div className="entry-actions">
          {audioUrl && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handlePlayAudio}
              disabled={playingAudio}
            >
              {playingAudio ? 'Playing…' : 'Listen'}
            </button>
          )}
          <button
            type="button"
            className={`btn btn-sm ${entry.isSaved ? 'btn-saved' : 'btn-primary'}`}
            onClick={() => onToggleSave(entry.word)}
            disabled={isToggling}
          >
            {isToggling
              ? 'Updating…'
              : entry.isSaved
                ? '★ Saved in Notebook'
                : '☆ Save to Notebook'}
          </button>
        </div>
      </div>

      {entry.origin && (
        <div className="origin-box">
          <span className="origin-label">Origin</span>
          <span>{entry.origin}</span>
        </div>
      )}

      {entry.meanings?.map((meaning, idx) => (
        <section key={`${meaning.partOfSpeech}-${idx}`} className="meaning-section">
          <div className="pos-header">
            <span className="pos-badge">{meaning.partOfSpeech}</span>
            <span className="pos-line" />
          </div>

          <ol className="def-list">
            {meaning.definitions.map((def, defIdx) => (
              <li key={defIdx} className="def-item">
                <div>{def.definition}</div>
                {def.example && <p className="def-example">“{def.example}”</p>}
              </li>
            ))}
          </ol>

          {meaning.synonyms?.length > 0 && (
            <div className="related-row">
              <span className="related-label">Synonyms:</span>
              {meaning.synonyms.slice(0, 8).map((syn) => (
                <button
                  key={syn}
                  type="button"
                  className="chip"
                  onClick={() => onSelectWord(syn)}
                >
                  {syn}
                </button>
              ))}
            </div>
          )}

          {meaning.antonyms?.length > 0 && (
            <div className="related-row">
              <span className="related-label">Antonyms:</span>
              {meaning.antonyms.slice(0, 6).map((ant) => (
                <button
                  key={ant}
                  type="button"
                  className="chip"
                  onClick={() => onSelectWord(ant)}
                >
                  {ant}
                </button>
              ))}
            </div>
          )}
        </section>
      ))}

      <form className="note-section" onSubmit={handleNoteSubmit}>
        <div className="note-header">
          <h3 className="note-title">Personal Notebook Note</h3>
          {noteSavedNotice && <span className="note-status">{noteSavedNotice}</span>}
        </div>
        <textarea
          className="note-textarea"
          value={noteDraft}
          onChange={(e) => {
            setNoteDraft(e.target.value);
            if (noteSavedNotice) setNoteSavedNotice('');
          }}
          placeholder="Add a memory hook, personal sentence, or translation…"
          maxLength={1000}
        />
        <div className="note-footer">
          <span className="note-hint">{noteDraft.length}/1000 characters</span>
          <button
            type="submit"
            className="btn btn-secondary btn-sm"
            disabled={noteSaving || !noteDirty}
          >
            {noteSaving ? 'Saving…' : 'Save note'}
          </button>
        </div>
      </form>

      {entry.sourceUrls?.length > 0 && (
        <footer className="sources-footer">
          Source:{' '}
          <a href={entry.sourceUrls[0]} target="_blank" rel="noreferrer">
            {entry.sourceUrls[0]}
          </a>
        </footer>
      )}
    </article>
  );
}
