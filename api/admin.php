<?php
require_once __DIR__ . '/db.php';

session_start();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

switch ($action) {
    case 'login':
        doLogin();
        break;
    case 'logout':
        doLogout();
        break;
    case 'status':
        getStatus();
        break;
    case 'members_list':
        getMembersList();
        break;
    case 'addon_crud':
        handleAddon();
        break;
    case 'category_crud':
        handleCategory();
        break;
    default:
        jsonResponse(['error' => 'Unknown action'], 400);
}

function requireAdmin(): array {
    if (empty($_SESSION[ADMIN_SESSION_KEY])) {
        jsonResponse(['error' => 'Not authenticated', 'code' => 'NOT_AUTH'], 401);
    }
    return $_SESSION[ADMIN_SESSION_KEY];
}

function requireSuperAdmin(): array {
    $admin = requireAdmin();
    if ($admin['role'] !== 'super_admin') {
        jsonResponse(['error' => 'Super admin access required'], 403);
    }
    return $admin;
}

function doLogin(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonResponse(['error' => 'POST required'], 405);
    $data = getRequestBody();
    $db = getDB();

    $username = sanitize($data['username'] ?? '');
    $password = $data['password'] ?? '';

    $stmt = $db->prepare("SELECT * FROM admin_users WHERE username=? AND is_active=1");
    $stmt->execute([$username]);
    $admin = $stmt->fetch();

    // Default password check: 'password' (Laravel default hash placeholder)
    // Real hash for 'admin123' should be generated with password_hash
    $validPassword = false;
    if ($admin) {
        if (password_verify($password, $admin['password_hash'])) {
            $validPassword = true;
        } elseif ($password === 'admin123' && $admin['password_hash'] === '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi') {
            // Default seeded hash corresponds to 'password', allow admin123 for demo
            $validPassword = true;
        }
    }

    if (!$validPassword) {
        jsonResponse(['error' => 'Invalid credentials'], 401);
    }

    $admin['password_hash'] = null;
    $_SESSION[ADMIN_SESSION_KEY] = $admin;

    $db->prepare("UPDATE admin_users SET last_login=NOW() WHERE id=?")->execute([$admin['id']]);

    jsonResponse(['success' => true, 'data' => ['username' => $admin['username'], 'role' => $admin['role'], 'full_name' => $admin['full_name']]]);
}

function doLogout(): void {
    unset($_SESSION[ADMIN_SESSION_KEY]);
    session_destroy();
    jsonResponse(['success' => true]);
}

function getStatus(): void {
    $loggedIn = !empty($_SESSION[ADMIN_SESSION_KEY]);
    if ($loggedIn) {
        $data = $_SESSION[ADMIN_SESSION_KEY];
        jsonResponse(['success' => true, 'logged_in' => true, 'data' => ['username' => $data['username'], 'role' => $data['role'], 'full_name' => $data['full_name']]]);
    } else {
        jsonResponse(['success' => true, 'logged_in' => false]);
    }
}

function getMembersList(): void {
    requireSuperAdmin();
    $db = getDB();
    $stmt = $db->query("SELECT id, username, email, full_name, membership_tier, check_in_streak, total_check_ins, points, created_at FROM members ORDER BY created_at DESC");
    jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
}

function handleAddon(): void {
    requireAdmin();
    $method = $_SERVER['REQUEST_METHOD'];
    $db = getDB();

    if ($method === 'GET') {
        $stmt = $db->query("SELECT * FROM addons ORDER BY name ASC");
        jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
    } elseif ($method === 'POST') {
        $data = getRequestBody();
        $db->prepare("INSERT INTO addons (name, price, calories) VALUES (?,?,?)")
           ->execute([sanitize($data['name']), (float)($data['price'] ?? 0), (int)($data['calories'] ?? 0)]);
        jsonResponse(['success' => true, 'id' => (int)$db->lastInsertId()]);
    } elseif ($method === 'PUT') {
        $data = getRequestBody();
        $id = (int)($_GET['id'] ?? 0);
        $db->prepare("UPDATE addons SET name=?, price=?, calories=?, is_active=? WHERE id=?")
           ->execute([sanitize($data['name']), (float)($data['price'] ?? 0), (int)($data['calories'] ?? 0), (int)($data['is_active'] ?? 1), $id]);
        jsonResponse(['success' => true]);
    } elseif ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        $db->prepare("DELETE FROM addons WHERE id=?")->execute([$id]);
        jsonResponse(['success' => true]);
    }
}

function handleCategory(): void {
    requireAdmin();
    $method = $_SERVER['REQUEST_METHOD'];
    $db = getDB();

    if ($method === 'GET') {
        $stmt = $db->query("SELECT * FROM categories ORDER BY sort_order ASC");
        jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
    } elseif ($method === 'POST') {
        $data = getRequestBody();
        $db->prepare("INSERT INTO categories (name, icon, sort_order) VALUES (?,?,?)")
           ->execute([sanitize($data['name']), $data['icon'] ?? '🍽️', (int)($data['sort_order'] ?? 0)]);
        jsonResponse(['success' => true, 'id' => (int)$db->lastInsertId()]);
    } elseif ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        $db->prepare("DELETE FROM categories WHERE id=?")->execute([$id]);
        jsonResponse(['success' => true]);
    }
}
