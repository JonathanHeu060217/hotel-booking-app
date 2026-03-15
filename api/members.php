<?php
require_once __DIR__ . '/db.php';

session_start();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

switch ($action) {
    case 'register':
        doRegister();
        break;
    case 'login':
        doLogin();
        break;
    case 'logout':
        doLogout();
        break;
    case 'profile':
        getProfile();
        break;
    case 'checkin':
        doCheckIn();
        break;
    case 'checkin_status':
        getCheckInStatus();
        break;
    case 'nutrition_log':
        handleNutritionLog();
        break;
    case 'nutrition_today':
        getNutritionToday();
        break;
    case 'nutrition_history':
        getNutritionHistory();
        break;
    case 'leaderboard':
        getLeaderboard();
        break;
    case 'update_profile':
        updateProfile();
        break;
    default:
        jsonResponse(['error' => 'Unknown action'], 400);
}

function requireMember(): array {
    if (empty($_SESSION[MEMBER_SESSION_KEY])) {
        jsonResponse(['error' => 'Not authenticated', 'code' => 'NOT_AUTH'], 401);
    }
    return $_SESSION[MEMBER_SESSION_KEY];
}

function doRegister(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonResponse(['error' => 'POST required'], 405);
    $data = getRequestBody();
    $db = getDB();

    $required = ['username', 'email', 'password', 'full_name'];
    foreach ($required as $f) {
        if (empty($data[$f])) jsonResponse(['error' => "Field '{$f}' required"], 400);
    }

    $username = sanitize($data['username']);
    $email    = filter_var($data['email'], FILTER_VALIDATE_EMAIL);
    if (!$email) jsonResponse(['error' => 'Invalid email'], 400);
    if (strlen($data['password']) < 6) jsonResponse(['error' => 'Password must be at least 6 characters'], 400);

    // Check duplicate
    $stmt = $db->prepare("SELECT id FROM members WHERE username=? OR email=?");
    $stmt->execute([$username, $email]);
    if ($stmt->fetch()) jsonResponse(['error' => 'Username or email already exists'], 409);

    $hash = password_hash($data['password'], PASSWORD_BCRYPT);
    $stmt = $db->prepare("INSERT INTO members (username, email, password_hash, full_name, phone) VALUES (?,?,?,?,?)");
    $stmt->execute([$username, $email, $hash, sanitize($data['full_name']), sanitize($data['phone'] ?? '')]);

    jsonResponse(['success' => true, 'message' => 'Registration successful. Please login.']);
}

function doLogin(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonResponse(['error' => 'POST required'], 405);
    $data = getRequestBody();
    $db = getDB();

    $login = sanitize($data['login'] ?? ''); // username or email
    $password = $data['password'] ?? '';

    $stmt = $db->prepare("SELECT * FROM members WHERE (username=? OR email=?) AND is_active=1");
    $stmt->execute([$login, $login]);
    $member = $stmt->fetch();

    if (!$member || !password_verify($password, $member['password_hash'])) {
        jsonResponse(['error' => 'Invalid credentials'], 401);
    }

    unset($member['password_hash']);
    $_SESSION[MEMBER_SESSION_KEY] = $member;

    jsonResponse(['success' => true, 'data' => $member]);
}

function doLogout(): void {
    unset($_SESSION[MEMBER_SESSION_KEY]);
    session_destroy();
    jsonResponse(['success' => true, 'message' => 'Logged out']);
}

function getProfile(): void {
    $member = requireMember();
    $db = getDB();

    $stmt = $db->prepare("SELECT id, username, email, full_name, phone, membership_tier, points, check_in_streak, longest_streak, total_check_ins, last_check_in, daily_calorie_goal, created_at FROM members WHERE id=?");
    $stmt->execute([$member['id']]);
    $profile = $stmt->fetch();

    // Check-in history (last 30 days)
    $stmt2 = $db->prepare("SELECT * FROM check_ins WHERE member_id=? ORDER BY check_in_date DESC LIMIT 30");
    $stmt2->execute([$member['id']]);
    $profile['check_in_history'] = $stmt2->fetchAll();

    jsonResponse(['success' => true, 'data' => $profile]);
}

function doCheckIn(): void {
    $member = requireMember();
    $db = getDB();
    $today = date('Y-m-d');

    // Check if already checked in today
    $stmt = $db->prepare("SELECT id FROM check_ins WHERE member_id=? AND check_in_date=?");
    $stmt->execute([$member['id'], $today]);
    if ($stmt->fetch()) {
        jsonResponse(['error' => 'Already checked in today', 'code' => 'ALREADY_CHECKED_IN'], 409);
    }

    // Get member current data
    $stmt = $db->prepare("SELECT check_in_streak, longest_streak, total_check_ins, last_check_in, membership_tier FROM members WHERE id=?");
    $stmt->execute([$member['id']]);
    $m = $stmt->fetch();

    // Calculate streak
    $yesterday = date('Y-m-d', strtotime('-1 day'));
    $newStreak = ($m['last_check_in'] === $yesterday) ? $m['check_in_streak'] + 1 : 1;
    $longestStreak = max($m['longest_streak'], $newStreak);
    $newTotal = $m['total_check_ins'] + 1;

    // Determine membership upgrade
    $newTier = $m['membership_tier'];
    $pointsEarned = 10 + ($newStreak >= 7 ? 5 : 0);
    if ($newStreak >= 15 && $newTier !== 'premium') {
        $newTier = 'premium';
        $pointsEarned += 50;
    } elseif ($newStreak >= 7 && $newTier === 'basic') {
        $newTier = 'member';
        $pointsEarned += 20;
    }

    $db->beginTransaction();
    try {
        $db->prepare("INSERT INTO check_ins (member_id, check_in_date, streak_count, points_earned) VALUES (?,?,?,?)")
           ->execute([$member['id'], $today, $newStreak, $pointsEarned]);

        $db->prepare("UPDATE members SET check_in_streak=?, longest_streak=?, total_check_ins=?, last_check_in=?, membership_tier=?, points=points+? WHERE id=?")
           ->execute([$newStreak, $longestStreak, $newTotal, $today, $newTier, $pointsEarned, $member['id']]);

        $db->commit();

        // Update session
        $_SESSION[MEMBER_SESSION_KEY]['check_in_streak'] = $newStreak;
        $_SESSION[MEMBER_SESSION_KEY]['membership_tier'] = $newTier;

        jsonResponse([
            'success' => true,
            'data' => [
                'streak' => $newStreak,
                'points_earned' => $pointsEarned,
                'membership_tier' => $newTier,
                'tier_upgraded' => $newTier !== $m['membership_tier'],
                'longest_streak' => $longestStreak,
            ],
            'message' => "Check-in successful! Streak: {$newStreak} days",
        ]);
    } catch (Exception $e) {
        $db->rollBack();
        jsonResponse(['error' => 'Check-in failed'], 500);
    }
}

function getCheckInStatus(): void {
    $member = requireMember();
    $db = getDB();
    $today = date('Y-m-d');

    $stmt = $db->prepare("SELECT id FROM check_ins WHERE member_id=? AND check_in_date=?");
    $stmt->execute([$member['id'], $today]);
    $checkedIn = (bool)$stmt->fetch();

    $stmt2 = $db->prepare("SELECT check_in_streak, longest_streak, total_check_ins, membership_tier FROM members WHERE id=?");
    $stmt2->execute([$member['id']]);
    $data = $stmt2->fetch();

    jsonResponse([
        'success' => true,
        'data' => array_merge($data, ['checked_in_today' => $checkedIn]),
    ]);
}

function handleNutritionLog(): void {
    $method = $_SERVER['REQUEST_METHOD'];
    $member = requireMember();
    $db = getDB();

    if ($method === 'POST') {
        $data = getRequestBody();
        if (empty($data['food_name'])) jsonResponse(['error' => 'Food name required'], 400);

        $stmt = $db->prepare("INSERT INTO nutrition_log (member_id, log_date, food_name, meal_type, quantity, unit, calories, protein, carbs, fat, fiber, sugar, menu_item_id, notes)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
        $stmt->execute([
            $member['id'],
            $data['log_date'] ?? date('Y-m-d'),
            sanitize($data['food_name']),
            $data['meal_type'] ?? 'lunch',
            (float)($data['quantity'] ?? 1),
            sanitize($data['unit'] ?? 'serving'),
            (int)($data['calories'] ?? 0),
            (float)($data['protein'] ?? 0),
            (float)($data['carbs'] ?? 0),
            (float)($data['fat'] ?? 0),
            (float)($data['fiber'] ?? 0),
            (float)($data['sugar'] ?? 0),
            $data['menu_item_id'] ?? null,
            sanitize($data['notes'] ?? ''),
        ]);

        jsonResponse(['success' => true, 'id' => (int)$db->lastInsertId()]);

    } elseif ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        $db->prepare("DELETE FROM nutrition_log WHERE id=? AND member_id=?")->execute([$id, $member['id']]);
        jsonResponse(['success' => true]);
    }

    jsonResponse(['error' => 'Method not allowed'], 405);
}

function getNutritionToday(): void {
    $member = requireMember();
    $db = getDB();
    $date = $_GET['date'] ?? date('Y-m-d');

    $stmt = $db->prepare("SELECT * FROM nutrition_log WHERE member_id=? AND log_date=? ORDER BY created_at ASC");
    $stmt->execute([$member['id'], $date]);
    $logs = $stmt->fetchAll();

    $totals = ['calories' => 0, 'protein' => 0, 'carbs' => 0, 'fat' => 0, 'fiber' => 0];
    foreach ($logs as $log) {
        foreach ($totals as $k => $_) {
            $totals[$k] += (float)$log[$k];
        }
    }

    // Get goal
    $stmt2 = $db->prepare("SELECT daily_calorie_goal FROM members WHERE id=?");
    $stmt2->execute([$member['id']]);
    $goal = $stmt2->fetch()['daily_calorie_goal'] ?? 2000;

    jsonResponse(['success' => true, 'data' => ['logs' => $logs, 'totals' => $totals, 'calorie_goal' => $goal]]);
}

function getNutritionHistory(): void {
    $member = requireMember();
    $db = getDB();
    $days = (int)($_GET['days'] ?? 7);

    $stmt = $db->prepare("SELECT log_date,
        SUM(calories) as total_calories,
        SUM(protein) as total_protein,
        SUM(carbs) as total_carbs,
        SUM(fat) as total_fat
        FROM nutrition_log
        WHERE member_id=? AND log_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
        GROUP BY log_date ORDER BY log_date ASC");
    $stmt->execute([$member['id'], $days]);
    jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
}

function getLeaderboard(): void {
    $db = getDB();
    $stmt = $db->query("SELECT full_name, username, membership_tier, check_in_streak, longest_streak, points
        FROM members WHERE is_active=1
        ORDER BY check_in_streak DESC, points DESC LIMIT 20");
    jsonResponse(['success' => true, 'data' => $stmt->fetchAll()]);
}

function updateProfile(): void {
    $member = requireMember();
    $data = getRequestBody();
    $db = getDB();

    $db->prepare("UPDATE members SET full_name=?, phone=?, daily_calorie_goal=? WHERE id=?")
       ->execute([
           sanitize($data['full_name'] ?? $member['full_name']),
           sanitize($data['phone'] ?? ''),
           (int)($data['daily_calorie_goal'] ?? 2000),
           $member['id'],
       ]);

    jsonResponse(['success' => true, 'message' => 'Profile updated']);
}
