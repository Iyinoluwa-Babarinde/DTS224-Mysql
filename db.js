const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'cusmms.db');
const db = new sqlite3.Database(dbPath);

// Enable foreign keys
db.serialize(() => {
    db.run("PRAGMA foreign_keys = ON;");

    // STAFF table
    db.run(`
        CREATE TABLE IF NOT EXISTS STAFF (
            StaffID TEXT PRIMARY KEY,
            StaffName TEXT NOT NULL,
            StaffPhoneNo TEXT NOT NULL,
            StaffEmail TEXT UNIQUE NOT NULL,
            Role TEXT NOT NULL,
            Status TEXT NOT NULL DEFAULT 'Active',
            JoinedDate TEXT NOT NULL,
            Password TEXT NOT NULL
        )
    `);

    // ADMIN table
    db.run(`
        CREATE TABLE IF NOT EXISTS ADMIN (
            StaffID TEXT PRIMARY KEY,
            AdminRole TEXT NOT NULL DEFAULT 'System Administrator',
            AccessLevel TEXT NOT NULL DEFAULT 'Full Access',
            FOREIGN KEY(StaffID) REFERENCES STAFF(StaffID) ON DELETE CASCADE
        )
    `);

    // SECTION table (placed before SALES_ATTENDANT due to foreign key)
    db.run(`
        CREATE TABLE IF NOT EXISTS SECTION (
            SectionID TEXT PRIMARY KEY,
            SectionName TEXT NOT NULL UNIQUE,
            SectionLocation TEXT NOT NULL
        )
    `);

    // SALES_ATTENDANT table
    db.run(`
        CREATE TABLE IF NOT EXISTS SALES_ATTENDANT (
            StaffID TEXT PRIMARY KEY,
            ShiftSchedule TEXT NOT NULL,
            AssignedAisle TEXT NOT NULL,
            AssignedSectionID TEXT,
            FOREIGN KEY(StaffID) REFERENCES STAFF(StaffID) ON DELETE CASCADE,
            FOREIGN KEY(AssignedSectionID) REFERENCES SECTION(SectionID) ON DELETE SET NULL
        )
    `);

    // PRODUCT table
    db.run(`
        CREATE TABLE IF NOT EXISTS PRODUCT (
            ProductID TEXT PRIMARY KEY,
            ProductName TEXT NOT NULL,
            Category TEXT NOT NULL,
            Price REAL NOT NULL,
            QuantityAvailable INTEGER NOT NULL DEFAULT 0,
            DateOfLastUpdate TEXT NOT NULL
        )
    `);

    // FOOD_PRODUCT table
    db.run(`
        CREATE TABLE IF NOT EXISTS FOOD_PRODUCT (
            ProductID TEXT PRIMARY KEY,
            ExpiryDate TEXT NOT NULL,
            StorageCondition TEXT NOT NULL,
            FOREIGN KEY(ProductID) REFERENCES PRODUCT(ProductID) ON DELETE CASCADE
        )
    `);

    // NON_FOOD_PRODUCT table
    db.run(`
        CREATE TABLE IF NOT EXISTS NON_FOOD_PRODUCT (
            ProductID TEXT PRIMARY KEY,
            MaterialType TEXT NOT NULL,
            WarrantyPeriod TEXT NOT NULL,
            FOREIGN KEY(ProductID) REFERENCES PRODUCT(ProductID) ON DELETE CASCADE
        )
    `);

    // INVENTORY table
    db.run(`
        CREATE TABLE IF NOT EXISTS INVENTORY (
            InventoryID TEXT PRIMARY KEY,
            ProductID TEXT NOT NULL UNIQUE,
            QuantityAvailable INTEGER NOT NULL DEFAULT 0,
            ReservedStock INTEGER NOT NULL DEFAULT 0,
            StockAvailable INTEGER NOT NULL DEFAULT 0,
            ReorderLevel INTEGER NOT NULL DEFAULT 5,
            DateOfLastUpdate TEXT NOT NULL,
            FOREIGN KEY(ProductID) REFERENCES PRODUCT(ProductID) ON DELETE CASCADE
        )
    `);

    // ACTIVITY_LOG table
    db.run(`
        CREATE TABLE IF NOT EXISTS ACTIVITY_LOG (
            LogID INTEGER PRIMARY KEY AUTOINCREMENT,
            StaffID TEXT NOT NULL,
            StaffName TEXT NOT NULL,
            Action TEXT NOT NULL,
            Details TEXT NOT NULL,
            Timestamp TEXT NOT NULL,
            FOREIGN KEY(StaffID) REFERENCES STAFF(StaffID)
        )
    `);

    // Seed Initial Data if STAFF is empty
    db.get("SELECT COUNT(*) as count FROM STAFF", (err, row) => {
        if (err) {
            console.error("Error checking staff count:", err);
            return;
        }

        if (row.count === 0) {
            console.log("Database is empty. Seeding initial Covenant University Shopping Mall data...");

            db.serialize(() => {
                db.run("PRAGMA foreign_keys = OFF;");

                // 1. Insert Sections
                const sections = [
                    ['SEC001', 'Produce', 'Ground Floor, Aisle A-B'],
                    ['SEC002', 'Bakery', 'Ground Floor, Back-Left'],
                    ['SEC003', 'Dairy', 'Ground Floor, Chilled Cabinets'],
                    ['SEC004', 'Grocery', 'First Floor, Aisle 1-4'],
                    ['SEC005', 'Electronics', 'First Floor, Tech Wing'],
                    ['SEC006', 'Apparel', 'Second Floor, Fashion Zone'],
                    ['SEC007', 'Management', 'Executive Suite, Third Floor']
                ];

                const insertSectionStmt = db.prepare("INSERT INTO SECTION (SectionID, SectionName, SectionLocation) VALUES (?, ?, ?)");
                sections.forEach(sec => insertSectionStmt.run(sec));
                insertSectionStmt.finalize();

                // 2. Insert Staff
                const staffList = [
                    // Admins
                    ['ST001', 'Olumide Adetayo', '+234 803 111 2222', 'olumide@market.io', 'Admin', 'Active', '2024-03-15', 'admin123'],
                    ['ST007', 'Mohammed Lawal', '+234 811 232 4545', 'mohammed@market.io', 'Admin', 'Active', '2024-04-10', 'admin123'],
                    // Sales Attendants
                    ['ST002', 'Fatima Yusuf', '+234 805 333 4444', 'fatima@market.io', 'Sales Attendant', 'Active', '2024-03-20', 'attendant123'],
                    ['ST005', 'Daniel Okeke', '+234 809 121 3434', 'daniel@market.io', 'Sales Attendant', 'On Leave', '2024-05-05', 'attendant123'],
                    ['ST006', 'Blessing Uche', '+234 810 565 7878', 'blessing@market.io', 'Sales Attendant', 'Active', '2024-05-12', 'attendant123']
                ];

                const insertStaffStmt = db.prepare("INSERT INTO STAFF (StaffID, StaffName, StaffPhoneNo, StaffEmail, Role, Status, JoinedDate, Password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
                staffList.forEach(st => insertStaffStmt.run(st));
                insertStaffStmt.finalize();

                // 3. Insert Admin Extensions
                db.run("INSERT INTO ADMIN (StaffID, AdminRole, AccessLevel) VALUES ('ST001', 'System Administrator', 'Full Access')");
                db.run("INSERT INTO ADMIN (StaffID, AdminRole, AccessLevel) VALUES ('ST007', 'Database Admin', 'Medium Access')");

                // 4. Insert Sales Attendant Extensions
                // Fatima: Produce (SEC001), Morning Shift
                db.run("INSERT INTO SALES_ATTENDANT (StaffID, ShiftSchedule, AssignedAisle, AssignedSectionID) VALUES ('ST002', 'Morning Shift (8AM - 4PM)', 'Aisle A - Organic', 'SEC001')");
                // Daniel: Bakery (SEC002), Evening Shift
                db.run("INSERT INTO SALES_ATTENDANT (StaffID, ShiftSchedule, AssignedAisle, AssignedSectionID) VALUES ('ST005', 'Evening Shift (4PM - 10PM)', 'Aisle B - Pastry', 'SEC002')");
                // Blessing: Dairy (SEC003), Morning Shift
                db.run("INSERT INTO SALES_ATTENDANT (StaffID, ShiftSchedule, AssignedAisle, AssignedSectionID) VALUES ('ST006', 'Morning Shift (8AM - 4PM)', 'Aisle C - Cold Room', 'SEC003')");

                // 5. Insert Products (Some Food, Some Non-Food)
                const products = [
                    // Food (Category: 'Food')
                    ['PRD001', 'Organic Whole Milk 1L', 'Food', 1200.00, 45, '2026-06-20T10:00:00Z'],
                    ['PRD002', 'Fresh Sourdough Bread', 'Food', 850.00, 3, '2026-06-23T08:30:00Z'], // Low stock
                    ['PRD003', 'Heirloom Red Apples 1kg', 'Food', 2500.00, 18, '2026-06-22T14:15:00Z'],
                    ['PRD004', 'Greek Yogurt Strawberries 500g', 'Food', 1800.00, 12, '2026-06-21T09:00:00Z'], // Expiring soon
                    ['PRD005', 'Frozen Chicken Breasts 1kg', 'Food', 4500.00, 25, '2026-06-20T11:45:00Z'],
                    
                    // Non-Food (Category: 'Non-Food')
                    ['PRD006', 'Premium Wireless Headphones', 'Non-Food', 45000.00, 8, '2026-06-19T16:20:00Z'],
                    ['PRD007', 'Cotton Casual T-Shirt (M)', 'Non-Food', 6500.00, 50, '2026-06-18T11:00:00Z'],
                    ['PRD008', 'Ergonomic Desk Chair', 'Non-Food', 85000.00, 2, '2026-06-23T12:00:00Z'], // Low stock
                    ['PRD009', 'CU Crest Coffee Mug', 'Non-Food', 3500.00, 120, '2026-06-22T09:30:00Z'],
                    ['PRD010', 'Stainless Steel Water Bottle', 'Non-Food', 7500.00, 30, '2026-06-21T15:10:00Z']
                ];

                const insertProductStmt = db.prepare("INSERT INTO PRODUCT (ProductID, ProductName, Category, Price, QuantityAvailable, DateOfLastUpdate) VALUES (?, ?, ?, ?, ?, ?)");
                products.forEach(p => insertProductStmt.run(p));
                insertProductStmt.finalize();

                // 6. Insert Food Products
                const foodProducts = [
                    ['PRD001', '2026-07-10', 'Refrigerated (2-4°C)'],
                    ['PRD002', '2026-06-26', 'Ambient (Cool, Dry Place)'],
                    ['PRD003', '2026-07-02', 'Refrigerated (4-6°C)'],
                    ['PRD004', '2026-06-25', 'Refrigerated (2-4°C)'], // Near Expiry relative to 2026-06-23
                    ['PRD005', '2026-09-30', 'Frozen (-18°C)']
                ];
                const insertFoodStmt = db.prepare("INSERT INTO FOOD_PRODUCT (ProductID, ExpiryDate, StorageCondition) VALUES (?, ?, ?)");
                foodProducts.forEach(f => insertFoodStmt.run(f));
                insertFoodStmt.finalize();

                // 7. Insert Non-Food Products
                const nonFoodProducts = [
                    ['PRD006', 'Electronics', '1 Year'],
                    ['PRD007', 'Fabric', 'None'],
                    ['PRD008', 'Mixed Materials', '2 Years'],
                    ['PRD009', 'Ceramic', 'None'],
                    ['PRD010', 'Metal', '6 Months']
                ];
                const insertNonFoodStmt = db.prepare("INSERT INTO NON_FOOD_PRODUCT (ProductID, MaterialType, WarrantyPeriod) VALUES (?, ?, ?)");
                nonFoodProducts.forEach(nf => insertNonFoodStmt.run(nf));
                insertNonFoodStmt.finalize();

                // 8. Insert Inventory records
                const inventory = [
                    ['INV001', 'PRD001', 45, 5, 40, 10, '2026-06-20T10:00:00Z'],
                    ['INV002', 'PRD002', 3, 0, 3, 8, '2026-06-23T08:30:00Z'], // Low stock (3 < 8)
                    ['INV003', 'PRD003', 18, 2, 16, 5, '2026-06-22T14:15:00Z'],
                    ['INV004', 'PRD004', 12, 0, 12, 4, '2026-06-21T09:00:00Z'],
                    ['INV005', 'PRD005', 25, 3, 22, 10, '2026-06-20T11:45:00Z'],
                    ['INV006', 'PRD006', 8, 1, 7, 3, '2026-06-19T16:20:00Z'],
                    ['INV007', 'PRD007', 50, 0, 50, 10, '2026-06-18T11:00:00Z'],
                    ['INV008', 'PRD008', 2, 0, 2, 4, '2026-06-23T12:00:00Z'], // Low stock (2 < 4)
                    ['INV009', 'PRD009', 120, 0, 120, 15, '2026-06-22T09:30:00Z'],
                    ['INV010', 'PRD010', 30, 0, 30, 8, '2026-06-21T15:10:00Z']
                ];
                const insertInvStmt = db.prepare("INSERT INTO INVENTORY (InventoryID, ProductID, QuantityAvailable, ReservedStock, StockAvailable, ReorderLevel, DateOfLastUpdate) VALUES (?, ?, ?, ?, ?, ?, ?)");
                inventory.forEach(i => insertInvStmt.run(i));
                insertInvStmt.finalize();

                // 9. Activity Logs
                const logs = [
                    ['ST001', 'Olumide Adetayo', 'Login', 'Administrator signed into the CUSMMS panel.', '2026-06-23T16:00:00Z'],
                    ['ST001', 'Olumide Adetayo', 'Inventory Update', 'Stock level adjusted for Fresh Sourdough Bread (PRD002) to 3 units.', '2026-06-23T08:30:00Z'],
                    ['ST007', 'Mohammed Lawal', 'Login', 'Database Administrator logged in.', '2026-06-23T09:12:00Z'],
                    ['ST002', 'Fatima Yusuf', 'Shift Checkin', 'Sales attendant checked in for Morning Shift.', '2026-06-23T08:00:00Z'],
                    ['ST001', 'Olumide Adetayo', 'Product Addition', 'New Non-Food Product "Ergonomic Desk Chair" added to system catalog.', '2026-06-23T12:00:00Z']
                ];
                const insertLogStmt = db.prepare("INSERT INTO ACTIVITY_LOG (StaffID, StaffName, Action, Details, Timestamp) VALUES (?, ?, ?, ?, ?)");
                logs.forEach(l => insertLogStmt.run(l));
                insertLogStmt.finalize();

                db.run("PRAGMA foreign_keys = ON;");
                console.log("Seeding complete!");
            });
        } else {
            console.log("Database already initialized with data.");
        }
    });
});

module.exports = {
    // Database query promise wrappers
    all: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    },
    get: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.get(sql, params, (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    },
    run: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID, changes: this.changes });
            });
        });
    },
    db // raw access if needed
};
