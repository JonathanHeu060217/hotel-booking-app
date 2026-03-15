<?php
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET') jsonResponse(['error' => 'Method not allowed'], 405);

$action = $_GET['action'] ?? 'summary';

$dateFrom = $_GET['date_from'] ?? date('Y-m-d');
$dateTo   = $_GET['date_to']   ?? date('Y-m-d');

// Presets
$preset = $_GET['preset'] ?? null;
if ($preset) {
    switch ($preset) {
        case 'today':
            $dateFrom = $dateTo = date('Y-m-d');
            break;
        case 'week':
            $dateFrom = date('Y-m-d', strtotime('monday this week'));
            $dateTo   = date('Y-m-d');
            break;
        case 'month':
            $dateFrom = date('Y-m-01');
            $dateTo   = date('Y-m-d');
            break;
    }
}

$db = getDB();

switch ($action) {
    case 'summary':
        // Revenue summary
        $stmt = $db->prepare("SELECT
            COUNT(DISTINCT o.id) as total_orders,
            COALESCE(SUM(o.total), 0) as total_revenue,
            COALESCE(SUM(o.subtotal), 0) as subtotal_revenue,
            COALESCE(SUM(o.tax), 0) as total_tax,
            COALESCE(AVG(o.total), 0) as avg_order_value,
            COUNT(CASE WHEN o.status='cancelled' THEN 1 END) as cancelled_orders,
            SUM(oi.quantity) as total_items_sold
            FROM orders o
            LEFT JOIN order_items oi ON o.id = oi.order_id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            AND o.status != 'cancelled'");
        $stmt->execute([$dateFrom, $dateTo]);
        $summary = $stmt->fetch();

        // Daily revenue for chart
        $stmt2 = $db->prepare("SELECT DATE(o.created_at) as date,
            COUNT(o.id) as orders,
            SUM(o.total) as revenue
            FROM orders o
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            AND o.status != 'cancelled'
            GROUP BY DATE(o.created_at) ORDER BY date ASC");
        $stmt2->execute([$dateFrom, $dateTo]);
        $dailyRevenue = $stmt2->fetchAll();

        jsonResponse([
            'success' => true,
            'data' => array_merge($summary, [
                'daily_revenue' => $dailyRevenue,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
            ])
        ]);
        break;

    case 'top_items':
        $limit = (int)($_GET['limit'] ?? 10);
        $stmt = $db->prepare("SELECT
            oi.menu_item_name,
            oi.menu_item_id,
            SUM(oi.quantity) as total_quantity,
            SUM(oi.subtotal) as total_revenue,
            AVG(oi.calories) as avg_calories,
            COUNT(DISTINCT oi.order_id) as order_count
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            AND o.status != 'cancelled'
            GROUP BY oi.menu_item_id, oi.menu_item_name
            ORDER BY total_quantity DESC LIMIT ?");
        $stmt->execute([$dateFrom, $dateTo, $limit]);
        jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    case 'nutrition':
        // Average nutritional breakdown of orders
        $stmt = $db->prepare("SELECT
            COALESCE(SUM(oi.calories * oi.quantity), 0) as total_calories,
            COALESCE(AVG(oi.calories), 0) as avg_calories_per_item,
            COALESCE(SUM(oi.protein * oi.quantity), 0) as total_protein,
            COALESCE(SUM(oi.carbs * oi.quantity), 0) as total_carbs,
            COALESCE(SUM(oi.fat * oi.quantity), 0) as total_fat,
            SUM(oi.quantity) as total_servings
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            AND o.status != 'cancelled'");
        $stmt->execute([$dateFrom, $dateTo]);
        $nutrition = $stmt->fetch();

        // Nutritional categories breakdown
        $stmt2 = $db->prepare("SELECT
            m.is_low_calorie, m.is_high_protein, m.is_vegetarian, m.is_vegan,
            COUNT(oi.id) as item_count,
            SUM(oi.quantity) as total_qty
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            LEFT JOIN menu_items m ON oi.menu_item_id = m.id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            AND o.status != 'cancelled'
            GROUP BY m.is_low_calorie, m.is_high_protein, m.is_vegetarian, m.is_vegan");
        $stmt2->execute([$dateFrom, $dateTo]);

        // Calorie range distribution
        $stmt3 = $db->prepare("SELECT
            CASE
                WHEN oi.calories < 300 THEN 'Under 300'
                WHEN oi.calories < 500 THEN '300-499'
                WHEN oi.calories < 700 THEN '500-699'
                ELSE '700+'
            END as calorie_range,
            COUNT(*) as count,
            SUM(oi.quantity) as total_qty
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            AND o.status != 'cancelled'
            AND oi.calories > 0
            GROUP BY calorie_range ORDER BY MIN(oi.calories) ASC");
        $stmt3->execute([$dateFrom, $dateTo]);

        jsonResponse([
            'success' => true,
            'data' => [
                'totals' => $nutrition,
                'calorie_ranges' => $stmt3->fetchAll(),
            ]
        ]);
        break;

    case 'search_trends':
        $stmt = $db->prepare("SELECT search_type, search_value, COUNT(*) as count
            FROM search_log
            WHERE DATE(created_at) BETWEEN ? AND ?
            GROUP BY search_type, search_value
            ORDER BY count DESC LIMIT 20");
        $stmt->execute([$dateFrom, $dateTo]);
        jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    case 'orders_recent':
        $limit = (int)($_GET['limit'] ?? 20);
        $stmt = $db->prepare("SELECT o.*,
            COUNT(oi.id) as item_count,
            GROUP_CONCAT(oi.menu_item_name ORDER BY oi.id SEPARATOR ', ') as items_summary
            FROM orders o
            LEFT JOIN order_items oi ON o.id = oi.order_id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            GROUP BY o.id
            ORDER BY o.created_at DESC LIMIT ?");
        $stmt->execute([$dateFrom, $dateTo, $limit]);
        jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    case 'category_performance':
        $stmt = $db->prepare("SELECT
            c.name as category,
            c.icon,
            COUNT(oi.id) as item_count,
            SUM(oi.quantity) as total_qty,
            SUM(oi.subtotal) as total_revenue
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            LEFT JOIN menu_items m ON oi.menu_item_id = m.id
            LEFT JOIN categories c ON m.category_id = c.id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
            AND o.status != 'cancelled'
            GROUP BY c.id, c.name, c.icon
            ORDER BY total_revenue DESC");
        $stmt->execute([$dateFrom, $dateTo]);
        jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    default:
        jsonResponse(['error' => 'Unknown action'], 400);
}
