async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export function fetchHealth() {
  return request('/api/health');
}

export function lookupWord(word) {
  return request(`/api/words/${encodeURIComponent(word.trim())}`);
}

export function fetchRecentWords(limit = 20) {
  return request(`/api/recent?limit=${limit}`);
}

export function fetchSavedWords({ query = '', sort = 'recent' } = {}) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (sort) params.set('sort', sort);
  const qs = params.toString();
  return request(`/api/saved${qs ? `?${qs}` : ''}`);
}

export function toggleSavedWord(word) {
  return request(`/api/saved/${encodeURIComponent(word.trim())}`, {
    method: 'PUT',
  });
}

export function updateWordNote(word, note) {
  return request(`/api/saved/${encodeURIComponent(word.trim())}/note`, {
    method: 'PATCH',
    body: JSON.stringify({ note }),
  });
}
