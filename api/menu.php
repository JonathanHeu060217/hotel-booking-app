<?php
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? 'list';

switch ($method) {
    case 'GET':
        handleGet($action);
        break;
    case 'POST':
        handlePost();
        break;
    case 'PUT':
        handlePut();
        break;
    case 'DELETE':
        handleDelete();
        break;
    default:
        jsonResponse(['error' => 'Method not allowed'], 405);
}

function handleGet(string $action): void {
    $db = getDB();

    switch ($action) {
        case 'list':
            $categoryId = $_GET['category_id'] ?? null;
            $filter = $_GET['filter'] ?? null;
            $search = $_GET['search'] ?? null;
            $calorie_target = $_GET['calorie_target'] ?? null;
            $calorie_range = (int)($_GET['calorie_range'] ?? 100);

            $sql = "SELECT m.*, c.name as category_name, c.icon as category_icon
                    FROM menu_items m
                    LEFT JOIN categories c ON m.category_id = c.id
                    WHERE m.is_available = 1";
            $params = [];

            if ($categoryId && $categoryId != 0) {
                $sql .= " AND m.category_id = ?";
                $params[] = $categoryId;
            }

            if ($filter) {
                switch ($filter) {
                    case 'low_calorie':
                        $sql .= " AND m.calories <= 350 AND m.calories > 0";
                        break;
                    case 'high_protein':
                        $sql .= " AND m.protein >= 25";
                        break;
                    case 'post_workout':
                        $sql .= " AND m.protein >= 30 AND m.carbs >= 30";
                        break;
                    case 'vegan':
                        $sql .= " AND m.is_vegan = 1";
                        break;
                    case 'vegetarian':
                        $sql .= " AND m.is_vegetarian = 1";
                        break;
                    case 'gluten_free':
                        $sql .= " AND m.is_gluten_free = 1";
                        break;
                    case 'keto':
                        $sql .= " AND m.carbs <= 10 AND m.fat >= 15";
                        break;
                }
            }

            if ($search) {
                $sql .= " AND (m.name LIKE ? OR m.description LIKE ? OR m.tags LIKE ?)";
                $term = "%{$search}%";
                $params[] = $term;
                $params[] = $term;
                $params[] = $term;

                // Log search
                try {
                    $db->prepare("INSERT INTO search_log (search_type, search_value, session_id) VALUES ('keyword', ?, ?)")
                       ->execute([$search, session_id()]);
                } catch (Exception $e) {}
            }

            if ($calorie_target !== null && $calorie_target !== '') {
                $target = (int)$calorie_target;
                $sql .= " AND m.calories > 0 AND ABS(m.calories - ?) <= ?";
                $params[] = $target;
                $params[] = $calorie_range;
                $sql .= " ORDER BY ABS(m.calories - ?) ASC";
                $params[] = $target;

                // Log calorie search
                try {
                    $db->prepare("INSERT INTO search_log (search_type, search_value, session_id) VALUES ('calorie', ?, ?)")
                       ->execute([$target, session_id()]);
                } catch (Exception $e) {}
            } else {
                $sql .= " ORDER BY m.is_featured DESC, c.sort_order ASC, m.name ASC";
            }

            $stmt = $db->prepare($sql);
            $stmt->execute($params);
            $items = $stmt->fetchAll();

            jsonResponse(['success' => true, 'data' => $items]);
            break;

        case 'item':
            $id = (int)($_GET['id'] ?? 0);
            $stmt = $db->prepare("SELECT m.*, c.name as category_name FROM menu_items m LEFT JOIN categories c ON m.category_id = c.id WHERE m.id = ?");
            $stmt->execute([$id]);
            $item = $stmt->fetch();
            if (!$item) jsonResponse(['error' => 'Item not found'], 404);
            jsonResponse(['success' => true, 'data' => $item]);
            break;

        case 'categories':
            $stmt = $db->query("SELECT * FROM categories ORDER BY sort_order ASC");
            jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
            break;

        case 'addons':
            $stmt = $db->query("SELECT * FROM addons WHERE is_active = 1 ORDER BY name ASC");
            jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
            break;

        case 'featured':
            $stmt = $db->query("SELECT m.*, c.name as category_name FROM menu_items m LEFT JOIN categories c ON m.category_id = c.id WHERE m.is_featured = 1 AND m.is_available = 1 LIMIT 8");
            jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
            break;

        default:
            jsonResponse(['error' => 'Unknown action'], 400);
    }
}

function handlePost(): void {
    $data = getRequestBody();
    $db = getDB();

    // Admin-only endpoint
    $fields = ['name', 'price', 'category_id'];
    foreach ($fields as $f) {
        if (empty($data[$f])) {
            jsonResponse(['error' => "Field '{$f}' is required"], 400);
        }
    }

    $sql = "INSERT INTO menu_items (category_id, name, description, price, emoji, image_url,
            calories, protein, carbs, fat, fiber, sugar, sodium,
            is_vegetarian, is_vegan, is_gluten_free, is_low_calorie, is_high_protein,
            is_available, is_featured, tags)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)";

    $stmt = $db->prepare($sql);
    $stmt->execute([
        $data['category_id'],
        sanitize($data['name']),
        sanitize($data['description'] ?? ''),
        (float)$data['price'],
        $data['emoji'] ?? '🍽️',
        $data['image_url'] ?? null,
        (int)($data['calories'] ?? 0),
        (float)($data['protein'] ?? 0),
        (float)($data['carbs'] ?? 0),
        (float)($data['fat'] ?? 0),
        (float)($data['fiber'] ?? 0),
        (float)($data['sugar'] ?? 0),
        (float)($data['sodium'] ?? 0),
        (int)($data['is_vegetarian'] ?? 0),
        (int)($data['is_vegan'] ?? 0),
        (int)($data['is_gluten_free'] ?? 0),
        (int)($data['is_low_calorie'] ?? 0),
        (int)($data['is_high_protein'] ?? 0),
        (int)($data['is_available'] ?? 1),
        (int)($data['is_featured'] ?? 0),
        $data['tags'] ?? '',
    ]);

    jsonResponse(['success' => true, 'id' => (int)$db->lastInsertId(), 'message' => 'Menu item created']);
}

function handlePut(): void {
    $data = getRequestBody();
    $db = getDB();
    $id = (int)($_GET['id'] ?? $data['id'] ?? 0);
    if (!$id) jsonResponse(['error' => 'Item ID required'], 400);

    $sql = "UPDATE menu_items SET
            category_id=?, name=?, description=?, price=?, emoji=?, image_url=?,
            calories=?, protein=?, carbs=?, fat=?, fiber=?, sugar=?, sodium=?,
            is_vegetarian=?, is_vegan=?, is_gluten_free=?, is_low_calorie=?, is_high_protein=?,
            is_available=?, is_featured=?, tags=?
            WHERE id=?";

    $stmt = $db->prepare($sql);
    $stmt->execute([
        $data['category_id'] ?? null,
        sanitize($data['name'] ?? ''),
        sanitize($data['description'] ?? ''),
        (float)($data['price'] ?? 0),
        $data['emoji'] ?? '🍽️',
        $data['image_url'] ?? null,
        (int)($data['calories'] ?? 0),
        (float)($data['protein'] ?? 0),
        (float)($data['carbs'] ?? 0),
        (float)($data['fat'] ?? 0),
        (float)($data['fiber'] ?? 0),
        (float)($data['sugar'] ?? 0),
        (float)($data['sodium'] ?? 0),
        (int)($data['is_vegetarian'] ?? 0),
        (int)($data['is_vegan'] ?? 0),
        (int)($data['is_gluten_free'] ?? 0),
        (int)($data['is_low_calorie'] ?? 0),
        (int)($data['is_high_protein'] ?? 0),
        (int)($data['is_available'] ?? 1),
        (int)($data['is_featured'] ?? 0),
        $data['tags'] ?? '',
        $id,
    ]);

    jsonResponse(['success' => true, 'message' => 'Menu item updated']);
}

function handleDelete(): void {
    $db = getDB();
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) jsonResponse(['error' => 'Item ID required'], 400);

    $db->prepare("DELETE FROM menu_items WHERE id=?")->execute([$id]);
    jsonResponse(['success' => true, 'message' => 'Menu item deleted']);
}
