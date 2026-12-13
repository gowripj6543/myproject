import { useEffect, useRef } from 'react';

const STARTER_WORDS = ['serendipity', 'ephemeral', 'lucid', 'eloquent', 'resilient'];

export function SearchBar({ query, onQueryChange, onSearch, loading }) {
  const inputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(event) {
      if (
        event.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    if (!query.trim() || loading) return;
    onSearch(query.trim());
  }

  return (
    <section className="search-section" aria-label="Word lookup">
      <form className="search-form" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          type="text"
          className="search-input"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Look up an English word… (press / to focus)"
          aria-label="Word to look up"
        />
        <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
          {loading ? 'Looking up…' : 'Look up'}
        </button>
      </form>

      <div className="starter-row">
        <span>Try:</span>
        {STARTER_WORDS.map((word) => (
          <button
            key={word}
            type="button"
            className="chip"
            onClick={() => onSearch(word)}
            disabled={loading}
          >
            {word}
          </button>
        ))}
      </div>
    </section>
  );
}
