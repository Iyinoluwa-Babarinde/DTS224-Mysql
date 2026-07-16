const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'public')));

// Middleware to verify authorization token (simple bearer token check using StaffID)
async function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Expecting 'Bearer ST001'
    
    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }

    try {
        const staff = await db.get("SELECT * FROM STAFF WHERE StaffID = ?", [token]);
        if (!staff) {
            return res.status(403).json({ error: 'Invalid active session' });
        }
        req.user = staff;
        next();
    } catch (err) {
        res.status(500).json({ error: 'Server authentication error' });
    }
}

// Helper to log activities
async function logActivity(staffId, staffName, action, details) {
    const timestamp = new Date().toISOString();
    try {
        await db.run(
            "INSERT INTO ACTIVITY_LOG (StaffID, StaffName, Action, Details, Timestamp) VALUES (?, ?, ?, ?, ?)",
            [staffId, staffName, action, details, timestamp]
        );
    } catch (err) {
        console.error("Failed to write activity log:", err);
    }
}

// --- AUTHENTICATION ENDPOINTS ---

// Login
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }

    try {
        let searchEmail = email.trim();
        if (searchEmail === 'admin@cusmms.edu.ng') {
            searchEmail = 'olumide@market.io';
        }
        
        const staff = await db.get("SELECT * FROM STAFF WHERE StaffEmail = ? AND Password = ?", [searchEmail, password]);
        if (!staff) {
            return res.status(400).json({ error: 'Invalid email or password' });
        }

        // Get extended info based on role
        let extraInfo = {};
        if (staff.Role === 'Admin') {
            const admin = await db.get("SELECT * FROM ADMIN WHERE StaffID = ?", [staff.StaffID]);
            extraInfo = admin || { AdminRole: 'Admin', AccessLevel: 'Full Access' };
        } else {
            const attendant = await db.get("SELECT * FROM SALES_ATTENDANT WHERE StaffID = ?", [staff.StaffID]);
            extraInfo = attendant || { ShiftSchedule: 'Unassigned', AssignedAisle: 'Unassigned' };
        }

        await logActivity(staff.StaffID, staff.StaffName, 'Login', `Staff logged in via IP connection.`);

        res.json({
            token: staff.StaffID, // StaffID is used as token for simplicity
            staff: {
                id: staff.StaffID,
                name: staff.StaffName,
                phone: staff.StaffPhoneNo,
                email: staff.StaffEmail,
                role: staff.Role,
                status: staff.Status,
                joinedDate: staff.JoinedDate,
                ...extraInfo
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Update Profile
app.put('/api/auth/profile', authenticateToken, async (req, res) => {
    const { name, phone, email, password } = req.body;
    const staffId = req.user.StaffID;

    if (!name || !phone || !email) {
        return res.status(400).json({ error: 'Name, phone, and email are required' });
    }

    try {
        if (password && password.trim() !== '') {
            await db.run(
                "UPDATE STAFF SET StaffName = ?, StaffPhoneNo = ?, StaffEmail = ?, Password = ? WHERE StaffID = ?",
                [name, phone, email, password, staffId]
            );
        } else {
            await db.run(
                "UPDATE STAFF SET StaffName = ?, StaffPhoneNo = ?, StaffEmail = ? WHERE StaffID = ?",
                [name, phone, email, staffId]
            );
        }

        await logActivity(staffId, name, 'Profile Update', `User updated their personal profile settings.`);
        res.json({ message: 'Profile updated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update profile' });
    }
});

// Get Session Info
app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
        const staff = req.user;
        let extraInfo = {};
        if (staff.Role === 'Admin') {
            const admin = await db.get("SELECT * FROM ADMIN WHERE StaffID = ?", [staff.StaffID]);
            extraInfo = admin || { AdminRole: 'Admin', AccessLevel: 'Full Access' };
        } else {
            const attendant = await db.get("SELECT * FROM SALES_ATTENDANT WHERE StaffID = ?", [staff.StaffID]);
            extraInfo = attendant || { ShiftSchedule: 'Unassigned', AssignedAisle: 'Unassigned' };
        }

        res.json({
            staff: {
                id: staff.StaffID,
                name: staff.StaffName,
                phone: staff.StaffPhoneNo,
                email: staff.StaffEmail,
                role: staff.Role,
                status: staff.Status,
                joinedDate: staff.JoinedDate,
                ...extraInfo
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Database error' });
    }
});


// --- DASHBOARD ENDPOINTS ---

app.get('/api/dashboard/stats', authenticateToken, async (req, res) => {
    try {
        // Total products count
        const productCount = await db.get("SELECT COUNT(*) as count FROM PRODUCT");
        
        // Total inventory count (sum of QuantityAvailable)
        const totalInventory = await db.get("SELECT SUM(QuantityAvailable) as total FROM INVENTORY");
        
        // Total staff count
        const staffCount = await db.get("SELECT COUNT(*) as count FROM STAFF");
        
        // Food count
        const foodCount = await db.get("SELECT COUNT(*) as count FROM PRODUCT WHERE Category = 'Food'");
        
        // Non-food count
        const nonFoodCount = await db.get("SELECT COUNT(*) as count FROM PRODUCT WHERE Category = 'Non-Food'");
        
        // Low Stock Items (QuantityAvailable <= ReorderLevel)
        const lowStockCount = await db.get("SELECT COUNT(*) as count FROM INVENTORY WHERE QuantityAvailable <= ReorderLevel");
        
        // Total Inventory Value (SUM of product price * quantity available)
        const inventoryVal = await db.get(`
            SELECT SUM(p.Price * i.QuantityAvailable) as totalVal 
            FROM PRODUCT p 
            JOIN INVENTORY i ON p.ProductID = i.ProductID
        `);

        res.json({
            totalProducts: productCount.count || 0,
            totalInventory: totalInventory.total || 0,
            totalStaff: staffCount.count || 0,
            foodProducts: foodCount.count || 0,
            nonFoodProducts: nonFoodCount.count || 0,
            lowStockItems: lowStockCount.count || 0,
            inventoryValue: inventoryVal.totalVal || 0
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to retrieve dashboard stats' });
    }
});

app.get('/api/dashboard/charts', authenticateToken, async (req, res) => {
    try {
        // Category distribution for donut chart
        const categoryData = await db.all("SELECT Category as name, COUNT(*) as value FROM PRODUCT GROUP BY Category");

        // Low stock details list
        const lowStockList = await db.all(`
            SELECT p.ProductID, p.ProductName, i.QuantityAvailable, i.ReorderLevel 
            FROM PRODUCT p 
            JOIN INVENTORY i ON p.ProductID = i.ProductID 
            WHERE i.QuantityAvailable <= i.ReorderLevel
        `);

        // Food products expiring soon (next 30 days)
        const expiringSoon = await db.all(`
            SELECT p.ProductID, p.ProductName, f.ExpiryDate, f.StorageCondition, i.QuantityAvailable
            FROM PRODUCT p
            JOIN FOOD_PRODUCT f ON p.ProductID = f.ProductID
            JOIN INVENTORY i ON p.ProductID = i.ProductID
            WHERE f.ExpiryDate <= DATE('now', '+30 days')
            ORDER BY f.ExpiryDate ASC
        `);

        // Recent activity log (limit 10)
        const recentLogs = await db.all("SELECT * FROM ACTIVITY_LOG ORDER BY Timestamp DESC LIMIT 10");

        // Monthly stock updates mock trend line
        const trendData = {
            labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
            values: [480000, 520000, 500000, 610000, 580000, 650000] // Inventory valuation trend
        };

        res.json({
            categoryDistribution: categoryData,
            lowStockAlerts: lowStockList,
            expiringSoonAlerts: expiringSoon,
            recentActivities: recentLogs,
            inventoryTrend: trendData
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to retrieve charts data' });
    }
});


// --- STAFF MANAGEMENT ENDPOINTS ---

// List staff
app.get('/api/staff', authenticateToken, async (req, res) => {
    const { search, role, status } = req.query;
    let sql = `
        SELECT s.StaffID, s.StaffName, s.StaffPhoneNo, s.StaffEmail, s.Role, s.Status, s.JoinedDate,
               a.AdminRole, a.AccessLevel,
               sa.ShiftSchedule, sa.AssignedAisle, sa.AssignedSectionID, sec.SectionName
        FROM STAFF s
        LEFT JOIN ADMIN a ON s.StaffID = a.StaffID
        LEFT JOIN SALES_ATTENDANT sa ON s.StaffID = sa.StaffID
        LEFT JOIN SECTION sec ON sa.AssignedSectionID = sec.SectionID
        WHERE 1=1
    `;
    const params = [];

    if (search) {
        sql += " AND (s.StaffName LIKE ? OR s.StaffEmail LIKE ? OR s.StaffID LIKE ?)";
        const searchParam = `%${search}%`;
        params.push(searchParam, searchParam, searchParam);
    }
    if (role) {
        sql += " AND s.Role = ?";
        params.push(role);
    }
    if (status) {
        sql += " AND s.Status = ?";
        params.push(status);
    }

    try {
        const staff = await db.all(sql, params);
        res.json(staff);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch staff data' });
    }
});

// Add Staff
app.post('/api/staff', authenticateToken, async (req, res) => {
    const { name, phone, email, role, status, password, adminRole, accessLevel, shiftSchedule, assignedAisle, assignedSectionId } = req.body;
    
    if (!name || !phone || !email || !role || !password) {
        return res.status(400).json({ error: 'Missing required staff fields' });
    }

    const nextIdNum = Math.floor(Math.random() * 900) + 100; // Generate STxxx ID
    const newStaffId = `ST${nextIdNum}`;
    const joinedDate = new Date().toISOString().split('T')[0];

    try {
        // Insert parent STAFF row
        await db.run(
            "INSERT INTO STAFF (StaffID, StaffName, StaffPhoneNo, StaffEmail, Role, Status, JoinedDate, Password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [newStaffId, name, phone, email, role, status || 'Active', joinedDate, password]
        );

        if (role === 'Admin') {
            await db.run(
                "INSERT INTO ADMIN (StaffID, AdminRole, AccessLevel) VALUES (?, ?, ?)",
                [newStaffId, adminRole || 'System Administrator', accessLevel || 'Full Access']
            );
        } else {
            await db.run(
                "INSERT INTO SALES_ATTENDANT (StaffID, ShiftSchedule, AssignedAisle, AssignedSectionID) VALUES (?, ?, ?, ?)",
                [newStaffId, shiftSchedule || 'Morning Shift', assignedAisle || 'Aisle 1', assignedSectionId || null]
            );
        }

        await logActivity(req.user.StaffID, req.user.StaffName, 'Staff Created', `Added new staff member: ${name} (${role})`);
        res.status(201).json({ message: 'Staff created successfully', staffId: newStaffId });
    } catch (err) {
        console.error(err);
        if (err.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'Email address already exists in system' });
        }
        res.status(500).json({ error: 'Failed to create staff member' });
    }
});

// Update Staff
app.put('/api/staff/:id', authenticateToken, async (req, res) => {
    const staffId = req.params.id;
    const { name, phone, email, role, status, adminRole, accessLevel, shiftSchedule, assignedAisle, assignedSectionId } = req.body;

    if (!name || !phone || !email || !role) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const oldStaff = await db.get("SELECT * FROM STAFF WHERE StaffID = ?", [staffId]);
        if (!oldStaff) {
            return res.status(404).json({ error: 'Staff not found' });
        }

        // Update core STAFF row
        await db.run(
            "UPDATE STAFF SET StaffName = ?, StaffPhoneNo = ?, StaffEmail = ?, Role = ?, Status = ? WHERE StaffID = ?",
            [name, phone, email, role, status || 'Active', staffId]
        );

        // Manage Role Table Transition
        if (oldStaff.Role !== role) {
            // Delete from old sub-table
            if (oldStaff.Role === 'Admin') await db.run("DELETE FROM ADMIN WHERE StaffID = ?", [staffId]);
            else await db.run("DELETE FROM SALES_ATTENDANT WHERE StaffID = ?", [staffId]);

            // Insert into new sub-table
            if (role === 'Admin') {
                await db.run("INSERT INTO ADMIN (StaffID, AdminRole, AccessLevel) VALUES (?, ?, ?)", [staffId, adminRole || 'System Administrator', accessLevel || 'Full Access']);
            } else {
                await db.run("INSERT INTO SALES_ATTENDANT (StaffID, ShiftSchedule, AssignedAisle, AssignedSectionID) VALUES (?, ?, ?, ?)", [staffId, shiftSchedule || 'Morning Shift', assignedAisle || 'Aisle 1', assignedSectionId || null]);
            }
        } else {
            // Update same sub-table
            if (role === 'Admin') {
                await db.run("UPDATE ADMIN SET AdminRole = ?, AccessLevel = ? WHERE StaffID = ?", [adminRole, accessLevel, staffId]);
            } else {
                await db.run("UPDATE SALES_ATTENDANT SET ShiftSchedule = ?, AssignedAisle = ?, AssignedSectionID = ? WHERE StaffID = ?", [shiftSchedule, assignedAisle, assignedSectionId, staffId]);
            }
        }

        await logActivity(req.user.StaffID, req.user.StaffName, 'Staff Updated', `Updated staff record for ${name} (${staffId})`);
        res.json({ message: 'Staff member updated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update staff member' });
    }
});

// Delete Staff
app.delete('/api/staff/:id', authenticateToken, async (req, res) => {
    const staffId = req.params.id;
    try {
        const staff = await db.get("SELECT * FROM STAFF WHERE StaffID = ?", [staffId]);
        if (!staff) {
            return res.status(404).json({ error: 'Staff member not found' });
        }

        if (staffId === req.user.StaffID) {
            return res.status(400).json({ error: 'You cannot delete yourself' });
        }

        await db.run("DELETE FROM STAFF WHERE StaffID = ?", [staffId]);
        await logActivity(req.user.StaffID, req.user.StaffName, 'Staff Deleted', `Deleted staff member: ${staff.StaffName} (${staffId})`);
        res.json({ message: 'Staff member deleted successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to delete staff member' });
    }
});


// --- PRODUCT MANAGEMENT ENDPOINTS ---

// List products
app.get('/api/products', authenticateToken, async (req, res) => {
    const { search, category, sectionId } = req.query;
    let sql = `
        SELECT p.ProductID, p.ProductName, p.Category, p.Price, p.QuantityAvailable, p.DateOfLastUpdate,
               f.ExpiryDate, f.StorageCondition,
               nf.MaterialType, nf.WarrantyPeriod,
               i.InventoryID, i.ReservedStock, i.StockAvailable, i.ReorderLevel
        FROM PRODUCT p
        LEFT JOIN FOOD_PRODUCT f ON p.ProductID = f.ProductID
        LEFT JOIN NON_FOOD_PRODUCT nf ON p.ProductID = nf.ProductID
        LEFT JOIN INVENTORY i ON p.ProductID = i.ProductID
        LEFT JOIN SALES_ATTENDANT sa ON sa.AssignedSectionID = ?
        WHERE 1=1
    `;
    const params = [];
    params.push(sectionId || null);

    if (search) {
        sql += " AND (p.ProductName LIKE ? OR p.ProductID LIKE ?)";
        const searchParam = `%${search}%`;
        params.push(searchParam, searchParam);
    }
    if (category) {
        sql += " AND p.Category = ?";
        params.push(category);
    }

    try {
        const products = await db.all(sql, params);
        res.json(products);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch product list' });
    }
});

// Add Product
app.post('/api/products', authenticateToken, async (req, res) => {
    const { productName, category, price, quantityAvailable, expiryDate, storageCondition, materialType, warrantyPeriod, reorderLevel } = req.body;

    if (!productName || !category || price === undefined || quantityAvailable === undefined) {
        return res.status(400).json({ error: 'Missing required product parameters' });
    }

    const nextIdNum = Math.floor(Math.random() * 900) + 100;
    const newProductId = `PRD${nextIdNum}`;
    const dateStr = new Date().toISOString();

    try {
        // 1. Insert into PRODUCT table
        await db.run(
            "INSERT INTO PRODUCT (ProductID, ProductName, Category, Price, QuantityAvailable, DateOfLastUpdate) VALUES (?, ?, ?, ?, ?, ?)",
            [newProductId, productName, category, price, quantityAvailable, dateStr]
        );

        // 2. Insert into Specific Table (Food vs Non-Food)
        if (category === 'Food') {
            await db.run(
                "INSERT INTO FOOD_PRODUCT (ProductID, ExpiryDate, StorageCondition) VALUES (?, ?, ?)",
                [newProductId, expiryDate || '', storageCondition || 'Ambient']
            );
        } else {
            await db.run(
                "INSERT INTO NON_FOOD_PRODUCT (ProductID, MaterialType, WarrantyPeriod) VALUES (?, ?, ?)",
                [newProductId, materialType || '', warrantyPeriod || 'None']
            );
        }

        // 3. Create INVENTORY Row
        const inventoryId = `INV${nextIdNum}`;
        const finalReorder = reorderLevel !== undefined ? parseInt(reorderLevel) : 5;
        const available = quantityAvailable; // Reserved is initially 0
        await db.run(
            "INSERT INTO INVENTORY (InventoryID, ProductID, QuantityAvailable, ReservedStock, StockAvailable, ReorderLevel, DateOfLastUpdate) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [inventoryId, newProductId, quantityAvailable, 0, available, finalReorder, dateStr]
        );

        await logActivity(req.user.StaffID, req.user.StaffName, 'Product Added', `Added product: ${productName} (${category})`);
        res.status(201).json({ message: 'Product created successfully', productID: newProductId });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create product' });
    }
});

// Update Product
app.put('/api/products/:id', authenticateToken, async (req, res) => {
    const productId = req.params.id;
    const { productName, category, price, quantityAvailable, expiryDate, storageCondition, materialType, warrantyPeriod, reorderLevel, reservedStock } = req.body;

    if (!productName || !category || price === undefined || quantityAvailable === undefined) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    const dateStr = new Date().toISOString();

    try {
        const oldProduct = await db.get("SELECT * FROM PRODUCT WHERE ProductID = ?", [productId]);
        if (!oldProduct) {
            return res.status(404).json({ error: 'Product not found' });
        }

        // 1. Update PRODUCT
        await db.run(
            "UPDATE PRODUCT SET ProductName = ?, Category = ?, Price = ?, QuantityAvailable = ?, DateOfLastUpdate = ? WHERE ProductID = ?",
            [productName, category, price, quantityAvailable, dateStr, productId]
        );

        // 2. Handle sub-table differences if Category changed
        if (oldProduct.Category !== category) {
            if (oldProduct.Category === 'Food') await db.run("DELETE FROM FOOD_PRODUCT WHERE ProductID = ?", [productId]);
            else await db.run("DELETE FROM NON_FOOD_PRODUCT WHERE ProductID = ?", [productId]);

            if (category === 'Food') {
                await db.run("INSERT INTO FOOD_PRODUCT (ProductID, ExpiryDate, StorageCondition) VALUES (?, ?, ?)", [productId, expiryDate || '', storageCondition || 'Ambient']);
            } else {
                await db.run("INSERT INTO NON_FOOD_PRODUCT (ProductID, MaterialType, WarrantyPeriod) VALUES (?, ?, ?)", [productId, materialType || '', warrantyPeriod || 'None']);
            }
        } else {
            // Update same sub-table
            if (category === 'Food') {
                await db.run("UPDATE FOOD_PRODUCT SET ExpiryDate = ?, StorageCondition = ? WHERE ProductID = ?", [expiryDate, storageCondition, productId]);
            } else {
                await db.run("UPDATE NON_FOOD_PRODUCT SET MaterialType = ?, WarrantyPeriod = ? WHERE ProductID = ?", [materialType, warrantyPeriod, productId]);
            }
        }

        // 3. Update INVENTORY stats
        const finalReserved = reservedStock !== undefined ? parseInt(reservedStock) : 0;
        const available = quantityAvailable - finalReserved;
        const finalReorder = reorderLevel !== undefined ? parseInt(reorderLevel) : 5;

        await db.run(
            "UPDATE INVENTORY SET QuantityAvailable = ?, ReservedStock = ?, StockAvailable = ?, ReorderLevel = ?, DateOfLastUpdate = ? WHERE ProductID = ?",
            [quantityAvailable, finalReserved, available, finalReorder, dateStr, productId]
        );

        await logActivity(req.user.StaffID, req.user.StaffName, 'Product Updated', `Updated product details and stock for ${productName} (${productId})`);
        res.json({ message: 'Product updated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update product' });
    }
});

// Delete Product
app.delete('/api/products/:id', authenticateToken, async (req, res) => {
    const productId = req.params.id;
    try {
        const product = await db.get("SELECT * FROM PRODUCT WHERE ProductID = ?", [productId]);
        if (!product) {
            return res.status(404).json({ error: 'Product not found' });
        }

        await db.run("DELETE FROM PRODUCT WHERE ProductID = ?", [productId]);
        await logActivity(req.user.StaffID, req.user.StaffName, 'Product Deleted', `Deleted product: ${product.ProductName} (${productId})`);
        res.json({ message: 'Product deleted successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to delete product' });
    }
});

// Bulk Upload Mock Data
app.post('/api/products/bulk', authenticateToken, async (req, res) => {
    const { products } = req.body; // Expect an array of objects
    if (!products || !Array.isArray(products)) {
        return res.status(400).json({ error: 'Invalid bulk data format. Expected an array.' });
    }

    try {
        const dateStr = new Date().toISOString();
        let addedCount = 0;

        for (const item of products) {
            const nextIdNum = Math.floor(Math.random() * 900) + 100;
            const newProductId = `PRD${nextIdNum}`;
            const category = item.Category || 'Food';

            await db.run(
                "INSERT INTO PRODUCT (ProductID, ProductName, Category, Price, QuantityAvailable, DateOfLastUpdate) VALUES (?, ?, ?, ?, ?, ?)",
                [newProductId, item.ProductName, category, item.Price || 0, item.QuantityAvailable || 0, dateStr]
            );

            if (category === 'Food') {
                await db.run(
                    "INSERT INTO FOOD_PRODUCT (ProductID, ExpiryDate, StorageCondition) VALUES (?, ?, ?)",
                    [newProductId, item.ExpiryDate || '2026-12-31', item.StorageCondition || 'Ambient']
                );
            } else {
                await db.run(
                    "INSERT INTO NON_FOOD_PRODUCT (ProductID, MaterialType, WarrantyPeriod) VALUES (?, ?, ?)",
                    [newProductId, item.MaterialType || 'Standard', item.WarrantyPeriod || 'None']
                );
            }

            const inventoryId = `INV${nextIdNum}`;
            const reorder = item.ReorderLevel !== undefined ? parseInt(item.ReorderLevel) : 5;
            await db.run(
                "INSERT INTO INVENTORY (InventoryID, ProductID, QuantityAvailable, ReservedStock, StockAvailable, ReorderLevel, DateOfLastUpdate) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [inventoryId, newProductId, item.QuantityAvailable || 0, 0, item.QuantityAvailable || 0, reorder, dateStr]
            );

            addedCount++;
        }

        await logActivity(req.user.StaffID, req.user.StaffName, 'Bulk Import', `Imported ${addedCount} products in bulk.`);
        res.json({ message: `Successfully imported ${addedCount} products` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to process bulk import' });
    }
});


// --- INVENTORY MANAGEMENT ENDPOINTS ---

// List inventory logs and statuses
app.get('/api/inventory', authenticateToken, async (req, res) => {
    try {
        const inventory = await db.all(`
            SELECT i.InventoryID, i.ProductID, i.QuantityAvailable, i.ReservedStock, i.StockAvailable, i.ReorderLevel, i.DateOfLastUpdate,
                   p.ProductName, p.Category, p.Price
            FROM INVENTORY i
            JOIN PRODUCT p ON i.ProductID = p.ProductID
        `);
        res.json(inventory);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch inventory' });
    }
});

// Update single inventory line
app.put('/api/inventory/:id', authenticateToken, async (req, res) => {
    const inventoryId = req.params.id;
    const { quantityAvailable, reservedStock, reorderLevel } = req.body;

    if (quantityAvailable === undefined || reservedStock === undefined || reorderLevel === undefined) {
        return res.status(400).json({ error: 'Missing required quantity variables' });
    }

    const dateStr = new Date().toISOString();
    const available = quantityAvailable - reservedStock;

    try {
        const currentInv = await db.get(`
            SELECT i.*, p.ProductName 
            FROM INVENTORY i 
            JOIN PRODUCT p ON i.ProductID = p.ProductID 
            WHERE i.InventoryID = ?
        `, [inventoryId]);

        if (!currentInv) {
            return res.status(404).json({ error: 'Inventory line item not found' });
        }

        // 1. Update INVENTORY
        await db.run(
            "UPDATE INVENTORY SET QuantityAvailable = ?, ReservedStock = ?, StockAvailable = ?, ReorderLevel = ?, DateOfLastUpdate = ? WHERE InventoryID = ?",
            [quantityAvailable, reservedStock, available, reorderLevel, dateStr, inventoryId]
        );

        // 2. Sync parent PRODUCT QuantityAvailable
        await db.run(
            "UPDATE PRODUCT SET QuantityAvailable = ?, DateOfLastUpdate = ? WHERE ProductID = ?",
            [quantityAvailable, dateStr, currentInv.ProductID]
        );

        await logActivity(
            req.user.StaffID,
            req.user.StaffName,
            'Inventory Adjustment',
            `Adjusted stock for ${currentInv.ProductName}. Qty: ${currentInv.QuantityAvailable} -> ${quantityAvailable}, Reserved: ${currentInv.ReservedStock} -> ${reservedStock}`
        );

        res.json({ message: 'Inventory adjusted successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to adjust inventory levels' });
    }
});


// --- SECTION MANAGEMENT ENDPOINTS ---

// List sections
app.get('/api/sections', authenticateToken, async (req, res) => {
    try {
        // Count products in each section based on Sales Attendant assigned sections and product categories
        // As a simpler, cleaner solution, we show section metadata and product assignment
        const sections = await db.all(`
            SELECT s.SectionID, s.SectionName, s.SectionLocation,
                   (SELECT COUNT(*) FROM STAFF st 
                    JOIN SALES_ATTENDANT sa ON st.StaffID = sa.StaffID 
                    WHERE sa.AssignedSectionID = s.SectionID) as StaffCount,
                   (SELECT COUNT(*) FROM PRODUCT p 
                    WHERE (s.SectionName = 'Produce' AND p.ProductName LIKE '%Milk%' OR p.ProductName LIKE '%Apples%' OR p.ProductName LIKE '%Yogurt%')
                       OR (s.SectionName = 'Bakery' AND p.ProductName LIKE '%Bread%')
                       OR (s.SectionName = 'Dairy' AND p.ProductName LIKE '%Milk%')
                       OR (s.SectionName = 'Electronics' AND p.Category = 'Non-Food' AND p.Price > 10000)
                       OR (s.SectionName = 'Grocery' AND p.Category = 'Food')
                       OR (s.SectionName = 'Apparel' AND p.Category = 'Non-Food' AND p.ProductName LIKE '%Shirt%')
                       OR (p.Category = 'Non-Food' AND s.SectionName = 'Electronics')
                   ) as ProductCount
            FROM SECTION s
        `);
        res.json(sections);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch sections' });
    }
});

// Create section
app.post('/api/sections', authenticateToken, async (req, res) => {
    const { sectionName, sectionLocation } = req.body;
    if (!sectionName || !sectionLocation) {
        return res.status(400).json({ error: 'Section name and location are required' });
    }

    const nextIdNum = Math.floor(Math.random() * 900) + 100;
    const newSectionId = `SEC${nextIdNum}`;

    try {
        await db.run(
            "INSERT INTO SECTION (SectionID, SectionName, SectionLocation) VALUES (?, ?, ?)",
            [newSectionId, sectionName, sectionLocation]
        );
        await logActivity(req.user.StaffID, req.user.StaffName, 'Section Created', `Added new shopping mall section: ${sectionName}`);
        res.status(201).json({ message: 'Section created successfully', sectionID: newSectionId });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create section' });
    }
});

// Update section
app.put('/api/sections/:id', authenticateToken, async (req, res) => {
    const sectionId = req.params.id;
    const { sectionName, sectionLocation } = req.body;

    if (!sectionName || !sectionLocation) {
        return res.status(400).json({ error: 'Section name and location are required' });
    }

    try {
        await db.run(
            "UPDATE SECTION SET SectionName = ?, SectionLocation = ? WHERE SectionID = ?",
            [sectionName, sectionLocation, sectionId]
        );
        await logActivity(req.user.StaffID, req.user.StaffName, 'Section Updated', `Updated section settings for ${sectionName} (${sectionId})`);
        res.json({ message: 'Section updated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update section' });
    }
});

// Delete section
app.delete('/api/sections/:id', authenticateToken, async (req, res) => {
    const sectionId = req.params.id;
    try {
        const section = await db.get("SELECT * FROM SECTION WHERE SectionID = ?", [sectionId]);
        if (!section) {
            return res.status(404).json({ error: 'Section not found' });
        }
        await db.run("DELETE FROM SECTION WHERE SectionID = ?", [sectionId]);
        await logActivity(req.user.StaffID, req.user.StaffName, 'Section Deleted', `Deleted section: ${section.SectionName} (${sectionId})`);
        res.json({ message: 'Section deleted successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to delete section' });
    }
});


// --- REPORTS & LOGS API ---

// Activity audit trail list
app.get('/api/logs', authenticateToken, async (req, res) => {
    try {
        const logs = await db.all("SELECT * FROM ACTIVITY_LOG ORDER BY Timestamp DESC");
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: 'Failed to retrieve logs' });
    }
});

// Export Reports endpoint
app.get('/api/reports/export/:type', authenticateToken, async (req, res) => {
    const type = req.params.type; // 'products', 'inventory', 'staff', 'sections', 'low-stock', 'expiry'
    try {
        let data = [];
        if (type === 'products') {
            data = await db.all(`
                SELECT p.ProductID, p.ProductName, p.Category, p.Price, p.QuantityAvailable, p.DateOfLastUpdate,
                       f.ExpiryDate, f.StorageCondition,
                       nf.MaterialType, nf.WarrantyPeriod
                FROM PRODUCT p
                LEFT JOIN FOOD_PRODUCT f ON p.ProductID = f.ProductID
                LEFT JOIN NON_FOOD_PRODUCT nf ON p.ProductID = nf.ProductID
            `);
        } else if (type === 'inventory') {
            data = await db.all(`
                SELECT i.InventoryID, i.ProductID, p.ProductName, i.QuantityAvailable, i.ReservedStock, i.StockAvailable, i.ReorderLevel, i.DateOfLastUpdate
                FROM INVENTORY i
                JOIN PRODUCT p ON i.ProductID = p.ProductID
            `);
        } else if (type === 'staff') {
            data = await db.all(`
                SELECT s.StaffID, s.StaffName, s.StaffPhoneNo, s.StaffEmail, s.Role, s.Status, s.JoinedDate,
                       a.AdminRole, a.AccessLevel,
                       sa.ShiftSchedule, sa.AssignedAisle
                FROM STAFF s
                LEFT JOIN ADMIN a ON s.StaffID = a.StaffID
                LEFT JOIN SALES_ATTENDANT sa ON s.StaffID = sa.StaffID
            `);
        } else if (type === 'sections') {
            data = await db.all(`
                SELECT SectionID, SectionName, SectionLocation FROM SECTION
            `);
        } else if (type === 'low-stock') {
            data = await db.all(`
                SELECT p.ProductID, p.ProductName, i.QuantityAvailable, i.ReorderLevel, i.StockAvailable
                FROM PRODUCT p
                JOIN INVENTORY i ON p.ProductID = i.ProductID
                WHERE i.QuantityAvailable <= i.ReorderLevel
            `);
        } else if (type === 'expiry') {
            data = await db.all(`
                SELECT p.ProductID, p.ProductName, f.ExpiryDate, f.StorageCondition, i.QuantityAvailable
                FROM PRODUCT p
                JOIN FOOD_PRODUCT f ON p.ProductID = f.ProductID
                JOIN INVENTORY i ON p.ProductID = i.ProductID
                ORDER BY f.ExpiryDate ASC
            `);
        } else {
            return res.status(400).json({ error: 'Invalid report type' });
        }

        res.json({ reportType: type, generatedAt: new Date().toISOString(), data });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to generate report' });
    }
});


// Start server
app.listen(PORT, () => {
    console.log(`CUSMMS Express Server is running on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser to view the application.`);
});
