# 🥗 Nutra — QR-Based Smart Restaurant Ordering System

A full-stack restaurant management system with QR ordering, nutritional analysis, and gamified membership.

## ⚡ Quick Setup (XAMPP)

### 1. Place Files
Copy this entire folder to your XAMPP `htdocs` directory:
```
C:\xampp\htdocs\nutra\   (Windows)
/Applications/XAMPP/htdocs/nutra/   (macOS)
```

### 2. Start XAMPP
- Start **Apache** and **MySQL** in XAMPP Control Panel

### 3. Create Database
- Open **phpMyAdmin** → http://localhost/phpmyadmin
- Create a new database named `nutra`
- Import `database/nutra.sql`

### 4. Configure Database (if needed)
Edit `api/db.php`:
```php
define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', '');       // your MySQL password
define('DB_NAME', 'nutra');
```

### 5. (Optional) Claude AI Key
Edit `api/db.php`:
```php
define('CLAUDE_API_KEY', 'your_claude_api_key_here');
```

### 6. Open the System
- **Home / QR Page**: http://localhost/nutra/
- **Customer Menu**: http://localhost/nutra/customer.html
- **Admin Panel**: http://localhost/nutra/admin.html
- **Member Portal**: http://localhost/nutra/member_dashboard.html

---

## 🔐 Default Credentials

| Role | Username | Password |
|------|----------|----------|
| Admin | admin | admin123 |
| Super Admin | superadmin | admin123 |

---

## 📁 File Structure

```
nutra/
├── index.html              # Landing page + QR table links
├── customer.html           # Customer ordering interface
├── admin.html              # Admin dashboard
├── member_dashboard.html   # Member portal
├── css/
│   ├── customer.css
│   ├── admin.css
│   └── member.css
├── js/
│   ├── customer.js
│   ├── admin.js
│   └── member.js
├── api/
│   ├── db.php              # Database config + helpers
│   ├── menu.php            # Menu CRUD + filtering
│   ├── orders.php          # Order placement + management
│   ├── tables.php          # Table management
│   ├── analytics.php       # Sales & nutrition analytics
│   ├── members.php         # Member auth + check-ins + nutrition log
│   ├── admin.php           # Admin auth + management
│   └── ai.php              # Claude AI nutrition auto-fill
└── database/
    └── nutra.sql           # Full database schema + seed data
```

---

## 🌟 Features

### Customer Page
- Browse menu by category
- Smart calorie-target search (proximity matching)
- Dietary filters: Low Cal, High Protein, Post-Workout, Vegan, Vegetarian, Gluten-Free, Keto
- Full nutritional info per item with macro bars
- Add-ons customization
- Cart with real-time totals (incl. 10% tax)
- Order placement linked to table number

### Admin Panel
- **Dashboard**: Revenue, orders, top items, nutrition donut chart
- **Tables**: Grid view with status (free/occupied/reserved)
- **Kitchen View**: Live order cards with elapsed timers, auto-refreshes every 15s
- **Orders**: Full order management with status updates
- **Menu CRUD**: Add/edit/delete items with full nutrition fields
- **AI Auto-Fill**: Claude API fills nutrition data automatically
- **Analytics**: Date-range filtering, bar charts, category performance, CSV export
- **Members**: Super admin view of all member accounts

### Member Portal
- Registration + login
- Daily check-in with streak tracking
- **Tier system**: Basic → Member (7 days) → Premium (15 days)
- Nutrition log with AI auto-fill
- Calorie progress ring with goal tracking
- Leaderboard with streak rankings
- Premium: Download nutrition report as CSV

---

## 🛠 Tech Stack
- **Frontend**: HTML5, CSS3 (custom), Vanilla JavaScript
- **Backend**: PHP 8+ (REST API)
- **Database**: MySQL 8 (via XAMPP)
- **AI**: Claude API (claude-sonnet-4-6) for nutrition auto-fill
- **Architecture**: 3-tier (Presentation → PHP API → MySQL)
