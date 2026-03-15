-- Nutra Restaurant System Database Schema
-- Version 1.0

CREATE DATABASE IF NOT EXISTS nutra CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE nutra;

-- =============================================
-- TABLES (physical restaurant tables)
-- =============================================
CREATE TABLE IF NOT EXISTS restaurant_tables (
    id INT AUTO_INCREMENT PRIMARY KEY,
    table_number VARCHAR(10) NOT NULL UNIQUE,
    capacity INT DEFAULT 4,
    status ENUM('free', 'occupied', 'reserved') DEFAULT 'free',
    qr_token VARCHAR(64) UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- =============================================
-- CATEGORIES
-- =============================================
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(10) DEFAULT '🍽️',
    sort_order INT DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- MENU ITEMS
-- =============================================
CREATE TABLE IF NOT EXISTS menu_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id INT,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    image_url VARCHAR(500),
    emoji VARCHAR(10) DEFAULT '🍽️',
    is_available TINYINT(1) DEFAULT 1,
    is_featured TINYINT(1) DEFAULT 0,
    -- Nutritional info
    calories INT DEFAULT 0,
    protein DECIMAL(8,2) DEFAULT 0,
    carbs DECIMAL(8,2) DEFAULT 0,
    fat DECIMAL(8,2) DEFAULT 0,
    fiber DECIMAL(8,2) DEFAULT 0,
    sugar DECIMAL(8,2) DEFAULT 0,
    sodium DECIMAL(8,2) DEFAULT 0,
    -- Dietary tags
    is_vegetarian TINYINT(1) DEFAULT 0,
    is_vegan TINYINT(1) DEFAULT 0,
    is_gluten_free TINYINT(1) DEFAULT 0,
    is_low_calorie TINYINT(1) DEFAULT 0,
    is_high_protein TINYINT(1) DEFAULT 0,
    tags VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
);

-- =============================================
-- GLOBAL ADD-ONS
-- =============================================
CREATE TABLE IF NOT EXISTS addons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    price DECIMAL(8,2) DEFAULT 0,
    calories INT DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- ORDERS
-- =============================================
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_number VARCHAR(20) UNIQUE NOT NULL,
    table_id INT,
    table_number VARCHAR(10),
    customer_name VARCHAR(100),
    member_id INT,
    status ENUM('pending', 'preparing', 'ready', 'served', 'cancelled') DEFAULT 'pending',
    payment_status ENUM('unpaid', 'paid') DEFAULT 'unpaid',
    payment_method ENUM('cash', 'card', 'qr_pay') DEFAULT 'cash',
    subtotal DECIMAL(10,2) DEFAULT 0,
    tax DECIMAL(10,2) DEFAULT 0,
    total DECIMAL(10,2) DEFAULT 0,
    notes TEXT,
    placed_by ENUM('customer', 'staff') DEFAULT 'customer',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (table_id) REFERENCES restaurant_tables(id) ON DELETE SET NULL
);

-- =============================================
-- ORDER ITEMS
-- =============================================
CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    menu_item_id INT,
    menu_item_name VARCHAR(200) NOT NULL,
    quantity INT DEFAULT 1,
    unit_price DECIMAL(10,2) NOT NULL,
    addons_json TEXT,
    removes VARCHAR(500),
    special_request TEXT,
    calories INT DEFAULT 0,
    protein DECIMAL(8,2) DEFAULT 0,
    carbs DECIMAL(8,2) DEFAULT 0,
    fat DECIMAL(8,2) DEFAULT 0,
    subtotal DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
);

-- =============================================
-- ADMIN USERS
-- =============================================
CREATE TABLE IF NOT EXISTS admin_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(200),
    role ENUM('admin', 'super_admin') DEFAULT 'admin',
    is_active TINYINT(1) DEFAULT 1,
    last_login TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- MEMBERS
-- =============================================
CREATE TABLE IF NOT EXISTS members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(200) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(200),
    phone VARCHAR(20),
    membership_tier ENUM('basic', 'member', 'premium') DEFAULT 'basic',
    points INT DEFAULT 0,
    check_in_streak INT DEFAULT 0,
    longest_streak INT DEFAULT 0,
    total_check_ins INT DEFAULT 0,
    last_check_in DATE NULL,
    profile_image VARCHAR(500),
    daily_calorie_goal INT DEFAULT 2000,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- =============================================
-- CHECK-INS
-- =============================================
CREATE TABLE IF NOT EXISTS check_ins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    member_id INT NOT NULL,
    check_in_date DATE NOT NULL,
    streak_count INT DEFAULT 1,
    points_earned INT DEFAULT 10,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_member_date (member_id, check_in_date),
    FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
);

-- =============================================
-- NUTRITION LOG
-- =============================================
CREATE TABLE IF NOT EXISTS nutrition_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    member_id INT NOT NULL,
    log_date DATE NOT NULL,
    food_name VARCHAR(200) NOT NULL,
    meal_type ENUM('breakfast', 'lunch', 'dinner', 'snack') DEFAULT 'lunch',
    quantity DECIMAL(8,2) DEFAULT 1,
    unit VARCHAR(50) DEFAULT 'serving',
    calories INT DEFAULT 0,
    protein DECIMAL(8,2) DEFAULT 0,
    carbs DECIMAL(8,2) DEFAULT 0,
    fat DECIMAL(8,2) DEFAULT 0,
    fiber DECIMAL(8,2) DEFAULT 0,
    sugar DECIMAL(8,2) DEFAULT 0,
    menu_item_id INT,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
);

-- =============================================
-- CALORIE SEARCH LOG (for analytics)
-- =============================================
CREATE TABLE IF NOT EXISTS search_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    search_type ENUM('calorie', 'category', 'filter', 'keyword') DEFAULT 'keyword',
    search_value VARCHAR(200),
    results_count INT DEFAULT 0,
    session_id VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- SEED DATA
-- =============================================

-- Default tables
INSERT INTO restaurant_tables (table_number, capacity, status, qr_token) VALUES
('T01', 4, 'free', MD5('table_T01_nutra')),
('T02', 2, 'free', MD5('table_T02_nutra')),
('T03', 6, 'free', MD5('table_T03_nutra')),
('T04', 4, 'free', MD5('table_T04_nutra')),
('T05', 2, 'free', MD5('table_T05_nutra')),
('T06', 8, 'free', MD5('table_T06_nutra')),
('T07', 4, 'free', MD5('table_T07_nutra')),
('T08', 4, 'free', MD5('table_T08_nutra'));

-- Categories
INSERT INTO categories (name, icon, sort_order) VALUES
('All', '🍽️', 0),
('Breakfast', '🌅', 1),
('Salads', '🥗', 2),
('Bowls', '🥣', 3),
('Grills', '🔥', 4),
('Smoothies', '🥤', 5),
('Snacks', '🍿', 6),
('Desserts', '🍮', 7);

-- Sample menu items
INSERT INTO menu_items (category_id, name, description, price, emoji, calories, protein, carbs, fat, fiber, sugar, is_vegetarian, is_high_protein, is_low_calorie, tags) VALUES
(2, 'Oat Power Bowl', 'Steel-cut oats with banana, chia seeds, almond butter, and honey drizzle.', 9.90, '🥣', 380, 12, 58, 10, 8, 14, 1, 0, 0, 'breakfast,vegan,fiber-rich'),
(2, 'Avocado Toast Deluxe', 'Multigrain toast with smashed avocado, poached eggs, cherry tomatoes, and microgreens.', 12.50, '🥑', 420, 18, 35, 22, 7, 3, 0, 1, 0, 'breakfast,high-protein'),
(2, 'Greek Yogurt Parfait', 'Low-fat Greek yogurt with mixed berries, granola, and honey.', 8.90, '🫙', 290, 15, 42, 5, 3, 28, 1, 1, 1, 'breakfast,low-calorie,high-protein'),
(3, 'Quinoa Power Salad', 'Quinoa, edamame, roasted corn, cherry tomatoes, cucumber, feta, lemon-tahini dressing.', 14.90, '🥗', 440, 20, 52, 16, 8, 6, 1, 1, 0, 'salad,gluten-free,vegetarian'),
(3, 'Grilled Chicken Caesar', 'Romaine lettuce, grilled chicken breast, parmesan, croutons, house Caesar dressing.', 15.50, '🥗', 480, 38, 22, 24, 3, 4, 0, 1, 0, 'salad,high-protein,classic'),
(3, 'Green Detox Salad', 'Kale, spinach, cucumber, green apple, avocado, pumpkin seeds, lemon vinaigrette.', 13.90, '🥬', 310, 8, 28, 19, 9, 8, 1, 0, 1, 'salad,vegan,low-calorie,detox'),
(4, 'Muscle Builder Bowl', 'Brown rice, grilled salmon, steamed broccoli, edamame, avocado, sesame soy dressing.', 18.90, '🍱', 560, 42, 48, 18, 7, 4, 0, 1, 0, 'bowl,high-protein,post-workout'),
(4, 'Vegan Buddha Bowl', 'Quinoa, roasted chickpeas, sweet potato, kale, tahini drizzle, pomegranate seeds.', 15.90, '🫐', 490, 18, 65, 15, 12, 10, 1, 0, 0, 'bowl,vegan,fiber-rich'),
(4, 'Teriyaki Chicken Bowl', 'Steamed jasmine rice, grilled teriyaki chicken, broccoli, carrots, sesame seeds.', 16.50, '🍗', 520, 36, 58, 10, 4, 12, 0, 1, 0, 'bowl,high-protein,japanese'),
(5, 'Beef Tenderloin', 'Grilled beef tenderloin 200g with roasted vegetables and herb butter.', 28.90, '🥩', 620, 52, 8, 38, 2, 2, 0, 1, 0, 'grill,high-protein,keto'),
(5, 'Grilled Salmon Fillet', 'Atlantic salmon fillet with lemon-herb crust, asparagus, and quinoa.', 24.90, '🐟', 540, 44, 24, 28, 4, 2, 0, 1, 0, 'grill,high-protein,omega-3'),
(5, 'Herb Chicken Breast', 'Rosemary-marinated chicken breast with sweet potato mash and green beans.', 19.90, '🍗', 450, 48, 32, 12, 5, 6, 0, 1, 0, 'grill,high-protein,lean'),
(6, 'Green Goddess Smoothie', 'Spinach, kale, pineapple, banana, coconut water, chia seeds.', 10.90, '💚', 220, 6, 44, 3, 5, 28, 1, 0, 1, 'smoothie,vegan,low-calorie,detox'),
(6, 'Protein Power Shake', 'Chocolate whey protein, banana, almond milk, peanut butter, oats.', 12.90, '💪', 380, 32, 42, 10, 4, 18, 1, 1, 0, 'smoothie,high-protein,post-workout'),
(6, 'Berry Antioxidant Blast', 'Mixed berries, acai, pomegranate, Greek yogurt, honey, almond milk.', 11.90, '🫐', 280, 10, 52, 4, 6, 36, 1, 0, 1, 'smoothie,antioxidant,low-calorie'),
(7, 'Edamame with Sea Salt', 'Steamed edamame pods with flaky sea salt.', 6.90, '🫛', 150, 12, 14, 5, 6, 2, 1, 1, 1, 'snack,vegan,high-protein,low-calorie'),
(7, 'Hummus & Veggie Sticks', 'House-made hummus with carrot, celery, cucumber, and bell pepper sticks.', 8.90, '🥙', 180, 7, 22, 7, 6, 4, 1, 0, 1, 'snack,vegan,low-calorie'),
(7, 'Mixed Nuts Medley', 'Premium roasted almonds, cashews, walnuts, and pecans blend.', 7.90, '🥜', 200, 6, 8, 17, 2, 1, 1, 0, 0, 'snack,keto,gluten-free'),
(8, 'Chia Pudding', 'Coconut milk chia pudding with mango coulis and toasted coconut.', 9.90, '🥥', 280, 8, 36, 12, 10, 18, 1, 0, 1, 'dessert,vegan,low-calorie'),
(8, 'Protein Brownie', 'Fudgy dark chocolate brownie made with black beans and protein powder.', 7.90, '🍫', 240, 14, 28, 10, 4, 10, 1, 1, 0, 'dessert,high-protein,gluten-free'),
(8, 'Fresh Fruit Platter', 'Seasonal fresh fruits with mint and lime zest.', 8.90, '🍓', 160, 2, 40, 0, 4, 32, 1, 0, 1, 'dessert,vegan,low-calorie,fresh');

-- Add-ons
INSERT INTO addons (name, price, calories) VALUES
('Extra Protein +50g', 4.00, 80),
('Add Avocado', 3.00, 120),
('Extra Cheese', 2.00, 110),
('Add Egg', 2.50, 70),
('Extra Sauce', 1.00, 30),
('Add Croutons', 1.50, 60),
('Gluten-Free Bread', 2.00, 140),
('Add Bacon Bits', 3.50, 90),
('Extra Dressing', 1.00, 45),
('Upgrade to Large', 3.00, 150);

-- Default admin (password: admin123)
INSERT INTO admin_users (username, password_hash, full_name, role) VALUES
('admin', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Restaurant Admin', 'admin'),
('superadmin', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Super Administrator', 'super_admin');

-- Sample orders for analytics demo
INSERT INTO orders (order_number, table_id, table_number, customer_name, status, payment_status, subtotal, tax, total, placed_by) VALUES
('ORD-001', 1, 'T01', 'John Doe', 'served', 'paid', 45.40, 4.54, 49.94, 'customer'),
('ORD-002', 2, 'T02', 'Jane Smith', 'served', 'paid', 28.80, 2.88, 31.68, 'customer'),
('ORD-003', 3, 'T03', 'Mike Johnson', 'preparing', 'unpaid', 53.70, 5.37, 59.07, 'staff'),
('ORD-004', 4, 'T04', 'Sarah Lee', 'served', 'paid', 38.90, 3.89, 42.79, 'customer');

INSERT INTO order_items (order_id, menu_item_id, menu_item_name, quantity, unit_price, subtotal, calories, protein, carbs, fat) VALUES
(1, 7, 'Muscle Builder Bowl', 2, 18.90, 37.80, 560, 42, 48, 18),
(1, 13, 'Green Goddess Smoothie', 1, 10.90, 10.90, 220, 6, 44, 3),
(2, 5, 'Grilled Chicken Caesar', 1, 15.50, 15.50, 480, 38, 22, 24),
(2, 14, 'Protein Power Shake', 1, 12.90, 12.90, 380, 32, 42, 10),
(3, 10, 'Beef Tenderloin', 1, 28.90, 28.90, 620, 52, 8, 38),
(3, 11, 'Grilled Salmon Fillet', 1, 24.90, 24.90, 540, 44, 24, 28),
(4, 4, 'Quinoa Power Salad', 1, 14.90, 14.90, 440, 20, 52, 16),
(4, 9, 'Teriyaki Chicken Bowl', 1, 16.50, 16.50, 520, 36, 58, 10),
(4, 19, 'Chia Pudding', 1, 9.90, 9.90, 280, 8, 36, 12);
