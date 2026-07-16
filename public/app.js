// CUSMMS SPA Client Application Logic

// Application State
const state = {
    token: localStorage.getItem('cusmms_token') || null,
    user: null,
    activeView: 'dashboard',
    products: [],
    inventory: [],
    staff: [],
    sections: [],
    activeReportType: 'products',
    charts: {
        trend: null,
        category: null
    }
};

// --- DOM ELEMENTS & SETUP ---
document.addEventListener('DOMContentLoaded', () => {
    // Check initial authentication
    if (state.token) {
        verifySession();
    } else {
        showLoginView();
    }

    // Initialize Lucide Icons
    lucide.createIcons();

    // Event Listeners
    initEventListeners();
});

// Verify if stored token is valid
async function verifySession() {
    try {
        const response = await fetch('/api/auth/me', {
            headers: { 'Authorization': `Bearer ${state.token}` }
        });

        if (response.ok) {
            const data = await response.json();
            state.user = data.staff;
            showDashboardView();
            loadAllData();
        } else {
            showToast('Session expired. Please sign in again.', 'warning');
            logout();
        }
    } catch (err) {
        console.error("Session verification error:", err);
        showToast('Network error verifying session.', 'error');
        showLoginView();
    }
}

// Show/Hide Top-Level Layout Views
function showLoginView() {
    document.getElementById('login-view').classList.remove('hidden');
    document.getElementById('main-dashboard-view').classList.add('hidden');
    state.token = null;
    state.user = null;
    localStorage.removeItem('cusmms_token');
}

function showDashboardView() {
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('main-dashboard-view').classList.remove('hidden');
    
    // Set user header badge
    if (state.user) {
        const initials = getInitials(state.user.name);
        document.getElementById('header-user-avatar').innerText = initials;
        document.getElementById('profile-card-avatar').innerText = initials;
        
        document.getElementById('header-user-name').innerText = shortenName(state.user.name);
        document.getElementById('header-user-role').innerText = state.user.Role || 'Staff';
        
        // Load user profile details
        document.getElementById('profile-card-name').innerText = state.user.name;
        document.getElementById('profile-card-badge').innerText = state.user.AdminRole || state.user.Role;
        document.getElementById('profile-card-email').innerText = state.user.email;
        document.getElementById('profile-card-phone').innerText = state.user.phone;
        document.getElementById('profile-card-joined').innerText = `Joined ${formatDate(state.user.joinedDate)}`;
    }
}

// Load datasets from Server
function loadAllData() {
    fetchDashboardStats();
    fetchDashboardCharts();
    fetchSections();
}

// --- EVENT LISTENERS INITIALIZATION ---
function initEventListeners() {
    // Login form submission
    document.getElementById('login-form').addEventListener('submit', handleLogin);

    // Logout actions
    document.getElementById('logout-button').addEventListener('click', logout);
    document.getElementById('header-logout').addEventListener('click', logout);

    // Sidebar navigation tabs
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            navItems.forEach(n => n.classList.remove('active'));
            item.classList.add('active');
            const target = item.getAttribute('data-target');
            switchView(target);
        });
    });

    // Dark Mode Toggle
    document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

    // Global Search Keypress
    document.getElementById('global-search').addEventListener('input', handleGlobalSearch);

    // Product View specific triggers
    document.getElementById('products-search').addEventListener('input', fetchProducts);
    document.getElementById('filter-product-category').addEventListener('change', fetchProducts);
    document.getElementById('btn-add-product').addEventListener('click', () => showProductModal());
    document.getElementById('prod-category').addEventListener('change', toggleProductFormCategory);
    document.getElementById('product-form').addEventListener('submit', handleProductSubmit);
    document.getElementById('btn-bulk-upload').addEventListener('click', () => showModal('modal-bulk'));
    document.getElementById('btn-submit-bulk').addEventListener('click', handleBulkUploadSubmit);

    // Staff View specific triggers
    document.getElementById('staff-search').addEventListener('input', fetchStaff);
    document.getElementById('filter-staff-role').addEventListener('change', fetchStaff);
    document.getElementById('filter-staff-status').addEventListener('change', fetchStaff);
    document.getElementById('btn-add-staff').addEventListener('click', () => showStaffModal());
    document.getElementById('staff-role').addEventListener('change', toggleStaffFormRole);
    document.getElementById('staff-form').addEventListener('submit', handleStaffSubmit);

    // Section View specific triggers
    document.getElementById('btn-add-section').addEventListener('click', () => showSectionModal());
    document.getElementById('section-form').addEventListener('submit', handleSectionSubmit);

    // Inventory View specific triggers
    document.getElementById('inventory-search').addEventListener('input', fetchInventory);
    document.getElementById('inventory-adjust-form').addEventListener('submit', handleInventoryAdjustSubmit);

    // Reports View specific triggers
    const reportSelectors = document.querySelectorAll('.report-selector');
    reportSelectors.forEach(btn => {
        btn.addEventListener('click', () => {
            reportSelectors.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const report = btn.getAttribute('data-report');
            loadReportPreview(report);
        });
    });
    document.getElementById('btn-export-download').addEventListener('click', handleReportExport);

    // Profile View specific triggers
    document.getElementById('profile-edit-form').addEventListener('submit', handleProfileSubmit);
    document.getElementById('btn-cancel-profile').addEventListener('click', () => {
        document.getElementById('profile-edit-form').reset();
        fillProfileForm();
    });

    // Settings View specific triggers
    document.getElementById('settings-password-form').addEventListener('submit', handleSettingsPasswordSubmit);

    // Global click listener to close Notification Dropdown when clicking outside
    document.getElementById('notification-bell').addEventListener('click', (e) => {
        e.stopPropagation();
        const menu = document.getElementById('notification-menu');
        menu.classList.toggle('hidden');
    });
    document.addEventListener('click', () => {
        document.getElementById('notification-menu').classList.add('hidden');
    });
    document.getElementById('notification-menu').addEventListener('click', (e) => {
        e.stopPropagation();
    });
}

// --- CORE UTILITIES ---
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle';
    if (type === 'warning') iconName = 'alert-triangle';
    if (type === 'error') iconName = 'x-circle';

    toast.innerHTML = `
        <i data-lucide="${iconName}"></i>
        <div>${message}</div>
    `;
    container.appendChild(toast);
    lucide.createIcons();

    // Auto-remove after 4 seconds
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) reverse forwards';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function showModal(modalId) {
    document.getElementById('modal-backdrop').classList.remove('hidden');
    document.getElementById(modalId).classList.remove('hidden');
}

function closeModal(modalId) {
    document.getElementById('modal-backdrop').classList.add('hidden');
    document.getElementById(modalId).classList.add('hidden');
}

// Helper to get authorization headers
function getHeaders() {
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.token}`
    };
}

// --- VIEW ROUTING ---
function switchView(target) {
    state.activeView = target;
    
    // Hide all views
    const views = document.querySelectorAll('.content-view');
    views.forEach(v => v.classList.add('hidden'));

    // Reset global search bar value when switching tabs
    document.getElementById('global-search').value = '';

    // Route views
    if (target === 'dashboard') {
        document.getElementById('view-dashboard').classList.remove('hidden');
        loadAllData();
    } else if (target === 'inventory') {
        document.getElementById('view-inventory').classList.remove('hidden');
        fetchInventory();
    } else if (target === 'sections') {
        document.getElementById('view-sections').classList.remove('hidden');
        fetchSections();
    } else if (target === 'reports') {
        document.getElementById('view-reports').classList.remove('hidden');
        loadReportPreview('products');
    } else if (target.startsWith('products-')) {
        document.getElementById('view-products').classList.remove('hidden');
        
        // Customize product view headers and filter based on selection
        const filterCategory = document.getElementById('filter-product-category');
        const title = document.getElementById('products-view-title');
        const desc = document.getElementById('products-view-desc');
        
        if (target === 'products-food') {
            filterCategory.value = 'Food';
            filterCategory.disabled = true;
            title.innerText = "Food Products Catalog";
            desc.innerText = "Manage food products, perishables storage conditions, and expiry dates";
        } else if (target === 'products-nonfood') {
            filterCategory.value = 'Non-Food';
            filterCategory.disabled = true;
            title.innerText = "Non-Food Catalog";
            desc.innerText = "Manage apparel, electronics, materials, and warranty durations";
        } else {
            filterCategory.value = '';
            filterCategory.disabled = false;
            title.innerText = "Product Catalog";
            desc.innerText = "Browse, add, and adjust CUSMMS products";
        }
        fetchProducts();
    } else if (target.startsWith('staff-')) {
        document.getElementById('view-staff').classList.remove('hidden');
        
        const filterRole = document.getElementById('filter-staff-role');
        const title = document.getElementById('staff-view-title');
        const desc = document.getElementById('staff-view-desc');
        const assignedLabel = document.getElementById('th-staff-assigned-label');

        if (target === 'staff-admins') {
            filterRole.value = 'Admin';
            filterRole.disabled = true;
            title.innerText = "Admin Management";
            desc.innerText = "Manage system administrators and access privileges";
            assignedLabel.innerText = "Admin Role / Access Level";
        } else if (target === 'staff-attendants') {
            filterRole.value = 'Sales Attendant';
            filterRole.disabled = true;
            title.innerText = "Sales Attendants Directory";
            desc.innerText = "Manage sales floor staff, schedules, and aisle assignments";
            assignedLabel.innerText = "Shift Schedule / Assigned Aisle";
        } else {
            filterRole.value = '';
            filterRole.disabled = false;
            title.innerText = "Staff Management";
            desc.innerText = "View and manage staff roles, contact information, and statuses";
            assignedLabel.innerText = "Section / Shift";
        }
        fetchStaff();
    } else if (target === 'profile') {
        document.getElementById('view-profile').classList.remove('hidden');
        fillProfileForm();
    } else if (target === 'settings') {
        document.getElementById('view-settings').classList.remove('hidden');
    }
    
    lucide.createIcons();
}

// --- AUTHENTICATION HANDLERS ---
async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        if (response.ok) {
            const data = await response.json();
            state.token = data.token;
            state.user = data.staff;
            
            if (document.getElementById('remember-me').checked) {
                localStorage.setItem('cusmms_token', state.token);
            }
            
            showDashboardView();
            loadAllData();
            showToast(`Welcome back, ${state.user.name}!`, 'success');
        } else {
            const err = await response.json();
            showToast(err.error || 'Authentication failed', 'error');
        }
    } catch (err) {
        console.error(err);
        showToast('Server connection failed.', 'error');
    }
}

function logout() {
    state.token = null;
    state.user = null;
    localStorage.removeItem('cusmms_token');
    showLoginView();
    showToast('Logged out successfully.', 'info');
}

// --- DASHBOARD API FETCHERS ---
async function fetchDashboardStats() {
    try {
        const response = await fetch('/api/dashboard/stats', { headers: getHeaders() });
        if (!response.ok) return;

        const stats = await response.json();
        
        document.getElementById('stat-products').innerText = stats.totalProducts;
        document.getElementById('stat-inventory').innerText = stats.totalInventory;
        document.getElementById('stat-staff').innerText = stats.totalStaff;
        document.getElementById('stat-food').innerText = stats.foodProducts;
        document.getElementById('stat-non-food').innerText = stats.nonFoodProducts;
        document.getElementById('stat-low-stock').innerText = stats.lowStockItems;
        document.getElementById('stat-value').innerText = formatCurrency(stats.inventoryValue);
    } catch (err) {
        console.error("Stats fetching error:", err);
    }
}

async function fetchDashboardCharts() {
    try {
        const response = await fetch('/api/dashboard/charts', { headers: getHeaders() });
        if (!response.ok) return;

        const data = await response.json();
        
        // 1. Draw/Update Charts
        drawCharts(data.inventoryTrend, data.categoryDistribution);
        
        // 2. Populate Low Stock Widget
        const lowStockContainer = document.getElementById('widget-low-stock-list');
        document.getElementById('widget-low-stock-count').innerText = data.lowStockAlerts.length;
        if (data.lowStockAlerts.length === 0) {
            lowStockContainer.innerHTML = `<div class="empty-state">No low stock items.</div>`;
        } else {
            lowStockContainer.innerHTML = data.lowStockAlerts.map(item => `
                <div class="alert-item">
                    <div>
                        <h4>${item.ProductName}</h4>
                        <p>ID: ${item.ProductID}</p>
                    </div>
                    <span class="badge badge-error">Stock: ${item.QuantityAvailable} / Reorder: ${item.ReorderLevel}</span>
                </div>
            `).join('');
        }

        // 3. Populate Expiry Warnings Widget
        const expiryContainer = document.getElementById('widget-expiry-list');
        document.getElementById('widget-expiry-count').innerText = data.expiringSoonAlerts.length;
        if (data.expiringSoonAlerts.length === 0) {
            expiryContainer.innerHTML = `<div class="empty-state">No food items expiring soon.</div>`;
        } else {
            expiryContainer.innerHTML = data.expiringSoonAlerts.map(item => `
                <div class="alert-item">
                    <div>
                        <h4>${item.ProductName}</h4>
                        <p>Storage: ${item.StorageCondition}</p>
                    </div>
                    <span class="badge badge-warning">Expires: ${item.ExpiryDate}</span>
                </div>
            `).join('');
        }

        // 4. Populate Activity Logs Widget
        const logsContainer = document.getElementById('widget-activity-list');
        if (data.recentActivities.length === 0) {
            logsContainer.innerHTML = `<div class="empty-state">No recent logs.</div>`;
        } else {
            logsContainer.innerHTML = data.recentActivities.map(log => `
                <div class="log-item">
                    <div class="log-item-icon">
                        <i data-lucide="${getLogIcon(log.Action)}" style="width: 16px; height: 16px;"></i>
                    </div>
                    <div class="log-item-content">
                        <h4>${log.Action}</h4>
                        <p>${log.Details}</p>
                        <span class="log-item-time">${formatTimestamp(log.Timestamp)} by ${log.StaffName}</span>
                    </div>
                </div>
            `).join('');
        }
        
        lucide.createIcons();
    } catch (err) {
        console.error("Charts fetching error:", err);
    }
}

function getLogIcon(action) {
    if (action.includes('Login')) return 'log-in';
    if (action.includes('Product')) return 'package';
    if (action.includes('Inventory')) return 'boxes';
    if (action.includes('Staff')) return 'users';
    if (action.includes('Section')) return 'grid';
    return 'info';
}

function drawCharts(trend, category) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? '#334155' : '#E5E7EB';
    const textColor = isDark ? '#94A3B8' : '#4B5563';

    // Trend chart (Line Chart)
    if (state.charts.trend) state.charts.trend.destroy();
    const trendCtx = document.getElementById('trendChart').getContext('2d');
    state.charts.trend = new Chart(trendCtx, {
        type: 'line',
        data: {
            labels: trend.labels,
            datasets: [{
                label: 'Valuation (₦)',
                data: trend.values,
                borderColor: '#7C3AED',
                backgroundColor: 'rgba(124, 58, 237, 0.08)',
                fill: true,
                tension: 0.35,
                borderWidth: 3,
                pointBackgroundColor: '#F59E0B',
                pointBorderColor: '#7C3AED',
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { color: gridColor }, ticks: { color: textColor } },
                y: { grid: { color: gridColor }, ticks: { color: textColor } }
            }
        }
    });

    // Category distribution chart (Donut)
    if (state.charts.category) state.charts.category.destroy();
    const catCtx = document.getElementById('categoryChart').getContext('2d');
    
    const catLabels = category.map(c => c.name);
    const catValues = category.map(c => c.value);

    state.charts.category = new Chart(catCtx, {
        type: 'doughnut',
        data: {
            labels: catLabels,
            datasets: [{
                data: catValues,
                backgroundColor: ['#5B21B6', '#F59E0B'],
                borderWidth: 2,
                borderColor: isDark ? '#1E293B' : '#FFFFFF'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: textColor, padding: 16 }
                }
            },
            cutout: '65%'
        }
    });
}

// --- PRODUCTS MANAGEMENT ---
async function fetchProducts() {
    const search = document.getElementById('products-search').value;
    const category = document.getElementById('filter-product-category').value;
    
    try {
        const response = await fetch(`/api/products?search=${encodeURIComponent(search)}&category=${category}`, {
            headers: getHeaders()
        });
        if (!response.ok) return;

        const list = await response.json();
        state.products = list;

        const tbody = document.querySelector('#products-table tbody');
        tbody.innerHTML = '';

        if (list.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" class="empty-state">No products found.</td></tr>`;
            return;
        }

        list.forEach(p => {
            const extra1 = p.Category === 'Food' ? p.StorageCondition : p.MaterialType;
            const extra2 = p.Category === 'Food' ? p.ExpiryDate : p.WarrantyPeriod;
            
            tbody.innerHTML += `
                <tr>
                    <td style="font-weight:600;">${p.ProductID}</td>
                    <td>${p.ProductName}</td>
                    <td><span class="badge ${p.Category === 'Food' ? 'badge-active' : 'badge-purple'}">${p.Category}</span></td>
                    <td style="font-weight:500;">${formatCurrency(p.Price)}</td>
                    <td>${p.QuantityAvailable}</td>
                    <td>${extra1 || '-'}</td>
                    <td>${extra2 || '-'}</td>
                    <td>${formatDate(p.DateOfLastUpdate)}</td>
                    <td class="actions-cell">
                        <button class="action-btn" onclick="showProductModal('${p.ProductID}')"><i data-lucide="edit-3"></i></button>
                        <button class="action-btn delete" onclick="deleteProduct('${p.ProductID}')"><i data-lucide="trash-2"></i></button>
                    </td>
                </tr>
            `;
        });

        lucide.createIcons();
    } catch (err) {
        console.error("Products fetching error:", err);
    }
}

function showProductModal(id = null) {
    const form = document.getElementById('product-form');
    form.reset();
    
    if (id) {
        document.getElementById('product-modal-title').innerText = "Edit Product";
        const prod = state.products.find(p => p.ProductID === id);
        if (prod) {
            document.getElementById('prod-id-field').value = prod.ProductID;
            document.getElementById('prod-name').value = prod.ProductName;
            document.getElementById('prod-category').value = prod.Category;
            document.getElementById('prod-price').value = prod.Price;
            document.getElementById('prod-quantity').value = prod.QuantityAvailable;
            document.getElementById('prod-reorder').value = prod.ReorderLevel || 5;

            toggleProductFormCategory();
            
            if (prod.Category === 'Food') {
                document.getElementById('prod-expiry').value = prod.ExpiryDate || '';
                document.getElementById('prod-storage').value = prod.StorageCondition || '';
            } else {
                document.getElementById('prod-material').value = prod.MaterialType || '';
                document.getElementById('prod-warranty').value = prod.WarrantyPeriod || '';
            }
        }
    } else {
        document.getElementById('product-modal-title').innerText = "Add Product";
        document.getElementById('prod-id-field').value = "";
        toggleProductFormCategory();
    }
    
    showModal('modal-product');
    lucide.createIcons();
}

function toggleProductFormCategory() {
    const cat = document.getElementById('prod-category').value;
    if (cat === 'Food') {
        document.getElementById('food-specific-fields').classList.remove('hidden');
        document.getElementById('non-specific-fields').classList.add('hidden');
        document.getElementById('prod-expiry').required = true;
    } else {
        document.getElementById('food-specific-fields').classList.add('hidden');
        document.getElementById('non-specific-fields').classList.remove('hidden');
        document.getElementById('prod-expiry').required = false;
    }
}

async function handleProductSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('prod-id-field').value;
    const isEdit = id && id !== '';

    const payload = {
        productName: document.getElementById('prod-name').value,
        category: document.getElementById('prod-category').value,
        price: parseFloat(document.getElementById('prod-price').value),
        quantityAvailable: parseInt(document.getElementById('prod-quantity').value),
        reorderLevel: parseInt(document.getElementById('prod-reorder').value)
    };

    if (payload.category === 'Food') {
        payload.expiryDate = document.getElementById('prod-expiry').value;
        payload.storageCondition = document.getElementById('prod-storage').value;
    } else {
        payload.materialType = document.getElementById('prod-material').value;
        payload.warrantyPeriod = document.getElementById('prod-warranty').value;
    }

    try {
        const url = isEdit ? `/api/products/${id}` : '/api/products';
        const method = isEdit ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method,
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            closeModal('modal-product');
            fetchProducts();
            showToast(`Product successfully ${isEdit ? 'updated' : 'added'}.`, 'success');
        } else {
            const err = await response.json();
            showToast(err.error || 'Failed to save product', 'error');
        }
    } catch (err) {
        console.error(err);
        showToast('Connection error writing product details.', 'error');
    }
}

async function deleteProduct(id) {
    if (!confirm('Are you sure you want to delete this product? All related inventory metrics will be deleted.')) return;
    try {
        const response = await fetch(`/api/products/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });

        if (response.ok) {
            fetchProducts();
            showToast('Product successfully deleted.', 'success');
        } else {
            showToast('Failed to delete product.', 'error');
        }
    } catch (err) {
        console.error(err);
    }
}

// --- INVENTORY MANAGEMENT ---
async function fetchInventory() {
    const search = document.getElementById('inventory-search').value;
    try {
        const response = await fetch('/api/inventory', { headers: getHeaders() });
        if (!response.ok) return;

        let list = await response.json();
        
        // Local filtering
        if (search.trim() !== '') {
            list = list.filter(item => item.ProductName.toLowerCase().includes(search.toLowerCase()));
        }
        
        state.inventory = list;

        const tbody = document.querySelector('#inventory-table tbody');
        tbody.innerHTML = '';

        if (list.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" class="empty-state">No inventory items.</td></tr>`;
            return;
        }

        list.forEach(inv => {
            const isLowStock = inv.QuantityAvailable <= inv.ReorderLevel;
            const statusBadge = isLowStock 
                ? '<span class="badge badge-error">Low Stock</span>' 
                : '<span class="badge badge-active">In Stock</span>';

            tbody.innerHTML += `
                <tr>
                    <td style="font-weight:600;">${inv.InventoryID}</td>
                    <td>${inv.ProductName}</td>
                    <td>${inv.QuantityAvailable}</td>
                    <td>${inv.ReservedStock}</td>
                    <td style="font-weight:600;">${inv.StockAvailable}</td>
                    <td>${inv.ReorderLevel}</td>
                    <td>${statusBadge}</td>
                    <td>${formatDate(inv.DateOfLastUpdate)}</td>
                    <td>
                        <button class="action-btn" onclick="showInventoryAdjustModal('${inv.InventoryID}')">
                            <i data-lucide="sliders"></i>
                        </button>
                    </td>
                </tr>
            `;
        });
        lucide.createIcons();
    } catch (err) {
        console.error("Inventory fetching error:", err);
    }
}

function showInventoryAdjustModal(id) {
    const inv = state.inventory.find(i => i.InventoryID === id);
    if (!inv) return;

    document.getElementById('inv-id-field').value = inv.InventoryID;
    document.getElementById('inv-prod-name').value = inv.ProductName;
    document.getElementById('inv-qty').value = inv.QuantityAvailable;
    document.getElementById('inv-reserved').value = inv.ReservedStock;
    document.getElementById('inv-reorder').value = inv.ReorderLevel;

    showModal('modal-inventory');
}

async function handleInventoryAdjustSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('inv-id-field').value;
    const payload = {
        quantityAvailable: parseInt(document.getElementById('inv-qty').value),
        reservedStock: parseInt(document.getElementById('inv-reserved').value),
        reorderLevel: parseInt(document.getElementById('inv-reorder').value)
    };

    if (payload.reservedStock > payload.quantityAvailable) {
        showToast('Reserved stock cannot exceed total quantity.', 'error');
        return;
    }

    try {
        const response = await fetch(`/api/inventory/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            closeModal('modal-inventory');
            fetchInventory();
            showToast('Stock level successfully adjusted.', 'success');
        } else {
            showToast('Failed to adjust stock.', 'error');
        }
    } catch (err) {
        console.error(err);
        showToast('Network error updating inventory.', 'error');
    }
}

// --- STAFF MANAGEMENT ---
async function fetchStaff() {
    const search = document.getElementById('staff-search').value;
    const role = document.getElementById('filter-staff-role').value;
    const status = document.getElementById('filter-staff-status').value;

    try {
        const response = await fetch(`/api/staff?search=${encodeURIComponent(search)}&role=${role}&status=${status}`, {
            headers: getHeaders()
        });
        if (!response.ok) return;

        const list = await response.json();
        state.staff = list;

        const tbody = document.querySelector('#staff-table tbody');
        tbody.innerHTML = '';

        if (list.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No staff members found.</td></tr>`;
            return;
        }

        list.forEach(st => {
            const initials = getInitials(st.StaffName);
            const statusBadge = st.Status === 'Active' 
                ? '<span class="badge badge-active">Active</span>' 
                : st.Status === 'On Leave'
                ? '<span class="badge badge-leave">On Leave</span>'
                : '<span class="badge badge-inactive">Inactive</span>';
            
            const extra = st.Role === 'Admin'
                ? `<div><strong>${st.AdminRole || 'Admin'}</strong></div><span style="font-size:0.75rem; color:var(--text-light)">${st.AccessLevel || 'Full Access'}</span>`
                : `<div><strong>${st.SectionName || 'Unassigned Section'}</strong></div><span style="font-size:0.75rem; color:var(--text-light)">${st.ShiftSchedule || 'Unassigned Shift'}</span>`;

            tbody.innerHTML += `
                <tr>
                    <td>
                        <div class="staff-meta-cell">
                            <div class="staff-circle">${initials}</div>
                            <div class="staff-detail-text">
                                <h4>${st.StaffName}</h4>
                                <span>${st.StaffID}</span>
                            </div>
                        </div>
                    </td>
                    <td><span class="badge badge-purple">${st.Role}</span></td>
                    <td class="contact-cell">
                        <a href="mailto:${st.StaffEmail}">${st.StaffEmail}</a>
                        <span>${st.StaffPhoneNo}</span>
                    </td>
                    <td>${extra}</td>
                    <td>${statusBadge}</td>
                    <td class="actions-cell">
                        <button class="action-btn" onclick="showStaffModal('${st.StaffID}')"><i data-lucide="edit-3"></i></button>
                        <button class="action-btn delete" onclick="deleteStaff('${st.StaffID}')"><i data-lucide="trash-2"></i></button>
                    </td>
                </tr>
            `;
        });

        lucide.createIcons();
    } catch (err) {
        console.error("Staff fetching error:", err);
    }
}

function showStaffModal(id = null) {
    const form = document.getElementById('staff-form');
    form.reset();

    // Populate Section Dropdown
    const sectionSelect = document.getElementById('staff-section');
    sectionSelect.innerHTML = '<option value="">Unassigned</option>' + 
        state.sections.map(sec => `<option value="${sec.SectionID}">${sec.SectionName}</option>`).join('');

    if (id) {
        document.getElementById('staff-modal-title').innerText = "Edit Staff";
        document.getElementById('staff-password-group').classList.add('hidden');
        document.getElementById('staff-password').required = false;
        
        const st = state.staff.find(s => s.StaffID === id);
        if (st) {
            document.getElementById('staff-id-field').value = st.StaffID;
            document.getElementById('staff-name').value = st.StaffName;
            document.getElementById('staff-email').value = st.StaffEmail;
            document.getElementById('staff-phone').value = st.StaffPhoneNo;
            document.getElementById('staff-role').value = st.Role;
            document.getElementById('staff-status').value = st.Status;

            toggleStaffFormRole();

            if (st.Role === 'Admin') {
                document.getElementById('staff-admin-role').value = st.AdminRole || '';
                document.getElementById('staff-access-level').value = st.AccessLevel || 'Full Access';
            } else {
                document.getElementById('staff-shift').value = st.ShiftSchedule || '';
                document.getElementById('staff-aisle').value = st.AssignedAisle || '';
                document.getElementById('staff-section').value = st.AssignedSectionID || '';
            }
        }
    } else {
        document.getElementById('staff-modal-title').innerText = "Add Staff";
        document.getElementById('staff-id-field').value = "";
        document.getElementById('staff-password-group').classList.remove('hidden');
        document.getElementById('staff-password').required = true;
        toggleStaffFormRole();
    }

    showModal('modal-staff');
}

function toggleStaffFormRole() {
    const role = document.getElementById('staff-role').value;
    if (role === 'Admin') {
        document.getElementById('staff-admin-fields').classList.remove('hidden');
        document.getElementById('staff-attendant-fields').classList.add('hidden');
    } else {
        document.getElementById('staff-admin-fields').classList.add('hidden');
        document.getElementById('staff-attendant-fields').classList.remove('hidden');
    }
}

async function handleStaffSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('staff-id-field').value;
    const isEdit = id && id !== '';

    const payload = {
        name: document.getElementById('staff-name').value,
        email: document.getElementById('staff-email').value,
        phone: document.getElementById('staff-phone').value,
        role: document.getElementById('staff-role').value,
        status: document.getElementById('staff-status').value
    };

    if (!isEdit) {
        payload.password = document.getElementById('staff-password').value;
    }

    if (payload.role === 'Admin') {
        payload.adminRole = document.getElementById('staff-admin-role').value;
        payload.accessLevel = document.getElementById('staff-access-level').value;
    } else {
        payload.shiftSchedule = document.getElementById('staff-shift').value;
        payload.assignedAisle = document.getElementById('staff-aisle').value;
        payload.assignedSectionId = document.getElementById('staff-section').value || null;
    }

    try {
        const url = isEdit ? `/api/staff/${id}` : '/api/staff';
        const method = isEdit ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method,
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            closeModal('modal-staff');
            fetchStaff();
            showToast(`Staff record successfully ${isEdit ? 'updated' : 'created'}.`, 'success');
        } else {
            const err = await response.json();
            showToast(err.error || 'Failed to save staff record', 'error');
        }
    } catch (err) {
        console.error(err);
        showToast('Connection error writing staff record.', 'error');
    }
}

async function deleteStaff(id) {
    if (id === state.user.id) {
        showToast('You cannot delete your own session profile.', 'error');
        return;
    }
    if (!confirm('Are you sure you want to delete this staff record? All sub-privileges or shift scheduling will be removed.')) return;

    try {
        const response = await fetch(`/api/staff/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });

        if (response.ok) {
            fetchStaff();
            showToast('Staff member deleted.', 'success');
        } else {
            const err = await response.json();
            showToast(err.error || 'Failed to delete staff member.', 'error');
        }
    } catch (err) {
        console.error(err);
    }
}

// --- SECTION MANAGEMENT ---
async function fetchSections() {
    try {
        const response = await fetch('/api/sections', { headers: getHeaders() });
        if (!response.ok) return;

        const list = await response.json();
        state.sections = list;

        const grid = document.getElementById('sections-container');
        grid.innerHTML = '';

        if (list.length === 0) {
            grid.innerHTML = `<div class="empty-state">No sections created yet.</div>`;
            return;
        }

        list.forEach(sec => {
            grid.innerHTML += `
                <div class="section-item-card glass-card">
                    <div>
                        <h3>${sec.SectionName}</h3>
                        <p class="section-location-text"><i data-lucide="map-pin" style="width:14px; height:14px;"></i> ${sec.SectionLocation}</p>
                    </div>
                    <div class="section-stats-row">
                        <div class="sec-stat">
                            <h5>${sec.ProductCount}</h5>
                            <p>Products</p>
                        </div>
                        <div class="sec-stat">
                            <h5>${sec.StaffCount}</h5>
                            <p>Staff Assigned</p>
                        </div>
                    </div>
                    <div class="section-card-actions">
                        <button class="action-btn" onclick="showSectionModal('${sec.SectionID}')"><i data-lucide="edit-3"></i></button>
                        <button class="action-btn delete" onclick="deleteSection('${sec.SectionID}')"><i data-lucide="trash-2"></i></button>
                    </div>
                </div>
            `;
        });

        lucide.createIcons();
    } catch (err) {
        console.error("Sections fetching error:", err);
    }
}

function showSectionModal(id = null) {
    const form = document.getElementById('section-form');
    form.reset();

    if (id) {
        document.getElementById('section-modal-title').innerText = "Edit Section";
        const sec = state.sections.find(s => s.SectionID === id);
        if (sec) {
            document.getElementById('section-id-field').value = sec.SectionID;
            document.getElementById('section-name').value = sec.SectionName;
            document.getElementById('section-location').value = sec.SectionLocation;
        }
    } else {
        document.getElementById('section-modal-title').innerText = "Create Section";
        document.getElementById('section-id-field').value = "";
    }

    showModal('modal-section');
}

async function handleSectionSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('section-id-field').value;
    const isEdit = id && id !== '';

    const payload = {
        sectionName: document.getElementById('section-name').value,
        sectionLocation: document.getElementById('section-location').value
    };

    try {
        const url = isEdit ? `/api/sections/${id}` : '/api/sections';
        const method = isEdit ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method,
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            closeModal('modal-section');
            fetchSections();
            showToast(`Section ${isEdit ? 'updated' : 'created'} successfully.`, 'success');
        } else {
            showToast('Failed to save section.', 'error');
        }
    } catch (err) {
        console.error(err);
    }
}

async function deleteSection(id) {
    if (!confirm('Are you sure you want to delete this section? Assigned staff will be unassigned.')) return;
    try {
        const response = await fetch(`/api/sections/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });

        if (response.ok) {
            fetchSections();
            showToast('Section deleted.', 'success');
        } else {
            showToast('Failed to delete section.', 'error');
        }
    } catch (err) {
        console.error(err);
    }
}

// --- REPORTS MANAGEMENT ---
async function loadReportPreview(reportType) {
    state.activeReportType = reportType;
    
    // Set active titles
    const titles = {
        'products': 'Product Catalog Report',
        'inventory': 'Inventory Stock Valuation',
        'staff': 'Staff Directory & Schedule',
        'sections': 'Shopping Mall Sections Map',
        'low-stock': 'Critical Low Stock Logs',
        'expiry': 'Food Expiry Tracking Report'
    };
    document.getElementById('report-preview-title').innerText = `${titles[reportType]} Preview`;

    try {
        const response = await fetch(`/api/reports/export/${reportType}`, { headers: getHeaders() });
        if (!response.ok) return;

        const report = await response.json();
        const data = report.data;

        const thead = document.querySelector('#report-preview-table thead');
        const tbody = document.querySelector('#report-preview-table tbody');
        
        thead.innerHTML = '';
        tbody.innerHTML = '';

        if (data.length === 0) {
            tbody.innerHTML = `<tr><td class="empty-state">No records matching this report scope.</td></tr>`;
            return;
        }

        // Draw Headers & Rows based on schema type
        if (reportType === 'products') {
            thead.innerHTML = `<tr><th>ID</th><th>Name</th><th>Category</th><th>Price</th><th>Qty</th><th>Exp/Warranty</th></tr>`;
            tbody.innerHTML = data.map(item => `
                <tr>
                    <td>${item.ProductID}</td>
                    <td>${item.ProductName}</td>
                    <td>${item.Category}</td>
                    <td>${formatCurrency(item.Price)}</td>
                    <td>${item.QuantityAvailable}</td>
                    <td>${item.Category === 'Food' ? item.ExpiryDate : item.WarrantyPeriod}</td>
                </tr>
            `).join('');
        } else if (reportType === 'inventory') {
            thead.innerHTML = `<tr><th>Inv ID</th><th>Prod ID</th><th>Name</th><th>Qty</th><th>Reserved</th><th>Available</th><th>Reorder Level</th></tr>`;
            tbody.innerHTML = data.map(item => `
                <tr>
                    <td>${item.InventoryID}</td>
                    <td>${item.ProductID}</td>
                    <td>${item.ProductName}</td>
                    <td>${item.QuantityAvailable}</td>
                    <td>${item.ReservedStock}</td>
                    <td>${item.StockAvailable}</td>
                    <td>${item.ReorderLevel}</td>
                </tr>
            `).join('');
        } else if (reportType === 'staff') {
            thead.innerHTML = `<tr><th>ID</th><th>Name</th><th>Role</th><th>Email</th><th>Phone</th><th>Status</th></tr>`;
            tbody.innerHTML = data.map(item => `
                <tr>
                    <td>${item.StaffID}</td>
                    <td>${item.StaffName}</td>
                    <td>${item.Role}</td>
                    <td>${item.StaffEmail}</td>
                    <td>${item.StaffPhoneNo}</td>
                    <td>${item.Status}</td>
                </tr>
            `).join('');
        } else if (reportType === 'sections') {
            thead.innerHTML = `<tr><th>Section ID</th><th>Name</th><th>Physical Location</th></tr>`;
            tbody.innerHTML = data.map(item => `
                <tr>
                    <td>${item.SectionID}</td>
                    <td>${item.SectionName}</td>
                    <td>${item.SectionLocation}</td>
                </tr>
            `).join('');
        } else if (reportType === 'low-stock') {
            thead.innerHTML = `<tr><th>ID</th><th>Name</th><th>Quantity Available</th><th>Reorder Level</th></tr>`;
            tbody.innerHTML = data.map(item => `
                <tr style="background-color:rgba(239,68,68,0.03);">
                    <td>${item.ProductID}</td>
                    <td>${item.ProductName}</td>
                    <td><strong style="color:#EF4444;">${item.QuantityAvailable}</strong></td>
                    <td>${item.ReorderLevel}</td>
                </tr>
            `).join('');
        } else if (reportType === 'expiry') {
            thead.innerHTML = `<tr><th>ID</th><th>Name</th><th>Expiry Date</th><th>Storage</th><th>Stock</th></tr>`;
            tbody.innerHTML = data.map(item => `
                <tr>
                    <td>${item.ProductID}</td>
                    <td>${item.ProductName}</td>
                    <td><strong style="color:#F59E0B;">${item.ExpiryDate}</strong></td>
                    <td>${item.StorageCondition}</td>
                    <td>${item.QuantityAvailable}</td>
                </tr>
            `).join('');
        }

    } catch (err) {
        console.error(err);
    }
}

// Download exports
async function handleReportExport() {
    const format = document.getElementById('export-format').value;
    const type = state.activeReportType;

    if (format === 'pdf') {
        window.print(); // Trigger browser printing CSS layout
        return;
    }

    try {
        const response = await fetch(`/api/reports/export/${type}`, { headers: getHeaders() });
        if (!response.ok) {
            showToast('Failed to fetch export data.', 'error');
            return;
        }

        const report = await response.json();
        const data = report.data;
        
        let content = '';
        let filename = `CUSMMS_${type}_report_${new Date().toISOString().split('T')[0]}`;
        let mimeType = 'text/plain';

        if (format === 'json') {
            content = JSON.stringify(report, null, 2);
            filename += '.json';
            mimeType = 'application/json';
        } else {
            // Convert to CSV
            if (data.length === 0) {
                showToast('No data available to construct CSV.', 'warning');
                return;
            }
            const headers = Object.keys(data[0]);
            const csvRows = [headers.join(',')];
            
            data.forEach(row => {
                const values = headers.map(header => {
                    const escaped = ('' + (row[header] || '')).replace(/"/g, '\\"');
                    return `"${escaped}"`;
                });
                csvRows.push(values.join(','));
            });
            content = csvRows.join('\n');
            filename += '.csv';
            mimeType = 'text/csv';
        }

        // Trigger Browser File Download Link
        const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
        const link = document.createElement("a");
        if (link.download !== undefined) {
            const url = URL.createObjectURL(blob);
            link.setAttribute("href", url);
            link.setAttribute("download", filename);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast(`Report downloaded as ${format.toUpperCase()}.`, 'success');
        }
    } catch (err) {
        console.error(err);
        showToast('Export failed.', 'error');
    }
}

// --- PROFILE SETTINGS ---
function fillProfileForm() {
    if (!state.user) return;
    const names = state.user.name.split(' ');
    document.getElementById('profile-firstname').value = names[0] || '';
    document.getElementById('profile-lastname').value = names.slice(1).join(' ') || '';
    document.getElementById('profile-email').value = state.user.email;
    document.getElementById('profile-phone').value = state.user.phone;
    document.getElementById('profile-role').value = state.user.Role;
    document.getElementById('profile-empid').value = state.user.id;
}

async function handleProfileSubmit(e) {
    e.preventDefault();
    const firstname = document.getElementById('profile-firstname').value.trim();
    const lastname = document.getElementById('profile-lastname').value.trim();
    const payload = {
        name: `${firstname} ${lastname}`,
        phone: document.getElementById('profile-phone').value.trim(),
        email: document.getElementById('profile-email').value.trim(),
        password: document.getElementById('profile-password').value
    };

    try {
        const response = await fetch('/api/auth/profile', {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            showToast('Profile settings saved successfully.', 'success');
            // Refresh token credentials
            state.user.name = payload.name;
            state.user.phone = payload.phone;
            state.user.email = payload.email;
            document.getElementById('profile-password').value = '';
            showDashboardView();
        } else {
            showToast('Failed to update profile.', 'error');
        }
    } catch (err) {
        console.error(err);
        showToast('Network error saving profile.', 'error');
    }
}

// --- PASSWORD AND SECURITY SETTINGS ---
async function handleSettingsPasswordSubmit(e) {
    e.preventDefault();
    const currentPass = document.getElementById('setting-current-pass').value;
    const newPass = document.getElementById('setting-new-pass').value;
    const confirmPass = document.getElementById('setting-confirm-pass').value;

    if (!currentPass || !newPass || !confirmPass) {
        showToast('All password fields are required.', 'error');
        return;
    }
    if (newPass !== confirmPass) {
        showToast('New passwords do not match.', 'error');
        return;
    }

    try {
        const response = await fetch('/api/auth/profile', {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({
                name: state.user.name,
                phone: state.user.phone,
                email: state.user.email,
                password: newPass
            })
        });

        if (response.ok) {
            document.getElementById('settings-password-form').reset();
            showToast('Security settings changed successfully.', 'success');
        } else {
            showToast('Failed to update security credentials.', 'error');
        }
    } catch (err) {
        console.error(err);
    }
}

// --- GLOBAL SEARCH HANDLING ---
function handleGlobalSearch() {
    const val = document.getElementById('global-search').value.toLowerCase().trim();
    if (val === '') {
        switchView(state.activeView);
        return;
    }

    // Switch dynamically to a filter mode depending on where the user currently is,
    // or simulate routing to a master query search.
    if (state.activeView === 'inventory') {
        document.getElementById('inventory-search').value = val;
        fetchInventory();
    } else if (state.activeView.startsWith('products-')) {
        document.getElementById('products-search').value = val;
        fetchProducts();
    } else if (state.activeView.startsWith('staff-')) {
        document.getElementById('staff-search').value = val;
        fetchStaff();
    } else {
        // Fallback to searching all products
        switchView('products-all');
        document.getElementById('products-search').value = val;
        fetchProducts();
    }
}

// --- BULK UPLOAD HANDLING ---
async function handleBulkUploadSubmit() {
    const rawVal = document.getElementById('bulk-json-input').value;
    if (!rawVal.trim()) {
        showToast('Please insert a valid JSON product array.', 'error');
        return;
    }

    try {
        const parsed = JSON.parse(rawVal);
        if (!Array.isArray(parsed)) {
            showToast('JSON must be a formatted Array of products.', 'error');
            return;
        }

        const response = await fetch('/api/products/bulk', {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ products: parsed })
        });

        if (response.ok) {
            closeModal('modal-bulk');
            document.getElementById('bulk-json-input').value = '';
            fetchProducts();
            fetchDashboardStats();
            showToast('Bulk products catalog successfully integrated.', 'success');
        } else {
            showToast('Bulk import failed. Validate key structure.', 'error');
        }
    } catch (err) {
        showToast('JSON Syntax Parsing Error. Check commas and quotes.', 'error');
    }
}

// --- THEME TOGGLE (DARK MODE) ---
function toggleTheme() {
    const root = document.documentElement;
    const currentTheme = root.getAttribute('data-theme') || 'light';
    const nextTheme = currentTheme === 'light' ? 'dark' : 'light';
    
    root.setAttribute('data-theme', nextTheme);
    
    // Toggle icon views
    if (nextTheme === 'dark') {
        document.querySelector('.dark-icon').classList.add('hidden');
        document.querySelector('.light-icon').classList.remove('hidden');
        showToast('Dark mode enabled.', 'info');
    } else {
        document.querySelector('.dark-icon').classList.remove('hidden');
        document.querySelector('.light-icon').classList.add('hidden');
        showToast('Light mode enabled.', 'info');
    }

    // Redraw charts with dark styling elements
    fetchDashboardCharts();
}

// --- HELPER FORMATTERS ---
function formatCurrency(num) {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        minimumFractionDigits: 2
    }).format(num);
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatTimestamp(timestamp) {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function getInitials(name) {
    if (!name) return 'ST';
    return name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
}

function shortenName(name) {
    if (!name) return '';
    const parts = name.split(' ');
    if (parts.length > 1) {
        return `${parts[0]} ${parts[1][0]}.`;
    }
    return name;
}
