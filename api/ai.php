<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'POST required'], 405);
}

$data = getRequestBody();
$action = $data['action'] ?? 'nutrition_fill';

switch ($action) {
    case 'nutrition_fill':
        fillNutrition($data);
        break;
    case 'meal_suggestion':
        suggestMeal($data);
        break;
    default:
        jsonResponse(['error' => 'Unknown action'], 400);
}

function callClaude(string $prompt, string $systemPrompt = ''): string {
    $apiKey = CLAUDE_API_KEY;
    if (!$apiKey || $apiKey === 'your_claude_api_key_here') {
        throw new Exception('Claude API key not configured');
    }

    $payload = [
        'model'      => CLAUDE_MODEL,
        'max_tokens' => 1024,
        'messages'   => [['role' => 'user', 'content' => $prompt]],
    ];
    if ($systemPrompt) {
        $payload['system'] = $systemPrompt;
    }

    $ch = curl_init('https://api.anthropic.com/v1/messages');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => json_encode($payload),
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            'x-api-key: ' . $apiKey,
            'anthropic-version: 2023-06-01',
        ],
        CURLOPT_TIMEOUT        => 30,
    ]);

    $response = curl_exec($ch);
    $httpCode  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error     = curl_error($ch);
    curl_close($ch);

    if ($error) throw new Exception('cURL error: ' . $error);
    if ($httpCode !== 200) throw new Exception('API error ' . $httpCode . ': ' . $response);

    $decoded = json_decode($response, true);
    return $decoded['content'][0]['text'] ?? '';
}

function fillNutrition(array $data): void {
    $foodName    = sanitize($data['food_name'] ?? '');
    $description = sanitize($data['description'] ?? '');
    $quantity    = $data['quantity'] ?? '1 serving';

    if (!$foodName) jsonResponse(['error' => 'food_name required'], 400);

    $systemPrompt = "You are a nutritionist AI. When given a food name, return ONLY a valid JSON object with nutritional estimates. No explanation, no markdown, just raw JSON.";
    $prompt = "Estimate the nutritional information for: \"{$foodName}\" ({$description}). Serving size: {$quantity}.

Return ONLY this JSON format:
{\"calories\": 0, \"protein\": 0.0, \"carbs\": 0.0, \"fat\": 0.0, \"fiber\": 0.0, \"sugar\": 0.0, \"sodium\": 0.0, \"is_vegetarian\": 0, \"is_vegan\": 0, \"is_gluten_free\": 0, \"is_low_calorie\": 0, \"is_high_protein\": 0}

All numbers. is_* fields are 0 or 1.";

    try {
        $text = callClaude($prompt, $systemPrompt);
        // Extract JSON from response
        preg_match('/\{.*\}/s', $text, $matches);
        if (!$matches) throw new Exception('No JSON in response');

        $nutrition = json_decode($matches[0], true);
        if (!$nutrition) throw new Exception('Invalid JSON');

        jsonResponse(['success' => true, 'data' => $nutrition]);
    } catch (Exception $e) {
        // Return zeros as fallback
        jsonResponse([
            'success' => false,
            'error'   => $e->getMessage(),
            'data'    => ['calories' => 0, 'protein' => 0, 'carbs' => 0, 'fat' => 0, 'fiber' => 0, 'sugar' => 0, 'sodium' => 0],
        ]);
    }
}

function suggestMeal(array $data): void {
    $calorieGoal  = (int)($data['calorie_goal'] ?? 500);
    $mealType     = sanitize($data['meal_type'] ?? 'lunch');
    $preferences  = sanitize($data['preferences'] ?? '');

    // Get available menu items
    try {
        $db = getDB();
        $stmt = $db->query("SELECT name, calories, protein, carbs, fat, tags FROM menu_items WHERE is_available=1 ORDER BY RAND() LIMIT 20");
        $items = $stmt->fetchAll();
        $menuText = implode("\n", array_map(fn($i) => "- {$i['name']} ({$i['calories']} kcal, P:{$i['protein']}g, C:{$i['carbs']}g, F:{$i['fat']}g)", $items));
    } catch (Exception $e) {
        $menuText = "Menu unavailable";
    }

    $prompt = "Based on these menu items from our restaurant:\n{$menuText}\n\n
Customer wants a {$mealType} around {$calorieGoal} calories. Preferences: {$preferences}.
Suggest 2-3 best matching items with a brief reason why. Keep it concise (3-5 sentences max).";

    try {
        $text = callClaude($prompt);
        jsonResponse(['success' => true, 'suggestion' => $text]);
    } catch (Exception $e) {
        jsonResponse(['success' => false, 'error' => $e->getMessage()]);
    }
}
