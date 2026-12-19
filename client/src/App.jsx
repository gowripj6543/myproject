import { useCallback, useEffect, useState } from 'react';
import {
  fetchHealth,
  fetchRecentWords,
  fetchSavedWords,
  lookupWord,
  toggleSavedWord,
  updateWordNote,
} from './api/wordhavenApi.js';
import { Header } from './components/Header.jsx';
import { SearchBar } from './components/SearchBar.jsx';
import { WordEntry } from './components/WordEntry.jsx';
import { SidebarPanel } from './components/SidebarPanel.jsx';

export function App() {
  const [health, setHealth] = useState(null);
  const [query, setQuery] = useState('');
  const [currentEntry, setCurrentEntry] = useState(null);
  const [recentWords, setRecentWords] = useState([]);
  const [savedWords, setSavedWords] = useState([]);
  const [activeTab, setActiveTab] = useState('saved');
  const [savedFilter, setSavedFilter] = useState('');
  const [savedSort, setSavedSort] = useState('recent');
  const [loadingWord, setLoadingWord] = useState(false);
  const [togglingWord, setTogglingWord] = useState(null);
  const [error, setError] = useState('');

  const loadLists = useCallback(async (filter = savedFilter, sort = savedSort) => {
    try {
      const [recentRes, savedRes] = await Promise.all([
        fetchRecentWords(20),
        fetchSavedWords({ query: filter, sort }),
      ]);
      setRecentWords(recentRes.items || []);
      setSavedWords(savedRes.items || []);
    } catch (err) {
      if (err.status !== 503) {
        setError(err.message);
      }
    }
  }, [savedFilter, savedSort]);

  useEffect(() => {
    let cancelled = false;
    let pollTimer = null;

    async function checkHealthAndSync() {
      try {
        const healthData = await fetchHealth();
        if (cancelled) return;
        setHealth(healthData);
        if (healthData?.database?.connected) {
          setError('');
          await loadLists('', 'recent');
          return;
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      }

      if (!cancelled) {
        pollTimer = setTimeout(checkHealthAndSync, 3000);
      }
    }

    checkHealthAndSync();
    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, []);

  useEffect(() => {
    if (!health?.database?.connected) return;
    const timer = setTimeout(() => {
      loadLists(savedFilter, savedSort);
    }, 180);
    return () => clearTimeout(timer);
  }, [savedFilter, savedSort, health?.database?.connected, loadLists]);

  async function handleLookup(word) {
    const clean = word.trim();
    if (!clean) return;

    setQuery(clean);
    setLoadingWord(true);
    setError('');

    try {
      const entry = await lookupWord(clean);
      setCurrentEntry(entry);
      await loadLists();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingWord(false);
    }
  }

  async function handleToggleSave(word) {
    setTogglingWord(word);
    setError('');
    try {
      const updated = await toggleSavedWord(word);
      if (currentEntry?.word === updated.word) {
        setCurrentEntry(updated);
      }
      await loadLists();
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingWord(null);
    }
  }

  async function handleSaveNote(word, note) {
    setError('');
    try {
      const updated = await updateWordNote(word, note);
      if (currentEntry?.word === updated.word) {
        setCurrentEntry(updated);
      }
      await loadLists();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }

  const dbDisconnected = health && !health.database?.connected;

  return (
    <div className="app-shell">
      <Header health={health} />

      <SearchBar
        query={query}
        onQueryChange={setQuery}
        onSearch={handleLookup}
        loading={loadingWord}
      />

      {dbDisconnected && (
        <div className="alert alert-warn" role="status">
          MongoDB is currently disconnected. Set <code>MONGODB_URI</code> in <code>.env</code> and
          start MongoDB to record lookups and save vocabulary.
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <main className="workspace-grid">
        <WordEntry
          entry={currentEntry}
          loading={loadingWord}
          togglingWord={togglingWord}
          onToggleSave={handleToggleSave}
          onSaveNote={handleSaveNote}
          onSelectWord={handleLookup}
        />

        <SidebarPanel
          activeTab={activeTab}
          onTabChange={setActiveTab}
          savedWords={savedWords}
          recentWords={recentWords}
          savedFilter={savedFilter}
          onSavedFilterChange={setSavedFilter}
          savedSort={savedSort}
          onSavedSortChange={setSavedSort}
          selectedWord={currentEntry?.word || ''}
          onSelectWord={handleLookup}
          onToggleSave={handleToggleSave}
          togglingWord={togglingWord}
        />
      </main>
    </div>
  );
}
