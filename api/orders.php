<?php
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? 'list';

switch ($method) {
    case 'GET':
        handleGet($action);
        break;
    case 'POST':
        handlePost($action);
        break;
    case 'PUT':
        handlePut();
        break;
    default:
        jsonResponse(['error' => 'Method not allowed'], 405);
}

function handleGet(string $action): void {
    $db = getDB();

    switch ($action) {
        case 'list':
            $status = $_GET['status'] ?? null;
            $limit = (int)($_GET['limit'] ?? 50);
            $offset = (int)($_GET['offset'] ?? 0);
            $date = $_GET['date'] ?? null;

            $sql = "SELECT o.*, COUNT(oi.id) as item_count
                    FROM orders o
                    LEFT JOIN order_items oi ON o.id = oi.order_id
                    WHERE 1=1";
            $params = [];

            if ($status) {
                $sql .= " AND o.status = ?";
                $params[] = $status;
            }
            if ($date) {
                $sql .= " AND DATE(o.created_at) = ?";
                $params[] = $date;
            }

            $sql .= " GROUP BY o.id ORDER BY o.created_at DESC LIMIT ? OFFSET ?";
            $params[] = $limit;
            $params[] = $offset;

            $stmt = $db->prepare($sql);
            $stmt->execute($params);
            jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
            break;

        case 'detail':
            $id = (int)($_GET['id'] ?? 0);
            $stmt = $db->prepare("SELECT * FROM orders WHERE id=?");
            $stmt->execute([$id]);
            $order = $stmt->fetch();
            if (!$order) jsonResponse(['error' => 'Order not found'], 404);

            $stmt2 = $db->prepare("SELECT * FROM order_items WHERE order_id=?");
            $stmt2->execute([$id]);
            $order['items'] = $stmt2->fetchAll();
            jsonResponse(['success' => true, 'data' => $order]);
            break;

        case 'kitchen':
            $stmt = $db->query("SELECT o.*, GROUP_CONCAT(oi.menu_item_name, ' x', oi.quantity ORDER BY oi.id SEPARATOR ', ') as items_summary
                FROM orders o
                LEFT JOIN order_items oi ON o.id = oi.order_id
                WHERE o.status IN ('pending','preparing')
                GROUP BY o.id
                ORDER BY o.created_at ASC");
            $orders = $stmt->fetchAll();
            // Add items detail
            foreach ($orders as &$order) {
                $stmt2 = $db->prepare("SELECT * FROM order_items WHERE order_id=?");
                $stmt2->execute([$order['id']]);
                $order['items'] = $stmt2->fetchAll();
            }
            jsonResponse(['success' => true, 'data' => $orders]);
            break;

        case 'table_orders':
            $tableNum = $_GET['table'] ?? '';
            $stmt = $db->prepare("SELECT o.*, GROUP_CONCAT(oi.menu_item_name SEPARATOR ', ') as items_summary
                FROM orders o
                LEFT JOIN order_items oi ON o.id = oi.order_id
                WHERE o.table_number = ? AND o.status NOT IN ('cancelled', 'served')
                GROUP BY o.id
                ORDER BY o.created_at DESC LIMIT 10");
            $stmt->execute([$tableNum]);
            jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
            break;

        default:
            jsonResponse(['error' => 'Unknown action'], 400);
    }
}

function handlePost(string $action): void {
    $db = getDB();

    if ($action === 'place') {
        $data = getRequestBody();

        if (empty($data['items']) || !is_array($data['items'])) {
            jsonResponse(['error' => 'Order items are required'], 400);
        }

        $tableNum = sanitize($data['table_number'] ?? 'Takeaway');
        $customerName = sanitize($data['customer_name'] ?? 'Guest');

        // Get table ID
        $tableId = null;
        if ($tableNum !== 'Takeaway') {
            $stmt = $db->prepare("SELECT id FROM restaurant_tables WHERE table_number=?");
            $stmt->execute([$tableNum]);
            $tbl = $stmt->fetch();
            $tableId = $tbl['id'] ?? null;
        }

        $subtotal = 0;
        $orderItems = [];

        foreach ($data['items'] as $item) {
            $menuId = (int)($item['menu_item_id'] ?? 0);
            $qty = max(1, (int)($item['quantity'] ?? 1));

            if ($menuId) {
                $stmt = $db->prepare("SELECT * FROM menu_items WHERE id=? AND is_available=1");
                $stmt->execute([$menuId]);
                $menuItem = $stmt->fetch();
                if (!$menuItem) continue;

                $unitPrice = (float)$menuItem['price'];
                // Add addon prices
                $addonsJson = $item['addons'] ?? [];
                $addonExtra = 0;
                if (!empty($addonsJson)) {
                    foreach ($addonsJson as $addon) {
                        $addonExtra += (float)($addon['price'] ?? 0);
                    }
                }
                $unitPrice += $addonExtra;
                $lineTotal = $unitPrice * $qty;
                $subtotal += $lineTotal;

                $orderItems[] = [
                    'menu_item_id'   => $menuId,
                    'menu_item_name' => $menuItem['name'],
                    'quantity'       => $qty,
                    'unit_price'     => $unitPrice,
                    'addons_json'    => json_encode($addonsJson),
                    'removes'        => $item['removes'] ?? '',
                    'special_request'=> sanitize($item['special_request'] ?? ''),
                    'calories'       => (int)$menuItem['calories'] * $qty,
                    'protein'        => (float)$menuItem['protein'] * $qty,
                    'carbs'          => (float)$menuItem['carbs'] * $qty,
                    'fat'            => (float)$menuItem['fat'] * $qty,
                    'subtotal'       => $lineTotal,
                ];
            }
        }

        if (empty($orderItems)) {
            jsonResponse(['error' => 'No valid items in order'], 400);
        }

        $tax = round($subtotal * TAX_RATE, 2);
        $total = $subtotal + $tax;
        $orderNumber = generateOrderNumber();

        $db->beginTransaction();
        try {
            $stmt = $db->prepare("INSERT INTO orders (order_number, table_id, table_number, customer_name, member_id, subtotal, tax, total, notes, placed_by)
                VALUES (?,?,?,?,?,?,?,?,?,?)");
            $stmt->execute([
                $orderNumber, $tableId, $tableNum, $customerName,
                $data['member_id'] ?? null,
                round($subtotal, 2), $tax, round($total, 2),
                sanitize($data['notes'] ?? ''),
                $data['placed_by'] ?? 'customer',
            ]);
            $orderId = (int)$db->lastInsertId();

            $itemStmt = $db->prepare("INSERT INTO order_items (order_id, menu_item_id, menu_item_name, quantity, unit_price, addons_json, removes, special_request, calories, protein, carbs, fat, subtotal)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)");
            foreach ($orderItems as $oi) {
                $itemStmt->execute([
                    $orderId, $oi['menu_item_id'], $oi['menu_item_name'],
                    $oi['quantity'], $oi['unit_price'], $oi['addons_json'],
                    $oi['removes'], $oi['special_request'],
                    $oi['calories'], $oi['protein'], $oi['carbs'], $oi['fat'],
                    $oi['subtotal'],
                ]);
            }

            // Update table status
            if ($tableId) {
                $db->prepare("UPDATE restaurant_tables SET status='occupied' WHERE id=?")->execute([$tableId]);
            }

            $db->commit();
            jsonResponse([
                'success' => true,
                'order_id' => $orderId,
                'order_number' => $orderNumber,
                'total' => $total,
                'message' => 'Order placed successfully',
            ]);
        } catch (Exception $e) {
            $db->rollBack();
            jsonResponse(['error' => 'Failed to place order: ' . $e->getMessage()], 500);
        }
    }

    jsonResponse(['error' => 'Unknown action'], 400);
}

function handlePut(): void {
    $db = getDB();
    $data = getRequestBody();
    $id = (int)($_GET['id'] ?? $data['id'] ?? 0);
    if (!$id) jsonResponse(['error' => 'Order ID required'], 400);

    $allowedStatus = ['pending', 'preparing', 'ready', 'served', 'cancelled'];
    $newStatus = $data['status'] ?? null;

    if ($newStatus && !in_array($newStatus, $allowedStatus)) {
        jsonResponse(['error' => 'Invalid status'], 400);
    }

    $updates = [];
    $params = [];

    if ($newStatus) {
        $updates[] = 'status=?';
        $params[] = $newStatus;

        // Free the table if order is done/cancelled
        if (in_array($newStatus, ['served', 'cancelled'])) {
            $stmt = $db->prepare("SELECT table_id FROM orders WHERE id=?");
            $stmt->execute([$id]);
            $order = $stmt->fetch();
            if ($order && $order['table_id']) {
                // Check if table has other active orders
                $activeStmt = $db->prepare("SELECT COUNT(*) as cnt FROM orders WHERE table_id=? AND status NOT IN ('served','cancelled') AND id != ?");
                $activeStmt->execute([$order['table_id'], $id]);
                $cnt = $activeStmt->fetch()['cnt'];
                if ($cnt == 0) {
                    $db->prepare("UPDATE restaurant_tables SET status='free' WHERE id=?")->execute([$order['table_id']]);
                }
            }
        }
    }

    if (isset($data['payment_status'])) {
        $updates[] = 'payment_status=?';
        $params[] = $data['payment_status'];
    }

    if (empty($updates)) jsonResponse(['error' => 'Nothing to update'], 400);

    $params[] = $id;
    $db->prepare("UPDATE orders SET " . implode(', ', $updates) . " WHERE id=?")->execute($params);
    jsonResponse(['success' => true, 'message' => 'Order updated']);
}
