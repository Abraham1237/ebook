/* White & Blue Ebook Library
   - Built-in PDFs are served from /books
   - Uploaded PDFs are stored in localStorage as data URLs
*/

const LS_KEY = 'ebook_web_uploads_v1';
const MAX_UPLOAD_MB = 25; // soft limit; helps avoid huge localStorage usage

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const builtInBooks = [
  { id: 'book1', title: 'book1.pdf', url: './books/book1.pdf', kind: 'Built-in' },
  { id: 'book2', title: 'book2.pdf', url: './books/book2.pdf', kind: 'Built-in' }
];

function formatBytes(bytes){
  if (!Number.isFinite(bytes)) return '—';
  const units = ['B','KB','MB','GB'];
  let i=0; let v=bytes;
  while (v >= 1024 && i < units.length-1){ v/=1024; i++; }
  const digits = i===0 ? 0 : (i===1 ? 0 : 1);
  return `${v.toFixed(digits)} ${units[i]}`;
}

function safeBaseName(name){
  try{
    return (name || '').toString().split(/[\\/]/).pop();
  }catch{ return 'uploaded.pdf'; }
}

function loadUploads(){
  const raw = localStorage.getItem(LS_KEY);
  if(!raw) return [];
  try{ return JSON.parse(raw) || []; }catch{ return []; }
}

function saveUploads(list){
  localStorage.setItem(LS_KEY, JSON.stringify(list));
}

function toCardIcon(title){
  const t = (title||'').toLowerCase();
  if (t.includes('math')) return '🧮';
  if (t.includes('code') || t.includes('js') || t.includes('html')) return '💻';
  if (t.includes('design')) return '🎨';
  if (t.includes('history')) return '🏛️';
  return '📘';
}

function buildAllBooks(){
  const uploads = loadUploads();
  const uploadBooks = uploads.map(u => ({
    id: u.id,
    title: u.name,
    url: u.dataUrl,
    kind: 'Uploaded',
    uploadedAt: u.uploadedAt,
    size: u.size
  }));
  return [
    ...builtInBooks,
    ...uploadBooks
  ];
}

function normalize(s){
  return (s || '').toString().toLowerCase().trim();
}

function getFilters(){
  const onlyWeb = $('#onlyWebBooks').checked;
  const onlyUp = $('#onlyUploadedBooks').checked;
  const search = normalize($('#searchInput').value);

  const sort = $$('input[name="sort"]').find(r => r.checked)?.value || 'name';
  return { onlyWeb, onlyUp, search, sort };
}

function matchesBook(book, filters){
  if (filters.onlyWeb && book.kind !== 'Built-in') return false;
  if (filters.onlyUp && book.kind !== 'Uploaded') return false;

  if (filters.search){
    const hay = normalize(book.title);
    return hay.includes(filters.search);
  }
  return true;
}

function sortBooks(list, sort){
  const copy = [...list];
  if (sort === 'date'){
    copy.sort((a,b) => (b.uploadedAt||0) - (a.uploadedAt||0));
    return copy;
  }
  // name
  copy.sort((a,b) => normalize(a.title).localeCompare(normalize(b.title)));
  return copy;
}

function setViewer(book){
  const overlay = $('#viewerOverlay');
  const frame = $('#pdfFrame');
  const nameEl = $('#viewerName');
  const metaEl = $('#viewerMeta');

  if(!book){
    frame.src = '';
    nameEl.textContent = 'Select a book';
    metaEl.textContent = '—';
    overlay.classList.remove('hidden');
    $('#openNewTab').disabled = true;
    $('#downloadBtn').disabled = true;
    return;
  }

  overlay.classList.add('hidden');
  nameEl.textContent = book.title;

  const sizePart = book.size ? ` • ${formatBytes(book.size)}` : '';
  const datePart = book.uploadedAt ? ` • Uploaded ${new Date(book.uploadedAt).toLocaleString()}` : '';
  metaEl.textContent = `${book.kind}${sizePart}${datePart}`;

  frame.src = book.url;

  $('#openNewTab').disabled = false;
  $('#downloadBtn').disabled = false;

  $('#openNewTab').onclick = () => window.open(book.url, '_blank', 'noopener');

  $('#downloadBtn').onclick = () => {
    const a = document.createElement('a');
    a.href = book.url;
    a.download = book.title;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
}

function render(){
  const all = buildAllBooks();
  const { onlyWeb, onlyUp, search, sort } = getFilters();
  const filtered = all.filter(b => matchesBook(b, {onlyWeb, onlyUp, search, sort}));
  const sorted = sortBooks(filtered, sort);

  $('#countPill').textContent = `${all.length} total`;
  $('#filteredCount').textContent = `${sorted.length} ${sorted.length===1?'result':'results'}`;

  const grid = $('#bookGrid');
  const empty = $('#emptyState');

  grid.innerHTML = '';

  if(sorted.length === 0){
    empty.classList.add('show');
    return;
  }
  empty.classList.remove('show');

  sorted.forEach((book) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.tabIndex = 0;

    card.innerHTML = `
      <div class="card-top">
        <div class="book-icon" aria-hidden="true">${toCardIcon(book.title)}</div>
        <div>
          <div class="book-title" title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</div>
          <div class="book-sub">${escapeHtml(book.kind)}${book.size ? ` • ${escapeHtml(formatBytes(book.size))}` : ''}</div>
        </div>
      </div>
      <div class="card-bottom">
        <span class="tag">Preview</span>
        <span class="muted" style="font-size:12.5px">${book.uploadedAt ? new Date(book.uploadedAt).toLocaleDateString() : ''}</span>
      </div>
    `;

    card.addEventListener('click', () => {
      $$('.card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      setViewer(book);
    });
    card.addEventListener('keydown', (e) => {
      if(e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        card.click();
      }
    });

    grid.appendChild(card);
  });
}

function escapeHtml(str){
  return (str ?? '').toString()
    .replaceAll('&','&amp;')
    .replaceAll('<','<')
    .replaceAll('>','>')
    .replaceAll('"','"')
    .replaceAll("'",'&#039;');
}

async function readFileAsDataURL(file){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

async function handleUploads(files){
  if(!files || !files.length) return;

  const existing = loadUploads();
  let changed = false;

  for(const file of Array.from(files)){
    if(file.type !== 'application/pdf') continue;

    const mb = file.size / (1024*1024);
    if(mb > MAX_UPLOAD_MB){
      alert(`Skipped "${file.name}" (too large: ${mb.toFixed(1)} MB). Max ~${MAX_UPLOAD_MB} MB.`);
      continue;
    }

    // If same name exists, replace it (keeps UX predictable)
    const id = `u_${Date.now()}_${Math.random().toString(16).slice(2)}`;

    const dataUrl = await readFileAsDataURL(file);
    existing.unshift({
      id,
      name: safeBaseName(file.name),
      dataUrl,
      uploadedAt: Date.now(),
      size: file.size
    });

    // keep list from growing without bound
    changed = true;
  }

  if(changed){
    // Remove duplicates by (name+size) rough heuristic
    const seen = new Set();
    const pruned = [];
    for(const u of existing){
      const key = `${u.name}::${u.size}`;
      if(seen.has(key)) continue;
      seen.add(key);
      pruned.push(u);
    }

    // Cap to 30 uploads
    pruned.splice(30);

    saveUploads(pruned);
  }

  // Reset input so re-uploading same file triggers change
  $('#uploadInput').value = '';
  render();

  // Auto-select newest uploaded
  const uploads = loadUploads();
  if(uploads.length){
    const all = buildAllBooks();
    const newest = all.find(b => b.id === uploads[0].id);
    if(newest){
      $$('.card').forEach(c => c.classList.remove('active'));
      // try to select card by title match (render will be updated; safe to just set viewer)
      setViewer(newest);
    }
  }
}

function bindUI(){
  $('#searchInput').addEventListener('input', () => render());
  $('#clearSearch').addEventListener('click', () => {
    $('#searchInput').value = '';
    render();
    $('#searchInput').focus();
  });

  $('#onlyWebBooks').addEventListener('change', () => {
    // keep both options independent; if both checked show all
    render();
  });
  $('#onlyUploadedBooks').addEventListener('change', () => render());

  $$('input[name="sort"]').forEach(r => r.addEventListener('change', () => render()));

  $('#uploadInput').addEventListener('change', (e) => handleUploads(e.target.files));

  $('#clearUploads').addEventListener('click', () => {
    if(!confirm('Clear all uploaded PDFs saved in this browser?')) return;
    localStorage.removeItem(LS_KEY);
    render();
    setViewer(null);
  });
}

// Initial
bindUI();
render();
setViewer(null);

