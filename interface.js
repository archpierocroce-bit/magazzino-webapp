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
    console.log('DOM caricato, inizio inizializzazione...');
    
    // Mostra stato nel login
    const errorDiv = document.getElementById('loginError');
    if (errorDiv) {
        errorDiv.textContent = 'Inizializzazione...';
        errorDiv.style.color = 'blue';
    }
    
    // Aspetta un attimo per essere sicuri che tutto sia caricato
    setTimeout(() => {
        // Verifica DB
        if (typeof DB === 'undefined') {
            if (errorDiv) {
                errorDiv.textContent = 'Database non caricato. Ricarica la pagina.';
                errorDiv.style.color = 'red';
            }
            return;
        }
        
        // DB esiste, procedi
        if (errorDiv) {
            errorDiv.textContent = 'Sistema pronto. Effettua il login.';
            errorDiv.style.color = 'green';
        }
        
        // Setup form login
        setupLoginForm();
        
        // Verifica sessione esistente
        checkExistingSession();
    }, 500);
});


// Verifica sessione esistente
async function checkExistingSession() {
    try {
        if (typeof DB !== 'undefined' && DB.auth) {
            const session = await DB.auth.checkSession();
            if (session) {
                const user = DB.auth.getCurrentUser();
                if (user) {
                    await initApp(user);
                }
            }
        }
    } catch (error) {
        console.log('Nessuna sessione attiva');
    }
}


// === SISTEMA LOGIN ===
function setupLoginForm() {
    const form = document.getElementById('loginForm');
    if (!form) {
        console.error('Form login non trovato');
        return;
    }
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const errorDiv = document.getElementById('loginError');
        
        // Mostra stato
        errorDiv.textContent = 'Accesso in corso...';
        errorDiv.style.color = 'blue';
        
        try {
            // Tenta login
            const result = await DB.auth.login(email, password);
            
            if (result.success) {
                errorDiv.textContent = 'Accesso riuscito!';
                errorDiv.style.color = 'green';
                
                // Aspetta un attimo poi inizializza app
                setTimeout(() => {
                    initApp(result.user);
                }, 500);
            } else {
                errorDiv.textContent = result.error || 'Credenziali non valide';
                errorDiv.style.color = 'red';
            }
        } catch (error) {
            errorDiv.textContent = 'Errore: ' + error.message;
            errorDiv.style.color = 'red';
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
        
        // Se non ci sono settori, creane alcuni di default
        if (sectors.length === 0) {
            console.log('Creo settori di default...');
            const defaultSectors = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
            for (const sectorName of defaultSectors) {
                await DB.sectors.create(sectorName);
            }
            // Ricarica settori
            const newSecResult = await DB.sectors.getAll();
            if (newSecResult.success) {
                sectors = newSecResult.data;
            }
        }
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
    
    // Recupera materiali configurati dal database
    DB.materials.getAll().then(result => {
        let materialsToShow = [];
        
        if (result.success && result.data.length > 0) {
            // Usa materiali configurati
            materialsToShow = result.data.map(m => m.name);
        } else {
            // Usa materiali di default
            materialsToShow = [
                'plexiglas', 'alluminio composito', 'PVC', 
                'lamiera zincata', 'lamiera decapata', 'inox aisi 304', 
                'alluminio grezzo'
            ];
        }
        
        materialsToShow.forEach(mat => {
            const card = document.createElement('div');
            card.className = 'material-card';
            card.textContent = typeof mat === 'string' ? mat : mat.name;
            card.onclick = async () => await selectMaterial(typeof mat === 'string' ? mat : mat.name, card);
            grid.appendChild(card);
        });
    });
}


async function selectMaterial(material, card) {
    // Rimuovi selezione precedente
    document.querySelectorAll('.material-card').forEach(c => {
        c.classList.remove('selected');
    });
    card.classList.add('selected');
    
    // Recupera configurazione per questo materiale
    const matConfig = await DB.materials.getAll();
    const config = matConfig.data.find(m => m.name === material);
    
    // Mostra form campi
    const fields = document.getElementById('refFormFields');
    fields.style.display = 'block';
    
    // Genera campi in base alla configurazione
    let fieldsHTML = `
        <div class="form-group">
            <label>Tipologia*</label>
            <select id="newType" required onchange="updateDimensionFields(this.value)">
                <option value="gruppo">Gruppo</option>
                <option value="lastra">Lastra Intera</option>
                <option value="sfrido">Sfrido</option>
            </select>
        </div>`;
    
    // Campi configurabili
    if (config && config.attributes) {
        // Marca
        const marcaConfig = config.attributes.marca || { type: 'text' };
        fieldsHTML += `<div class="form-group">
            <label>Marca</label>`;
        if (marcaConfig.type === 'dropdown' && marcaConfig.options.length > 0) {
            fieldsHTML += `<select id="newBrand">
                <option value="">Seleziona...</option>
                ${marcaConfig.options.map(opt => `<option value="${opt}">${opt}</option>`).join('')}
            </select>`;
        } else {
            fieldsHTML += `<input type="text" id="newBrand">`;
        }
        fieldsHTML += `</div>`;
        
        // Spessore
        const spessoreConfig = config.attributes.spessore || { type: 'text' };
        fieldsHTML += `<div class="form-group">
            <label>Spessore (mm)*</label>`;
        if (spessoreConfig.type === 'dropdown' && spessoreConfig.options.length > 0) {
            fieldsHTML += `<select id="newThickness" required>
                <option value="">Seleziona...</option>
                ${spessoreConfig.options.map(opt => `<option value="${opt}">${opt}</option>`).join('')}
            </select>`;
        } else {
            fieldsHTML += `<input type="number" id="newThickness" required>`;
        }
        fieldsHTML += `</div>`;
        
        // Colore
        const coloreConfig = config.attributes.colore || { type: 'text' };
        fieldsHTML += `<div class="form-group">
            <label>Colore</label>`;
        if (coloreConfig.type === 'dropdown' && coloreConfig.options.length > 0) {
            fieldsHTML += `<select id="newColor">
                <option value="">Seleziona...</option>
                ${coloreConfig.options.map(opt => `<option value="${opt}">${opt}</option>`).join('')}
            </select>`;
        } else {
            fieldsHTML += `<input type="text" id="newColor">`;
        }
        fieldsHTML += `</div>`;
        
        // Colore Secondario
        const coloreSecConfig = config.attributes.colore_secondario || { type: 'text' };
        fieldsHTML += `<div class="form-group">
            <label>Colore Secondario</label>`;
        if (coloreSecConfig.type === 'dropdown' && coloreSecConfig.options.length > 0) {
            fieldsHTML += `<select id="newColorSec">
                <option value="">Seleziona...</option>
                ${coloreSecConfig.options.map(opt => `<option value="${opt}">${opt}</option>`).join('')}
            </select>`;
        } else {
            fieldsHTML += `<input type="text" id="newColorSec">`;
        }
        fieldsHTML += `</div>`;
        
        // Fornitore
        const fornitoreConfig = config.attributes.fornitore || { type: 'text' };
        fieldsHTML += `<div class="form-group">
            <label>Fornitore</label>`;
        if (fornitoreConfig.type === 'dropdown' && fornitoreConfig.options.length > 0) {
            fieldsHTML += `<select id="newSupplier">
                <option value="">Seleziona...</option>
                ${fornitoreConfig.options.map(opt => `<option value="${opt}">${opt}</option>`).join('')}
            </select>`;
        } else {
            fieldsHTML += `<input type="text" id="newSupplier">`;
        }
        fieldsHTML += `</div>`;
    } else {
        // Configurazione default se il materiale non è configurato
        fieldsHTML += `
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
                <label>Colore Secondario</label>
                <input type="text" id="newColorSec">
            </div>
            <div class="form-group">
                <label>Fornitore</label>
                <input type="text" id="newSupplier">
            </div>`;
    }
    
    // Campi sempre uguali
    fieldsHTML += `
        <div class="form-group" id="dimensionsGroup">
            <label>Dimensioni (mm)*</label>
            <div id="dimensionFields">
                <input type="text" id="newDimensions" placeholder="es. 2000x1000" required>
            </div>
        </div>
        <div class="form-group">
            <label>Quantità*</label>
            <input type="number" id="newQuantity" value="1" min="1" required>
        </div>
        <div class="form-group">
            <label>Data Acquisto</label>
            <input type="date" id="newPurchaseDate">
        </div>
        <div class="form-group">
            <label>Numero Fattura</label>
            <input type="text" id="newInvoice">
        </div>
        <div class="form-group">
            <label>Posizione*</label>
            <select id="newPosition" required>
                <option value="">Seleziona settore...</option>
                ${sectors.map(s => `<option value="${s.name}">${s.name}</option>`).join('')}
            </select>
        </div>
        <div class="form-group">
            <label>Note</label>
            <textarea id="newNotes" rows="3"></textarea>
        </div>
    `;
    
    fields.innerHTML = fieldsHTML;
    
    // Setup submit form
    document.getElementById('singleRefForm').onsubmit = (e) => {
        e.preventDefault();
        saveNewReference(material);
    };
}


// Funzione per aggiornare i campi dimensioni in base alla tipologia
window.updateDimensionFields = function(type) {
    const dimFields = document.getElementById('dimensionFields');
    
    if (type === 'sfrido') {
        dimFields.innerHTML = `
            <select id="shapeSelect" onchange="updateShapeInputs(this.value)" required>
                <option value="">Seleziona forma...</option>
                <option value="rettangolo">Rettangolo</option>
                <option value="L">Forma a L</option>
                <option value="U">Forma a U</option>
                <option value="cerchio">Cerchio</option>
                <option value="triangolo">Triangolo Rettangolo</option>
                <option value="trapezio">Trapezio</option>
            </select>
            <div id="shapeInputs" style="margin-top: 10px;"></div>
        `;
    } else {
        dimFields.innerHTML = `
            <div style="display: flex; gap: 10px;">
                <input type="number" id="dimLength" placeholder="Lunghezza" required>
                <span>×</span>
                <input type="number" id="dimWidth" placeholder="Larghezza" required>
            </div>
        `;
    }
};


// Funzione per aggiornare i campi input in base alla forma selezionata
window.updateShapeInputs = function(shape) {
    const shapeInputs = document.getElementById('shapeInputs');
    
    switch(shape) {
        case 'rettangolo':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Base (mm)" id="dimBase" required>
                <input type="number" placeholder="Altezza (mm)" id="dimHeight" required>
            `;
            break;
        case 'cerchio':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Diametro (mm)" id="dimDiameter" required>
            `;
            break;
        case 'triangolo':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Cateto A (mm)" id="dimCatA" required>
                <input type="number" placeholder="Cateto B (mm)" id="dimCatB" required>
            `;
            break;
        case 'L':
            shapeInputs.innerHTML = `
                <p style="font-size: 12px; color: #6b7280;">Inserisci le dimensioni dei 6 segmenti:</p>
                <input type="number" placeholder="Segmento A" id="dimA" required>
                <input type="number" placeholder="Segmento B" id="dimB" required>
                <input type="number" placeholder="Segmento C" id="dimC" required>
                <input type="number" placeholder="Segmento D" id="dimD" required>
                <input type="number" placeholder="Segmento E" id="dimE" required>
                <input type="number" placeholder="Segmento F" id="dimF" required>
            `;
            break;
        case 'U':
            shapeInputs.innerHTML = `
                <p style="font-size: 12px; color: #6b7280;">Inserisci le dimensioni dei segmenti:</p>
                <input type="number" placeholder="Larghezza totale" id="dimWidth" required>
                <input type="number" placeholder="Altezza totale" id="dimHeight" required>
                <input type="number" placeholder="Spessore bracci" id="dimThickness" required>
            `;
            break;
        case 'trapezio':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Base maggiore (mm)" id="dimBase1" required>
                <input type="number" placeholder="Base minore (mm)" id="dimBase2" required>
                <input type="number" placeholder="Altezza (mm)" id="dimHeight" required>
            `;
            break;
    }
};


async function saveNewReference(material) {
    const type = document.getElementById('newType').value;
    
    // Gestisci dimensioni in base alla tipologia
    let dimensions = '';
    if (type === 'sfrido') {
        const shape = document.getElementById('shapeSelect')?.value;
        if (shape) {
            dimensions = `${shape}: `;
            switch(shape) {
                case 'rettangolo':
                    dimensions += `${document.getElementById('dimBase').value}x${document.getElementById('dimHeight').value}`;
                    break;
                case 'cerchio':
                    dimensions += `Ø${document.getElementById('dimDiameter').value}`;
                    break;
                case 'triangolo':
                    dimensions += `${document.getElementById('dimCatA').value}x${document.getElementById('dimCatB').value}`;
                    break;
                case 'L':
                    dimensions += `A:${document.getElementById('dimA').value}, B:${document.getElementById('dimB').value}, ` +
                                 `C:${document.getElementById('dimC').value}, D:${document.getElementById('dimD').value}, ` +
                                 `E:${document.getElementById('dimE').value}, F:${document.getElementById('dimF').value}`;
                    break;
                case 'U':
                    dimensions += `${document.getElementById('dimWidth').value}x${document.getElementById('dimHeight').value} ` +
                                 `(spessore: ${document.getElementById('dimThickness').value})`;
                    break;
                case 'trapezio':
                    dimensions += `${document.getElementById('dimBase1').value}-${document.getElementById('dimBase2').value}x` +
                                 `${document.getElementById('dimHeight').value}`;
                    break;
            }
        }
    } else {
        const length = document.getElementById('dimLength')?.value;
        const width = document.getElementById('dimWidth')?.value;
        dimensions = length && width ? `${length}x${width}` : document.getElementById('newDimensions')?.value || '';
    }
    
    const refData = {
        material: material,
        type: type,
        brand: document.getElementById('newBrand').value,
        thickness: document.getElementById('newThickness').value,
        color: document.getElementById('newColor').value,
        color_secondary: document.getElementById('newColorSec')?.value || '',
        dimensions: dimensions,
        quantity: parseInt(document.getElementById('newQuantity').value),
        supplier: document.getElementById('newSupplier').value,
        position: document.getElementById('newPosition').value,
        purchase_date: document.getElementById('newPurchaseDate')?.value || null,
        invoice_number: document.getElementById('newInvoice')?.value || '',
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
    if (!container) return;
    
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
    const addBtn = document.getElementById('addSectorBtn');
    if (addBtn) {
        addBtn.onclick = addSector;
    }
}


async function addSector() {
    const input = document.getElementById('newSector');
    if (!input) return;
    
    const name = input.value.trim();
    if (!name) return;
    
    const result = await DB.sectors.create(name);
    if (result.success) {
        input.value = '';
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
    
    // Carica materiali esistenti
    DB.materials.getAll().then(result => {
        if (result.success) {
            displayMaterialConfigs(result.data);
        }
    });
    
    // Setup bottone aggiungi materiale
    const addBtn = document.getElementById('addMaterialBtn');
    addBtn.onclick = createNewMaterial;
}


function displayMaterialConfigs(configs) {
    const container = document.getElementById('materialsList');
    container.innerHTML = '';
    
    if (configs.length === 0) {
        container.innerHTML = '<p>Nessuna materia prima configurata. Inizia creandone una!</p>';
        return;
    }
    
    configs.forEach(config => {
        const configCard = document.createElement('div');
        configCard.className = 'material-config-card';
        configCard.innerHTML = `
            <div class="config-header">
                <h3>${config.name} <span class="abbr-badge">${config.abbreviation || 'N/A'}</span></h3>
                <div class="config-actions">
                    <button onclick="editMaterialConfig(${config.id})" class="btn-secondary">
                        <i class="fas fa-edit"></i> Modifica
                    </button>
                    <button onclick="deleteMaterialConfig(${config.id})" class="btn-danger">
                        <i class="fas fa-trash"></i> Elimina
                    </button>
                </div>
            </div>
            <div class="config-attributes">
                ${generateAttributesList(config.attributes)}
            </div>
        `;
        container.appendChild(configCard);
    });
}


function generateAttributesList(attributes) {
    let html = '<ul class="attributes-list">';
    
    // Attributi configurabili
    const configurableAttrs = ['marca', 'spessore', 'colore', 'colore_secondario', 'fornitore'];
    
    configurableAttrs.forEach(attr => {
        const config = attributes[attr] || { type: 'text', options: [] };
        html += `<li>
            <strong>${attr.replace('_', ' ').charAt(0).toUpperCase() + attr.slice(1)}:</strong> 
            ${config.type === 'dropdown' ? 
                `Dropdown (${config.options.length} opzioni)` : 
                'Campo testo'}
        </li>`;
    });
    
    // Attributi fissi (non modificabili)
    html += `
        <li class="fixed-attr"><strong>Tipologia:</strong> Dropdown fisso (Gruppo/Lastra/Sfrido)</li>
        <li class="fixed-attr"><strong>Posizione:</strong> Dropdown settori</li>
        <li class="fixed-attr"><strong>Dimensioni:</strong> Dinamico per tipologia</li>
        <li class="fixed-attr"><strong>Note:</strong> Campo testo</li>
    `;
    
    html += '</ul>';
    return html;
}


function createNewMaterial() {
    const materialName = document.getElementById('newMaterial').value.trim();
    if (!materialName) {
        showToast('Inserisci il nome della materia prima', 'error');
        return;
    }
    
    // Mostra form configurazione attributi
    showMaterialConfigForm(materialName);
}


function showMaterialConfigForm(materialName, existingConfig = null) {
    // Crea modal per configurazione
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.innerHTML = `
        <div class="modal-content">
            <span class="close-modal" onclick="this.parentElement.parentElement.remove()">×</span>
            <h2>${existingConfig ? 'Modifica' : 'Configura'} attributi per: ${materialName}</h2>
            
            <form id="materialConfigForm">
                <p class="info-text">
                    Scegli se ogni attributo sarà un dropdown (con opzioni predefinite) 
                    o un campo testo libero.
                </p>
                
                <!-- Nome Materiale (modificabile solo in edit) -->
                <div class="form-group">
                    <label>Nome Materia Prima*</label>
                    <input type="text" id="configMaterialName" value="${materialName}" 
                           ${existingConfig ? '' : 'readonly'} required>
                </div>
                
                <!-- Abbreviazione per ID -->
                <div class="form-group">
                    <label>Abbreviazione per ID* (max 4 caratteri)</label>
                    <input type="text" id="configAbbreviation" maxlength="4" 
                           value="${existingConfig?.abbreviation || materialName.substring(0, 3).toUpperCase()}" 
                           required style="text-transform: uppercase;">
                    <small>Usata per generare ID: [ABBR]-[0001]</small>
                </div>
                
                <!-- Marca -->
                <div class="attribute-config">
                    <h4>Marca</h4>
                    <div class="type-selector">
                        <label>
                            <input type="radio" name="marcaType" value="text" 
                                   ${!existingConfig || existingConfig.attributes?.marca?.type === 'text' ? 'checked' : ''}>
                            Campo testo
                        </label>
                        <label>
                            <input type="radio" name="marcaType" value="dropdown"
                                   ${existingConfig?.attributes?.marca?.type === 'dropdown' ? 'checked' : ''}>
                            Dropdown
                        </label>
                    </div>
                    <div class="dropdown-options" style="display:${existingConfig?.attributes?.marca?.type === 'dropdown' ? 'block' : 'none'};" data-attr="marca">
                        <label>Opzioni (una per riga):</label>
                        <textarea name="marcaOptions" rows="3">${existingConfig?.attributes?.marca?.options?.join('\n') || ''}</textarea>
                    </div>
                </div>
                
                <!-- Spessore -->
                <div class="attribute-config">
                    <h4>Spessore (mm)</h4>
                    <div class="type-selector">
                        <label>
                            <input type="radio" name="spessoreType" value="text"
                                   ${existingConfig?.attributes?.spessore?.type === 'text' ? 'checked' : ''}>
                            Campo testo
                        </label>
                        <label>
                            <input type="radio" name="spessoreType" value="dropdown" 
                                   ${!existingConfig || existingConfig.attributes?.spessore?.type === 'dropdown' ? 'checked' : ''}>
                            Dropdown
                        </label>
                    </div>
                    <div class="dropdown-options" style="display:${!existingConfig || existingConfig.attributes?.spessore?.type === 'dropdown' ? 'block' : 'none'};" data-attr="spessore">
                        <label>Opzioni (una per riga):</label>
                        <textarea name="spessoreOptions" rows="3">${existingConfig?.attributes?.spessore?.options?.join('\n') || '3\n5\n10\n15\n20'}</textarea>
                    </div>
                </div>
                
                <!-- Colore -->
                <div class="attribute-config">
                    <h4>Colore</h4>
                    <div class="type-selector">
                        <label>
                            <input type="radio" name="coloreType" value="text"
                                   ${existingConfig?.attributes?.colore?.type === 'text' ? 'checked' : ''}>
                            Campo testo
                        </label>
                        <label>
                            <input type="radio" name="coloreType" value="dropdown" 
                                   ${!existingConfig || existingConfig.attributes?.colore?.type === 'dropdown' ? 'checked' : ''}>
                            Dropdown
                        </label>
                    </div>
                    <div class="dropdown-options" style="display:${!existingConfig || existingConfig.attributes?.colore?.type === 'dropdown' ? 'block' : 'none'};" data-attr="colore">
                        <label>Opzioni (una per riga):</label>
                        <textarea name="coloreOptions" rows="3">${existingConfig?.attributes?.colore?.options?.join('\n') || 'trasparente\nopale\nbianco\nnero'}</textarea>
                    </div>
                </div>
                
                <!-- Colore Secondario -->
                <div class="attribute-config">
                    <h4>Colore Secondario</h4>
                    <div class="type-selector">
                        <label>
                            <input type="radio" name="coloreSecType" value="text" 
                                   ${!existingConfig || existingConfig.attributes?.colore_secondario?.type === 'text' ? 'checked' : ''}>
                            Campo testo
                        </label>
                        <label>
                            <input type="radio" name="coloreSecType" value="dropdown"
                                   ${existingConfig?.attributes?.colore_secondario?.type === 'dropdown' ? 'checked' : ''}>
                            Dropdown
                        </label>
                    </div>
                    <div class="dropdown-options" style="display:${existingConfig?.attributes?.colore_secondario?.type === 'dropdown' ? 'block' : 'none'};" data-attr="coloreSec">
                        <label>Opzioni (una per riga):</label>
                        <textarea name="coloreSecOptions" rows="3">${existingConfig?.attributes?.colore_secondario?.options?.join('\n') || ''}</textarea>
                    </div>
                </div>
                
                <!-- Fornitore -->
                <div class="attribute-config">
                    <h4>Fornitore</h4>
                    <div class="type-selector">
                        <label>
                            <input type="radio" name="fornitoreType" value="text"
                                   ${existingConfig?.attributes?.fornitore?.type === 'text' ? 'checked' : ''}>
                            Campo testo
                        </label>
                        <label>
                            <input type="radio" name="fornitoreType" value="dropdown" 
                                   ${!existingConfig || existingConfig.attributes?.fornitore?.type === 'dropdown' ? 'checked' : ''}>
                            Dropdown
                        </label>
                    </div>
                    <div class="dropdown-options" style="display:${!existingConfig || existingConfig.attributes?.fornitore?.type === 'dropdown' ? 'block' : 'none'};" data-attr="fornitore">
                        <label>Opzioni (una per riga):</label>
                        <textarea name="fornitoreOptions" rows="3">${existingConfig?.attributes?.fornitore?.options?.join('\n') || ''}</textarea>
                    </div>
                </div>
                
                <div class="form-actions">
                    <button type="submit" class="btn-primary">
                        <i class="fas fa-save"></i> ${existingConfig ? 'Aggiorna' : 'Salva'} Configurazione
                    </button>
                    <button type="button" onclick="this.closest('.modal').remove()" class="btn-secondary">
                        Annulla
                    </button>
                </div>
            </form>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Setup eventi radio buttons
    modal.querySelectorAll('input[type="radio"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            const attrName = e.target.name.replace('Type', '');
            const optionsDiv = modal.querySelector(`.dropdown-options[data-attr="${attrName}"]`);
            if (optionsDiv) {
                optionsDiv.style.display = e.target.value === 'dropdown' ? 'block' : 'none';
            }
        });
    });
    
    // Setup submit
    document.getElementById('materialConfigForm').onsubmit = async (e) => {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const config = {
            name: document.getElementById('configMaterialName').value,
            abbreviation: document.getElementById('configAbbreviation').value.toUpperCase(),
            marcaType: formData.get('marcaType'),
            marcaOptions: formData.get('marcaOptions')?.split('\n').filter(o => o.trim()) || [],
            spessoreType: formData.get('spessoreType'),
            spessoreOptions: formData.get('spessoreOptions')?.split('\n').filter(o => o.trim()) || [],
            coloreType: formData.get('coloreType'),
            coloreOptions: formData.get('coloreOptions')?.split('\n').filter(o => o.trim()) || [],
            coloreSecType: formData.get('coloreSecType'),
            coloreSecOptions: formData.get('coloreSecOptions')?.split('\n').filter(o => o.trim()) || [],
            fornitoreType: formData.get('fornitoreType'),
            fornitoreOptions: formData.get('fornitoreOptions')?.split('\n').filter(o => o.trim()) || []
        };
        
        let result;
        if (existingConfig) {
            // Modifica esistente
            const updateData = {
                name: config.name,
                abbreviation: config.abbreviation,
                attributes: {
                    marca: { type: config.marcaType, options: config.marcaOptions },
                    spessore: { type: config.spessoreType, options: config.spessoreOptions },
                    colore: { type: config.coloreType, options: config.coloreOptions },
                    colore_secondario: { type: config.coloreSecType, options: config.coloreSecOptions },
                    fornitore: { type: config.fornitoreType, options: config.fornitoreOptions }
                }
            };
            result = await DB.materials.update(existingConfig.id, updateData);
        } else {
            // Nuova creazione
            result = await DB.materials.create(config);
        }
        
        if (result.success) {
            showToast(`Materia prima "${config.name}" ${existingConfig ? 'aggiornata' : 'configurata'} con successo!`, 'success');
            modal.remove();
            if (!existingConfig) {
                document.getElementById('newMaterial').value = '';
            }
            loadMaterialsSettings(); // Ricarica lista
            // Ricarica anche le referenze se sono visualizzate
            if (currentSection === 'gestione') {
                loadReferences();
            }
        } else {
            showToast('Errore: ' + result.error, 'error');
        }
    };
}


window.editMaterialConfig = async function(id) {
    // Recupera configurazione esistente
    const result = await DB.materials.getById(id);
    
    if (result.success) {
        // Apri form con dati esistenti
        showMaterialConfigForm(result.data.name, result.data);
    } else {
        showToast('Errore nel recupero della configurazione', 'error');
    }
};


window.deleteMaterialConfig = async function(id) {
    if (confirm('Eliminare questa configurazione? Le referenze esistenti non saranno modificate.')) {
        const result = await DB.materials.delete(id);
        if (result.success) {
            showToast('Configurazione eliminata', 'success');
            loadMaterialsSettings();
        }
    }
};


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


// === FUNZIONI GLOBALI (accessibili da HTML onclick) ===


// Modifica referenza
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


// Impiega referenza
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


// Elimina settore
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


// Ripristina dal cestino
window.restoreItem = async function(id) {
    const result = await DB.trash.restore(id);
    if (result.success) {
        showToast('Elemento ripristinato', 'success');
        loadTrash();
    }
};


// Modifica configurazione materiale
window.editMaterialConfig = async function(id) {
    // Recupera configurazione esistente
    const result = await DB.materials.getById(id);
    
    if (result.success) {
        // Apri form con dati esistenti
        showMaterialConfigForm(result.data.name, result.data);
    } else {
        showToast('Errore nel recupero della configurazione', 'error');
    }
};


// Elimina configurazione materiale
window.deleteMaterialConfig = async function(id) {
    if (confirm('Eliminare questa configurazione? Le referenze esistenti non saranno modificate.')) {
        const result = await DB.materials.delete(id);
        if (result.success) {
            showToast('Configurazione eliminata', 'success');
            loadMaterialsSettings();
        }
    }
};


// Aggiorna campi dimensioni
window.updateDimensionFields = function(type) {
    const dimFields = document.getElementById('dimensionFields');
    if (!dimFields) return;
    
    if (type === 'sfrido') {
        dimFields.innerHTML = `
            <select id="shapeSelect" onchange="updateShapeInputs(this.value)" required>
                <option value="">Seleziona forma...</option>
                <option value="rettangolo">Rettangolo</option>
                <option value="L">Forma a L</option>
                <option value="U">Forma a U</option>
                <option value="cerchio">Cerchio</option>
                <option value="triangolo">Triangolo Rettangolo</option>
                <option value="trapezio">Trapezio</option>
            </select>
            <div id="shapeInputs" style="margin-top: 10px;"></div>
        `;
    } else {
        dimFields.innerHTML = `
            <div style="display: flex; gap: 10px;">
                <input type="number" id="dimLength" placeholder="Lunghezza" required>
                <span>×</span>
                <input type="number" id="dimWidth" placeholder="Larghezza" required>
            </div>
        `;
    }
};


// Aggiorna input forma
window.updateShapeInputs = function(shape) {
    const shapeInputs = document.getElementById('shapeInputs');
    if (!shapeInputs) return;
    
    switch(shape) {
        case 'rettangolo':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Base (mm)" id="dimBase" required>
                <input type="number" placeholder="Altezza (mm)" id="dimHeight" required>
            `;
            break;
        case 'cerchio':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Diametro (mm)" id="dimDiameter" required>
            `;
            break;
        case 'triangolo':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Cateto A (mm)" id="dimCatA" required>
                <input type="number" placeholder="Cateto B (mm)" id="dimCatB" required>
            `;
            break;
        case 'L':
            shapeInputs.innerHTML = `
                <p style="font-size: 12px; color: #6b7280;">Inserisci le dimensioni dei 6 segmenti:</p>
                <input type="number" placeholder="Segmento A" id="dimA" required>
                <input type="number" placeholder="Segmento B" id="dimB" required>
                <input type="number" placeholder="Segmento C" id="dimC" required>
                <input type="number" placeholder="Segmento D" id="dimD" required>
                <input type="number" placeholder="Segmento E" id="dimE" required>
                <input type="number" placeholder="Segmento F" id="dimF" required>
            `;
            break;
        case 'U':
            shapeInputs.innerHTML = `
                <p style="font-size: 12px; color: #6b7280;">Inserisci le dimensioni dei segmenti:</p>
                <input type="number" placeholder="Larghezza totale" id="dimWidth" required>
                <input type="number" placeholder="Altezza totale" id="dimHeight" required>
                <input type="number" placeholder="Spessore bracci" id="dimThickness" required>
            `;
            break;
        case 'trapezio':
            shapeInputs.innerHTML = `
                <input type="number" placeholder="Base maggiore (mm)" id="dimBase1" required>
                <input type="number" placeholder="Base minore (mm)" id="dimBase2" required>
                <input type="number" placeholder="Altezza (mm)" id="dimHeight" required>
            `;
            break;
    }
};


/* === FINE INTERFACE.JS === */