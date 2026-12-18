import { createSlice } from '@reduxjs/toolkit';

const HISTORY_KEY = 'ug_search_history';

function loadSearchHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

const searchSlice = createSlice({
  name: 'search',
  initialState: {
    history: loadSearchHistory(),
    lastResult: null,
    comparisonIds: [],
  },
  reducers: {
    addSearchHistory(state, action) {
      const entry = {
        id: `${Date.now()}`,
        query: action.payload.query,
        params: action.payload.params,
        timestamp: new Date().toISOString(),
      };
      const filtered = state.history.filter(
        (h) => h.query?.toLowerCase() !== entry.query?.toLowerCase()
      );
      state.history = [entry, ...filtered].slice(0, 8);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
      } catch {
        // Ignore storage failure
      }
    },
    clearSearchHistory(state) {
      state.history = [];
      try {
        localStorage.removeItem(HISTORY_KEY);
      } catch {
        // Ignore
      }
    },
    setLastSearchResult(state, action) {
      state.lastResult = action.payload;
    },
    toggleComparisonItem(state, action) {
      const id = action.payload;
      if (state.comparisonIds.includes(id)) {
        state.comparisonIds = state.comparisonIds.filter((item) => item !== id);
      } else if (state.comparisonIds.length < 4) {
        state.comparisonIds = [...state.comparisonIds, id];
      }
    },
    clearComparison(state) {
      state.comparisonIds = [];
    },
  },
});

export const {
  addSearchHistory,
  clearSearchHistory,
  setLastSearchResult,
  toggleComparisonItem,
  clearComparison,
} = searchSlice.actions;
export default searchSlice.reducer;
