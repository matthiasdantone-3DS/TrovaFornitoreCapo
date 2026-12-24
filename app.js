(function () {
  'use strict';

  const DATA_URL = 'data.json';
  const FAV_KEY = 'trova_fornitore_preferiti_v1';

  let dataset = [];
  let favorites = loadFavorites();

  const els = {
    query: document.getElementById('query'),
    form: document.getElementById('search-form'),
    clearBtn: document.getElementById('clear-btn'),
    catFilter: document.getElementById('cat-filter'),
    styleFilter: document.getElementById('style-filter'),
    sortFilter: document.getElementById('sort-filter'),
    results: document.getElementById('results'),
    resultsCount: document.getElementById('results-count'),
    emptyState: document.getElementById('empty-state'),
    favorites: document.getElementById('favorites'),
    favEmpty: document.getElementById('fav-empty'),
    clearFavs: document.getElementById('clear-favs'),
    modal: document.getElementById('modal'),
    modalBody: document.getElementById('modal-body'),
  };

  // --- Utilities ---
  function normalize(str) {
    return (str || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function tokenize(str) {
    const n = normalize(str);
    return n ? n.split(' ') : [];
  }

  function extractFromUrl(url) {
    try {
      const u = new URL(url);
      const path = u.pathname + ' ' + u.search + ' ' + u.hash;
      return path.replace(/[-_/+]/g, ' ');
    } catch (e) {
      return url;
    }
  }

  function loadFavorites() {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveFavorites() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favorites)); } catch (e) {}
  }

  function formatPrice(n) {
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n);
  }

  // --- Scoring ---
  function scoreItem(item, tokens) {
    if (!tokens.length) return 1; // show all when no query
    const fields = [
      { text: item.nome, w: 4 },
      { text: item.brand, w: 3 },
      { text: item.categoria, w: 2 },
      { text: item.descrizione, w: 2 },
      { text: (item.stile || []).join(' '), w: 2 },
      { text: (item.tags || []).join(' '), w: 2 },
      { text: item.produttoreReale, w: 1.5 },
      { text: item.materiale, w: 1 },
      { text: item.provenienza, w: 1 },
    ];
    let score = 0;
    let matched = 0;
    for (const t of tokens) {
      let tokenHit = false;
      for (const f of fields) {
        const nt = normalize(f.text);
        if (nt.includes(t)) {
          score += f.w;
          tokenHit = true;
        }
      }
      if (tokenHit) matched++;
    }
    // bonus if all tokens matched somewhere
    if (matched === tokens.length && tokens.length > 1) score += 5;
    // penalize if no match
    if (matched === 0 && tokens.length > 0) score = 0;
    return score;
  }

  // --- Rendering ---
  function cardHtml(item, isFav) {
    const tags = (item.tags || []).slice(0, 4).map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('');
    return `
      <article class="card" data-id="${escapeAttr(item.id)}">
        <h3 class="card-title">${escapeHtml(item.nome)}</h3>
        <div class="card-brand">${escapeHtml(item.brand)}</div>
        <div class="card-price">${formatPrice(item.prezzo)}</div>
        <div class="card-row"><strong>Produttore</strong><span>${escapeHtml(item.produttoreReale)}</span></div>
        <div class="card-row"><strong>Materiale</strong><span>${escapeHtml(item.materiale)}</span></div>
        <div class="card-row"><strong>Provenienza</strong><span>${escapeHtml(item.provenienza)}</span></div>
        <div>${tags}</div>
        <div class="card-actions">
          <button class="btn btn-primary btn-small" data-action="detail" data-id="${escapeAttr(item.id)}">Dettagli</button>
          <button class="btn btn-fav btn-small ${isFav ? 'active' : ''}" data-action="fav" data-id="${escapeAttr(item.id)}">${isFav ? 'Rimuovi' : 'Preferito'}</button>
        </div>
      </article>
    `;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escapeAttr(s) { return escapeHtml(s); }

  function renderList(container, items) {
    container.innerHTML = items.map(function (it) {
      return cardHtml(it, favorites.includes(it.id));
    }).join('');
  }

  function byId(id) { return dataset.find(d => d.id === id); }

  function isFav(id) { return favorites.includes(id); }

  function toggleFav(id) {
    const idx = favorites.indexOf(id);
    if (idx >= 0) favorites.splice(idx, 1);
    else favorites.push(id);
    saveFavorites();
    refresh();
  }

  function openDetail(id) {
    const item = byId(id);
    if (!item) return;
    const alt = item.alternativa || {};
    els.modalBody.innerHTML = `
      <h3>${escapeHtml(item.nome)}</h3>
      <p class="card-brand">${escapeHtml(item.brand)} &middot; ${escapeHtml(item.categoria)}</p>
      <div class="section">
        <h4>Produttore reale</h4>
        <div class="kv"><strong>Chi lo produce:</strong> ${escapeHtml(item.produttoreReale)}</div>
        <div class="kv"><strong>Prezzo:</strong> ${formatPrice(item.prezzo)} <span style="color:var(--muted);font-size:0.85rem;">(${escapeHtml(item.prezzoTipo)})</span></div>
        <div class="kv"><strong>Materiale:</strong> ${escapeHtml(item.materiale)}</div>
        <div class="kv"><strong>Provenienza:</strong> ${escapeHtml(item.provenienza)}</div>
        <div class="kv"><strong>Stile:</strong> ${escapeHtml((item.stile || []).join(', '))}</div>
        <div class="kv"><strong>Descrizione:</strong> ${escapeHtml(item.descrizione)}</div>
      </div>
      <div class="section">
        <h4>Alternativa piu' economica (stesso stile)</h4>
        <div class="alt-box">
          <div class="kv"><strong>${escapeHtml(alt.nome || '-')}</strong> &middot; ${escapeHtml(alt.brand || '')}</div>
          <div class="kv"><strong>Prezzo:</strong> ${alt.prezzo != null ? formatPrice(alt.prezzo) : '-'}</div>
          <div class="kv"><strong>Materiale:</strong> ${escapeHtml(alt.materiale || '-')}</div>
          <div class="kv"><strong>Provenienza:</strong> ${escapeHtml(alt.provenienza || '-')}</div>
          <div class="kv"><strong>Perche':</strong> ${escapeHtml(alt.motivo || '-')}</div>
        </div>
      </div>
      ${item.fonte ? `<div class="section"><h4>Fonte</h4><a href="${escapeAttr(item.fonte)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.fonte)}</a></div>` : ''}
    `;
    els.modal.hidden = false;
  }

  function closeModal() { els.modal.hidden = true; }

  // --- Filtering / searching ---
  function currentTokens() {
    const raw = els.query.value.trim();
    if (!raw) return [];
    const text = raw.startsWith('http') ? extractFromUrl(raw) : raw;
    return tokenize(text);
  }

  function applyFilters(items) {
    const cat = els.catFilter.value;
    const style = els.styleFilter.value;
    return items.filter(it => {
      if (cat && it.categoria !== cat) return false;
      if (style && !(it.stile || []).includes(style) && !(it.tags || []).includes(style)) return false;
      return true;
    });
  }

  function sortItems(items, tokens) {
    const mode = els.sortFilter.value;
    const arr = items.slice();
    if (mode === 'price-asc') arr.sort((a,b) => a.prezzo - b.prezzo);
    else if (mode === 'price-desc') arr.sort((a,b) => b.prezzo - a.prezzo);
    else if (mode === 'name') arr.sort((a,b) => a.nome.localeCompare(b.nome, 'it'));
    else arr.sort((a,b) => scoreItem(b, tokens) - scoreItem(a, tokens));
    return arr;
  }

  function search() {
    const tokens = currentTokens();
    let items = dataset.slice();
    // if query present, keep only matches (score > 0)
    if (tokens.length) {
      items = items.filter(it => scoreItem(it, tokens) > 0);
    }
    items = applyFilters(items);
    items = sortItems(items, tokens);
    renderList(els.results, items);
    els.resultsCount.textContent = items.length + (items.length === 1 ? ' risultato' : ' risultati');
    els.emptyState.hidden = items.length !== 0;
  }

  function refresh() {
    // re-render results and favorites preserving current search
    search();
    renderFavorites();
  }

  function renderFavorites() {
    const favItems = favorites.map(id => byId(id)).filter(Boolean);
    renderList(els.favorites, favItems);
    els.favEmpty.style.display = favItems.length ? 'none' : 'block';
  }

  // --- Populating filters ---
  function populateFilters() {
    const cats = [...new Set(dataset.map(d => d.categoria))].sort((a,b) => a.localeCompare(b,'it'));
    cats.forEach(c => {
      const o = document.createElement('option');
      o.value = c; o.textContent = c;
      els.catFilter.appendChild(o);
    });
    const styles = new Set();
    dataset.forEach(d => (d.stile || []).forEach(s => styles.add(s)));
    [...styles].sort().forEach(s => {
      const o = document.createElement('option');
      o.value = s; o.textContent = s;
      els.styleFilter.appendChild(o);
    });
  }

  // --- Events ---
  els.form.addEventListener('submit', (e) => { e.preventDefault(); search(); });
  els.query.addEventListener('input', () => { /* live search optional */ });
  els.clearBtn.addEventListener('click', () => { els.query.value = ''; search(); });
  els.catFilter.addEventListener('change', search);
  els.styleFilter.addEventListener('change', search);
  els.sortFilter.addEventListener('change', search);
  els.clearFavs.addEventListener('click', () => {
    if (confirm('Svuotare tutti i preferiti?')) { favorites = []; saveFavorites(); refresh(); }
  });

  els.results.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.action === 'detail') openDetail(id);
    else if (btn.dataset.action === 'fav') toggleFav(id);
  });
  els.favorites.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.action === 'detail') openDetail(id);
    else if (btn.dataset.action === 'fav') toggleFav(id);
  });

  els.modal.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-close')) closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // --- Init ---
  async function init() {
    try {
      const res = await fetch(DATA_URL);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      dataset = await res.json();
    } catch (e) {
      console.error('Caricamento dataset fallito:', e);
      dataset = [];
    }
    populateFilters();
    // initial: show all
    search();
    renderFavorites();
  }

  init();
})();
