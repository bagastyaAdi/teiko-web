// ============================================
// TEIKO ADMIN PANEL - admin.js
// ============================================

// DIAGNOSTIC: Global Error Catcher
window.onerror = function(msg, url, line, col, error) {
  // Silent critical errors that common in browsers (like extensions)
  if (msg.includes('ResizeObserver') || msg.includes('Extension')) return false;
  alert(`JS ERROR: ${msg}\nAt: ${line}:${col}\nSaran: Bersihkan cache browser (Ctrl+F5).`);
  return false;
};

// GLOBAL FUNCTION REGISTRY (Hoisting to window)
// This ensures functions are available even if the script has errors later
window.showAddEventForm = () => { console.log('Init phase: showAddEventForm not yet fully loaded'); };
window.showAddFaqForm   = () => { console.log('Init phase: showAddFaqForm not yet fully loaded'); };
window.showAddNewsForm  = () => { console.log('Init phase: showAddNewsForm not yet fully loaded'); };
window.showAddOutletForm = () => { console.log('Init phase: showAddOutletForm not yet fully loaded'); };
window.saveNewEventBanner = () => {};
window.saveNewFaq = () => {};
window.saveNewNews = () => {};
window.loadEventsAdmin = () => {};
window.loadFaqAdmin = () => {};
window.loadNewsAdmin = () => {};

console.log('DEBUG: admin.js initialization started');


// Daftar slot konten statis di homepage (posisi tetap, gak bisa dihapus,
// cuma bisa dikosongin). Dipakai renderSections() buat gambar kartu edit di
// "Kelola Konten", dan deleteSection() buat bedain slot statis vs hero dinamis.
const SECTIONS = [
  {
    id: 'hero_drink_display',
    label: 'Display Minuman Kubah Hijau (Atas)',
    fields: [
      { key: 'title',       label: 'Judul Menu Atas',            type: 'textarea', placeholder: 'NEW MENU ES COKLAT' },
      { key: 'subtitle',    label: 'Teks Kutipan (Quote)',       type: 'textarea', placeholder: 'Rasanya Enak Banget, Bikin Nagih! Teiko Emang Paling Pas Buat Setiap Momen.' },
    ]
  },
  {
    id: 'hero1',
    label: 'Banner Promo Lebar 1 (Bawah Hero)',
    optional: true, // gak dipaksa nongol kalau belum ada foto; hapus = beneran hilang dari grid
    fields: [
      { key: 'button_url',  label: 'Link Tujuan Klik',           type: 'text',     placeholder: 'drinks' },
    ]
  },
  {
    id: 'hero2',
    label: 'Banner Promo Lebar 2 (Bawah Hero)',
    optional: true,
    fields: [
      { key: 'button_url',  label: 'Link Tujuan Klik',           type: 'text',     placeholder: 'drinks' },
    ]
  },
  {
    id: 'hero3',
    label: 'Banner Promo Lebar 3 (Bawah Hero)',
    optional: true,
    fields: [
      { key: 'button_url',  label: 'Link Tujuan Klik',           type: 'text',     placeholder: 'drinks' },
    ]
  },
  // ===== 4 KOTAK FOTO PROMO BAWAH =====
  {
    id: 'promo_box_1',
    label: 'Kotak Foto Promo 1 (Kiri Atas)',
    fields: [{ key: 'button_url', label: 'Link Tujuan Klik', type: 'text', placeholder: 'drinks' }]
  },
  {
    id: 'promo_box_2',
    label: 'Kotak Foto Promo 2 (Kanan Atas)',
    fields: [{ key: 'button_url', label: 'Link Tujuan Klik', type: 'text', placeholder: 'drinks' }]
  },
  {
    id: 'promo_box_3',
    label: 'Kotak Foto Promo 3 (Kiri Bawah)',
    fields: [{ key: 'button_url', label: 'Link Tujuan Klik', type: 'text', placeholder: 'drinks' }]
  },
  {
    id: 'promo_box_4',
    label: 'Kotak Foto Promo 4 (Kanan Bawah)',
    fields: [{ key: 'button_url', label: 'Link Tujuan Klik', type: 'text', placeholder: 'drinks' }]
  }
];

let contentData = {};
let pendingUploads = {};
let drinksData = [];
let eventsAdminData = [];
let faqAdminData = [];
let newsAdminData = [];
let outletsAdminData = [];

// ===== AUTH =====
// Cek session Supabase Auth yang lagi aktif, tampilin dashboard atau login screen.
async function checkAuth() {
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    showDashboard(session.user);
  } else {
    showLogin();
  }
}

// Tampilin layar login, sembunyiin dashboard.
function showLogin() {
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('dashboard').style.display = 'none';
}

// Tampilin dashboard, sembunyiin layar login, terus load semua data admin.
function showDashboard(user) {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('dashboard').style.display = 'flex';
  if (user) {
    document.getElementById('admin-email-display').textContent = user.email;
  }
  
  // Master Initial Load: Load everything once
  fetchAllData();
}

// Load semua data admin sekaligus pas dashboard pertama kali dibuka.
async function fetchAllData() {
  showToast('Menyelaraskan data...', 'info');
  await Promise.all([
    loadContent(true), // Content, Events, FAQ from site_content
    loadDrinks(true)   // Drinks from drinks table
  ]);
  showToast('Data disinkronkan', 'success');
}

// Handle submit form login (email + password lewat Supabase Auth).
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('login-btn');

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin me-2"></i>Masuk...';

  const { data, error } = await sb.auth.signInWithPassword({ email, password });

  if (error) {
    showToast('Login gagal: ' + error.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2"></i>Masuk';
  } else {
    showDashboard(data.user);
  }
});

// Handle klik tombol keluar.
document.getElementById('logout-btn').addEventListener('click', async () => {
  await sb.auth.signOut();
  showLogin();
  showToast('Berhasil keluar.', 'success');
});

// ===== CONTENT =====
// Ambil semua baris site_content, pisahin jadi sections (hero/promo), events
// (id "event_*"), FAQ (id "faq_*"), dan News (id "news_*"), lalu render semua.
async function loadContent(isInitial = false) {
  const container = document.getElementById('sections-grid');
  if (!isInitial) {
    container.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Memuat konten...</p></div>`;
  }

  try {
    const { data, error } = await sb.from('site_content').select('*').order('id', { ascending: true });
    if (error) throw error;

    contentData = {};
    eventsAdminData = [];
    faqAdminData = [];
    newsAdminData = [];

    data.forEach(row => {
      if (row.id.startsWith('event_')) {
        eventsAdminData.push(row);
      } else if (row.id.startsWith('faq_')) {
        faqAdminData.push(row);
      } else if (row.id.startsWith('news_')) {
        newsAdminData.push(row);
      } else {
        // Hero / Other site content
        contentData[row.id] = row;
      }
    });

    // Sort events & news by ID desc (terbaru dulu)
    eventsAdminData.sort((a, b) => b.id.localeCompare(a.id));
    newsAdminData.sort((a, b) => b.id.localeCompare(a.id));

    // Update Stats
    const syncedEl = document.getElementById('stat-synced');
    if (syncedEl) syncedEl.textContent = Object.keys(contentData).length + eventsAdminData.length + faqAdminData.length + newsAdminData.length;

    renderSections();
    renderEventsAdmin();
    renderFaqAdmin();
    renderNewsAdmin();
  } catch (err) {
    showToast('Gagal memuat: ' + err.message, 'error');
  }
}

// Gabungin slot statis (SECTIONS) + hero dinamis dari DB, render semua jadi
// kartu di grid "Kelola Konten".
function renderSections() {
  const grid = document.getElementById('sections-grid');
  if (!grid) return;
  
  const allSections = [];

  // 1. Static Sections (slot tetap di homepage). Yang "optional" (banner hero1/2/3)
  // cuma ditampilin kalau udah pernah diisi foto - gak dipaksa jadi template kosong.
  // hero_drink_display gak ditampilin di sini - udah punya tombol pintasan sendiri di header
  // ("Display Minuman"), biar grid ini khusus hero banner & konten lain.
  SECTIONS.forEach(s => {
    if (s.id === 'hero_drink_display') return;
    if (s.optional && !contentData[s.id]) return;
    allSections.push(s);
  });

  // 2. Dynamic Heroes from DB
  Object.values(contentData).forEach(row => {
    if (row.id.startsWith('hero') && !SECTIONS.find(s => s.id === row.id)) {
      allSections.push({
        id: row.id,
        label: `Dynamic Hero`,
        fields: [
          { key: 'title',       label: 'Judul',           type: 'textarea' },
          { key: 'subtitle',    label: 'Paragraf 1',      type: 'textarea' },
          { key: 'subtitle2',   label: 'Paragraf 2',      type: 'textarea' },
          { key: 'button_text', label: 'Teks Tombol',     type: 'text' },
          { key: 'button_url',  label: 'Link Tombol',     type: 'text' },
        ]
      });
    }
  });

  grid.innerHTML = allSections.map(s => createSectionCard(s)).join('');
}

// Bikin HTML satu kartu section (thumbnail, badge aktif, tombol edit/toggle/hapus).
function createSectionCard(section) {
  const data = contentData[section.id] || {};
  const hasImage = !!data.image_url;
  const isActive = data.is_active !== false;

  const isDrinkDisplay = section.id === 'hero_drink_display';

  // Preview pakai rasio yang sama persis dengan tampilan di website (12:5), jadi yang terlihat di sini = yang tampil di web.
  const aspectRatio = isDrinkDisplay ? '1/1' : '12/5';
  const sizeHint = isDrinkDisplay ? '' : (section.id.startsWith('promo_box') ? '1200 x 500 px' : '1920 x 800 px');

  return `
    <div class="drink-admin-card section-card-v2" id="card-${section.id}">
      <div class="section-card-v2-imgwrap" onclick="editContent('${section.id}')" title="Klik untuk edit">
        ${!hasImage ? `
        <div class="drink-admin-img d-flex flex-column align-items-center justify-content-center text-muted"
          style="aspect-ratio:${aspectRatio};width:100%;background:#eee;border-radius:12px;">
          <i class="bi bi-image" style="font-size:2rem;"></i>
          <small>Belum ada foto</small>
        </div>` : `
        <img src="${data.image_url}" class="drink-admin-img" alt="Preview"
          style="width:100%;aspect-ratio:${aspectRatio};object-fit:cover;display:block;border-radius:10px;">`}
      </div>
      <div class="drink-admin-body">
        <div class="section-card-v2-name">${section.label}</div>
        ${sizeHint ? `<div class="size-hint"><i class="bi bi-aspect-ratio"></i> Upload ${sizeHint}</div>` : ''}
        <div class="section-card-v2-row">
          <span class="section-card-v2-badge ${isActive ? 'is-active' : 'is-off'}" id="badge-${section.id}">${isActive ? 'Aktif' : 'Off'}</span>
          <button class="btn-icon" onclick="editContent('${section.id}')" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon" id="toggle-btn-${section.id}" onclick="toggleSection('${section.id}')" title="${isActive ? 'Matikan' : 'Aktifkan'}">
            <i class="bi ${isActive ? 'bi-toggle-on' : 'bi-toggle-off'}"></i>
          </button>
          <button class="btn-icon btn-icon-danger" onclick="deleteSection('${section.id}')" title="Hapus"><i class="bi bi-trash"></i></button>
        </div>
        ${isDrinkDisplay ? `
        <button class="btn btn-primary w-100 fw-bold mt-3" onclick="document.getElementById('nav-slides').click();" style="font-size: 0.82rem; padding: 7px 10px; border-radius: 6px;">
          <i class="bi bi-images me-1"></i> Kelola / Tambah Slide Minuman
        </button>` : ''}
      </div>
    </div>`;
}

// Helper: Create element from HTML string correctly
function createDiv(htmlString) {
  const div = document.createElement('div');
  div.innerHTML = htmlString.trim();
  return div.firstElementChild || div.firstChild;
}

// ===== IMAGE OPTIMIZATION (WebP & Resize) =====
// maxWidth null/Infinity = gak di-resize (dimensi asli dipertahankan).
// quality 1 = WebP kualitas maksimal (gak dikompres lossy), cuma ganti kontainer format.
async function optimizeImage(file, maxWidth = 1280, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Resize if width > maxWidth
        if (maxWidth && width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to WebP blob
        canvas.toBlob((blob) => {
          // Return as a new File object
          const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".webp", {
            type: 'image/webp',
            lastModified: Date.now()
          });
          resolve(newFile);
        }, 'image/webp', quality);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// Helper: Convert ke WebP (biar cepet di-render browser) & Upload ke Supabase Storage
async function uploadAndOptimizeImage(file, prefix, maxWidth = 1280, quality = 0.82) {
  const optimizedFile = await optimizeImage(file, maxWidth, quality);
  const filename = `${prefix}_${Date.now()}.webp`;
  const { error: uploadError } = await sb.storage
    .from('site-images')
    .upload(filename, optimizedFile, { upsert: true, contentType: 'image/webp' });
  if (uploadError) throw new Error('Upload gagal: ' + uploadError.message);
  const { data: urlData } = sb.storage.from('site-images').getPublicUrl(filename);
  return urlData.publicUrl + '?t=' + Date.now();
}

// Edit Content Form Logic (Hero Sections)
window.editContent = (id) => {
  const section = SECTIONS.find(s => s.id === id) || {
    id: id,
    label: 'Dynamic Hero',
    fields: [
       { key: 'title',       label: 'Judul',           type: 'textarea' },
       { key: 'subtitle',    label: 'Paragraf 1',      type: 'textarea' },
       { key: 'subtitle2',   label: 'Paragraf 2',      type: 'textarea' },
       { key: 'button_text', label: 'Teks Tombol',     type: 'text' },
       { key: 'button_url',  label: 'Link Tombol',     type: 'text' },
    ]
  };
  const data = contentData[id] || {};

  const existingForm = document.getElementById('edit-content-form-area');
  if (existingForm) existingForm.remove();

  const fieldsHtml = section.fields.map(field => {
    const value = (data[field.key] || '').replace(/</g, '&lt;');
    if (field.type === 'textarea') {
      return `
        <div class="col-12">
          <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">${field.label}</label>
          <textarea id="edit-field-${id}-${field.key}" class="form-input" rows="2">${value}</textarea>
        </div>`;
    }
    return `
      <div class="col-md-6">
        <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">${field.label}</label>
        <input type="text" id="edit-field-${id}-${field.key}" class="form-input" value="${value}">
      </div>`;
  }).join('');

  const formHtml = `
    <div id="edit-content-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--accent);">
      <h4 class="mb-3">Edit Konten: <span class="text-dark fw-bold">${section.label}</span></h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="edit-content-upload-area">
            <img id="edit-content-preview" src="${data.image_url || ''}" class="img-preview" style="display:${data.image_url ? 'block' : 'none'}">
            <div class="upload-placeholder" id="edit-content-placeholder" style="display:${data.image_url ? 'none' : 'flex'}">
              <i class="bi bi-plus-circle"></i><p>Pilih Foto</p>
            </div>
            <div class="upload-overlay">
              <i class="bi bi-camera"></i><span>Ganti Foto</span>
            </div>
          </div>
          <input type="file" id="edit-content-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            ${fieldsHtml}
            <div class="col-12 text-end mt-3">
               <button class="btn btn-light me-2" onclick="document.getElementById('edit-content-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-content-btn" onclick="saveEditContent('${id}')">Simpan Perubahan</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('content-view').insertBefore(createDiv(formHtml), document.getElementById('sections-grid'));

  const upload = document.getElementById('edit-content-upload-area');
  const input = document.getElementById('edit-content-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      showToast('Sedang memproses gambar...', 'info');
      const optimizedFile = await optimizeImage(file);
      pendingUploads[id] = optimizedFile;

      const reader = new FileReader();
      reader.onload = (re) => {
        const preview = document.getElementById('edit-content-preview');
        preview.src = re.target.result;
        preview.style.display = 'block';
        const placeholder = document.getElementById('edit-content-placeholder');
        if (placeholder) placeholder.style.display = 'none';
      };
      reader.readAsDataURL(optimizedFile);
    }
  };

  document.getElementById('edit-content-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Simpan hasil edit form section (upload foto baru kalau ada, lalu upsert field-fieldnya).
window.saveEditContent = async (id) => {
  const btn = document.getElementById('submit-content-btn');
  const section = SECTIONS.find(s => s.id === id) || { fields: [] };
  
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';

  try {
    let imageUrl = contentData[id]?.image_url || null;

    if (pendingUploads[id]) {
      // Foto hero gak diresize/dikompres kualitasnya - cuma diconvert ke WebP.
      const isHero = id.startsWith('hero');
      imageUrl = await uploadAndOptimizeImage(pendingUploads[id], id, isHero ? null : 1400, isHero ? 1 : 0.82);
      delete pendingUploads[id];
    }

    const updateData = { id: id, image_url: imageUrl, updated_at: new Date().toISOString() };
    const fieldKeys = ['title', 'subtitle', 'subtitle2', 'button_text', 'button_url'];

    fieldKeys.forEach(f => {
      const el = document.getElementById(`edit-field-${id}-${f}`);
      if (el) updateData[f] = el.value || null;
    });

    const { error } = await sb.from('site_content').upsert(updateData);
    if (error) throw error;

    contentData[id] = { ...contentData[id], ...updateData };
    showToast('Konten berhasil diperbarui!');
    document.getElementById('edit-content-form-area').remove();
    delete pendingUploads[id];
    loadContent();
  } catch (err) {
    showToast('Gagal update: ' + err.message, 'error');
  } finally {
    if(btn) { btn.disabled = false; btn.innerHTML = 'Simpan Perubahan'; }
  }
};

// ===== TOGGLE SECTION =====
async function toggleSection(sectionId) {
  const currentData = contentData[sectionId] || { id: sectionId };
  const newActiveState = currentData.is_active === false ? true : false;
  
  // Update UI immediately (optimistic)
  const card = document.getElementById(`card-${sectionId}`);
  const badge = document.getElementById(`badge-${sectionId}`);
  const btn = document.getElementById(`toggle-btn-${sectionId}`);
  const icon = btn.querySelector('i');
  
  if (newActiveState) {
    card.classList.remove('inactive');
    badge.textContent = 'Aktif';
    badge.className = 'card-badge card-badge-active';
    icon.className = 'bi bi-toggle-on';
    btn.title = 'Nonaktifkan section';
  } else {
    card.classList.add('inactive');
    badge.textContent = 'Nonaktif';
    badge.className = 'card-badge card-badge-inactive';
    icon.className = 'bi bi-toggle-off';
    btn.title = 'Aktifkan section';
  }

  try {
    const updateData = { id: sectionId, is_active: newActiveState, updated_at: new Date().toISOString() };
    const { data, error } = await sb.from('site_content').upsert(updateData).select();
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      throw new Error('0 baris tersimpan. Periksa kebijakan RLS (Row Level Security) untuk izin UPDATE/INSERT di tabel site_content Supabase Anda.');
    }

    currentData.is_active = newActiveState;
    contentData[sectionId] = currentData;
    showToast(`Section berhasil ${newActiveState ? 'diaktifkan' : 'dinonaktifkan'}!`, 'success');
  } catch (err) {
    showToast('Gagal mengubah status: ' + err.message, 'error');
  }
}

// ===== DELETE SECTION =====
// Slot statis (SECTIONS di atas) punya posisi tetap di homepage & gak bisa
// benar-benar hilang, jadi "hapus" cuma ngosongin isinya. Hero dinamis
// (ditambah lewat "Tambah Hero Baru") bukan slot tetap, jadi dihapus permanen
// dari DB supaya card-nya beneran hilang dari grid.
async function deleteSection(sectionId) {
  const section = SECTIONS.find(s => s.id === sectionId);
  const isStaticSlot = !!section && !section.optional;

  if (isStaticSlot) {
    if (!confirm('Kosongkan section ini? (Slot tetap ada di homepage, foto & teks akan dihapus)')) return;
    try {
      const { data, error } = await sb.from('site_content').upsert({
        id: sectionId,
        is_active: false,
        image_url: '',
        title: '',
        subtitle: '',
        updated_at: new Date().toISOString()
      }).select();
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('0 baris tersimpan. Periksa kebijakan RLS (Row Level Security) untuk izin UPDATE/INSERT di tabel site_content Supabase Anda.');
      }
      showToast('Section berhasil dikosongkan!', 'success');
      loadContent();
    } catch (err) {
      showToast('Gagal menghapus: ' + err.message, 'error');
    }
    return;
  }

  if (!confirm('Hapus banner ini secara permanen?')) return;
  try {
    const { data, error } = await sb.from('site_content').delete().eq('id', sectionId).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel site_content Supabase Anda.');
    }
    showToast('Banner dihapus.', 'success');
    loadContent();
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message, 'error');
  }
}
// Global exposure for onclick handlers
window.toggleSection = toggleSection;
window.deleteSection = deleteSection;

// ===== TOAST =====
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast toast-${type} show`;
  setTimeout(() => toast.classList.remove('show'), 4000);
}

// ===== VIEW TOGGLE =====
const contentNav   = document.getElementById('nav-content');
const slidesNav    = document.getElementById('nav-slides');
const drinksNav    = document.getElementById('nav-drinks');
const outletsNav   = document.getElementById('nav-outlets');
const eventsNav    = document.getElementById('nav-events');
const giveawayNav  = document.getElementById('nav-giveaway');
const newsNav      = document.getElementById('nav-news');
const feedbackNav  = document.getElementById('nav-feedback');
const faqNav       = document.getElementById('nav-faq');
const contentView  = document.getElementById('content-view');
const slidesView   = document.getElementById('slides-view');
const drinksView   = document.getElementById('drinks-view');
const outletsView  = document.getElementById('outlets-view');
const eventsView   = document.getElementById('events-view');
const giveawayView = document.getElementById('giveaway-view');
const newsView     = document.getElementById('news-view');
const feedbackView = document.getElementById('feedback-view');
const faqView      = document.getElementById('faq-view');


const allNavs  = [contentNav, slidesNav, drinksNav, outletsNav, eventsNav, giveawayNav, newsNav, feedbackNav, faqNav];
const allViews = [contentView, slidesView, drinksView, outletsView, eventsView, giveawayView, newsView, feedbackView, faqView];

// Sidebar bisa disembunyikan (tombol di kiri atas). Diingat per browser.
function setSidebarHidden(hidden) {
  document.body.classList.toggle('sidebar-hidden', hidden);
  try { localStorage.setItem('teikoAdminSidebarHidden', hidden ? '1' : ''); } catch (e) {}
}
window.toggleSidebar = () => setSidebarHidden(!document.body.classList.contains('sidebar-hidden'));
try { if (localStorage.getItem('teikoAdminSidebarHidden')) document.body.classList.add('sidebar-hidden'); } catch (e) {}

// Pindah tab sidebar: aktifin nav+view yang dipilih, sembunyiin sisanya,
// terus jalanin loaderCallback (fetch data) kalau ada.
function activateView(navId, viewId, loaderCallback) {
  allNavs.forEach(nav  => { if (nav)  nav.classList.remove('active'); });
  const activeNav = document.getElementById(navId);
  if (activeNav) activeNav.classList.add('active');

  allViews.forEach(view => { if (view) view.style.display = 'none'; });
  const activeView = document.getElementById(viewId);
  if (activeView) activeView.style.display = 'block';

  if (loaderCallback) loaderCallback();
}

// Sambungin tiap link sidebar ke tab-nya masing-masing.
if (contentNav)  contentNav.addEventListener('click',  () => activateView('nav-content',  'content-view'));
if (slidesNav)   slidesNav.addEventListener('click',   () => { activateView('nav-slides',  'slides-view');  loadSlidesAdmin(); });
if (drinksNav)   drinksNav.addEventListener('click',   () => { activateView('nav-drinks',  'drinks-view');  loadDrinks(); });
if (outletsNav)  outletsNav.addEventListener('click',  () => { activateView('nav-outlets', 'outlets-view'); loadOutletsAdmin(); });
if (eventsNav)   eventsNav.addEventListener('click',   () => { activateView('nav-events',  'events-view');  loadEventsAdmin(); });
if (giveawayNav) giveawayNav.addEventListener('click', () => activateView('nav-giveaway', 'giveaway-view', renderGiveawayView));
if (newsNav)     newsNav.addEventListener('click',     () => { activateView('nav-news',    'news-view');    loadNewsAdmin(); });
if (feedbackNav) feedbackNav.addEventListener('click', () => activateView('nav-feedback', 'feedback-view', loadFeedback));
if (faqNav)      faqNav.addEventListener('click',      () => { activateView('nav-faq',     'faq-view');     loadFaqAdmin(); });

// ===== SLIDE MINUMAN HERO MANAGEMENT =====
let slidesAdminData = [];

// Ambil daftar slide minuman (hero_drink_slides table) buat tab "Slide Display Minuman".
async function loadSlidesAdmin() {
  const grid = document.getElementById('slides-grid');
  if (!grid) return;
  grid.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Memuat slide...</p></div>`;
  try {
    const { data, error } = await sb.from('hero_drink_slides').select('*').order('sort_order', { ascending: true });
    if (error) throw error;
    slidesAdminData = data;
    renderSlidesAdmin();
  } catch (err) {
    grid.innerHTML = `<div class="loading-state" style="color:#e74c3c;"><p>Gagal memuat: ${err.message}</p></div>`;
  }
}

// Render kartu-kartu slide minuman ke grid.
function renderSlidesAdmin() {
  const grid = document.getElementById('slides-grid');
  if (!grid) return;
  if (slidesAdminData.length === 0) {
    grid.innerHTML = `<div class="col-12 text-center py-5 text-muted"><p>Belum ada slide. Klik "+ Tambah Slide Baru".</p></div>`;
    return;
  }
  const rows = slidesAdminData.map((slide, i) => {
    const hasImage = !!(slide.image_url && slide.image_url.trim());
    return `
    <tr draggable="true" data-idx="${i}">
      <td><div class="admin-table-product"><span class="drag-handle" title="Tarik untuk ubah urutan"><i class="bi bi-grip-vertical"></i></span><span class="admin-table-product" onclick="editSlide('${slide.id}')" title="Klik untuk edit">
        ${hasImage ? `<img src="${slide.image_url}" alt="${slide.name || ''}" loading="lazy">` : `<span class="admin-table-noimg"><i class="bi bi-image"></i></span>`}
        <span>${slide.name || '(Tanpa Nama)'}</span>
      </span></div></td>
      <td class="admin-table-sub">${slide.subtitle || '-'}</td>
      <td>${i + 1}</td>
      <td><span class="admin-pill ${slide.is_active ? 'is-on' : 'is-off'}">${slide.is_active ? 'Aktif' : 'Off'}</span></td>
      <td><div class="drink-admin-actions">
        <button class="btn-icon" onclick="editSlide('${slide.id}')" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon" onclick="toggleSlide('${slide.id}', ${!slide.is_active})" title="${slide.is_active ? 'Matikan' : 'Aktifkan'}">
          <i class="bi ${slide.is_active ? 'bi-eye-slash' : 'bi-eye'}"></i>
        </button>
        <button class="btn-icon btn-icon-danger" onclick="deleteSlide('${slide.id}')" title="Hapus"><i class="bi bi-trash"></i></button>
      </div></td>
    </tr>`;
  }).join('');

  const displayOn = (contentData['hero_drink_display'] || {}).is_active !== false;
  grid.innerHTML = `
    <div class="admin-display-toggle">
      <label class="admin-switch" style="margin:0;">
        <input type="checkbox" ${displayOn ? 'checked' : ''} onchange="toggleDrinkDisplay(this.checked)">
        <span class="admin-switch__track"></span>
        <span><strong>Tampilkan Display Minuman di homepage</strong></span>
      </label>
      <p>Kalau dimatikan, homepage langsung dibuka dengan <strong>slider foto landscape</strong> (Kelola Konten &rarr; Tambah Hero Baru). Ukuran foto: <strong>1920 x 800 px (12:5)</strong>, semua slide ukurannya sama, teks penting di tengah supaya jelas di HP.</p>
    </div>
    <div class="admin-table-wrap"><table class="admin-table">
      <thead><tr><th>Minuman</th><th>Tagline</th><th>Urutan</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody id="slides-tbody">${rows}</tbody>
    </table></div>`;
  enableSlideDrag();
}

// Saklar Display Minuman (kubah hijau) di homepage: disimpan di site_content id 'hero_drink_display'.
window.toggleDrinkDisplay = async (on) => {
  try {
    const row = { ...(contentData['hero_drink_display'] || {}), id: 'hero_drink_display', is_active: on };
    const { error } = await sb.from('site_content').upsert(row);
    if (error) throw error;
    contentData['hero_drink_display'] = row;
    showToast(on ? 'Display Minuman ditampilkan.' : 'Display Minuman dimatikan. Homepage pakai slider foto.');
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
    renderSlidesAdmin();
  }
};

// Drag & drop baris tabel slide buat atur urutan; simpan sort_order 0..n-1 sesuai posisi baru.
function enableSlideDrag() {
  const tbody = document.getElementById('slides-tbody');
  if (!tbody) return;
  let dragging = null;
  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('dragstart', e => { dragging = tr; tr.classList.add('is-dragging'); e.dataTransfer.effectAllowed = 'move'; });
    tr.addEventListener('dragend', () => { tr.classList.remove('is-dragging'); dragging = null; });
    tr.addEventListener('dragover', e => {
      e.preventDefault();
      if (!dragging || dragging === tr) return;
      const r = tr.getBoundingClientRect();
      tbody.insertBefore(dragging, e.clientY > r.top + r.height / 2 ? tr.nextSibling : tr);
    });
  });
  tbody.addEventListener('drop', async e => {
    e.preventDefault();
    const order = [...tbody.querySelectorAll('tr')].map(tr => slidesAdminData[+tr.dataset.idx]);
    if (order.every((s, i) => s === slidesAdminData[i])) return;
    slidesAdminData = order;
    renderSlidesAdmin();
    try {
      const results = await Promise.all(order.map((s, i) => sb.from('hero_drink_slides').update({ sort_order: i }).eq('id', s.id)));
      const failed = results.find(r => r.error);
      if (failed) throw failed.error;
      order.forEach((s, i) => { s.sort_order = i; });
      showToast('Urutan slide tersimpan.');
    } catch (err) {
      showToast('Gagal simpan urutan: ' + err.message, 'error');
      loadSlidesAdmin();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const addSlideBtn = document.getElementById('add-slide-btn');
  if (addSlideBtn) addSlideBtn.addEventListener('click', showAddSlideForm);
});

// Toggle form tambah slide baru (tutup kalau udah kebuka).
function showAddSlideForm() {
  const existing = document.getElementById('slide-form-area');
  if (existing) { existing.remove(); return; }
  const formHtml = `
    <div id="slide-form-area" class="drink-form-container fade-up">
      <h4 class="mb-3">Tambah Slide Minuman Baru</h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="slide-upload-area">
            <img id="slide-preview" src="" class="img-preview" style="display:none;aspect-ratio:3/4;object-fit:cover;">
            <div class="upload-placeholder" id="slide-placeholder"><i class="bi bi-plus-circle"></i><p>Foto Minuman</p></div>
          </div>
          <input type="file" id="slide-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12"><input type="text" id="slide-name" class="form-input" placeholder="Nama Menu (contoh: NEW MENU GREEN TEA)"></div>
            <div class="col-12"><textarea id="slide-subtitle" class="form-input" placeholder="Tagline / Kutipan" rows="2"></textarea></div>
            <div class="col-md-6"><input type="number" id="slide-order" class="form-input" placeholder="Urutan (0, 1, 2…)" min="0" value="0"></div>
            <div class="col-12 text-end mt-2">
               <button class="btn btn-light me-2" onclick="document.getElementById('slide-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-slide-btn" onclick="saveNewSlide()">Simpan Slide</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  const slidesView = document.getElementById('slides-view');
  const slidesGrid = document.getElementById('slides-grid');
  slidesView.insertBefore(createDiv(formHtml), slidesGrid);
  const upload = document.getElementById('slide-upload-area');
  const input  = document.getElementById('slide-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      const opt = await optimizeImage(file, 900);
      pendingUploads['new_slide'] = opt;
      const reader = new FileReader();
      reader.onload = re => {
        const prev = document.getElementById('slide-preview');
        prev.src = re.target.result;
        prev.style.display = 'block';
        document.getElementById('slide-placeholder').style.display = 'none';
      };
      reader.readAsDataURL(opt);
    }
  };
}

window.saveNewSlide = async () => {
  const name     = document.getElementById('slide-name').value.trim();
  const subtitle = document.getElementById('slide-subtitle').value.trim();
  const order    = parseInt(document.getElementById('slide-order').value) || 0;
  const btn      = document.getElementById('submit-slide-btn');
  if (!name) { showToast('Nama slide wajib diisi', 'error'); return; }
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';
  try {
    let imageUrl = null;
    if (pendingUploads['new_slide']) {
      imageUrl = await uploadAndOptimizeImage(pendingUploads['new_slide'], 'slide', 900);
      delete pendingUploads['new_slide'];
    }
    const { error } = await sb.from('hero_drink_slides').insert({ name, subtitle, image_url: imageUrl, sort_order: order, is_active: true });
    if (error) throw error;
    showToast('Slide berhasil ditambahkan!');
    document.getElementById('slide-form-area').remove();
    loadSlidesAdmin();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = 'Simpan Slide'; }
  }
};

// Tampilin form edit buat satu slide minuman (isi field dari data yang ada).
window.editSlide = (id) => {
  const slide = slidesAdminData.find(s => s.id === id);
  if (!slide) return;
  const existing = document.getElementById('edit-slide-form-area');
  if (existing) existing.remove();
  const formHtml = `
    <div id="edit-slide-form-area" class="drink-form-container fade-up mt-4" style="border:2px solid #0d6efd;">
      <h4 class="mb-3">Edit Slide: <span class="text-dark fw-bold">${slide.name}</span></h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="edit-slide-upload-area">
            <img id="edit-slide-preview" src="${slide.image_url || ''}" class="img-preview" style="display:block;aspect-ratio:3/4;object-fit:cover;">
            <div class="upload-overlay"><i class="bi bi-camera"></i><span>Ganti Foto</span></div>
          </div>
          <input type="file" id="edit-slide-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12"><input type="text" id="edit-slide-name" class="form-input" value="${slide.name || ''}" placeholder="Nama Menu"></div>
            <div class="col-12"><textarea id="edit-slide-subtitle" class="form-input" placeholder="Tagline / Kutipan" rows="2">${slide.subtitle || ''}</textarea></div>
            <div class="col-md-6"><input type="number" id="edit-slide-order" class="form-input" value="${slide.sort_order ?? 0}" placeholder="Urutan" min="0"></div>
            <div class="col-12 text-end mt-3">
               <button class="btn btn-light me-2" onclick="document.getElementById('edit-slide-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-edit-slide-btn" onclick="saveEditSlide('${slide.id}')">Simpan Perubahan</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  const slidesView = document.getElementById('slides-view');
  const slidesGrid = document.getElementById('slides-grid');
  slidesView.insertBefore(createDiv(formHtml), slidesGrid);
  const upload = document.getElementById('edit-slide-upload-area');
  const input  = document.getElementById('edit-slide-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      const opt = await optimizeImage(file, 900);
      pendingUploads['edit_slide'] = opt;
      const reader = new FileReader();
      reader.onload = re => { document.getElementById('edit-slide-preview').src = re.target.result; };
      reader.readAsDataURL(opt);
    }
  };
  document.getElementById('edit-slide-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Simpan hasil edit slide (nama, subtitle, urutan, foto baru kalau ada).
window.saveEditSlide = async (id) => {
  const name     = document.getElementById('edit-slide-name').value.trim();
  const subtitle = document.getElementById('edit-slide-subtitle').value.trim();
  const order    = parseInt(document.getElementById('edit-slide-order').value) || 0;
  const btn      = document.getElementById('submit-edit-slide-btn');
  if (!name) { showToast('Nama wajib diisi', 'error'); return; }
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';
  try {
    const slide = slidesAdminData.find(s => s.id === id);
    let imageUrl = slide.image_url;
    if (pendingUploads['edit_slide']) {
      imageUrl = await uploadAndOptimizeImage(pendingUploads['edit_slide'], 'slide', 900);
      delete pendingUploads['edit_slide'];
    }
    const { error } = await sb.from('hero_drink_slides').update({ name, subtitle, image_url: imageUrl, sort_order: order }).eq('id', id);
    if (error) throw error;
    showToast('Slide berhasil diperbarui!');
    document.getElementById('edit-slide-form-area').remove();
    loadSlidesAdmin();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = 'Simpan Perubahan'; }
  }
};

// Aktif/nonaktifin satu slide minuman.
window.toggleSlide = async (id, state) => {
  try {
    const { error } = await sb.from('hero_drink_slides').update({ is_active: state }).eq('id', id);
    if (error) throw error;
    showToast('Status slide diperbarui.');
    loadSlidesAdmin();
  } catch (err) { showToast('Gagal: ' + err.message, 'error'); }
};

// Hapus satu slide minuman secara permanen dari DB.
window.deleteSlide = async (id) => {
  if (!confirm('Hapus slide ini secara permanen?')) return;
  try {
    const { data, error } = await sb.from('hero_drink_slides').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel hero_drink_slides Supabase Anda.');
    }
    showToast('Slide dihapus.');
    loadSlidesAdmin();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
};

// ===== FEEDBACK MANAGEMENT =====
async function loadFeedback() {
  const list = document.getElementById('feedback-list');
  list.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Memuat masukan...</p></div>`;

  try {
    const { data, error } = await sb.from('feedback').select('*').order('created_at', { ascending: false });
    if (error) throw error;

    document.getElementById('feedback-count').textContent = `${data.length} masukan`;

    if (data.length === 0) {
      list.innerHTML = `<div class="loading-state" style="opacity:0.5;"><p>Belum ada masukan yang masuk.</p></div>`;
      return;
    }

    list.innerHTML = data.map(fb => {
      const date = new Date(fb.created_at).toLocaleString('id-ID', {
        day: 'numeric', month: 'long', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
      return `
        <div class="feedback-item-card">
          <div class="feedback-item-header">
            <div class="feedback-user-info">
              <div class="feedback-user-avatar"><i class="bi bi-chat-dots"></i></div>
              <div class="feedback-user-details">
                <div class="feedback-user-email">${fb.email}</div>
                <div class="feedback-user-date">${date}</div>
              </div>
            </div>
            <button class="btn-delete-feedback" onclick="deleteFeedback('${fb.id}', this)" title="Hapus">
              <i class="bi bi-trash3"></i>
            </button>
          </div>
          <p class="feedback-item-message">${fb.message}</p>
        </div>
      `;
    }).join('');
  } catch (err) {
    list.innerHTML = `<div class="loading-state" style="color:#e74c3c;"><p>Gagal memuat: ${err.message}</p></div>`;
  }
}

// Hapus satu masukan pengunjung dari DB.
async function deleteFeedback(id, btn) {
  if (!confirm('Hapus masukan ini?')) return;
  if (btn) btn.disabled = true;
  try {
    const { data, error } = await sb.from('feedback').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel feedback Supabase Anda.');
    }
    loadFeedback();
    showToast('Masukan berhasil dihapus.', 'success');
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message, 'error');
    if (btn) btn.disabled = false;
  }
}
window.deleteFeedback = deleteFeedback;


// ===== DRINKS MANAGEMENT =====

// Ambil semua menu minuman (drinks table) buat tab "Kelola Menu".
async function loadDrinks(isInitial = false) {
  const grid = document.getElementById('drinks-grid');
  if (!grid) return;
  if (!isInitial) {
    grid.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Memuat daftar minuman...</p></div>`;
  }

  try {
    const { data, error } = await sb.from('drinks').select('*').order('category', { ascending: true }).order('name', { ascending: true });
    if (error) throw error;

    drinksData = data;
    renderDrinks();
  } catch (err) {
    showToast('Gagal memuat minuman: ' + err.message, 'error');
  }
}

// Render kartu-kartu menu minuman.
function renderDrinks() {
  const grid = document.getElementById('drinks-grid');
  if (!grid) return;
  if (drinksData.length === 0) {
    grid.innerHTML = `<div class="col-12 text-center py-5 text-muted"><p>Belum ada menu minuman. Klik "Tambah Menu Baru".</p></div>`;
    return;
  }

  const rows = drinksData.map(drink => {
    const imgSrc = (drink.image_url && drink.image_url.trim() !== '') ? drink.image_url : '';
    return `
    <tr>
      <td><div class="admin-table-product" onclick="editDrink('${drink.id}')" title="Klik untuk edit">
        <img src="${imgSrc}" alt="${drink.name}" loading="lazy"><span>${drink.name}</span>
      </div></td>
      <td><span class="admin-pill">${drink.category || '-'}</span></td>
      <td>${drink.oz_size || '-'}</td>
      <td>${drink.price || '-'}</td>
      <td><span class="admin-pill ${drink.is_active ? 'is-on' : 'is-off'}">${drink.is_active ? 'Aktif' : 'Off'}</span></td>
      <td><div class="drink-admin-actions">
        <button class="btn-icon" onclick="editDrink('${drink.id}')" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon ${drink.is_active ? '' : 'text-success'}" onclick="toggleDrinkActive('${drink.id}', ${!drink.is_active})" title="${drink.is_active ? 'Matikan' : 'Aktifkan'}">
          <i class="bi ${drink.is_active ? 'bi-eye-slash' : 'bi-eye'}"></i>
        </button>
        <button class="btn-icon btn-icon-danger" onclick="deleteDrink('${drink.id}')" title="Hapus"><i class="bi bi-trash"></i></button>
      </div></td>
    </tr>`;
  }).join('');

  grid.innerHTML = `
    <div class="admin-table-wrap"><table class="admin-table">
      <thead><tr><th>Produk</th><th>Kategori</th><th>Ukuran</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

// Import 8 menu minuman default Teiko ke tabel drinks (buat DB yang masih kosong).
window.seedDefaultDrinks = async () => {
  const btn = document.getElementById('btn-seed-drinks');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="bi bi-arrow-repeat spin me-2"></i>Mengimpor Menu Minuman...';
  }
  showToast('Sedang mengimpor 8 Menu Minuman Teiko ke Supabase...', 'info');

  const defaultDrinks = [
    {
      name: 'Es Coklat Teiko Special',
      category: 'Chocolate',
      price: 'Rp 15.000',
      oz_size: '16 oz',
      image_url: '',
      detail: 'Paduan coklat pekat khas Belgia dengan susu segar dan krim manis yang lumer di mulut.',
      is_active: true
    },
    {
      name: 'Brown Sugar Boba Milk',
      category: 'Milk',
      price: 'Rp 18.000',
      oz_size: '16 oz',
      image_url: '',
      detail: 'Susu segar lembut dipadukan dengan gula aren asli khas Teiko serta kenyalnya boba premium.',
      is_active: true
    },
    {
      name: 'Matcha Oat Latte',
      category: 'Tea',
      price: 'Rp 20.000',
      oz_size: '16 oz',
      image_url: '',
      detail: 'Teh hijau Uji Matcha pilihan bergaya Jepang dengan susu oat yang gurih dan menyehatkan.',
      is_active: true
    },
    {
      name: 'Belgian Choco Cream',
      category: 'Chocolate',
      price: 'Rp 18.000',
      oz_size: '16 oz',
      image_url: '',
      detail: 'Cokelat Belgia autentik dengan lapisan krim kental bertekstur lembut dan rasa cokelat pekat.',
      is_active: true
    },
    {
      name: 'Teiko Coffee Cream Special',
      category: 'Coffee',
      price: 'Rp 18.000',
      oz_size: '16 oz',
      image_url: '',
      detail: 'Kopi espresso house-blend Teiko berpadu dengan susu kental lembut dan taburan bubuk kopi.',
      is_active: true
    },
    {
      name: 'Taro Creamy Milk',
      category: 'Milk',
      price: 'Rp 16.000',
      oz_size: '16 oz',
      image_url: '',
      detail: 'Aroma talas (taro) yang harum manis menyatu sempurna dengan susu krim kental khas Teiko.',
      is_active: true
    },
    {
      name: 'Jasmine Green Tea Original',
      category: 'Tea',
      price: 'Rp 10.000',
      oz_size: '22 oz',
      image_url: '',
      detail: 'Teh melati seduh segar alami yang harum, ringan, dan sangat menyegarkan untuk setiap waktu.',
      is_active: true
    },
    {
      name: 'Caramel Macchiato Teiko',
      category: 'Coffee',
      price: 'Rp 20.000',
      oz_size: '16 oz',
      image_url: '',
      detail: 'Espresso kaya rasa dengan sirup karamel legit dan lapisan busa susu yang lembut.',
      is_active: true
    }
  ];

  try {
    const { error } = await sb.from('drinks').insert(defaultDrinks);
    if (error) throw error;
    showToast('8 Menu Minuman Teiko berhasil diimpor ke Supabase!', 'success');
    await loadDrinks();
  } catch (err) {
    showToast('Gagal mengimpor menu minuman: ' + err.message, 'error');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="bi bi-cloud-download me-2"></i>Coba Import Lagi';
    }
  }
};

// Add Drink Form Handling
document.getElementById('add-drink-btn').addEventListener('click', () => {
  const existingForm = document.getElementById('drink-form-area');
  if (existingForm) {
    existingForm.remove();
    return;
  }

  const formHtml = `
    <div id="drink-form-area" class="drink-form-container fade-up">
      <h4 class="mb-3">Tambah Minuman Baru</h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="drink-upload-area">
            <img id="drink-preview" src="" class="img-preview" style="display:none">
            <div class="upload-placeholder" id="drink-placeholder">
              <i class="bi bi-plus-circle"></i><p>Foto Minuman</p>
            </div>
          </div>
          <input type="file" id="drink-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12"><input type="text" id="drink-name" class="form-input" placeholder="Nama Minuman"></div>
            <div class="col-12"><textarea id="drink-detail" class="form-input" placeholder="Detail / Deskripsi Minuman" rows="2"></textarea></div>
            <div class="col-md-4"><input type="text" id="drink-oz" class="form-input" placeholder="Oz / Ukuran (misal: 12 oz)"></div>
            <div class="col-md-4"><input type="text" id="drink-price" class="form-input" placeholder="Harga (misal: 15k)"></div>
            <div class="col-md-4">
              <select id="drink-category" class="form-input">
                <option value="" disabled selected hidden>Pilih Kategori</option>
                <option value="Tea">Tea</option>
                <option value="Chocolate">Chocolate</option>
                <option value="Milk">Milk</option>
                <option value="Coffee">Coffee</option>
              </select>
            </div>
            <div class="col-12 text-end mt-2">
               <button class="btn btn-light me-2" onclick="document.getElementById('drink-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-drink-btn" onclick="saveNewDrink()">Simpan Minuman</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('drinks-view').insertBefore(createDiv(formHtml), document.getElementById('drinks-grid'));

  // Init listeners for new form
  const upload = document.getElementById('drink-upload-area');
  const input = document.getElementById('drink-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      showToast('Memproses gambar minuman...', 'info');
      const optimizedFile = await optimizeImage(file, 1000); // Drinks can be smaller
      pendingUploads['new_drink'] = optimizedFile;
      
      const reader = new FileReader();
      reader.onload = (re) => {
        document.getElementById('drink-preview').src = re.target.result;
        document.getElementById('drink-preview').style.display = 'block';
        document.getElementById('drink-placeholder').style.display = 'none';
      };
      reader.readAsDataURL(optimizedFile);
    }
  };
});

// Simpan menu minuman baru dari form "Tambah Menu Baru" (upload foto, insert ke DB).
async function saveNewDrink() {
  const name = document.getElementById('drink-name').value;
  const detail = document.getElementById('drink-detail').value;
  const oz = document.getElementById('drink-oz').value;
  const price = document.getElementById('drink-price').value;
  const category = document.getElementById('drink-category').value;
  const btn = document.getElementById('submit-drink-btn');

  if (!name) { showToast('Nama minuman wajib diisi', 'error'); return; }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menambahkan...';

  try {
    let imageUrl = null;
    if (pendingUploads['new_drink']) {
      imageUrl = await uploadAndOptimizeImage(pendingUploads['new_drink'], 'drink', 900);
      delete pendingUploads['new_drink'];
    }

    const { error } = await sb.from('drinks').insert({
      name, detail, oz_size: oz, price, category, image_url: imageUrl, is_active: true
    });

    if (error) throw error;

    showToast('Minuman berhasil ditambahkan!');
    document.getElementById('drink-form-area').remove();
    delete pendingUploads['new_drink'];
    loadDrinks();
  } catch (err) {
    showToast('Gagal menambah minuman: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Simpan Minuman';
  }
}

// Aktif/nonaktifin satu menu minuman.
async function toggleDrinkActive(id, state) {
  try {
    const { error } = await sb.from('drinks').update({ is_active: state }).eq('id', id);
    if (error) throw error;
    showToast(`Status menu diperbarui.`);
    loadDrinks();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
}

// Hapus satu menu minuman secara permanen dari DB.
async function deleteDrink(id) {
  if (!confirm('Hapus minuman ini secara permanen?')) return;
  try {
    const { data, error } = await sb.from('drinks').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel drinks Supabase Anda.');
    }
    showToast('Minuman dihapus.');
    loadDrinks();
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message, 'error');
  }
}

// Global exposure for onclick handlers
window.toggleDrinkActive = toggleDrinkActive;
window.deleteDrink = deleteDrink;
// Tampilin form edit buat satu menu minuman (isi field dari data yang ada).
window.editDrink = (id) => {
  const drink = drinksData.find(d => d.id === id);
  if (!drink) return;

  const existingForm = document.getElementById('edit-drink-form-area');
  if (existingForm) existingForm.remove();

  const formHtml = `
    <div id="edit-drink-form-area" class="drink-form-container fade-up mt-4" style="border: 2px solid var(--primary-color);">
      <h4 class="mb-3">Edit Minuman: <span class="text-dark fw-bold">${drink.name}</span></h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="edit-drink-upload-area">
            <img id="edit-drink-preview" src="${drink.image_url || ''}" class="img-preview" style="display:block">
            <div class="upload-overlay">
              <i class="bi bi-camera"></i><span>Ganti Foto</span>
            </div>
          </div>
          <input type="file" id="edit-drink-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Nama Minuman</label>
              <input type="text" id="edit-drink-name" class="form-input" placeholder="Nama Minuman" value="${drink.name}">
            </div>
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Detail / Deskripsi</label>
              <textarea id="edit-drink-detail" class="form-input" placeholder="Deskripsi Minuman" rows="2">${drink.detail || ''}</textarea>
            </div>
            <div class="col-md-4">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Size / Ukuran</label>
              <input type="text" id="edit-drink-oz" class="form-input" placeholder="Oz / Ukuran" value="${drink.oz_size || ''}">
            </div>
            <div class="col-md-4">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Harga</label>
              <input type="text" id="edit-drink-price" class="form-input" placeholder="Harga" value="${drink.price || ''}">
            </div>
            <div class="col-md-4">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Kategori</label>
              <select id="edit-drink-category" class="form-input">
                <option value="" disabled ${!drink.category ? 'selected' : ''} hidden>Pilih Kategori</option>
                <option value="Tea" ${drink.category === 'Tea' ? 'selected' : ''}>Tea</option>
                <option value="Chocolate" ${drink.category === 'Chocolate' ? 'selected' : ''}>Chocolate</option>
                <option value="Milk" ${drink.category === 'Milk' ? 'selected' : ''}>Milk</option>
                <option value="Coffee" ${drink.category === 'Coffee' ? 'selected' : ''}>Coffee</option>
              </select>
            </div>
            <div class="col-12 text-end mt-3">
               <button class="btn btn-light me-2" onclick="document.getElementById('edit-drink-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-edit-drink-btn" onclick="saveEditDrink('${drink.id}')">
                 Mulai Update
               </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  
  document.getElementById('drinks-view').insertBefore(createDiv(formHtml), document.getElementById('drinks-grid'));

  const upload = document.getElementById('edit-drink-upload-area');
  const input = document.getElementById('edit-drink-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      showToast('Memproses gambar...', 'info');
      const optimizedFile = await optimizeImage(file, 1000);
      pendingUploads['edit_drink'] = optimizedFile;
      
      const reader = new FileReader();
      reader.onload = (re) => {
        document.getElementById('edit-drink-preview').src = re.target.result;
      };
      reader.readAsDataURL(optimizedFile);
    }
  };
  
  document.getElementById('edit-drink-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Simpan hasil edit menu minuman (upload foto baru kalau ada, lalu update DB).
window.saveEditDrink = async (id) => {
  const name = document.getElementById('edit-drink-name').value;
  const detail = document.getElementById('edit-drink-detail').value;
  const oz = document.getElementById('edit-drink-oz').value;
  const price = document.getElementById('edit-drink-price').value;
  const category = document.getElementById('edit-drink-category').value;
  const btn = document.getElementById('submit-edit-drink-btn');

  if (!name) { showToast('Nama minuman wajib diisi', 'error'); return; }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Mengupdate...';

  try {
    const drink = drinksData.find(d => d.id === id);
    let imageUrl = drink.image_url;

    if (pendingUploads['edit_drink']) {
      imageUrl = await uploadAndOptimizeImage(pendingUploads['edit_drink'], 'drink', 900);
      delete pendingUploads['edit_drink'];
    }

    const { error } = await sb.from('drinks').update({
      name, detail, oz_size: oz, price, category, image_url: imageUrl
    }).eq('id', id);

    if (error) throw error;

    showToast('Minuman berhasil diperbarui!');
    document.getElementById('edit-drink-form-area').remove();
    delete pendingUploads['edit_drink'];
    loadDrinks();
  } catch (err) {
    showToast('Gagal mengubah minuman: ' + err.message, 'error');
  } finally {
    if(btn) {
      btn.disabled = false;
      btn.innerHTML = 'Mulai Update';
    }
  }
};
window.addNewHero = addNewHero;
window.saveNewHero = saveNewHero;
window.saveNewDrink = saveNewDrink;

// Toggle form tambah hero banner dinamis baru (tutup kalau udah kebuka).
async function addNewHero() {
  const existingForm = document.getElementById('new-hero-form-area');
  if (existingForm) { existingForm.remove(); return; }

  const formHtml = `
    <div id="new-hero-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--accent); background: white;">
      <h4 class="mb-3">Tambah Hero Section Baru</h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="new-hero-upload-area">
            <img id="new-hero-preview" src="" class="img-preview" style="display:none">
            <div class="upload-placeholder" id="new-hero-placeholder">
              <i class="bi bi-plus-circle"></i><p>Foto Banner 1920 x 800 px</p>
            </div>
          </div>
          <input type="file" id="new-hero-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12"><input type="text" id="new-hero-title" class="form-input" placeholder="Judul Hero (Title)"></div>
            <div class="col-12"><input type="text" id="new-hero-sub1" class="form-input" placeholder="Subtitle 1"></div>
            <div class="col-12"><textarea id="new-hero-sub2" class="form-input" placeholder="Subtitle 2 / Deskripsi" rows="2"></textarea></div>
            <div class="col-md-6"><input type="text" id="new-hero-btn-text" class="form-input" placeholder="Teks Tombol (Lihat Menu)"></div>
            <div class="col-md-6"><input type="text" id="new-hero-btn-url" class="form-input" placeholder="Link Tombol (drinks)"></div>
            <div class="col-12 text-end mt-2">
               <button class="btn btn-light me-2" onclick="document.getElementById('new-hero-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-new-hero-btn" onclick="saveNewHero()">Simpan Hero Baru</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('content-view').insertBefore(createDiv(formHtml), document.getElementById('sections-grid'));

  const upload = document.getElementById('new-hero-upload-area');
  const input = document.getElementById('new-hero-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      showToast('Memproses gambar...', 'info');
      const optimizedFile = await optimizeImage(file);
      pendingUploads['new_hero'] = optimizedFile;
      const reader = new FileReader();
      reader.onload = (re) => {
        document.getElementById('new-hero-preview').src = re.target.result;
        document.getElementById('new-hero-preview').style.display = 'block';
        document.getElementById('new-hero-placeholder').style.display = 'none';
      };
      reader.readAsDataURL(optimizedFile);
    }
  };
}

// Simpan hero banner dinamis baru (id auto-generate "hero_<timestamp>") ke site_content.
async function saveNewHero() {
  const btn = document.getElementById('submit-new-hero-btn');
  const title = document.getElementById('new-hero-title').value;
  if (!pendingUploads['new_hero']) { showToast('Wajib upload foto hero!', 'error'); return; }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';

  try {
    // Foto hero gak diresize/dikompres kualitasnya - cuma diconvert ke WebP.
    const imageUrl = await uploadAndOptimizeImage(pendingUploads['new_hero'], 'hero', null, 1);
    delete pendingUploads['new_hero'];
    
    const { error } = await sb.from('site_content').insert({
      id: `hero_${Date.now()}`,
      title: title,
      subtitle: document.getElementById('new-hero-sub1').value,
      subtitle2: document.getElementById('new-hero-sub2').value,
      button_text: document.getElementById('new-hero-btn-text').value,
      button_url: document.getElementById('new-hero-btn-url').value,
      image_url: imageUrl,
      is_active: true
    });

    if (error) throw error;
    showToast('Hero baru berhasil ditambahkan!');
    document.getElementById('new-hero-form-area').remove();
    delete pendingUploads['new_hero'];
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    if(btn) { btn.disabled = false; btn.innerHTML = 'Simpan Hero Baru'; }
  }
}

// ===== EVENTS MANAGEMENT (DATA FROM site_content) =====

function loadEventsAdmin() {
  // Data is now pre-loaded by loadContent()
  renderEventsAdmin();
}

// Render kartu-kartu banner event ke grid.
function renderEventsAdmin() {
  const grid = document.getElementById('events-grid');
  if(!grid) return;
  
  if (eventsAdminData.length === 0) {
    grid.innerHTML = `<div class="col-12 text-center py-5 text-muted"><p>Belum ada banner event di site_content. Klik "Tambah Event Banner".</p></div>`;
    return;
  }

  grid.innerHTML = eventsAdminData.map(ev => `
    <div class="drink-admin-card section-card-v2" id="event-card-${ev.id}">
      <div class="section-card-v2-imgwrap" onclick="editEvent('${ev.id}')" title="Klik untuk edit"><img src="${ev.image_url || ''}" class="drink-admin-img" alt="" loading="lazy" style="width:100%;height:auto;display:block;border-radius:10px;"></div>
      <div class="drink-admin-body">
        <div class="section-card-v2-name">${ev.title || 'Event Banner'}</div>
        <div class="section-card-v2-row">
          <span class="section-card-v2-badge ${ev.is_active !== false ? 'is-active' : 'is-off'}">${ev.is_active !== false ? 'Aktif' : 'Belum dibuka'}</span>
          <button class="btn-icon" onclick="editEvent('${ev.id}')" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon ${ev.button_text === 'PRIMARY' ? 'text-warning' : ''}" onclick="toggleEventPrimary('${ev.id}', ${ev.button_text !== 'PRIMARY'})" title="${ev.button_text === 'PRIMARY' ? 'Jadikan Biasa' : 'Jadikan Landscape (Primary)'}"><i class="bi ${ev.button_text === 'PRIMARY' ? 'bi-star-fill' : 'bi-star'}"></i></button>
          <button class="btn-icon ${ev.giveaway ? 'text-success' : ''}" onclick="toggleEventGiveaway('${ev.id}', ${!ev.giveaway})" title="${ev.giveaway ? 'Tutup pendaftaran giveaway' : 'Buka pendaftaran giveaway'}"><i class="bi ${ev.giveaway ? 'bi-gift-fill' : 'bi-gift'}"></i></button>
          <button class="btn-icon" onclick="openGiveaway('${ev.id}')" title="Peserta & spin undian"><i class="bi bi-people"></i></button>
          <button class="btn-icon" onclick="toggleEventActive('${ev.id}', ${ev.is_active === false})" title="${ev.is_active !== false ? 'Matikan' : 'Aktifkan'}">
            <i class="bi ${ev.is_active !== false ? 'bi-eye-slash' : 'bi-eye'}"></i>
          </button>
          <button class="btn-icon btn-icon-danger" onclick="deleteEvent('${ev.id}')" title="Hapus"><i class="bi bi-trash"></i></button>
        </div>
      </div>
    </div>
  `).join('');
}

// Aktif/nonaktifin satu banner event.
async function toggleEventActive(id, state) {
  try {
    const { error } = await sb.from('site_content').update({ is_active: state }).eq('id', id);
    if (error) throw error;
    showToast('Status event diperbarui');
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
}

// Jadiin satu event "PRIMARY" (tampil landscape besar) atau balikin jadi reguler.
async function toggleEventPrimary(id, isPrimary) {
  try {
    const { error } = await sb.from('site_content').update({ 
      button_text: isPrimary ? 'PRIMARY' : null 
    }).eq('id', id);
    
    if (error) throw error;
    showToast(isPrimary ? 'Event diset sebagai Primary (Landscape)' : 'Event diset sebagai Reguler');
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
}


// Hapus satu banner event secara permanen dari DB.
async function deleteEvent(id) {
  if (!confirm('Hapus banner event ini dari site_content?')) return;
  try {
    const { data, error } = await sb.from('site_content').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel site_content Supabase Anda.');
    }
    showToast('Banner event dihapus.');
    loadContent();
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message, 'error');
  }
}


// ===== GIVEAWAY (tabel giveaway_entries, lihat supabase/giveaway.sql) =====

// Buka/tutup pendaftaran giveaway di halaman event.
window.toggleEventGiveaway = async (id, on) => {
  try {
    const { error } = await sb.from('site_content').update({ giveaway: on }).eq('id', id);
    if (error) throw error;
    showToast(on ? 'Pendaftaran giveaway dibuka.' : 'Pendaftaran giveaway belum dibuka.');
    await loadContent();
    renderGiveawayView();
  } catch (err) {
    showToast('Gagal: ' + err.message + ' (sudah jalankan supabase/giveaway.sql?)', 'error');
  }
};

// Data peserta datang dari form publik: wajib di-escape sebelum masuk innerHTML.
const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let gaEventId = null;
let gaEntries = [];
let gaWheel = null;

// Daftar event + tombol giveaway di menu "Giveaway".
window.renderGiveawayView = () => {
  const box = document.getElementById('giveaway-events');
  if (!box) return;
  if (!eventsAdminData.length) {
    box.innerHTML = `<div class="text-center py-5 text-muted"><p>Belum ada event. Giveaway butuh event dulu (judul, foto, periode).</p>
      <button class="btn btn-dark px-4" onclick="document.getElementById('nav-events').click(); showAddEventForm();"><i class="bi bi-plus-lg me-2"></i>Tambah Event</button></div>`;
    return;
  }
  box.innerHTML = `<div class="admin-table-wrap"><table class="admin-table">
    <thead><tr><th>Event</th><th>Status event</th><th>Pendaftaran giveaway</th><th></th></tr></thead>
    <tbody>${eventsAdminData.map(ev => `<tr>
      <td><strong>${escHtml(ev.title || 'Event tanpa judul')}</strong><div class="text-muted" style="font-size:.8rem;">${escHtml(ev.subtitle || '')}</div></td>
      <td><span class="section-card-v2-badge ${ev.is_active !== false ? 'is-active' : 'is-off'}">${ev.is_active !== false ? 'Aktif' : 'Belum dibuka'}</span></td>
      <td><button class="btn btn-sm ${ev.giveaway ? 'btn-success' : 'btn-outline-secondary'}" onclick="toggleEventGiveaway('${ev.id}', ${!ev.giveaway})"><i class="bi ${ev.giveaway ? 'bi-gift-fill' : 'bi-gift'} me-1"></i>${ev.giveaway ? 'Dibuka (klik untuk tutup)' : 'Belum dibuka (klik untuk buka)'}</button></td>
      <td class="text-end"><button class="btn btn-dark btn-sm" onclick="openGiveaway('${ev.id}')"><i class="bi bi-people me-1"></i>Peserta &amp; Spin</button></td>
    </tr>`).join('')}</tbody></table></div>`;
};

window.openGiveaway = async (id) => {
  if (giveawayView.style.display === 'none') activateView('nav-giveaway', 'giveaway-view', renderGiveawayView);
  gaEventId = id;
  const ev = eventsAdminData.find(e => e.id === id) || {};
  document.getElementById('giveaway-panel')?.remove();
  document.getElementById('giveaway-view').appendChild(createDiv(`
    <div id="giveaway-panel" class="drink-form-container fade-up mt-4" style="border: 2px solid var(--primary-color);">
      <div class="d-flex justify-content-between align-items-start mb-3 gap-3">
        <div>
          <h4 class="mb-1">Giveaway: ${escHtml(ev.title || 'Event')}</h4>
          <p class="text-muted mb-0" style="font-size:.85rem;">Pendaftaran ${ev.giveaway ? '<strong class="text-success">dibuka</strong>' : '<strong>belum dibuka</strong> (buka di daftar event di atas)'}. Cek foto struk (klik untuk perbesar), lalu tandai <strong>Valid</strong> atau <strong>Tidak valid</strong>. Hanya peserta valid yang ikut spin; yang tidak valid hilang dari roda di website. Pemenang jadi warna emas di roda dan tidak bisa terpilih lagi.</p>
          <div class="d-flex align-items-center gap-2 mt-2 ga-hide-rec" style="font-size:.85rem;">
            <label for="ga-min" class="mb-0">Minimal belanja 1 struk (Rp)</label>
            <input id="ga-min" type="number" min="0" step="1000" class="form-control form-control-sm" style="max-width:140px;" value="${ev.giveaway_min_purchase ?? ''}" placeholder="tanpa minimum">
            <button class="btn btn-sm btn-dark" onclick="saveGiveawayMin()">Simpan</button>
          </div>
        </div>
        <div class="d-flex gap-2 ga-hide-rec">
          <button class="btn btn-dark" onclick="toggleRecordMode(true)" title="Sembunyikan sidebar & samarkan no. telp untuk rekam layar"><i class="bi bi-record-circle me-1"></i>Mode Rekam</button>
          <button class="btn btn-light" onclick="document.getElementById('giveaway-panel').remove()">Tutup</button>
        </div>
        <button class="btn btn-light ga-show-rec" onclick="toggleRecordMode(false)"><i class="bi bi-x-lg me-1"></i>Keluar Mode Rekam</button>
      </div>
      <div class="row g-4">
        <div class="col-lg-5 text-center">
          <div style="position:relative; max-width:360px; margin:0 auto;">
            <div style="position:absolute; left:50%; top:-6px; transform:translateX(-50%); width:0; height:0; border-left:14px solid transparent; border-right:14px solid transparent; border-top:26px solid #111; z-index:1;"></div>
            <canvas id="ga-wheel" width="720" height="720" style="width:100%; height:auto; display:block;"></canvas>
          </div>
          <div class="d-flex align-items-center justify-content-center gap-2 mt-3 ga-hide-rec" style="font-size:.85rem;">
            <label for="ga-target" class="mb-0">Cari</label>
            <input id="ga-target" type="number" min="1" step="1" class="form-control form-control-sm" style="max-width:70px;" value="${localStorage.getItem('ga-target-' + id) || 1}" onchange="setGiveawayTarget(this.value)">
            <span>pemenang</span>
          </div>
          <div id="ga-progress" class="fw-semibold mt-2" style="color:#8a6d1f;"></div>
          <button class="btn btn-dark px-5 mt-2" id="ga-spin-btn" onclick="spinGiveaway()"><i class="bi bi-arrow-repeat me-1"></i> Spin</button>
          <div id="ga-winner" class="mt-3"></div>
        </div>
        <div class="col-lg-7">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <strong id="ga-count">Memuat peserta...</strong>
            <button class="btn btn-light btn-sm ga-hide-rec" onclick="loadGiveawayEntries()"><i class="bi bi-arrow-clockwise"></i> Refresh</button>
          </div>
          <div class="admin-table-wrap" style="max-height:420px; overflow:auto;"><table class="admin-table">
            <thead><tr><th>#</th><th>Nama</th><th>No. Telp</th><th>Struk</th><th>Cek struk</th><th>Instagram</th><th>Daftar</th><th></th></tr></thead>
            <tbody id="ga-tbody"></tbody>
          </table></div>
        </div>
      </div>
      <div class="ga-hide-rec mt-4 pt-3" style="border-top:1px solid var(--border);">
        <h5 class="mb-1">Video hasil undian</h5>
        <p class="text-muted mb-2" style="font-size:.85rem;">Upload rekaman layar spin (MP4/WebM, maks 50 MB). Video tampil di bagian Giveaway homepage.</p>
        <div id="ga-video"></div>
        <input type="file" id="ga-video-input" accept="video/mp4,video/webm,video/quicktime" class="form-control mt-2" style="max-width:420px;" onchange="uploadGiveawayVideo(this)">
      </div>
    </div>`));
  gaWheel = GiveawayWheel(document.getElementById('ga-wheel'));
  renderGiveawayVideo();
  document.getElementById('giveaway-panel').scrollIntoView({ behavior: 'smooth' });
  await loadGiveawayEntries();
};

window.loadGiveawayEntries = async () => {
  try {
    const { data, error } = await sb.from('giveaway_entries').select('*').eq('event_id', gaEventId).order('created_at');
    if (error) throw error;
    gaEntries = data;
  } catch (err) {
    document.getElementById('ga-count').textContent = 'Gagal memuat: ' + err.message;
    return;
  }
  // Foto struk di bucket privat: buat signed URL (1 jam) sekaligus untuk semua peserta.
  const paths = gaEntries.map(e => e.receipt_image).filter(Boolean);
  const signed = {};
  if (paths.length) {
    const { data } = await sb.storage.from('giveaway-receipts').createSignedUrls(paths, 3600);
    (data || []).forEach(s => { if (s.signedUrl) signed[s.path] = s.signedUrl; });
  }
  const st = e => e.status || 'pending';
  const valid = gaEntries.filter(e => st(e) === 'valid');
  const n = s => gaEntries.filter(e => st(e) === s).length;
  document.getElementById('ga-count').textContent =
    `${gaEntries.length} peserta: ${valid.length} valid, ${n('pending')} belum dicek, ${n('invalid')} tidak valid. ${valid.filter(e => !e.is_winner).length} ikut spin`;
  document.getElementById('ga-tbody').innerHTML = gaEntries.map((e, i) => `
    <tr${e.is_winner ? ' style="background:#FFF6DD;"' : st(e) === 'invalid' ? ' style="opacity:.5;"' : ''}>
      <td>${i + 1}</td>
      <td>${escHtml(e.name)}${e.is_winner ? ' <span class="badge bg-warning text-dark">Pemenang</span>' : ''}</td>
      <td><a class="ga-full" href="https://wa.me/${escHtml(e.phone.replace(/^\+/, '').replace(/^0/, '62'))}" target="_blank" rel="noopener">${escHtml(e.phone)}</a><span class="ga-mask">${escHtml(maskPhone(e.phone))}</span></td>
      <td>${signed[e.receipt_image]
        ? `<a href="${escHtml(signed[e.receipt_image])}" target="_blank" rel="noopener" title="Buka foto struk"><img src="${escHtml(signed[e.receipt_image])}" alt="Struk" style="width:48px;height:48px;object-fit:cover;border-radius:6px;"></a>`
        : `<span style="font-family:monospace;">${escHtml(e.receipt || '-')}</span>`}</td>
      <td style="white-space:nowrap;">
        <span class="ga-show-rec">${st(e) === 'valid' ? 'Valid' : ''}</span>
        <span class="ga-hide-rec">
          <button class="btn btn-sm ${st(e) === 'valid' ? 'btn-success' : 'btn-outline-success'}" onclick="setGiveawayStatus('${e.id}', '${st(e) === 'valid' ? 'pending' : 'valid'}')" title="Struk sesuai ketentuan"><i class="bi bi-check-lg"></i> Valid</button>
          <button class="btn btn-sm ${st(e) === 'invalid' ? 'btn-danger' : 'btn-outline-danger'}" onclick="setGiveawayStatus('${e.id}', '${st(e) === 'invalid' ? 'pending' : 'invalid'}')" title="Struk tidak sesuai ketentuan"><i class="bi bi-x-lg"></i> Tidak</button>
        </span>
      </td>
      <td><a href="https://instagram.com/${escHtml(e.instagram)}" target="_blank" rel="noopener">@${escHtml(e.instagram)}</a></td>
      <td style="white-space:nowrap; font-size:.8rem;">${new Date(e.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</td>
      <td style="white-space:nowrap;" class="ga-hide-rec">
        ${e.is_winner ? `<button class="btn-icon" onclick="setGiveawayWinner('${e.id}', false)" title="Batalkan pemenang"><i class="bi bi-arrow-counterclockwise"></i></button>` : ''}
        <button class="btn-icon btn-icon-danger" onclick="deleteGiveawayEntry('${e.id}')" title="Hapus peserta"><i class="bi bi-trash"></i></button>
      </td>
    </tr>`).join('') || '<tr><td colspan="8" class="text-center text-muted py-4">Belum ada peserta.</td></tr>';
  gaWheel.set(valid, true);
  updateGiveawayProgress();
};

// Target jumlah pemenang disimpan di browser ini saja (per event).
function giveawayTarget() { return Math.max(1, parseInt(document.getElementById('ga-target')?.value, 10) || 1); }
window.setGiveawayTarget = (v) => {
  localStorage.setItem('ga-target-' + gaEventId, Math.max(1, parseInt(v, 10) || 1));
  updateGiveawayProgress();
};
function updateGiveawayProgress() {
  const won = gaEntries.filter(e => e.is_winner).length, target = giveawayTarget();
  const done = won >= target;
  document.getElementById('ga-progress').innerHTML = done
    ? `<i class="bi bi-trophy-fill me-1"></i>Selesai: ${won} dari ${target} pemenang`
    : `Pemenang ${won} dari ${target}`;
  const btn = document.getElementById('ga-spin-btn');
  if (!gaWheel.spinning) btn.disabled = done;
}

// Klik tombol yang sudah aktif = kembali ke "belum dicek".
window.setGiveawayStatus = async (id, status) => {
  try {
    const { error } = await sb.from('giveaway_entries').update({ status }).eq('id', id);
    if (error) throw error;
    await loadGiveawayEntries();
  } catch (err) {
    showToast('Gagal simpan status: ' + err.message + ' (sudah jalankan supabase/giveaway_validasi.sql?)', 'error');
  }
};

window.saveGiveawayMin = async () => {
  const raw = document.getElementById('ga-min').value.trim();
  const min = raw === '' ? null : Math.max(0, Math.round(Number(raw)));
  if (raw !== '' && !Number.isFinite(min)) return showToast('Isi angka, contoh 50000.', 'error');
  try {
    const { error } = await sb.from('site_content').update({ giveaway_min_purchase: min }).eq('id', gaEventId);
    if (error) throw error;
    const ev = eventsAdminData.find(e => e.id === gaEventId);
    if (ev) ev.giveaway_min_purchase = min;
    showToast(min ? `Minimal belanja Rp ${min.toLocaleString('id-ID')} disimpan, tampil di form daftar.` : 'Minimal belanja dihapus.');
  } catch (err) {
    showToast('Gagal: ' + err.message + ' (sudah jalankan supabase/giveaway_validasi.sql?)', 'error');
  }
};

// 081234567890 -> 0812****7890 (dipakai saat Mode Rekam)
const maskPhone = p => p.length > 8 ? p.slice(0, 4) + '****' + p.slice(-4) : p.replace(/\d(?=\d{2})/g, '*');

// Mode Rekam: sidebar disembunyikan, no. telp disamarkan, tombol hapus/refresh/upload disembunyikan.
window.toggleRecordMode = (on) => {
  document.body.classList.toggle('ga-recording', on);
  setSidebarHidden(on);
  if (on) document.getElementById('giveaway-panel')?.scrollIntoView({ behavior: 'smooth' });
};

// Video hasil undian disimpan sebagai baris site_content id "gavideo_<eventId>" (image_url = URL video).
function renderGiveawayVideo() {
  const box = document.getElementById('ga-video');
  if (!box) return;
  const row = contentData['gavideo_' + gaEventId];
  box.innerHTML = row && row.image_url ? `
    <video src="${escHtml(row.image_url)}" controls playsinline style="width:100%; max-width:420px; border-radius:10px; display:block;"></video>
    <button class="btn btn-sm btn-outline-danger mt-2" onclick="deleteGiveawayVideo()"><i class="bi bi-trash me-1"></i>Hapus video</button>` : '<p class="text-muted mb-0" style="font-size:.85rem;">Belum ada video.</p>';
}

window.uploadGiveawayVideo = async (input) => {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 50 * 1024 * 1024) { showToast('Video maksimal 50 MB. Kompres dulu atau potong durasinya.', 'error'); input.value = ''; return; }
  const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
  const filename = `giveaway_${gaEventId}_${Date.now()}.${ext}`;
  input.disabled = true;
  showToast('Mengupload video...', 'info');
  try {
    const { error: upErr } = await sb.storage.from('site-images').upload(filename, file, { contentType: file.type || 'video/mp4' });
    if (upErr) throw upErr;
    const url = sb.storage.from('site-images').getPublicUrl(filename).data.publicUrl;
    const row = { id: 'gavideo_' + gaEventId, image_url: url, title: 'Video undian giveaway', is_active: true, updated_at: new Date().toISOString() };
    const { error } = await sb.from('site_content').upsert(row);
    if (error) throw error;
    contentData[row.id] = row;
    renderGiveawayVideo();
    showToast('Video terupload dan tampil di homepage.');
  } catch (err) {
    showToast('Upload video gagal: ' + err.message, 'error');
  } finally {
    input.disabled = false; input.value = '';
  }
};

window.deleteGiveawayVideo = async () => {
  if (!confirm('Hapus video hasil undian dari website?')) return;
  try {
    const { error } = await sb.from('site_content').delete().eq('id', 'gavideo_' + gaEventId);
    if (error) throw error;
    delete contentData['gavideo_' + gaEventId];
    renderGiveawayVideo();
    showToast('Video dihapus dari website.');
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
};

window.spinGiveaway = () => {
  const btn = document.getElementById('ga-spin-btn');
  if (gaEntries.filter(e => e.is_winner).length >= giveawayTarget()) return showToast('Jumlah pemenang sudah tercapai. Naikkan angka "Cari ... pemenang" untuk lanjut.', 'error');
  const started = gaWheel.spin(winner => { btn.disabled = false; announceGiveawayWinner(winner); });
  if (!started) { if (!gaWheel.spinning) showToast('Belum ada peserta valid yang bisa di-spin. Cek struk dulu, tandai Valid.', 'error'); return; }
  btn.disabled = true;
  document.getElementById('ga-winner').innerHTML = '';
};

// Hasil spin belum tersimpan: admin harus klik "Sahkan pemenang" (spin percobaan tidak bocor ke website).
function announceGiveawayWinner(e) {
  document.getElementById('ga-winner').innerHTML = `
    <div class="p-3 rounded-3" style="background:#FFF6DD; border:1px solid #CBA258;">
      <div style="font-size:.8rem; letter-spacing:.08em; text-transform:uppercase; color:#8a6d1f;">Hasil spin</div>
      <div style="font-size:1.5rem; font-weight:700;">${escHtml(e.name)}</div>
      <div><span class="ga-full">${escHtml(e.phone)}</span><span class="ga-mask">${escHtml(maskPhone(e.phone))}</span> &middot; @${escHtml(e.instagram)}</div>
      <div class="d-flex gap-2 justify-content-center mt-3">
        <button class="btn btn-success btn-sm" onclick="confirmGiveawayWinner('${e.id}')"><i class="bi bi-trophy me-1"></i>Sahkan pemenang</button>
        <button class="btn btn-light btn-sm" onclick="document.getElementById('ga-winner').innerHTML=''">Batal / spin ulang</button>
      </div>
    </div>`;
}

window.confirmGiveawayWinner = async (id) => {
  await setGiveawayWinner(id, true, true);
  const box = document.querySelector('#ga-winner .d-flex');
  if (box) box.outerHTML = '<div class="mt-2 fw-semibold text-success"><i class="bi bi-check-circle me-1"></i>Pemenang disahkan, tampil di website.</div>';
};

window.setGiveawayWinner = async (id, on, silent) => {
  try {
    const { error } = await sb.from('giveaway_entries').update({ is_winner: on }).eq('id', id);
    if (error) throw error;
    if (!silent) showToast(on ? 'Ditandai pemenang.' : 'Status pemenang dibatalkan.');
    await loadGiveawayEntries();
  } catch (err) {
    showToast('Gagal simpan pemenang: ' + err.message, 'error');
  }
};

window.deleteGiveawayEntry = async (id) => {
  if (!confirm('Hapus peserta ini?')) return;
  try {
    const { error } = await sb.from('giveaway_entries').delete().eq('id', id);
    if (error) throw error;
    showToast('Peserta dihapus.');
    await loadGiveawayEntries();
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message, 'error');
  }
};

// ===== Visual Merchandise / Mockup gallery per event (column site_content.gallery_urls text[]) =====
const eventGallery = {}; // { add: [url], edit: [url] }

function eventGalleryBlock(pre) {
  return `
    <div class="mt-3">
      <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Visual Merchandise / Mockup</label>
      <div id="${pre}-ev-gallery" class="d-flex flex-wrap gap-2"></div>
      <input type="file" id="${pre}-ev-gallery-input" accept="image/*" multiple style="display:none">
      <div style="font-size: 0.72rem; color: #888; margin-top: 4px;">Bisa pilih banyak gambar sekaligus.</div>
    </div>`;
}

function renderEventGallery(pre) {
  const box = document.getElementById(`${pre}-ev-gallery`);
  if (!box) return;
  const urls = eventGallery[pre] || [];
  box.innerHTML = urls.map((url, i) => `
    <div style="position:relative; width:72px; height:72px; border-radius:8px; overflow:hidden; border:1px solid #ddd;">
      <img src="${url}" alt="Mockup ${i + 1}" style="width:100%; height:100%; object-fit:cover;">
      <button type="button" title="Hapus gambar" aria-label="Hapus gambar" onclick="removeEventGalleryImage('${pre}', ${i})"
        style="position:absolute; top:2px; right:2px; width:22px; height:22px; border-radius:50%; border:none; background:rgba(0,0,0,0.6); color:#fff; line-height:1; padding:0;">&times;</button>
    </div>`).join('') + `
    <button type="button" id="${pre}-ev-gallery-add" onclick="document.getElementById('${pre}-ev-gallery-input').click()"
      style="width:72px; height:72px; border-radius:8px; border:2px dashed #ccc; background:#fafafa; color:#888; font-size:0.7rem;">
      <i class="bi bi-plus-lg d-block" style="font-size:1.1rem;"></i>Tambah
    </button>`;
}

window.removeEventGalleryImage = (pre, i) => {
  eventGallery[pre].splice(i, 1);
  renderEventGallery(pre);
};

function initEventGallery(pre, urls) {
  eventGallery[pre] = [...(urls || [])];
  renderEventGallery(pre);
  const input = document.getElementById(`${pre}-ev-gallery-input`);
  input.onchange = async (e) => {
    const files = [...e.target.files];
    input.value = '';
    if (!files.length) return;
    const addBtn = document.getElementById(`${pre}-ev-gallery-add`);
    if (addBtn) addBtn.disabled = true;
    showToast(`Mengunggah ${files.length} gambar...`, 'info');
    try {
      for (const file of files) {
        const prefix = `event_gal_${Math.random().toString(36).slice(2, 8)}`;
        eventGallery[pre].push(await uploadAndOptimizeImage(file, prefix, 1400));
        renderEventGallery(pre);
      }
      showToast('Gambar ditambahkan. Klik Simpan supaya tersimpan.');
    } catch (err) {
      showToast('Gagal upload gambar: ' + err.message, 'error');
      renderEventGallery(pre);
    }
  };
}

// Send gallery_urls only when the column exists (same guard pattern as tnc).
async function withEventGallery(payload, pre) {
  const urls = eventGallery[pre] || [];
  const check = await sb.from('site_content').select('gallery_urls').limit(1);
  if (!check.error) payload.gallery_urls = urls;
  else if (urls.length) throw new Error("Kolom 'gallery_urls' belum ada. Jalankan di Supabase SQL Editor: alter table site_content add column if not exists gallery_urls text[] not null default '{}';");
  return payload;
}

// Tambah Event Banner UI & Logic
window.showAddEventForm = () => {
  const grid = document.getElementById('events-grid');
  if (!grid) return;

  const existingForm = document.getElementById('event-form-area');
  if (existingForm) { existingForm.remove(); return; }

  const formHtml = `
    <div id="event-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--accent); background: white;">
      <h4 class="mb-3">Tambah Event Banner</h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="event-upload-area">
            <img id="event-preview" src="" class="img-preview" style="display:none; object-fit: contain; aspect-ratio: 5/4; background: #f0f0f0;">
            <div class="upload-placeholder" id="event-placeholder">
              <i class="bi bi-plus-circle"></i><p>Foto Event 1600 x 900 px</p>
            </div>
          </div>
          <input type="file" id="event-file-input" accept="image/*" style="display:none">
          ${eventGalleryBlock('add')}
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12"><input type="text" id="event-title" class="form-input" placeholder="Nama Event (misal: Beli 1 Gratis 1)"></div>
            <div class="col-12"><input type="text" id="event-badge" class="form-input" placeholder="Teks label (kosong = Event Unggulan)"></div>
            <div class="col-12"><input type="text" id="event-date" class="form-input" placeholder="Tanggal/Periode (subtitle)"></div>
            <div class="col-12"><textarea id="event-benefit" class="form-input" placeholder="Keuntungan / Deskripsi (subtitle2)" rows="2"></textarea></div>
            <div class="col-12"><textarea id="event-tnc" class="form-input" placeholder="Syarat & Ketentuan (opsional)" rows="2"></textarea></div>
            <div class="col-12 text-end mt-2">
               <button class="btn btn-light me-2" onclick="document.getElementById('event-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-event-btn" onclick="saveNewEventBanner()">Simpan Banner</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  
  grid.insertAdjacentHTML('beforebegin', formHtml);
  initEventGallery('add', []);

  const upload = document.getElementById('event-upload-area');
  const input = document.getElementById('event-file-input');
  if (upload && input) {
    upload.onclick = () => input.click();
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (file) {
        showToast('Memproses banner event...', 'info');
        const optimizedFile = await optimizeImage(file, 1350);
        pendingUploads['new_event'] = optimizedFile;
        const reader = new FileReader();
        reader.onload = (re) => {
          document.getElementById('event-preview').src = re.target.result;
          document.getElementById('event-preview').style.display = 'block';
          document.getElementById('event-placeholder').style.display = 'none';
        };
        reader.readAsDataURL(optimizedFile);
      }
    };
  }
};


// Simpan banner event baru (id auto-generate "event_<timestamp>") ke site_content.
window.saveNewEventBanner = async () => {
  if (!pendingUploads['new_event']) { showToast('Wajib memilih foto banner!', 'error'); return; }
  
  const btn = document.getElementById('submit-event-btn');
  const titleVal   = document.getElementById('event-title')?.value   || '';
  const badgeVal   = document.getElementById('event-badge')?.value.trim() || '';
  const dateVal    = document.getElementById('event-date')?.value    || '';
  const benefitVal = document.getElementById('event-benefit')?.value || '';
  const tncVal     = document.getElementById('event-tnc')?.value     || '';

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';

  try {
    const imageUrl = await uploadAndOptimizeImage(pendingUploads['new_event'], 'event', 1400);
    delete pendingUploads['new_event'];
    
    // Save to site_content table with event_ prefix
    const eventId = `event_${Date.now()}`;
    // NOTE: Kolom 'tnc' harus ditambahkan dulu di Supabase Dashboard sebelum bisa digunakan.
    // Cara: Table Editor → site_content → Add Column → name: tnc, type: text
    const insertPayload = {
      id: eventId,
      image_url: imageUrl,
      is_active: true,
      title:     titleVal    || null,
      emoji:     badgeVal    || null,
      subtitle:  dateVal     || null,
      subtitle2: benefitVal  || null,
      updated_at: new Date().toISOString()
    };
    // Hanya kirim tnc jika kolom sudah ada (hindari crash schema)
    if (tncVal) {
      try {
        const testCheck = await sb.from('site_content').select('tnc').limit(1);
        if (!testCheck.error) insertPayload.tnc = tncVal;
      } catch(e) { /* kolom belum ada, skip */ }
    }
    await withEventGallery(insertPayload, 'add');
    const { error } = await sb.from('site_content').insert(insertPayload);

    if (error) throw error;

    showToast('Event banner berhasil ditambahkan!');
    document.getElementById('event-form-area').remove();
    delete pendingUploads['new_event'];
    loadContent();
  } catch (err) {
    showToast('Gagal menambah event: ' + err.message, 'error');
  } finally {
    if(btn) { btn.disabled = false; btn.innerHTML = 'Simpan Banner'; }
  }
}

// Global expose
window.toggleEventActive = toggleEventActive;
window.deleteEvent = deleteEvent;
window.loadEventsAdmin = loadEventsAdmin;
window.renderEventsAdmin = renderEventsAdmin;

// Edit Event Logic
window.editEvent = (id) => {
  const ev = eventsAdminData.find(e => e.id === id);
  if (!ev) return;

  const existingForm = document.getElementById('edit-event-form-area');
  if (existingForm) existingForm.remove();

  const formHtml = `
    <div id="edit-event-form-area" class="drink-form-container fade-up mt-4" style="border: 2px solid var(--primary-color);">
      <h4 class="mb-3">Edit Event Banner</h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="edit-event-upload-area">
            <img id="edit-event-preview" src="${ev.image_url || ''}" class="img-preview" style="display:block; object-fit: contain; aspect-ratio: 5/4; background: #f0f0f0;">
            <div class="upload-overlay">
              <i class="bi bi-camera"></i><span>Ganti Foto</span>
            </div>
          </div>
          <input type="file" id="edit-event-file-input" accept="image/*" style="display:none">
          ${eventGalleryBlock('edit')}
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Nama Event</label>
              <input type="text" id="edit-event-title" class="form-input" placeholder="Nama Event" value="${(ev.title || '').replace(/"/g, '&quot;')}">
            </div>
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Teks Label (badge)</label>
              <input type="text" id="edit-event-badge" class="form-input" placeholder="Event Unggulan" value="${(ev.emoji || '').replace(/"/g, '&quot;')}">
            </div>
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Tanggal/Periode</label>
              <input type="text" id="edit-event-date" class="form-input" placeholder="Tanggal/Periode" value="${(ev.subtitle || '').replace(/"/g, '&quot;')}">
            </div>
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Keuntungan / Deskripsi</label>
              <textarea id="edit-event-benefit" class="form-input" placeholder="Keuntungan" rows="2">${ev.subtitle2 || ''}</textarea>
            </div>
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Syarat &amp; Ketentuan</label>
              <textarea id="edit-event-tnc" class="form-input" placeholder="Syarat & Ketentuan (opsional)" rows="2">${ev.tnc || ''}</textarea>
            </div>
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Link/URL Detail (Opsional)</label>
              <input type="url" id="edit-event-link" class="form-input" placeholder="URL Lengkap (Opsional)" value="${(ev.button_url || '').replace(/"/g, '&quot;')}">
            </div>
            <div class="col-12 text-end mt-3">
               <button class="btn btn-light me-2" onclick="document.getElementById('edit-event-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-edit-event-btn" onclick="saveEditEventBanner('${ev.id}')">
                 Simpan Perubahan
               </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  
  document.getElementById('events-view').insertBefore(createDiv(formHtml), document.getElementById('events-grid'));
  initEventGallery('edit', ev.gallery_urls);

  const upload = document.getElementById('edit-event-upload-area');
  const input = document.getElementById('edit-event-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      showToast('Memproses banner...', 'info');
      const optimizedFile = await optimizeImage(file, 1350);
      pendingUploads['edit_event'] = optimizedFile;
      
      const reader = new FileReader();
      reader.onload = (re) => {
        document.getElementById('edit-event-preview').src = re.target.result;
      };
      reader.readAsDataURL(optimizedFile);
    }
  };
  
  document.getElementById('edit-event-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Simpan hasil edit banner event (upload foto baru kalau ada, lalu upsert field-fieldnya).
window.saveEditEventBanner = async (id) => {
  const titleVal   = document.getElementById('edit-event-title')?.value   || '';
  const badgeVal   = document.getElementById('edit-event-badge')?.value.trim() || '';
  const dateVal    = document.getElementById('edit-event-date')?.value    || '';
  const benefitVal = document.getElementById('edit-event-benefit')?.value || '';
  const tncVal     = document.getElementById('edit-event-tnc')?.value     || '';
  const linkVal    = document.getElementById('edit-event-link')?.value    || '';

  const btn = document.getElementById('submit-edit-event-btn');
  if (!btn) return;
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Mengupdate...';

  try {
    const ev = eventsAdminData.find(e => e.id === id);
    if (!ev) throw new Error('Data event tidak ditemukan, coba refresh halaman.');
    let imageUrl = ev.image_url;

    if (pendingUploads['edit_event']) {
      imageUrl = await uploadAndOptimizeImage(pendingUploads['edit_event'], 'event', 1400);
      delete pendingUploads['edit_event'];
    }

    // NOTE: Kolom 'tnc' harus ditambahkan dulu di Supabase Dashboard sebelum bisa digunakan.
    const updatePayload = {
      title:      titleVal   || null,
      emoji:      badgeVal   || null,
      subtitle:   dateVal    || null,
      subtitle2:  benefitVal || null,
      button_url: linkVal    || null,
      image_url:  imageUrl,
      updated_at: new Date().toISOString()
    };
    // Hanya kirim tnc jika ada isinya (hindari crash schema jika kolom belum ada)
    if (tncVal) {
      try {
        const testCheck = await sb.from('site_content').select('tnc').limit(1);
        if (!testCheck.error) updatePayload.tnc = tncVal;
      } catch(e) { /* kolom belum ada, skip */ }
    }
    await withEventGallery(updatePayload, 'edit');
    const { error } = await sb.from('site_content').update(updatePayload).eq('id', id);

    if (error) throw error;

    showToast('Event berhasil diperbarui!');
    document.getElementById('edit-event-form-area').remove();
    delete pendingUploads['edit_event'];
    loadContent();
  } catch (err) {
    showToast('Gagal mengubah event: ' + err.message, 'error');
  } finally {
    if(btn) {
      btn.disabled = false;
      btn.innerHTML = 'Simpan Perubahan';
    }
  }
};

// ===== NEWS MANAGEMENT (DATA FROM site_content) =====

function loadNewsAdmin() {
  // Data is now pre-loaded by loadContent()
  renderNewsAdmin();
}

// Render kartu-kartu berita ke grid.
function renderNewsAdmin() {
  const grid = document.getElementById('news-grid');
  if (!grid) return;

  if (newsAdminData.length === 0) {
    grid.innerHTML = `<div class="col-12 text-center py-5 text-muted"><p>Belum ada berita di site_content. Klik "Tambah Berita".</p></div>`;
    return;
  }

  grid.innerHTML = newsAdminData.map(n => `
    <div class="drink-admin-card section-card-v2" id="news-card-${n.id}">
      ${n.image_url ? `<div class="section-card-v2-imgwrap" onclick="editNews('${n.id}')" title="Klik untuk edit"><img src="${n.image_url}" class="drink-admin-img" alt="" loading="lazy" style="width:100%;height:auto;display:block;border-radius:10px;"></div>` : ''}
      <div class="drink-admin-body">
        <div class="section-card-v2-name">${n.title || '(Tanpa Judul)'}</div>
        <label class="admin-switch" title="Headline = tampil paling depan di carousel Informasi Terbaru">
          <input type="checkbox" ${n.button_text === 'HEADLINE' ? 'checked' : ''} onchange="toggleNewsHeadline('${n.id}', this.checked)">
          <span class="admin-switch__track"></span>
          <span>Tampil paling depan</span>
        </label>
        <div class="section-card-v2-row">
          <span class="section-card-v2-badge ${n.is_active !== false ? 'is-active' : 'is-off'}">${n.is_active !== false ? 'Aktif' : 'Off'}</span>
          <button class="btn-icon" onclick="editNews('${n.id}')" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon" onclick="toggleNewsActive('${n.id}', ${n.is_active === false})" title="${n.is_active !== false ? 'Matikan' : 'Aktifkan'}">
            <i class="bi ${n.is_active !== false ? 'bi-eye-slash' : 'bi-eye'}"></i>
          </button>
          <button class="btn-icon btn-icon-danger" onclick="deleteNews('${n.id}')" title="Hapus"><i class="bi bi-trash"></i></button>
        </div>
      </div>
    </div>
  `).join('');
}

// Aktif/nonaktifin satu berita.
async function toggleNewsActive(id, state) {
  try {
    const { error } = await sb.from('site_content').update({ is_active: state }).eq('id', id);
    if (error) throw error;
    showToast('Status berita diperbarui');
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
}

// Hapus satu berita secara permanen dari DB.
async function deleteNews(id) {
  if (!confirm('Hapus berita ini dari site_content?')) return;
  try {
    const { data, error } = await sb.from('site_content').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel site_content Supabase Anda.');
    }
    showToast('Berita dihapus.');
    loadContent();
  } catch (err) {
    showToast('Gagal menghapus: ' + err.message, 'error');
  }
}

// Tambah Berita UI & Logic. Foto opsional - beda dari Event yang wajib foto.
window.showAddNewsForm = () => {
  const grid = document.getElementById('news-grid');
  if (!grid) return;

  const existingForm = document.getElementById('news-form-area');
  if (existingForm) { existingForm.remove(); return; }

  const formHtml = `
    <div id="news-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--accent); background: white;">
      <h4 class="mb-3">Tambah Berita</h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="news-upload-area">
            <img id="news-preview" src="" class="img-preview" style="display:none; object-fit: cover; aspect-ratio: 4/3;">
            <div class="upload-placeholder" id="news-placeholder">
              <i class="bi bi-plus-circle"></i><p>Pilih Foto (opsional)</p>
            </div>
          </div>
          <input type="file" id="news-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12"><input type="text" id="news-title" class="form-input" placeholder="Judul Berita (misal: Lowongan Kerja Outlet Sanur)"></div>
            <div class="col-12"><textarea id="news-body" class="form-input" placeholder="Isi Berita" rows="4"></textarea></div>
            <div class="col-12 text-end mt-2">
               <button class="btn btn-light me-2" onclick="document.getElementById('news-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-news-btn" onclick="saveNewNews()">Simpan Berita</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  grid.insertAdjacentHTML('beforebegin', formHtml);

  const upload = document.getElementById('news-upload-area');
  const input = document.getElementById('news-file-input');
  if (upload && input) {
    upload.onclick = () => input.click();
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (file) {
        showToast('Memproses foto...', 'info');
        const optimizedFile = await optimizeImage(file, 1200);
        pendingUploads['new_news'] = optimizedFile;
        const reader = new FileReader();
        reader.onload = (re) => {
          document.getElementById('news-preview').src = re.target.result;
          document.getElementById('news-preview').style.display = 'block';
          document.getElementById('news-placeholder').style.display = 'none';
        };
        reader.readAsDataURL(optimizedFile);
      }
    };
  }
};

// Simpan berita baru (id auto-generate "news_<timestamp>") ke site_content. Foto opsional.
window.saveNewNews = async () => {
  const btn = document.getElementById('submit-news-btn');
  const titleVal = document.getElementById('news-title')?.value || '';
  const bodyVal  = document.getElementById('news-body')?.value  || '';

  if (!titleVal.trim()) { showToast('Judul berita wajib diisi!', 'error'); return; }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';

  try {
    let imageUrl = null;
    if (pendingUploads['new_news']) {
      imageUrl = await uploadAndOptimizeImage(pendingUploads['new_news'], 'news', 1200);
      delete pendingUploads['new_news'];
    }

    const newsId = `news_${Date.now()}`;
    const { error } = await sb.from('site_content').insert({
      id: newsId,
      image_url: imageUrl,
      is_active: true,
      title: titleVal,
      subtitle: bodyVal || null,
      updated_at: new Date().toISOString()
    });

    if (error) throw error;

    showToast('Berita berhasil ditambahkan!');
    document.getElementById('news-form-area').remove();
    delete pendingUploads['new_news'];
    loadContent();
  } catch (err) {
    showToast('Gagal menambah berita: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = 'Simpan Berita'; }
  }
};

// Global expose
window.toggleNewsActive = toggleNewsActive;
// Switch Headline: berita yang di-ON tampil lengkap di homepage (boleh lebih dari satu).
window.toggleNewsHeadline = async (id, on) => {
  try {
    const { error } = await sb.from('site_content').update({ button_text: on ? 'HEADLINE' : null }).eq('id', id);
    if (error) throw error;
    const n = newsAdminData.find(x => x.id === id);
    if (n) n.button_text = on ? 'HEADLINE' : null;
    showToast(on ? 'Dijadikan headline.' : 'Headline dimatikan.');
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
    renderNewsAdmin();
  }
};

window.deleteNews = deleteNews;
window.loadNewsAdmin = loadNewsAdmin;
window.renderNewsAdmin = renderNewsAdmin;

// Tampilin form edit buat satu berita (isi field dari data yang ada). Foto opsional.
window.editNews = (id) => {
  const n = newsAdminData.find(x => x.id === id);
  if (!n) return;

  const existingForm = document.getElementById('edit-news-form-area');
  if (existingForm) existingForm.remove();

  const formHtml = `
    <div id="edit-news-form-area" class="drink-form-container fade-up mt-4" style="border: 2px solid var(--primary-color);">
      <h4 class="mb-3">Edit Berita</h4>
      <div class="row g-3">
        <div class="col-md-4">
          <div class="upload-area" id="edit-news-upload-area">
            <img id="edit-news-preview" src="${n.image_url || ''}" class="img-preview" style="display:${n.image_url ? 'block' : 'none'}; object-fit: cover; aspect-ratio: 4/3;">
            <div class="upload-placeholder" id="edit-news-placeholder" style="display:${n.image_url ? 'none' : 'flex'}">
              <i class="bi bi-plus-circle"></i><p>Pilih Foto (opsional)</p>
            </div>
            <div class="upload-overlay">
              <i class="bi bi-camera"></i><span>Ganti Foto</span>
            </div>
          </div>
          <input type="file" id="edit-news-file-input" accept="image/*" style="display:none">
        </div>
        <div class="col-md-8">
          <div class="row g-2">
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Judul Berita</label>
              <input type="text" id="edit-news-title" class="form-input" value="${(n.title || '').replace(/"/g, '&quot;')}">
            </div>
            <div class="col-12">
              <label class="form-label mb-1" style="font-size: 0.8rem; color: #666;">Isi Berita</label>
              <textarea id="edit-news-body" class="form-input" rows="4">${n.subtitle || ''}</textarea>
            </div>
            <div class="col-12 text-end mt-3">
               <button class="btn btn-light me-2" onclick="document.getElementById('edit-news-form-area').remove()">Batal</button>
               <button class="btn btn-dark px-4" id="submit-edit-news-btn" onclick="saveEditNewsItem('${n.id}')">Simpan Perubahan</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('news-view').insertBefore(createDiv(formHtml), document.getElementById('news-grid'));

  const upload = document.getElementById('edit-news-upload-area');
  const input = document.getElementById('edit-news-file-input');
  upload.onclick = () => input.click();
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      showToast('Memproses foto...', 'info');
      const optimizedFile = await optimizeImage(file, 1200);
      pendingUploads['edit_news'] = optimizedFile;

      const reader = new FileReader();
      reader.onload = (re) => {
        document.getElementById('edit-news-preview').src = re.target.result;
        document.getElementById('edit-news-preview').style.display = 'block';
        document.getElementById('edit-news-placeholder').style.display = 'none';
      };
      reader.readAsDataURL(optimizedFile);
    }
  };

  document.getElementById('edit-news-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Simpan hasil edit berita (upload foto baru kalau ada, lalu update field-fieldnya).
window.saveEditNewsItem = async (id) => {
  const titleVal = document.getElementById('edit-news-title')?.value || '';
  const bodyVal  = document.getElementById('edit-news-body')?.value  || '';

  const btn = document.getElementById('submit-edit-news-btn');
  if (!btn) return;
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Mengupdate...';

  try {
    const n = newsAdminData.find(x => x.id === id);
    if (!n) throw new Error('Data berita tidak ditemukan, coba refresh halaman.');
    let imageUrl = n.image_url;

    if (pendingUploads['edit_news']) {
      imageUrl = await uploadAndOptimizeImage(pendingUploads['edit_news'], 'news', 1200);
      delete pendingUploads['edit_news'];
    }

    const { error } = await sb.from('site_content').update({
      title: titleVal || null,
      subtitle: bodyVal || null,
      image_url: imageUrl,
      updated_at: new Date().toISOString()
    }).eq('id', id);

    if (error) throw error;

    showToast('Berita berhasil diperbarui!');
    document.getElementById('edit-news-form-area').remove();
    delete pendingUploads['edit_news'];
    loadContent();
  } catch (err) {
    showToast('Gagal mengubah berita: ' + err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = 'Simpan Perubahan';
    }
  }
};

// ===== FAQ MANAGEMENT (DATA FROM site_content) =====

function loadFaqAdmin() {
  // Data is now pre-loaded by loadContent() in Master Loader
  renderFaqAdmin();
}

// Render kartu-kartu FAQ ke grid.
function renderFaqAdmin() {
  const grid = document.getElementById('faq-grid');
  if(!grid) return;
  
  if (faqAdminData.length === 0) {
    grid.innerHTML = `
      <div class="col-12 text-center py-5">
        <div class="p-4 rounded-4" style="background:#e8f4fd; border:2px dashed #0d6efd; max-width:620px; margin:0 auto;">
          <h5 class="fw-bold mb-2 text-primary"><i class="bi bi-cloud-arrow-down-fill me-2"></i>Belum Ada FAQ di Database Supabase</h5>
          <p class="text-muted small mb-4">Website saat ini menampilkan 4 FAQ default (Kemitraan, Karir, Kualitas Minuman, Kontak Email). Klik tombol di bawah ini untuk menyalin keempat FAQ tersebut ke Supabase Anda sehingga siap diedit!</p>
          <button class="btn btn-primary px-4 py-2 fw-bold shadow-sm" id="btn-seed-faq" onclick="seedDefaultFaqs()">
            <i class="bi bi-cloud-download me-2"></i>Import 4 FAQ Bawaan Website ke Supabase
          </button>
        </div>
      </div>`;
    return;
  }

  // Urutan sama dengan halaman FAQ di website (id ascending).
  faqAdminData.sort((a, b) => a.id.localeCompare(b.id));
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const last = faqAdminData.length - 1;

  // Editor inline: pertanyaan & jawaban langsung diedit di kartu, tersimpan otomatis saat kolom ditinggalkan.
  grid.innerHTML = faqAdminData.map((f, i) => `
    <div class="faq-edit-card ${f.is_active ? '' : 'is-off'}">
      <div class="faq-edit-head">
        <button class="btn-icon" onclick="moveFaq(${i}, -1)" title="Naikkan" ${i === 0 ? 'disabled' : ''}><i class="bi bi-caret-up-fill"></i></button>
        <span class="faq-edit-num">#${i + 1}</span>
        <button class="btn-icon" onclick="moveFaq(${i}, 1)" title="Turunkan" ${i === last ? 'disabled' : ''}><i class="bi bi-caret-down-fill"></i></button>
        <span style="flex:1"></span>
        <button class="btn-icon ${f.is_active ? '' : 'text-danger'}" onclick="toggleFaqActiveAdmin('${f.id}', ${!f.is_active})" title="${f.is_active ? 'Tampil di website — klik untuk sembunyikan' : 'Disembunyikan — klik untuk tampilkan'}">
          <i class="bi ${f.is_active ? 'bi-eye' : 'bi-eye-slash'}"></i>
        </button>
        <button class="btn-icon btn-icon-danger" onclick="deleteFaqAdmin('${f.id}')" title="Hapus"><i class="bi bi-trash"></i></button>
      </div>
      <label class="faq-edit-label">Pertanyaan</label>
      <input type="text" class="form-input" value="${esc(f.title)}" onchange="saveFaqField('${f.id}', 'title', this.value)">
      <label class="faq-edit-label">Jawaban</label>
      <textarea class="form-input" rows="3" onchange="saveFaqField('${f.id}', 'subtitle', this.value)">${esc((f.subtitle || '').replace(/\\n/g, '\n'))}</textarea>
      <label class="faq-edit-label">Foto (opsional, landscape 1600x1000px)</label>
      <div class="faq-edit-photo">
        ${f.image_url ? `<img src="${esc(f.image_url)}" alt="">` : `<span class="faq-edit-nophoto">Belum ada foto, di website pakai gambar gelas bawaan.</span>`}
        <label class="btn btn-light btn-sm mb-0">${f.image_url ? 'Ganti foto' : 'Pilih foto'}<input type="file" accept="image/*" hidden onchange="uploadFaqImage('${f.id}', this)"></label>
        ${f.image_url ? `<button class="btn btn-light btn-sm" onclick="removeFaqImage('${f.id}')">Hapus foto</button>` : ''}
      </div>
    </div>
  `).join('');
}

// Simpan satu kolom FAQ (dipanggil saat input/textarea berubah lalu ditinggalkan).
// Upload / hapus foto FAQ (tampil di panel kanan halaman FAQ).
window.uploadFaqImage = async (id, input) => {
  const file = input.files && input.files[0];
  if (!file) return;
  showToast('Mengunggah foto...', 'info');
  try {
    const url = await uploadAndOptimizeImage(file, 'faq', 1600);
    await saveFaqField(id, 'image_url', url);
    renderFaqAdmin();
  } catch (err) {
    showToast('Gagal unggah: ' + err.message, 'error');
  }
};
window.removeFaqImage = async (id) => {
  if (!confirm('Hapus foto FAQ ini?')) return;
  await saveFaqField(id, 'image_url', null);
  renderFaqAdmin();
};

window.saveFaqField = async (id, field, value) => {
  try {
    const { error } = await sb.from('site_content').update({ [field]: value, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
    const f = faqAdminData.find(x => x.id === id);
    if (f) f[field] = value;
    showToast('FAQ tersimpan.');
  } catch (err) {
    showToast('Gagal simpan: ' + err.message, 'error');
  }
};

// Naik/turunkan FAQ: urutan ikut id, jadi isi dua baris yang bertetangga ditukar (id tetap).
window.moveFaq = async (i, dir) => {
  const a = faqAdminData[i], b = faqAdminData[i + dir];
  if (!a || !b) return;
  const pick = r => ({ title: r.title, subtitle: r.subtitle, is_active: r.is_active });
  const now = new Date().toISOString();
  try {
    const { error } = await sb.from('site_content').upsert([
      { id: a.id, ...pick(b), updated_at: now },
      { id: b.id, ...pick(a), updated_at: now },
    ]);
    if (error) throw error;
    loadContent();
  } catch (err) {
    showToast('Gagal pindah urutan: ' + err.message, 'error');
  }
};

window.seedDefaultFaqs = async () => {
  const btn = document.getElementById('btn-seed-faq');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="bi bi-arrow-repeat spin me-2"></i>Mengimpor ke Supabase...';
  }
  showToast('Sedang mengimpor 4 FAQ default ke database...', 'info');

  const defaultFaqs = [
    {
      id: 'faq_1_kemitraan',
      title: 'Apakah Teiko membuka kemitraan atau franchise?',
      subtitle: 'Saat ini kami belum membuka sistem kemitraan (franchise). Seluruh outlet Teiko dikelola langsung oleh tim manajemen pusat untuk menjaga kualitas dan cita rasa terbaik. Informasi resmi mengenai pembukaan kemitraan di masa mendatang hanya akan diumumkan melalui kanal resmi Teiko.',
      is_active: true,
      updated_at: new Date().toISOString()
    },
    {
      id: 'faq_2_karir',
      title: 'Bagaimana cara melamar pekerjaan atau bergabung dengan tim Teiko?',
      subtitle: 'Kami terus mencari talenta dan pekerja bersemangat untuk bergabung bersama keluarga besar Teiko! Kamu bisa mengirimkan CV dan surat lamaran terbaru kamu melalui email resmi kami ke support@teiko.co.id dengan subjek lamaran kerja.',
      is_active: true,
      updated_at: new Date().toISOString()
    },
    {
      id: 'faq_3_kualitas',
      title: 'Apakah seluruh minuman di Teiko menggunakan bahan segar dan berkualitas?',
      subtitle: 'Tentu! Setiap minuman teh, kopi, dan krim spesial di Teiko diracik menggunakan daun teh asli pilihan, biji kopi premium, serta susu dan bahan alami berkualitas tinggi.',
      is_active: true,
      updated_at: new Date().toISOString()
    },
    {
      id: 'faq_4_email',
      title: 'Bagaimana cara menghubungi kontak resmi email Teiko sesuai keperluan?',
      subtitle: 'Kami memiliki 3 alamat email resmi sesuai fungsinya:\\n• info@teiko.co.id : untuk informasi Broadcast & Media.\\n• support@teiko.co.id : untuk proses Hiring, lowongan kerja & pengiriman CV.\\n• sales@teiko.co.id : untuk komunikasi dengan distributor/reseller terkait stok, harga, atau promo.',
      is_active: true,
      updated_at: new Date().toISOString()
    }
  ];

  try {
    const { error } = await sb.from('site_content').upsert(defaultFaqs);
    if (error) throw error;
    showToast('4 FAQ Bawaan berhasil diimpor ke Supabase! Sekarang siap diedit.', 'success');
    await loadContent();
  } catch (err) {
    showToast('Gagal mengimpor FAQ: ' + err.message, 'error');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="bi bi-cloud-download me-2"></i>Coba Import Lagi';
    }
  }
};

// Tambah FAQ UI
window.showAddFaqForm = () => {
  const existingForm = document.getElementById('faq-form-area');
  if (existingForm) { existingForm.remove(); return; }

  const formHtml = `
    <div id="faq-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--primary-color);">
      <h4 class="mb-3">Tambah FAQ Baru</h4>
      <div class="row g-3">
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Pertanyaan</label>
          <input type="text" id="faq-q" class="form-input" placeholder="Apa itu Teiko?">
        </div>
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Jawaban</label>
          <textarea id="faq-a" class="form-input" placeholder="Masukkan jawaban di sini..." rows="3"></textarea>
        </div>
        <div class="col-12 text-end mt-2">
           <button class="btn btn-light me-2" onclick="document.getElementById('faq-form-area').remove()">Batal</button>
           <button class="btn btn-dark px-4" id="submit-faq-btn" onclick="saveNewFaq()">Simpan FAQ</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('faq-view').insertBefore(createDiv(formHtml), document.getElementById('faq-grid'));
};

// Simpan FAQ baru (id auto-generate "faq_<timestamp>") ke site_content.
window.saveNewFaq = async () => {
  const q = document.getElementById('faq-q').value;
  const a = document.getElementById('faq-a').value;
  if(!q || !a) { showToast('Pertanyaan & Jawaban wajib diisi!', 'error'); return; }

  const btn = document.getElementById('submit-faq-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';

  try {
    const { error } = await sb.from('site_content').insert({
      id: `faq_${Date.now()}`,
      title: q,
      subtitle: a,
      is_active: true,
      updated_at: new Date().toISOString()
    });
    if (error) throw error;
    showToast('FAQ berhasil ditambahkan!');
    document.getElementById('faq-form-area').remove();
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    if(btn) { btn.disabled = false; btn.innerHTML = 'Simpan FAQ'; }
  }
};

// Tampilin form edit buat satu FAQ (isi field dari data yang ada).
window.editFaq = (id) => {
  const f = faqAdminData.find(x => x.id === id);
  if (!f) return;

  const existingForm = document.getElementById('edit-faq-form-area');
  if (existingForm) existingForm.remove();

  const formHtml = `
    <div id="edit-faq-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--primary-color);">
      <h4 class="mb-3">Edit FAQ</h4>
      <div class="row g-3">
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Pertanyaan</label>
          <input type="text" id="edit-faq-q" class="form-input" value="${f.title}">
        </div>
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Jawaban</label>
          <textarea id="edit-faq-a" class="form-input" rows="3">${f.subtitle || ''}</textarea>
        </div>
        <div class="col-12 text-end mt-2">
           <button class="btn btn-light me-2" onclick="document.getElementById('edit-faq-form-area').remove()">Batal</button>
           <button class="btn btn-dark px-4" id="submit-edit-faq-btn" onclick="saveEditFaq('${f.id}')">Update FAQ</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('faq-view').insertBefore(createDiv(formHtml), document.getElementById('faq-grid'));
  document.getElementById('edit-faq-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Simpan hasil edit FAQ (pertanyaan & jawaban).
window.saveEditFaq = async (id) => {
  const q = document.getElementById('edit-faq-q').value;
  const a = document.getElementById('edit-faq-a').value;
  const btn = document.getElementById('submit-edit-faq-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Updating...';

  try {
    const { error } = await sb.from('site_content').update({
      title: q,
      subtitle: a,
      updated_at: new Date().toISOString()
    }).eq('id', id);
    if (error) throw error;
    showToast('FAQ diperbarui!');
    document.getElementById('edit-faq-form-area').remove();
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    if(btn) { btn.disabled = false; btn.innerHTML = 'Update FAQ'; }
  }
};

// Aktif/nonaktifin satu FAQ.
window.toggleFaqActiveAdmin = async (id, state) => {
  try {
    const { error } = await sb.from('site_content').update({ is_active: state }).eq('id', id);
    if (error) throw error;
    showToast('Status FAQ diperbarui.');
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
};

// Hapus satu FAQ secara permanen dari DB.
window.deleteFaqAdmin = async (id) => {
  if (!confirm('Hapus FAQ ini secara permanen?')) return;
  try {
    const { data, error } = await sb.from('site_content').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel site_content Supabase Anda.');
    }
    showToast('FAQ telah dihapus.');
    loadContent();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
};

// ===== OUTLET MANAGEMENT (tabel `outlets` sendiri, dipakai outlet.html) =====
// 10 outlet awal yang sebelumnya hardcode di outlet.html - dipakai tombol
// "Import Outlet Bawaan" kalau tabel outlets masih kosong.
const DEFAULT_OUTLETS = [
  { name: 'Teiko Dukuh Sari', region: 'Denpasar Selatan', address: 'Kawasan Sesetan / Dukuh Sari, Denpasar Selatan. Suasana santai dan nyaman untuk nongkrong bersama teman.', lat: -8.6954097, lng: 115.2147496, maps_url: 'https://maps.app.goo.gl/Yo5a6RSY87gFaoKL6' },
  { name: 'Teiko Pendidikan', region: 'Denpasar Selatan', address: 'Jl. Pendidikan, Denpasar Selatan. Berada dekat area kampus, destinasi favorit mahasiswa untuk nugas & bersantai.', lat: -8.7021815, lng: 115.2290236, maps_url: 'https://maps.app.goo.gl/XQzCqaq9a6Z2AAJcA' },
  { name: 'Teiko Pulau Enggano', region: 'Denpasar Selatan', address: 'Jl. Pulau Enggano, Pemogan, Denpasar Selatan, Kota Denpasar, Bali 80221. Konsep modern & hangat untuk kumpul bareng keluarga maupun rekan kerja.', lat: -8.6866606, lng: 115.2000703, maps_url: 'https://www.google.com/maps/search/?api=1&query=-8.6866606,115.2000703' },
  { name: 'Teiko Sidakarya', region: 'Denpasar Selatan', address: 'Outlet dengan nuansa minimalis & nyaman.', lat: -8.7017229, lng: 115.2302853, maps_url: 'https://maps.app.goo.gl/3hVmAG1hGNhmHDje6' },
  { name: 'Teiko Palapa', region: 'Denpasar Selatan', address: 'Jl. Palapa, Denpasar Selatan. Tempat yang cocok untuk nongkrong sore dan menikmati aneka minuman manis khas Teiko.', lat: -8.7027368, lng: 115.2233252, maps_url: 'https://maps.app.goo.gl/GjTQf66dA7GSTnV19' },
  { name: 'Teiko Ceningan Sari', region: 'Denpasar Selatan', address: 'Jl. Ceningan Sari, Sesetan, Denpasar Selatan. Outlet strategis dengan pelayanan cepat bersahabat untuk take-away maupun dine-in.', lat: -8.69864, lng: 115.2206848, maps_url: 'https://www.google.com/maps/place/Te.Ko+Ceningan+Sari/@-8.69864,115.2206848,17z' },
  { name: 'Teiko Tukad Balian (Renon)', region: 'Denpasar Timur', address: 'Jl. Tukad Balian, Renon, Denpasar Timur. Berada di kawasan pusat pemerintahan Renon, nyaman untuk hangout atau meeting santai.', lat: -8.6785534, lng: 115.2422921, maps_url: 'https://maps.app.goo.gl/CvFMCLUoZF9aKAh3A' },
  { name: 'Teiko Waturenggong', region: 'Denpasar Selatan', address: 'Jl. Waturenggong, Panjer, Denpasar Selatan. Outlet dengan vibes modern di tengah kota, ideal untuk rehat setelah beraktivitas.', lat: -8.6778718, lng: 115.218813, maps_url: 'https://maps.app.goo.gl/Yi7sVg1kL6k3sp9fA' },
  { name: 'Teiko Merta Jati', region: 'Denpasar Selatan', address: 'Jl. Merta Jati, Denpasar Selatan. Pilihan tepat untuk menikmati teh dan kopi segar berkualitas dengan harga terjangkau.', lat: -8.7006334, lng: 115.2271831, maps_url: 'https://maps.app.goo.gl/PmDBFzmLJN8dFi6A6' },
  { name: 'Teiko Pemogan', region: 'Denpasar Selatan', address: 'Kawasan Pemogan, Denpasar Selatan. Outlet terbaru dengan menu terlengkap & suasana fresh untuk semua kalangan.', lat: -8.71182, lng: 115.20521, maps_url: 'https://maps.app.goo.gl/txsQs4K5nUt3HD8D9' }
];

// Ambil semua baris tabel outlets, urut sort_order.
async function loadOutletsAdmin() {
  const grid = document.getElementById('outlets-grid');
  if (!grid) return;
  grid.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Memuat daftar outlet...</p></div>`;
  try {
    const { data, error } = await sb.from('outlets').select('*').order('sort_order', { ascending: true });
    if (error) throw error;
    outletsAdminData = data || [];
    renderOutletsAdmin();
  } catch (err) {
    grid.innerHTML = `<div class="loading-state" style="color:#e74c3c;"><p>Gagal memuat: ${err.message}</p><p class="small text-muted">Pastikan tabel <code>outlets</code> sudah dibuat di Supabase.</p></div>`;
  }
}

// Render kartu-kartu outlet ke grid.
function renderOutletsAdmin() {
  const grid = document.getElementById('outlets-grid');
  if (!grid) return;

  if (outletsAdminData.length === 0) {
    grid.innerHTML = `
      <div class="col-12 text-center py-5">
        <div class="p-4 rounded-4" style="background:#e8f4fd; border:2px dashed #0d6efd; max-width:620px; margin:0 auto;">
          <h5 class="fw-bold mb-2 text-primary"><i class="bi bi-cloud-arrow-down-fill me-2"></i>Belum Ada Outlet di Database</h5>
          <p class="text-muted small mb-4">Klik tombol di bawah untuk mengimpor 10 outlet yang sebelumnya sudah tampil di halaman Outlet, supaya siap diedit lewat sini.</p>
          <button class="btn btn-primary px-4 py-2 fw-bold shadow-sm" id="btn-seed-outlets" onclick="seedDefaultOutlets()">
            <i class="bi bi-cloud-download me-2"></i>Import 10 Outlet Bawaan
          </button>
        </div>
      </div>`;
    return;
  }

  const rows = outletsAdminData.map(o => `
    <tr>
      <td><span class="admin-table-product" onclick="editOutlet('${o.id}')" title="Klik untuk edit">${o.name}</span></td>
      <td><span class="admin-pill">${o.region || '-'}</span></td>
      <td class="admin-table-sub"><span class="line-clamp-2">${o.address || '-'}</span></td>
      <td><span class="admin-pill ${o.is_active ? 'is-on' : 'is-off'}">${o.is_active ? 'Aktif' : 'Off'}</span></td>
      <td><div class="drink-admin-actions">
        <button class="btn-icon" onclick="editOutlet('${o.id}')" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon" onclick="toggleOutletActiveAdmin('${o.id}', ${!o.is_active})" title="${o.is_active ? 'Matikan' : 'Aktifkan'}">
          <i class="bi ${o.is_active ? 'bi-eye-slash' : 'bi-eye'}"></i>
        </button>
        <button class="btn-icon btn-icon-danger" onclick="deleteOutletAdmin('${o.id}')" title="Hapus"><i class="bi bi-trash"></i></button>
      </div></td>
    </tr>`).join('');

  grid.innerHTML = `
    <div class="admin-table-wrap"><table class="admin-table">
      <thead><tr><th>Outlet</th><th>Wilayah</th><th>Alamat</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

window.seedDefaultOutlets = async () => {
  const btn = document.getElementById('btn-seed-outlets');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="bi bi-arrow-repeat spin me-2"></i>Mengimpor...';
  }
  try {
    const now = new Date().toISOString();
    const rows = DEFAULT_OUTLETS.map((o, i) => ({
      id: `outlet_${Date.now()}_${i}`,
      name: o.name,
      region: o.region,
      address: o.address,
      lat: o.lat,
      lng: o.lng,
      maps_url: o.maps_url,
      sort_order: i,
      is_active: true,
      updated_at: now
    }));
    const { error } = await sb.from('outlets').insert(rows);
    if (error) throw error;
    showToast('10 outlet bawaan berhasil diimpor!', 'success');
    loadOutletsAdmin();
  } catch (err) {
    showToast('Gagal mengimpor: ' + err.message, 'error');
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-cloud-download me-2"></i>Coba Import Lagi'; }
  }
};

// Form tambah outlet baru.
window.showAddOutletForm = () => {
  const existingForm = document.getElementById('outlet-form-area');
  if (existingForm) { existingForm.remove(); return; }

  const formHtml = `
    <div id="outlet-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--primary-color);">
      <h4 class="mb-3">Tambah Outlet Baru</h4>
      <div class="row g-3">
        <div class="col-md-6">
          <label class="form-label small text-muted mb-1">Nama Outlet</label>
          <input type="text" id="outlet-name" class="form-input" placeholder="Teiko Nama Jalan">
        </div>
        <div class="col-md-6">
          <label class="form-label small text-muted mb-1">Wilayah / Region</label>
          <input type="text" id="outlet-region" class="form-input" list="outlet-region-list" placeholder="Denpasar Selatan">
          <datalist id="outlet-region-list">${getOutletRegionOptions()}</datalist>
        </div>
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Alamat / Deskripsi Singkat</label>
          <textarea id="outlet-address" class="form-input" placeholder="Jl. Contoh No.1, Denpasar." rows="2"></textarea>
        </div>
        <div class="col-md-4">
          <label class="form-label small text-muted mb-1">Latitude</label>
          <input type="text" id="outlet-lat" class="form-input" placeholder="-8.6954097">
        </div>
        <div class="col-md-4">
          <label class="form-label small text-muted mb-1">Longitude</label>
          <input type="text" id="outlet-lng" class="form-input" placeholder="115.2147496">
        </div>
        <div class="col-md-4">
          <label class="form-label small text-muted mb-1">Urutan Tampil</label>
          <input type="number" id="outlet-sort" class="form-input" value="${outletsAdminData.length}">
        </div>
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Link Google Maps (opsional, auto-generate dari lat/lng kalau kosong)</label>
          <input type="text" id="outlet-url" class="form-input" placeholder="https://maps.app.goo.gl/...">
        </div>
        <div class="col-12 text-end mt-2">
           <button class="btn btn-light me-2" onclick="document.getElementById('outlet-form-area').remove()">Batal</button>
           <button class="btn btn-dark px-4" id="submit-outlet-btn" onclick="saveNewOutlet()">Simpan Outlet</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('outlets-view').insertBefore(createDiv(formHtml), document.getElementById('outlets-grid'));
  document.getElementById('outlet-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Kumpulin region yang udah pernah dipakai buat autocomplete <datalist>.
function getOutletRegionOptions() {
  const regions = [...new Set(outletsAdminData.map(o => o.region).filter(Boolean))];
  return regions.map(r => `<option value="${r}"></option>`).join('');
}

// Validasi lat/lng, kembaliin angka atau null kalau gak valid.
function parseCoord(value) {
  const n = parseFloat(value);
  return isNaN(n) ? null : n;
}

// Simpan outlet baru ke tabel outlets.
window.saveNewOutlet = async () => {
  const name = document.getElementById('outlet-name').value.trim();
  const region = document.getElementById('outlet-region').value.trim();
  const address = document.getElementById('outlet-address').value.trim();
  const lat = parseCoord(document.getElementById('outlet-lat').value);
  const lng = parseCoord(document.getElementById('outlet-lng').value);
  const sortOrder = parseInt(document.getElementById('outlet-sort').value, 10) || 0;
  let mapsUrl = document.getElementById('outlet-url').value.trim();

  if (!name || !region || lat === null || lng === null) {
    showToast('Nama, Region, Latitude & Longitude wajib diisi dengan benar!', 'error');
    return;
  }
  if (!mapsUrl) mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  const btn = document.getElementById('submit-outlet-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Menyimpan...';

  try {
    const { error } = await sb.from('outlets').insert({
      id: `outlet_${Date.now()}`,
      name, region, address, lat, lng,
      maps_url: mapsUrl,
      sort_order: sortOrder,
      is_active: true,
      updated_at: new Date().toISOString()
    });
    if (error) throw error;
    showToast('Outlet berhasil ditambahkan!');
    document.getElementById('outlet-form-area').remove();
    loadOutletsAdmin();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = 'Simpan Outlet'; }
  }
};

// Form edit outlet (isi field dari data yang ada).
window.editOutlet = (id) => {
  const o = outletsAdminData.find(x => x.id === id);
  if (!o) return;

  const existingForm = document.getElementById('edit-outlet-form-area');
  if (existingForm) existingForm.remove();

  const formHtml = `
    <div id="edit-outlet-form-area" class="drink-form-container fade-up mb-4" style="border: 2px solid var(--primary-color);">
      <h4 class="mb-3">Edit Outlet</h4>
      <div class="row g-3">
        <div class="col-md-6">
          <label class="form-label small text-muted mb-1">Nama Outlet</label>
          <input type="text" id="edit-outlet-name" class="form-input" value="${o.name}">
        </div>
        <div class="col-md-6">
          <label class="form-label small text-muted mb-1">Wilayah / Region</label>
          <input type="text" id="edit-outlet-region" class="form-input" list="edit-outlet-region-list" value="${o.region}">
          <datalist id="edit-outlet-region-list">${getOutletRegionOptions()}</datalist>
        </div>
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Alamat / Deskripsi Singkat</label>
          <textarea id="edit-outlet-address" class="form-input" rows="2">${o.address || ''}</textarea>
        </div>
        <div class="col-md-4">
          <label class="form-label small text-muted mb-1">Latitude</label>
          <input type="text" id="edit-outlet-lat" class="form-input" value="${o.lat}">
        </div>
        <div class="col-md-4">
          <label class="form-label small text-muted mb-1">Longitude</label>
          <input type="text" id="edit-outlet-lng" class="form-input" value="${o.lng}">
        </div>
        <div class="col-md-4">
          <label class="form-label small text-muted mb-1">Urutan Tampil</label>
          <input type="number" id="edit-outlet-sort" class="form-input" value="${o.sort_order || 0}">
        </div>
        <div class="col-12">
          <label class="form-label small text-muted mb-1">Link Google Maps</label>
          <input type="text" id="edit-outlet-url" class="form-input" value="${o.maps_url || ''}">
        </div>
        <div class="col-12 text-end mt-2">
           <button class="btn btn-light me-2" onclick="document.getElementById('edit-outlet-form-area').remove()">Batal</button>
           <button class="btn btn-dark px-4" id="submit-edit-outlet-btn" onclick="saveEditOutlet('${o.id}')">Update Outlet</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('outlets-view').insertBefore(createDiv(formHtml), document.getElementById('outlets-grid'));
  document.getElementById('edit-outlet-form-area').scrollIntoView({ behavior: 'smooth' });
};

// Simpan hasil edit outlet.
window.saveEditOutlet = async (id) => {
  const name = document.getElementById('edit-outlet-name').value.trim();
  const region = document.getElementById('edit-outlet-region').value.trim();
  const address = document.getElementById('edit-outlet-address').value.trim();
  const lat = parseCoord(document.getElementById('edit-outlet-lat').value);
  const lng = parseCoord(document.getElementById('edit-outlet-lng').value);
  const sortOrder = parseInt(document.getElementById('edit-outlet-sort').value, 10) || 0;
  const mapsUrl = document.getElementById('edit-outlet-url').value.trim();

  if (!name || !region || lat === null || lng === null) {
    showToast('Nama, Region, Latitude & Longitude wajib diisi dengan benar!', 'error');
    return;
  }

  const btn = document.getElementById('submit-edit-outlet-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Updating...';

  try {
    const { error } = await sb.from('outlets').update({
      name, region, address, lat, lng,
      maps_url: mapsUrl || `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      sort_order: sortOrder,
      updated_at: new Date().toISOString()
    }).eq('id', id);
    if (error) throw error;
    showToast('Outlet diperbarui!');
    document.getElementById('edit-outlet-form-area').remove();
    loadOutletsAdmin();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = 'Update Outlet'; }
  }
};

// Aktif/nonaktifin satu outlet (yang non-aktif gak tampil di outlet.html).
window.toggleOutletActiveAdmin = async (id, state) => {
  try {
    const { error } = await sb.from('outlets').update({ is_active: state }).eq('id', id);
    if (error) throw error;
    showToast('Status outlet diperbarui.');
    loadOutletsAdmin();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
};

// Hapus satu outlet secara permanen (pengurangan outlet).
window.deleteOutletAdmin = async (id) => {
  if (!confirm('Hapus outlet ini secara permanen?')) return;
  try {
    const { data, error } = await sb.from('outlets').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('0 baris terhapus. Periksa kebijakan RLS (Row Level Security) untuk izin DELETE di tabel outlets Supabase Anda.');
    }
    showToast('Outlet telah dihapus.');
    loadOutletsAdmin();
  } catch (err) {
    showToast('Gagal: ' + err.message, 'error');
  }
};

// Final Global Assignments
window.loadEventsAdmin = loadEventsAdmin;
window.loadFaqAdmin    = loadFaqAdmin;
window.loadNewsAdmin   = loadNewsAdmin;
window.loadOutletsAdmin = loadOutletsAdmin;
window.toggleEventPrimary = toggleEventPrimary;

// ===== INITIALIZATION =====
window.addEventListener('load', () => {
  console.log('DEBUG: DOM fully loaded, starting admin initialization');
  if (typeof sb === 'undefined') {
    alert('CRITICAL: Supabase tidak terdeteksi. Periksa koneksi internet atau file supabase-config.js');
    return;
  }
  checkAuth();
});
