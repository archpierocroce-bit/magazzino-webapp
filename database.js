/* === DATABASE.JS - GESTIONE SUPABASE === */


// === CONFIGURAZIONE SUPABASE ===
const SUPABASE_URL = 'https://otduoxizayupkfmsqkzq.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im90ZHVveGl6YXl1cGtmbXNxa3pxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU2MTc4MjgsImV4cCI6MjA3MTE5MzgyOH0.-i8Le7UdpEF_xHwep0biOEUmkrCvLWq163JT-ZhmRoc';


// Verifica che window.supabase sia disponibile
if (typeof window.supabase === 'undefined') {
    console.error('ERRORE: Supabase SDK non caricato!');
    alert('Errore: Impossibile connettersi al database. Verifica la connessione internet.');
} else {
    // Inizializza client Supabase
    var supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    console.log('Supabase inizializzato correttamente');
}


// === OGGETTO DATABASE PRINCIPALE ===
const DB = {
    
    // === AUTENTICAZIONE ===
    auth: {
        // Login utente
        async login(email, password) {
            try {
                const { data, error } = await supabase.auth.signInWithPassword({
                    email: email,
                    password: password
                });
                
                if (error) throw error;
                
                // Salva info utente in localStorage
                localStorage.setItem('user', JSON.stringify(data.user));
                return { success: true, user: data.user };
            } catch (error) {
                console.error('Errore login:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Logout utente
        async logout() {
            try {
                const { error } = await supabase.auth.signOut();
                if (error) throw error;
                
                localStorage.removeItem('user');
                return { success: true };
            } catch (error) {
                console.error('Errore logout:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Verifica sessione attiva
        async checkSession() {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                return session;
            } catch (error) {
                console.error('Errore verifica sessione:', error);
                return null;
            }
        },
        
        // Ottieni utente corrente
        getCurrentUser() {
            const userStr = localStorage.getItem('user');
            return userStr ? JSON.parse(userStr) : null;
        },
        
        // Determina ruolo utente
        getUserRole(email) {
            // Admin
            if (email === 'archpierocroce@gmail.com') return 'admin';
            
            // Qui puoi aggiungere altri utenti
            // Per ora tutti gli altri sono 'operatore'
            return 'operatore';
        }
    },
    
    // === GESTIONE REFERENZE (inventory_items) ===
    references: {
        // Ottieni tutte le referenze
        async getAll(filters = {}) {
            try {
                let query = supabase.from('inventory_items').select('*');
                
                // Applica filtri se presenti
                if (filters.material) {
                    query = query.eq('material', filters.material);
                }
                if (filters.type) {
                    query = query.eq('type', filters.type);
                }
                if (filters.search) {
                    query = query.ilike('description', `%${filters.search}%`);
                }
                
                // Ordina per data creazione
                query = query.order('created_at', { ascending: false });
                
                const { data, error } = await query;
                if (error) throw error;
                
                return { success: true, data: data || [] };
            } catch (error) {
                console.error('Errore recupero referenze:', error);
                return { success: false, error: error.message, data: [] };
            }
        },
        
        // Crea nuova referenza
        async create(refData) {
            try {
                // Genera ID con nuovo formato [abbreviazione]-[numero]
                refData.id = await this.generateId(refData.material);
                refData.created_at = new Date().toISOString();
                refData.status = 'disponibile';
                
                const { data, error } = await supabase
                    .from('inventory_items')
                    .insert([refData])
                    .select();
                
                if (error) throw error;
                
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore creazione referenza:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Aggiorna referenza
        async update(id, updates) {
            try {
                updates.updated_at = new Date().toISOString();
                
                const { data, error } = await supabase
                    .from('inventory_items')
                    .update(updates)
                    .eq('id', id)
                    .select();
                
                if (error) throw error;
                
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore aggiornamento referenza:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Elimina referenza (sposta nel cestino)
        async delete(id) {
            try {
                // Non elimina veramente, ma marca come eliminata
                const updates = {
                    deleted_at: new Date().toISOString(),
                    status: 'eliminato'
                };
                
                return await this.update(id, updates);
            } catch (error) {
                console.error('Errore eliminazione referenza:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Genera ID univoco per referenza con formato [ABBR]-[0001]
        async generateId(materialName) {
            try {
                let abbr = 'REF'; // Default abbreviation
                
                // Prova a recuperare configurazione materiale per ottenere abbreviazione
                try {
                    const { data: configs } = await supabase
                        .from('material_configs')
                        .select('abbreviation')
                        .eq('name', materialName)
                        .single();
                    
                    if (configs?.abbreviation) {
                        abbr = configs.abbreviation;
                    } else {
                        // Se non trova configurazione, usa prime 3 lettere del nome
                        abbr = materialName ? materialName.substring(0, 3).toUpperCase() : 'REF';
                    }
                } catch (configError) {
                    // Se la tabella non esiste o c'è un errore, usa abbreviazione di default
                    console.warn('Configurazione materiale non trovata, uso abbreviazione default');
                    abbr = materialName ? materialName.substring(0, 3).toUpperCase() : 'REF';
                }
                
                // Trova il numero progressivo più alto per questo materiale
                let nextNum = 1;
                try {
                    const { data: refs } = await supabase
                        .from('inventory_items')
                        .select('id')
                        .like('id', `${abbr}-%`)
                        .order('id', { ascending: false })
                        .limit(1);
                    
                    if (refs && refs.length > 0) {
                        const lastId = refs[0].id;
                        const parts = lastId.split('-');
                        if (parts.length >= 2) {
                            const lastNum = parseInt(parts[1]);
                            nextNum = isNaN(lastNum) ? 1 : lastNum + 1;
                        }
                    }
                } catch (refError) {
                    console.warn('Errore nel recupero ultimo ID, uso progressivo 1');
                }
                
                // Formatta con zeri iniziali (0001, 0002, etc.)
                const numStr = nextNum.toString().padStart(4, '0');
                
                return `${abbr}-${numStr}`;
            } catch (error) {
                console.error('Errore generazione ID:', error);
                // Fallback completo al vecchio sistema
                const timestamp = Date.now().toString(36);
                const random = Math.random().toString(36).substr(2, 3);
                return `REF-${timestamp}-${random}`.toUpperCase();
            }
        },
        
        // Aggiorna referenze quando il materiale viene modificato
        async updateByMaterial(oldName, newName) {
            try {
                const { error } = await supabase
                    .from('inventory_items')
                    .update({ material: newName, updated_at: new Date().toISOString() })
                    .eq('material', oldName);
                
                if (error) throw error;
                return { success: true };
            } catch (error) {
                console.error('Errore aggiornamento referenze per materiale:', error);
                return { success: false, error: error.message };
            }
        }
    },
    
    /* === CONTINUA NELLA PARTE 2 === */
    /* Mancano: materials, sectors, trash, import, stats */
    
    // === GESTIONE MATERIALI ===
    materials: {
        // Ottieni configurazioni materiali
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('material_configs')
                    .select('*')
                    .order('name');
                
                if (error) throw error;
                return { success: true, data: data || [] };
            } catch (error) {
                console.error('Errore recupero materiali:', error);
                return { success: false, error: error.message, data: [] };
            }
        },
        
        // Crea nuovo materiale con configurazione attributi
        async create(materialData) {
            try {
                // Struttura per salvare configurazione attributi
                const config = {
                    name: materialData.name,
                    abbreviation: materialData.abbreviation || materialData.name.substring(0, 3).toUpperCase(),
                    attributes: {
                        marca: { type: materialData.marcaType || 'text', options: materialData.marcaOptions || [] },
                        spessore: { type: materialData.spessoreType || 'text', options: materialData.spessoreOptions || [] },
                        colore: { type: materialData.coloreType || 'text', options: materialData.coloreOptions || [] },
                        colore_secondario: { type: materialData.coloreSecType || 'text', options: materialData.coloreSecOptions || [] },
                        fornitore: { type: materialData.fornitoreType || 'text', options: materialData.fornitoreOptions || [] }
                    }
                };
                
                const { data, error } = await supabase
                    .from('material_configs')
                    .insert([config])
                    .select();
                
                if (error) throw error;
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore creazione materiale:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Aggiorna configurazione materiale
        async update(id, updates) {
            try {
                // Prima recupera il nome vecchio per aggiornare le referenze
                const { data: oldConfig } = await supabase
                    .from('material_configs')
                    .select('name')
                    .eq('id', id)
                    .single();
                
                const oldName = oldConfig?.name;
                
                // Aggiorna la configurazione
                const { data, error } = await supabase
                    .from('material_configs')
                    .update(updates)
                    .eq('id', id)
                    .select();
                
                if (error) throw error;
                
                // Se il nome è cambiato, aggiorna tutte le referenze
                if (oldName && updates.name && oldName !== updates.name) {
                    await DB.references.updateByMaterial(oldName, updates.name);
                }
                
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore aggiornamento materiale:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Elimina configurazione materiale
        async delete(id) {
            try {
                const { error } = await supabase
                    .from('material_configs')
                    .delete()
                    .eq('id', id);
                
                if (error) throw error;
                return { success: true };
            } catch (error) {
                console.error('Errore eliminazione materiale:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Ottieni configurazione singolo materiale
        async getById(id) {
            try {
                const { data, error } = await supabase
                    .from('material_configs')
                    .select('*')
                    .eq('id', id)
                    .single();
                
                if (error) throw error;
                return { success: true, data: data };
            } catch (error) {
                console.error('Errore recupero materiale:', error);
                return { success: false, error: error.message };
            }
        }
    },
    
    // === GESTIONE SETTORI ===
    sectors: {
        // Ottieni tutti i settori
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('sectors')
                    .select('*')
                    .order('name');
                
                if (error) throw error;
                return { success: true, data: data || [] };
            } catch (error) {
                console.error('Errore recupero settori:', error);
                return { success: false, error: error.message, data: [] };
            }
        },
        
        // Crea nuovo settore
        async create(name) {
            try {
                const { data, error } = await supabase
                    .from('sectors')
                    .insert([{ name: name }])
                    .select();
                
                if (error) throw error;
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore creazione settore:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Elimina settore
        async delete(id) {
            try {
                const { error } = await supabase
                    .from('sectors')
                    .delete()
                    .eq('id', id);
                
                if (error) throw error;
                return { success: true };
            } catch (error) {
                console.error('Errore eliminazione settore:', error);
                return { success: false, error: error.message };
            }
        }
    },
    
    // === GESTIONE CESTINO ===
    trash: {
        // Ottieni elementi eliminati
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('inventory_items')
                    .select('*')
                    .eq('status', 'eliminato')
                    .order('deleted_at', { ascending: false });
                
                if (error) throw error;
                return { success: true, data: data || [] };
            } catch (error) {
                console.error('Errore recupero cestino:', error);
                return { success: false, error: error.message, data: [] };
            }
        },
        
        // Ripristina elemento
        async restore(id) {
            try {
                const updates = {
                    deleted_at: null,
                    status: 'disponibile'
                };
                
                const { data, error } = await supabase
                    .from('inventory_items')
                    .update(updates)
                    .eq('id', id)
                    .select();
                
                if (error) throw error;
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore ripristino:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Svuota cestino
        async empty() {
            try {
                const { error } = await supabase
                    .from('inventory_items')
                    .delete()
                    .eq('status', 'eliminato');
                
                if (error) throw error;
                return { success: true };
            } catch (error) {
                console.error('Errore svuotamento cestino:', error);
                return { success: false, error: error.message };
            }
        }
    },
    
    /* === CONTINUA NELLA PARTE 3 === */
    /* Mancano: import, stats, scraps */
    
    // === IMPORT CSV/EXCEL ===
    import: {
        // Importa da file CSV
        async fromCSV(fileContent) {
            try {
                // Parse CSV (assumiamo formato: material,type,brand,thickness,color,dimensions,quantity,supplier,position)
                const lines = fileContent.split('\n');
                const headers = lines[0].split(',').map(h => h.trim());
                const results = [];
                
                for (let i = 1; i < lines.length; i++) {
                    if (!lines[i].trim()) continue;
                    
                    const values = lines[i].split(',').map(v => v.trim());
                    const refData = {
                        material: values[0],
                        type: values[1] || 'lastra',
                        brand: values[2],
                        thickness: values[3],
                        color: values[4],
                        dimensions: values[5],
                        quantity: parseInt(values[6]) || 1,
                        supplier: values[7],
                        position: values[8],
                        status: 'disponibile',
                        id: DB.references.generateId(),
                        created_at: new Date().toISOString()
                    };
                    
                    const { data, error } = await supabase
                        .from('inventory_items')
                        .insert([refData])
                        .select();
                    
                    if (error) {
                        results.push({ success: false, row: i, error: error.message });
                    } else {
                        results.push({ success: true, row: i, data: data[0] });
                    }
                }
                
                return { 
                    success: true, 
                    total: results.length,
                    successful: results.filter(r => r.success).length,
                    failed: results.filter(r => !r.success).length,
                    results: results
                };
            } catch (error) {
                console.error('Errore import CSV:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Importa da Excel
        async fromExcel(fileBuffer) {
            try {
                // Qui dovrai usare una libreria come SheetJS
                // Per ora simulo il processo
                console.log('Import Excel non ancora implementato');
                return { success: false, error: 'Funzione in sviluppo' };
            } catch (error) {
                console.error('Errore import Excel:', error);
                return { success: false, error: error.message };
            }
        }
    },
    
    // === STATISTICHE DASHBOARD ===
    stats: {
        // Ottieni statistiche generali
        async getOverview() {
            try {
                // Totale referenze
                const { count: total } = await supabase
                    .from('inventory_items')
                    .select('*', { count: 'exact', head: true })
                    .neq('status', 'eliminato');
                
                // In esaurimento (quantità <= 2)
                const { data: lowStock } = await supabase
                    .from('inventory_items')
                    .select('*')
                    .lte('quantity', 2)
                    .neq('status', 'eliminato');
                
                // In lavorazione
                const { data: inWork } = await supabase
                    .from('inventory_items')
                    .select('*')
                    .eq('status', 'in_lavorazione');
                
                // Sfridi disponibili
                const { data: scraps } = await supabase
                    .from('inventory_items')
                    .select('*')
                    .eq('type', 'sfrido')
                    .eq('status', 'disponibile');
                
                return {
                    success: true,
                    data: {
                        total: total || 0,
                        lowStock: lowStock?.length || 0,
                        inWork: inWork?.length || 0,
                        scraps: scraps?.length || 0,
                        alerts: lowStock || []
                    }
                };
            } catch (error) {
                console.error('Errore statistiche:', error);
                return { success: false, error: error.message };
            }
        }
    },
    
    // === GESTIONE SFRIDI ===
    scraps: {
        // Crea sfrido da lastra
        async createFromSheet(sheetId, scrapData) {
            try {
                // Recupera dati lastra originale
                const { data: sheet } = await supabase
                    .from('inventory_items')
                    .select('*')
                    .eq('id', sheetId)
                    .single();
                
                if (!sheet) throw new Error('Lastra non trovata');
                
    // === GESTIONE SFRIDI ===
    scraps: {
        // Crea sfrido da lastra
        async createFromSheet(sheetId, scrapData) {
            try {
                // Recupera dati lastra originale
                const { data: sheet } = await supabase
                    .from('inventory_items')
                    .select('*')
                    .eq('id', sheetId)
                    .single();
                
                if (!sheet) throw new Error('Lastra non trovata');
                
                // Crea nuovo sfrido
                const newScrap = {
                    ...sheet,
                    id: await DB.references.generateId(sheet.material),
                    type: 'sfrido',
                    parent_id: sheetId,
                    shape: scrapData.shape,
                    dimensions: scrapData.dimensions,
                    quantity: 1,
                    created_at: new Date().toISOString(),
                    status: 'disponibile'
                };
                
                // Rimuovi campi non necessari
                delete newScrap.invoice_number;
                delete newScrap.purchase_date;
                
                const { data, error } = await supabase
                    .from('inventory_items')
                    .insert([newScrap])
                    .select();
                
                if (error) throw error;
                
                // Aggiorna quantità lastra originale
                await DB.references.update(sheetId, {
                    quantity: sheet.quantity - 1
                });
                
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore creazione sfrido:', error);
                return { success: false, error: error.message };
            }
        },
                
                // Rimuovi campi non necessari
                delete newScrap.invoice_number;
                delete newScrap.purchase_date;
                
                const { data, error } = await supabase
                    .from('inventory_items')
                    .insert([newScrap])
                    .select();
                
                if (error) throw error;
                
                // Aggiorna quantità lastra originale
                await DB.references.update(sheetId, {
                    quantity: sheet.quantity - 1
                });
                
                return { success: true, data: data[0] };
            } catch (error) {
                console.error('Errore creazione sfrido:', error);
                return { success: false, error: error.message };
            }
        },
        
        // Calcola dimensioni bounding box per forme
        calculateBoundingBox(shape, dimensions) {
            switch (shape) {
                case 'rettangolo':
                    return `${dimensions.width}x${dimensions.height}`;
                case 'cerchio':
                    return `Ø${dimensions.diameter}`;
                case 'L':
                    return `${dimensions.width}x${dimensions.height} (L)`;
                case 'U':
                    return `${dimensions.width}x${dimensions.height} (U)`;
                case 'triangolo':
                    return `${dimensions.base}x${dimensions.height} (△)`;
                case 'trapezio':
                    return `${dimensions.base1}-${dimensions.base2}x${dimensions.height} (⏢)`;
                default:
                    return 'Forma custom';
            }
        }
    },
    
    // === FUNZIONI UTILITY ===
    utils: {
        // Genera QR code per referenza
        generateQR(refId) {
            // URL per QR code (puoi usare una libreria come qrcode.js)
            const qrData = `REF:${refId}`;
            return qrData;
        },
        
        // Valida dati referenza
        validateReference(data) {
            const errors = [];
            
            if (!data.material) errors.push('Materiale richiesto');
            if (!data.type) errors.push('Tipologia richiesta');
            if (!data.quantity || data.quantity < 0) errors.push('Quantità non valida');
            if (!data.position) errors.push('Posizione richiesta');
            
            return {
                valid: errors.length === 0,
                errors: errors
            };
        },
        
        // Formatta data per visualizzazione
        formatDate(dateString) {
            if (!dateString) return '-';
            const date = new Date(dateString);
            return date.toLocaleDateString('it-IT');
        }
    }
};


// === ESPORTA OGGETTO DATABASE ===
window.DB = DB;


/* === FINE DATABASE.JS === */