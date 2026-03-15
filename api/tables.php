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
            $stmt = $db->query("SELECT t.*,
                COUNT(CASE WHEN o.status NOT IN ('served','cancelled') THEN 1 END) as active_orders,
                SUM(CASE WHEN o.status NOT IN ('served','cancelled') THEN o.total ELSE 0 END) as pending_total
                FROM restaurant_tables t
                LEFT JOIN orders o ON t.id = o.table_id
                GROUP BY t.id
                ORDER BY t.table_number ASC");
            jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
            break;

        case 'qr':
            $token = $_GET['token'] ?? '';
            $stmt = $db->prepare("SELECT * FROM restaurant_tables WHERE qr_token=?");
            $stmt->execute([$token]);
            $table = $stmt->fetch();
            if (!$table) jsonResponse(['error' => 'Invalid QR token'], 404);
            jsonResponse(['success' => true, 'data' => $table]);
            break;

        default:
            jsonResponse(['error' => 'Unknown action'], 400);
    }
}

function handlePost(): void {
    $data = getRequestBody();
    $db = getDB();

    $tableNum = sanitize($data['table_number'] ?? '');
    if (!$tableNum) jsonResponse(['error' => 'Table number required'], 400);

    $token = md5('table_' . $tableNum . '_nutra_' . time());
    $stmt = $db->prepare("INSERT INTO restaurant_tables (table_number, capacity, qr_token) VALUES (?,?,?)");
    $stmt->execute([$tableNum, (int)($data['capacity'] ?? 4), $token]);

    jsonResponse(['success' => true, 'id' => (int)$db->lastInsertId(), 'qr_token' => $token]);
}

function handlePut(): void {
    $data = getRequestBody();
    $db = getDB();
    $id = (int)($_GET['id'] ?? $data['id'] ?? 0);
    if (!$id) jsonResponse(['error' => 'Table ID required'], 400);

    $allowed = ['free', 'occupied', 'reserved'];
    $status = $data['status'] ?? null;
    if ($status && !in_array($status, $allowed)) jsonResponse(['error' => 'Invalid status'], 400);

    $db->prepare("UPDATE restaurant_tables SET status=?, capacity=? WHERE id=?")
       ->execute([$status ?? 'free', (int)($data['capacity'] ?? 4), $id]);

    jsonResponse(['success' => true, 'message' => 'Table updated']);
}

function handleDelete(): void {
    $db = getDB();
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) jsonResponse(['error' => 'Table ID required'], 400);

    $db->prepare("DELETE FROM restaurant_tables WHERE id=?")->execute([$id]);
    jsonResponse(['success' => true, 'message' => 'Table deleted']);
}
