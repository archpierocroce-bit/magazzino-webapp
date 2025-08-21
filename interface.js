/* === INTERFACE.JS - LOGICA INTERFACCIA === */


// === VARIABILI GLOBALI ===
let currentUser = null;
let currentRole = null;
let currentSection = 'dashboard';
let references = [];
let materials = [];
let sectors = [];


// === INIZIALIZZAZIONE APP ===
document.addEventListener('DOMContentLoaded', async () => {
    // Verifica se utente già loggato
    const session = await DB.auth.checkSession();
    if (session) {
        const user = DB.auth.getCurrentUser();
        if (user) {
            await initApp(user);
        }
    }
    
    // Setup form login
    setupLoginForm();
});


// === SISTEMA LOGIN ===
function setupLoginForm() {
    const form = document.getElementById('loginForm');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const errorDiv = document.getElementById('loginError');
        
        // Pulisci errori precedenti
        errorDiv.textContent = '';
        
        // Tenta login
        const result = await DB.auth.login(email, password);
        
        if (result.success) {
            await initApp(result.user);
        } else {
            errorDiv.textContent = result.error || 'Credenziali non valide';
        }
    });
}


// === INIZIALIZZA APP DOPO LOGIN ===
async function initApp(user) {
    currentUser = user;
    currentRole = DB.auth.getUserRole(user.email);
    
    // Nascondi login, mostra app
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'flex';
    
    // Mostra info utente
    document.getElementById('userName').textContent = user.email;
    document.getElementById('userRole').textContent = currentRole;
    
    // Mostra/nascondi elementi in base al ruolo
    if (currentRole === 'admin') {
        document.body.classList.add('admin');
    }
    
    // Setup navigazione
    setupNavigation();
    
    // Setup logout
    document.getElementById('logoutBtn').addEventListener('click', handleLogout);
    
    // Carica dati iniziali
    await loadInitialData();
    
    // Mostra dashboard
    showSection('dashboard');
}


// === GESTIONE LOGOUT ===
async function handleLogout() {
    const result = await DB.auth.logout();
    if (result.success) {
        location.reload(); // Ricarica pagina per tornare al login
    }
}


// === NAVIGAZIONE TRA SEZIONI ===
function setupNavigation() {
    const navButtons = document.querySelectorAll('.nav-btn');
    
    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const section = btn.dataset.section;
            showSection(section);
            
            // Aggiorna stato attivo
            navButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });
}


function showSection(sectionId) {
    // Nascondi tutte le sezioni
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });
    
    // Mostra sezione selezionata
    document.getElementById(sectionId).classList.add('active');
    currentSection = sectionId;
    
    // Carica dati specifici della sezione
    loadSectionData(sectionId);
}


// === CARICAMENTO DATI ===
async function loadInitialData() {
    // Carica materiali configurati
    const matResult = await DB.materials.getAll();
    if (matResult.success) {
        materials = matResult.data;
    }
    
    // Carica settori
    const secResult = await DB.sectors.getAll();
    if (secResult.success) {
        sectors = secResult.data;
    }
    
    // Carica referenze
    await loadReferences();
}


async function loadSectionData(section) {
    switch(section) {
        case 'dashboard':
            await loadDashboard();
            break;
        case 'gestione':
            await loadReferences();
            setupReferenceButtons();
            break;
        case 'impostazioni':
            loadMaterialsSettings();
            break;
        case 'settori':
            loadSectors();
            break;
        case 'cestino':
            await loadTrash();
            break;
    }
}


// === DASHBOARD ===
async function loadDashboard() {
    const stats = await DB.stats.getOverview();
    
    if (stats.success) {
        // Aggiorna contatori
        document.getElementById('totalRefs').textContent = stats.data.total;
        document.getElementById('lowStock').textContent = stats.data.lowStock;
        document.getElementById('inWork').textContent = stats.data.inWork;
        document.getElementById('scraps').textContent = stats.data.scraps;
        
        // Mostra avvisi scorte
        const alertsDiv = document.getElementById('stockAlerts');
        alertsDiv.innerHTML = '';
        
        if (stats.data.alerts.length > 0) {
            stats.data.alerts.forEach(ref => {
                const alert = document.createElement('div');
                alert.className = 'alert-item';
                alert.innerHTML = `
                    <strong>${ref.material}</strong> - ${ref.brand || ''} 
                    ${ref.thickness}mm - Solo ${ref.quantity} pezzi rimasti!
                `;
                alertsDiv.appendChild(alert);
            });
        } else {
            alertsDiv.innerHTML = '<p>Nessun avviso al momento</p>';
        }
    }
}


// === GESTIONE REFERENZE ===
async function loadReferences(filters = {}) {
    const result = await DB.references.getAll(filters);
    
    if (result.success) {
        references = result.data;
        displayReferences(references);
        setupFilters();
    }
}


function displayReferences(refs) {
    const tbody = document.getElementById('referencesBody');
    tbody.innerHTML = '';
    
    // Raggruppa per materiale
    const grouped = refs.reduce((acc, ref) => {
        if (!acc[ref.material]) acc[ref.material] = [];
        acc[ref.material].push(ref);
        return acc;
    }, {});
    
    // Mostra referenze raggruppate
    Object.keys(grouped).forEach(material => {
        // Intestazione gruppo
        const headerRow = tbody.insertRow();
        headerRow.innerHTML = `
            <td colspan="10" style="background:#f3f4f6; font-weight:bold;">
                📦 ${material.toUpperCase()}
            </td>
        `;
        
        // Referenze del gruppo
        grouped[material].forEach(ref => {
            const row = tbody.insertRow();
            row.innerHTML = `
                <td>${ref.id}</td>
                <td><span class="type-${ref.type}">${ref.type}</span></td>
                <td>${ref.brand || '-'}</td>
                <td>${ref.thickness || '-'}</td>
                <td>${ref.color || '-'}</td>
                <td>${ref.dimensions || '-'}</td>
                <td>${ref.quantity}</td>
                <td>${ref.position || '-'}</td>
                <td>${getStatusBadge(ref.status)}</td>
                <td>
                    <button onclick="editReference('${ref.id}')" class="btn-sm">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="employReference('${ref.id}')" class="btn-sm">
                        <i class="fas fa-tools"></i>
                    </button>
                </td>
            `;
        });
    });
}


/* === CONTINUA NELLA PARTE 2 === */
/* Mancano: Filtri, Modal, Form, Import, Settori, Cestino */


// === SISTEMA FILTRI ===
function setupFilters() {
    // Popola select materiali
    const filterMaterial = document.getElementById('filterMaterial');
    filterMaterial.innerHTML = '<option value="">Tutte le materie</option>';
    
    const uniqueMaterials = [...new Set(references.map(r => r.material))];
    uniqueMaterials.forEach(mat => {
        filterMaterial.innerHTML += `<option value="${mat}">${mat}</option>`;
    });
    
    // Setup eventi filtri
    filterMaterial.addEventListener('change', applyFilters);
    document.getElementById('filterType').addEventListener('change', applyFilters);
    document.getElementById('filterSearch').addEventListener('input', applyFilters);
    document.getElementById('clearFilters').addEventListener('click', clearFilters);
}


function applyFilters() {
    const filters = {
        material: document.getElementById('filterMaterial').value,
        type: document.getElementById('filterType').value,
        search: document.getElementById('filterSearch').value
    };
    
    loadReferences(filters);
}


function clearFilters() {
    document.getElementById('filterMaterial').value = '';
    document.getElementById('filterType').value = '';
    document.getElementById('filterSearch').value = '';
    loadReferences();
}


// === BOTTONI REFERENZE ===
function setupReferenceButtons() {
    // Pulsante aggiungi referenza
    const addBtn = document.getElementById('addRefBtn');
    if (addBtn && !addBtn.hasListener) {
        addBtn.hasListener = true;
        addBtn.addEventListener('click', openAddModal);
    }
}


// === MODAL AGGIUNGI REFERENZA ===
function openAddModal() {
    const modal = document.getElementById('addRefModal');
    modal.classList.add('active');
    
    // Reset form
    document.getElementById('singleRefForm').style.display = 'none';
    document.getElementById('importForm').style.display = 'none';
    
    // Setup bottoni scelta
    document.getElementById('singleRefBtn').onclick = () => {
        document.getElementById('singleRefForm').style.display = 'block';
        loadMaterialGrid();
    };
    
    document.getElementById('importRefBtn').onclick = () => {
        document.getElementById('importForm').style.display = 'block';
        setupImportForm();
    };
    
    // Setup chiusura modal
    setupModalClose(modal);
}


// === FORM SINGOLA REFERENZA ===
function loadMaterialGrid() {
    const grid = document.getElementById('materialGrid');
    grid.innerHTML = '';
    
    // Mostra materiali disponibili
    const defaultMaterials = [
        'plexiglas', 'alluminio composito', 'PVC', 
        'lamiera zincata', 'lamiera decapata', 'inox aisi 304', 
        'alluminio grezzo'
    ];
    
    defaultMaterials.forEach(mat => {
        const card = document.createElement('div');
        card.className = 'material-card';
        card.textContent = mat;
        card.onclick = () => selectMaterial(mat, card);
        grid.appendChild(card);
    });
}


function selectMaterial(material, card) {
    // Rimuovi selezione precedente
    document.querySelectorAll('.material-card').forEach(c => {
        c.classList.remove('selected');
    });
    card.classList.add('selected');
    
    // Mostra form campi
    const fields = document.getElementById('refFormFields');
    fields.style.display = 'block';
    fields.innerHTML = `
        <div class="form-group">
            <label>Tipologia*</label>
            <select id="newType" required>
                <option value="gruppo">Gruppo</option>
                <option value="lastra">Lastra Intera</option>
                <option value="sfrido">Sfrido</option>
            </select>
        </div>
        <div class="form-group">
            <label>Marca</label>
            <input type="text" id="newBrand">
        </div>
        <div class="form-group">
            <label>Spessore (mm)*</label>
            <input type="number" id="newThickness" required>
        </div>
        <div class="form-group">
            <label>Colore</label>
            <input type="text" id="newColor">
        </div>
        <div class="form-group">
            <label>Dimensioni (mm)*</label>
            <input type="text" id="newDimensions" placeholder="es. 2000x1000" required>
        </div>
        <div class="form-group">
            <label>Quantità*</label>
            <input type="number" id="newQuantity" value="1" min="1" required>
        </div>
        <div class="form-group">
            <label>Fornitore</label>
            <input type="text" id="newSupplier">
        </div>
        <div class="form-group">
            <label>Posizione*</label>
            <select id="newPosition" required>
                ${sectors.map(s => `<option value="${s.name}">${s.name}</option>`).join('')}
            </select>
        </div>
        <div class="form-group">
            <label>Note</label>
            <textarea id="newNotes"></textarea>
        </div>
    `;
    
    // Setup submit form
    document.getElementById('singleRefForm').onsubmit = (e) => {
        e.preventDefault();
        saveNewReference(material);
    };
}


async function saveNewReference(material) {
    const refData = {
        material: material,
        type: document.getElementById('newType').value,
        brand: document.getElementById('newBrand').value,
        thickness: document.getElementById('newThickness').value,
        color: document.getElementById('newColor').value,
        dimensions: document.getElementById('newDimensions').value,
        quantity: parseInt(document.getElementById('newQuantity').value),
        supplier: document.getElementById('newSupplier').value,
        position: document.getElementById('newPosition').value,
        notes: document.getElementById('newNotes').value
    };
    
    // Valida dati
    const validation = DB.utils.validateReference(refData);
    if (!validation.valid) {
        showToast('Errore: ' + validation.errors.join(', '), 'error');
        return;
    }
    
    // Salva nel database
    const result = await DB.references.create(refData);
    if (result.success) {
        showToast('Referenza creata con successo!', 'success');
        closeModal('addRefModal');
        loadReferences(); // Ricarica lista
    } else {
        showToast('Errore: ' + result.error, 'error');
    }
}


// === IMPORT CSV/EXCEL ===
function setupImportForm() {
    const fileInput = document.getElementById('fileInput');
    const uploadArea = fileInput.parentElement;
    
    // Drag & drop
    uploadArea.ondragover = (e) => {
        e.preventDefault();
        uploadArea.style.background = '#f3f4f6';
    };
    
    uploadArea.ondragleave = () => {
        uploadArea.style.background = '';
    };
    
    uploadArea.ondrop = (e) => {
        e.preventDefault();
        uploadArea.style.background = '';
        handleFile(e.dataTransfer.files[0]);
    };
    
    // Click per selezionare
    uploadArea.onclick = () => fileInput.click();
    fileInput.onchange = (e) => handleFile(e.target.files[0]);
    
    // Submit import
    document.getElementById('importForm').onsubmit = async (e) => {
        e.preventDefault();
        await performImport();
    };
}


let importData = null;


function handleFile(file) {
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        importData = e.target.result;
        
        // Mostra anteprima
        const preview = document.getElementById('importPreview');
        const lines = importData.split('\n').slice(0, 5);
        preview.innerHTML = `
            <h4>Anteprima file:</h4>
            <pre>${lines.join('\n')}</pre>
            <p>Totale righe: ${importData.split('\n').length - 1}</p>
        `;
    };
    
    if (file.name.endsWith('.csv')) {
        reader.readAsText(file);
    } else {
        showToast('Supportati solo file CSV al momento', 'warning');
    }
}


async function performImport() {
    if (!importData) {
        showToast('Seleziona un file prima', 'error');
        return;
    }
    
    showToast('Importazione in corso...', 'warning');
    
    const result = await DB.import.fromCSV(importData);
    
    if (result.success) {
        showToast(`Importate ${result.successful} referenze su ${result.total}`, 'success');
        closeModal('addRefModal');
        loadReferences();
    } else {
        showToast('Errore import: ' + result.error, 'error');
    }
}


/* === CONTINUA NELLA PARTE 3 === */
/* Mancano: Modifica, Impiega, Settori, Cestino, Utility */


// === MODIFICA REFERENZA ===
window.editReference = async function(refId) {
    const ref = references.find(r => r.id === refId);
    if (!ref) return;
    
    const modal = document.getElementById('editRefModal');
    modal.classList.add('active');
    
    // Popola form con dati esistenti
    const fields = document.getElementById('editFormFields');
    fields.innerHTML = `
        <input type="hidden" id="editId" value="${ref.id}">
        <div class="form-group">
            <label>Materiale</label>
            <input type="text" id="editMaterial" value="${ref.material}" readonly>
        </div>
        <div class="form-group">
            <label>Tipologia</label>
            <select id="editType">
                <option value="gruppo" ${ref.type === 'gruppo' ? 'selected' : ''}>Gruppo</option>
                <option value="lastra" ${ref.type === 'lastra' ? 'selected' : ''}>Lastra Intera</option>
                <option value="sfrido" ${ref.type === 'sfrido' ? 'selected' : ''}>Sfrido</option>
            </select>
        </div>
        <div class="form-group">
            <label>Marca</label>
            <input type="text" id="editBrand" value="${ref.brand || ''}">
        </div>
        <div class="form-group">
            <label>Spessore (mm)</label>
            <input type="number" id="editThickness" value="${ref.thickness || ''}">
        </div>
        <div class="form-group">
            <label>Colore</label>
            <input type="text" id="editColor" value="${ref.color || ''}">
        </div>
        <div class="form-group">
            <label>Dimensioni</label>
            <input type="text" id="editDimensions" value="${ref.dimensions || ''}">
        </div>
        <div class="form-group">
            <label>Quantità</label>
            <input type="number" id="editQuantity" value="${ref.quantity || 1}">
        </div>
        <div class="form-group">
            <label>Posizione</label>
            <select id="editPosition">
                ${sectors.map(s => `
                    <option value="${s.name}" ${ref.position === s.name ? 'selected' : ''}>
                        ${s.name}
                    </option>
                `).join('')}
            </select>
        </div>
        <div class="form-group">
            <label>Note</label>
            <textarea id="editNotes">${ref.notes || ''}</textarea>
        </div>
    `;
    
    // Setup submit
    document.getElementById('editRefForm').onsubmit = (e) => {
        e.preventDefault();
        updateReference();
    };
    
    // Setup elimina
    document.getElementById('deleteRefBtn').onclick = () => deleteReference(refId);
    
    setupModalClose(modal);
};


async function updateReference() {
    const id = document.getElementById('editId').value;
    const updates = {
        type: document.getElementById('editType').value,
        brand: document.getElementById('editBrand').value,
        thickness: document.getElementById('editThickness').value,
        color: document.getElementById('editColor').value,
        dimensions: document.getElementById('editDimensions').value,
        quantity: parseInt(document.getElementById('editQuantity').value),
        position: document.getElementById('editPosition').value,
        notes: document.getElementById('editNotes').value
    };
    
    const result = await DB.references.update(id, updates);
    if (result.success) {
        showToast('Referenza aggiornata!', 'success');
        closeModal('editRefModal');
        loadReferences();
    } else {
        showToast('Errore: ' + result.error, 'error');
    }
}


async function deleteReference(id) {
    if (confirm('Spostare questa referenza nel cestino?')) {
        const result = await DB.references.delete(id);
        if (result.success) {
            showToast('Referenza spostata nel cestino', 'success');
            closeModal('editRefModal');
            loadReferences();
        }
    }
}


// === SISTEMA IMPIEGA LASTRA ===
window.employReference = function(refId) {
    const ref = references.find(r => r.id === refId);
    if (!ref || ref.quantity < 1) {
        showToast('Quantità insufficiente', 'error');
        return;
    }
    
    const modal = document.getElementById('employModal');
    modal.classList.add('active');
    
    // Crea sfrido
    document.getElementById('createScrapBtn').onclick = () => {
        closeModal('employModal');
        openScrapModal(refId);
    };
    
    // Elimina lastra
    document.getElementById('deleteSheetBtn').onclick = async () => {
        await DB.references.update(refId, { 
            quantity: ref.quantity - 1,
            status: 'consumato' 
        });
        showToast('Lastra utilizzata', 'success');
        closeModal('employModal');
        loadReferences();
    };
    
    setupModalClose(modal);
};


// === CREAZIONE SFRIDO ===
function openScrapModal(sheetId) {
    const modal = document.getElementById('scrapModal');
    modal.classList.add('active');
    
    // Setup cambio forma
    const shapeSelect = document.getElementById('scrapShape');
    shapeSelect.onchange = () => updateShapeFields(shapeSelect.value);
    updateShapeFields('rettangolo');
    
    // Submit form
    document.getElementById('scrapForm').onsubmit = async (e) => {
        e.preventDefault();
        
        const shape = shapeSelect.value;
        const dimensions = getShapeDimensions(shape);
        
        const result = await DB.scraps.createFromSheet(sheetId, {
            shape: shape,
            dimensions: DB.scraps.calculateBoundingBox(shape, dimensions)
        });
        
        if (result.success) {
            showToast('Sfrido creato!', 'success');
            closeModal('scrapModal');
            loadReferences();
        }
    };
    
    setupModalClose(modal);
}


function updateShapeFields(shape) {
    const preview = document.getElementById('shapePreview');
    const fields = document.getElementById('shapeDimensions');
    
    // Mostra preview forma
    let svg = '';
    switch(shape) {
        case 'rettangolo':
            svg = '<rect x="10" y="10" width="180" height="100" class="shape-rectangle"/>';
            fields.innerHTML = `
                <div class="form-group">
                    <label>Larghezza (mm)</label>
                    <input type="number" id="shapeWidth" required>
                </div>
                <div class="form-group">
                    <label>Altezza (mm)</label>
                    <input type="number" id="shapeHeight" required>
                </div>
            `;
            break;
        case 'cerchio':
            svg = '<circle cx="100" cy="100" r="80" class="shape-rectangle"/>';
            fields.innerHTML = `
                <div class="form-group">
                    <label>Diametro (mm)</label>
                    <input type="number" id="shapeDiameter" required>
                </div>
            `;
            break;
        case 'L':
            svg = '<path d="M10,10 L100,10 L100,100 L50,100 L50,50 L10,50 Z" class="shape-rectangle"/>';
            fields.innerHTML = `
                <div class="form-group">
                    <label>Larghezza totale (mm)</label>
                    <input type="number" id="shapeWidth" required>
                </div>
                <div class="form-group">
                    <label>Altezza totale (mm)</label>
                    <input type="number" id="shapeHeight" required>
                </div>
            `;
            break;
    }
    
    preview.innerHTML = `<svg viewBox="0 0 200 200" class="shape-svg">${svg}</svg>`;
}


function getShapeDimensions(shape) {
    const dims = {};
    switch(shape) {
        case 'rettangolo':
        case 'L':
        case 'U':
            dims.width = document.getElementById('shapeWidth')?.value;
            dims.height = document.getElementById('shapeHeight')?.value;
            break;
        case 'cerchio':
            dims.diameter = document.getElementById('shapeDiameter')?.value;
            break;
    }
    return dims;
}


// === GESTIONE SETTORI ===
function loadSectors() {
    const container = document.getElementById('sectorsList');
    container.innerHTML = '';
    
    sectors.forEach(sector => {
        const card = document.createElement('div');
        card.className = 'sector-card';
        card.innerHTML = `
            <h4>${sector.name}</h4>
            <button class="sector-delete" onclick="deleteSector(${sector.id})">×</button>
        `;
        container.appendChild(card);
    });
    
    // Setup aggiungi settore
    document.getElementById('addSectorBtn').onclick = addSector;
}


async function addSector() {
    const name = document.getElementById('newSector').value.trim();
    if (!name) return;
    
    const result = await DB.sectors.create(name);
    if (result.success) {
        document.getElementById('newSector').value = '';
        sectors.push(result.data);
        loadSectors();
        showToast('Settore aggiunto', 'success');
    }
}


window.deleteSector = async function(id) {
    if (confirm('Eliminare questo settore?')) {
        const result = await DB.sectors.delete(id);
        if (result.success) {
            sectors = sectors.filter(s => s.id !== id);
            loadSectors();
            showToast('Settore eliminato', 'success');
        }
    }
};


// === GESTIONE CESTINO ===
async function loadTrash() {
    const result = await DB.trash.getAll();
    const container = document.getElementById('trashList');
    
    if (result.success && result.data.length > 0) {
        container.innerHTML = '';
        result.data.forEach(item => {
            const div = document.createElement('div');
            div.className = 'trash-item';
            div.innerHTML = `
                <div>
                    <strong>${item.material}</strong> - ${item.brand || ''} 
                    ${item.thickness}mm - Eliminato: ${DB.utils.formatDate(item.deleted_at)}
                </div>
                <button onclick="restoreItem('${item.id}')" class="btn-primary">
                    Ripristina
                </button>
            `;
            container.appendChild(div);
        });
    } else {
        container.innerHTML = '<p>Cestino vuoto</p>';
    }
    
    // Setup svuota cestino
    document.getElementById('emptyTrashBtn').onclick = emptyTrash;
    
    // Setup slider giorni
    const slider = document.getElementById('retentionDays');
    const value = document.getElementById('retentionValue');
    slider.oninput = () => {
        value.textContent = slider.value + ' giorni';
    };
}


window.restoreItem = async function(id) {
    const result = await DB.trash.restore(id);
    if (result.success) {
        showToast('Elemento ripristinato', 'success');
        loadTrash();
    }
};


async function emptyTrash() {
    if (confirm('Svuotare definitivamente il cestino?')) {
        const result = await DB.trash.empty();
        if (result.success) {
            showToast('Cestino svuotato', 'success');
            loadTrash();
        }
    }
}


// === IMPOSTAZIONI MATERIALI ===
function loadMaterialsSettings() {
    const container = document.getElementById('materialsList');
    container.innerHTML = '<p>Configurazioni materiali disponibili</p>';
    // Qui puoi aggiungere la gestione dettagliata delle configurazioni
}


// === UTILITY FUNCTIONS ===
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check' : type === 'error' ? 'times' : 'info'}"></i>
        <span>${message}</span>
    `;
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.remove();
    }, 3000);
}


function setupModalClose(modal) {
    const closeBtn = modal.querySelector('.close-modal');
    if (closeBtn) {
        closeBtn.onclick = () => closeModal(modal.id);
    }
    
    modal.onclick = (e) => {
        if (e.target === modal) closeModal(modal.id);
    };
}


function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}


function getStatusBadge(status) {
    switch(status) {
        case 'in_lavorazione':
            return '<span class="status-working">In Lavorazione</span>';
        case 'disponibile':
            return '<span style="color:green">✓ Disponibile</span>';
        case 'eliminato':
            return '<span style="color:red">Eliminato</span>';
        default:
            return status || '-';
    }
}


/* === FINE INTERFACE.JS === */