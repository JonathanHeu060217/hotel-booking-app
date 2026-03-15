// ===== NUTRA Member JS =====
const API = 'api';
let memberData = null;
let logDate = today();

function today() { return new Date().toISOString().split('T')[0]; }
async function api(endpoint, options = {}) {
  const res = await fetch(API + '/' + endpoint, options);
  return res.json();
}

// ---- AUTH ----
function switchTab(tab) {
  document.getElementById('loginForm').style.display = tab === 'login' ? '' : 'none';
  document.getElementById('registerForm').style.display = tab === 'register' ? '' : 'none';
  document.querySelectorAll('.auth-tab').forEach((t, i) => t.classList.toggle('active', (i===0&&tab==='login')||(i===1&&tab==='register')));
  document.getElementById('authError').style.display = 'none';
}

async function doLogin(e) {
  e.preventDefault();
  const err = document.getElementById('authError');
  err.style.display = 'none';
  try {
    const res = await api('members.php?action=login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: document.getElementById('loginInput').value, password: document.getElementById('loginPass').value }),
    });
    if (res.success) {
      memberData = res.data;
      showApp();
    } else {
      err.style.display = 'block';
      err.textContent = res.error || 'Login failed';
    }
  } catch (e) {
    err.style.display = 'block';
    err.textContent = 'Cannot connect to server. Is XAMPP running?';
  }
}

async function doRegister(e) {
  e.preventDefault();
  const err = document.getElementById('authError');
  err.style.display = 'none';
  try {
    const res = await api('members.php?action=register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: document.getElementById('regName').value,
        username: document.getElementById('regUser').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPass').value,
      }),
    });
    if (res.success) {
      showToast('Account created! Please log in.', 'success');
      switchTab('login');
    } else {
      err.style.display = 'block';
      err.textContent = res.error || 'Registration failed';
    }
  } catch (e) {
    err.style.display = 'block';
    err.textContent = 'Cannot connect to server.';
  }
}

async function doLogout() {
  await api('members.php?action=logout');
  memberData = null;
  document.getElementById('memberApp').style.display = 'none';
  document.getElementById('authScreen').style.display = 'flex';
}

// ---- SHOW APP ----
function showApp() {
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('memberApp').style.display = 'block';
  document.getElementById('headerName').textContent = memberData.full_name || memberData.username;
  const tier = memberData.membership_tier || 'basic';
  const tierEl = document.getElementById('headerTier');
  tierEl.textContent = tier.charAt(0).toUpperCase() + tier.slice(1);
  tierEl.className = 'tier-chip ' + tier;

  document.getElementById('logDate').value = today();
  switchPage('home');
}

// ---- PAGES ----
function switchPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('page' + page.charAt(0).toUpperCase() + page.slice(1)).classList.add('active');
  document.querySelector(`[data-tab="${page}"]`)?.classList.add('active');

  switch (page) {
    case 'home': loadHome(); break;
    case 'nutrition': loadNutritionLog(); break;
    case 'leaderboard': loadLeaderboard(); break;
    case 'premium': loadPremium(); break;
    case 'profile': loadProfile(); break;
  }
}

// ---- HOME ----
async function loadHome() {
  try {
    const [profile, checkinStatus] = await Promise.all([
      api('members.php?action=profile'),
      api('members.php?action=checkin_status'),
    ]);

    if (!profile.success) return;
    const p = profile.data;
    memberData = { ...memberData, ...p };

    document.getElementById('profileAvatar').textContent = (p.full_name || p.username)[0].toUpperCase();
    document.getElementById('profileName').textContent = p.full_name || p.username;
    document.getElementById('profileEmail').textContent = memberData.email || '';
    document.getElementById('pStreak').textContent = p.check_in_streak;
    document.getElementById('pTotal').textContent = p.total_check_ins;
    document.getElementById('pPoints').textContent = p.points;
    document.getElementById('streakNumber').textContent = p.check_in_streak;

    // Check-in button
    const checkedIn = checkinStatus.data?.checked_in_today;
    const btn = document.getElementById('checkinBtn');
    const msg = document.getElementById('checkinMsg');
    if (checkedIn) {
      btn.textContent = '✅ Checked In Today!';
      btn.disabled = true;
      btn.classList.add('done');
      msg.textContent = 'Come back tomorrow to continue your streak! 🔥';
    } else {
      btn.textContent = '✅ Check In Today';
      btn.disabled = false;
      btn.classList.remove('done');
      msg.textContent = '';
    }

    // Streak dots (last 7 days)
    const history = p.check_in_history || [];
    const historyDates = history.map(h => h.check_in_date);
    const dots = document.getElementById('streakDots');
    dots.innerHTML = '';
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const day = d.toLocaleDateString('en', { weekday: 'short' }).charAt(0);
      const checked = historyDates.includes(dateStr);
      const isToday = dateStr === today();
      const dot = document.createElement('div');
      dot.className = 'streak-dot' + (checked ? ' checked' : '') + (isToday ? ' today' : '');
      dot.textContent = day;
      dot.title = dateStr;
      dots.appendChild(dot);
    }

    // Tier progress
    const streak = p.check_in_streak;
    updateTierDisplay(p.membership_tier, streak);
  } catch (e) { showToast('Failed to load profile', 'error'); }
}

function updateTierDisplay(tier, streak) {
  const icons = { basic: '🌱', member: '🌿', premium: '⭐' };
  const names = { basic: 'Basic Member', member: 'Member', premium: 'Premium Member' };
  const descs = {
    basic: `Check in ${Math.max(0, 7 - streak)} more days in a row to reach Member tier!`,
    member: `Check in ${Math.max(0, 15 - streak)} more days in a row to reach Premium!`,
    premium: 'You\'re a Premium member! Enjoy all features. 🎉',
  };

  document.getElementById('tierIcon').textContent = icons[tier] || '🌱';
  document.getElementById('tierName').textContent = names[tier] || 'Basic';
  document.getElementById('tierDesc').textContent = descs[tier] || '';

  // Progress (0-15 days)
  const pct = Math.min(streak / 15 * 100, 100);
  document.getElementById('tierProgress').style.width = pct + '%';
}

async function doCheckIn() {
  try {
    const res = await api('members.php?action=checkin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (res.success) {
      const d = res.data;
      // Show celebration modal
      document.getElementById('checkinModalTitle').textContent = `Day ${d.streak} Streak! 🔥`;
      document.getElementById('checkinModalMsg').textContent = `You earned ${d.points_earned} points! ${d.tier_upgraded ? `\n\n🎊 You've reached ${d.membership_tier.toUpperCase()} tier!` : ''}`;
      if (d.tier_upgraded) {
        document.getElementById('checkinModalBadge').innerHTML = `<div style="background:linear-gradient(135deg,#22c55e,#16a34a);color:white;padding:12px 24px;border-radius:30px;font-weight:800;font-size:1.1rem;display:inline-block">🎊 ${d.membership_tier.toUpperCase()} UNLOCKED!</div>`;
      } else {
        document.getElementById('checkinModalBadge').innerHTML = '';
      }
      document.getElementById('checkinModal').classList.add('open');
      loadHome();
    } else if (res.code === 'ALREADY_CHECKED_IN') {
      showToast('Already checked in today!');
    } else {
      showToast(res.error || 'Check-in failed', 'error');
    }
  } catch (e) { showToast('Check-in failed', 'error'); }
}

// ---- NUTRITION LOG ----
async function loadNutritionLog() {
  logDate = document.getElementById('logDate').value || today();
  try {
    const res = await api(`members.php?action=nutrition_today&date=${logDate}`);
    if (!res.success) return;
    const { logs, totals, calorie_goal } = res.data;

    // Update ring
    const pct = Math.min((totals.calories / calorie_goal) * 100, 100);
    const circumference = 2 * Math.PI * 66;
    document.getElementById('calorieRing').setAttribute('stroke-dasharray', `${pct/100*circumference} ${circumference}`);
    document.getElementById('ringCalories').textContent = Math.round(totals.calories);
    document.getElementById('ringGoal').textContent = `/ ${calorie_goal} kcal`;

    // Update stats
    document.getElementById('sumCal').textContent = Math.round(totals.calories);
    document.getElementById('sumProt').textContent = parseFloat(totals.protein).toFixed(1) + 'g';
    document.getElementById('sumCarbs').textContent = parseFloat(totals.carbs).toFixed(1) + 'g';
    document.getElementById('sumFat').textContent = parseFloat(totals.fat).toFixed(1) + 'g';

    // Render log entries by meal
    const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
    const mealIcons = { breakfast: '🌅', lunch: '☀️', dinner: '🌙', snack: '🍿' };
    const container = document.getElementById('logEntriesContainer');
    container.innerHTML = '';

    mealTypes.forEach(meal => {
      const entries = logs.filter(l => l.meal_type === meal);
      if (entries.length === 0) return;
      const mealCal = entries.reduce((s, e) => s + parseInt(e.calories), 0);

      const section = document.createElement('div');
      section.className = 'log-section';
      section.innerHTML = `
        <div class="log-section-header">
          <span>${mealIcons[meal]} ${meal.charAt(0).toUpperCase() + meal.slice(1)}</span>
          <span style="color:var(--text-muted)">${mealCal} kcal</span>
        </div>
        ${entries.map(e => `<div class="log-entry">
          <div class="log-entry-info">
            <div class="log-entry-name">${e.food_name} ${e.quantity != 1 ? `× ${e.quantity}` : ''}</div>
            <div class="log-entry-macros">P: ${parseFloat(e.protein).toFixed(1)}g · C: ${parseFloat(e.carbs).toFixed(1)}g · F: ${parseFloat(e.fat).toFixed(1)}g</div>
          </div>
          <span class="log-entry-cal">${e.calories} kcal</span>
          <button class="btn-del-log" onclick="deleteLogEntry(${e.id})">🗑️</button>
        </div>`).join('')}`;
      container.appendChild(section);
    });

    if (logs.length === 0) {
      container.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:40px">Nothing logged yet. Add your first meal above!</div>';
    }
  } catch (e) { showToast('Failed to load log', 'error'); }
}

function changeLogDate(delta) {
  const d = new Date(logDate);
  d.setDate(d.getDate() + delta);
  if (d > new Date()) return;
  logDate = d.toISOString().split('T')[0];
  document.getElementById('logDate').value = logDate;
  loadNutritionLog();
}

async function addNutritionLog() {
  const name = document.getElementById('logFoodName').value.trim();
  if (!name) return showToast('Enter food name', 'error');

  const data = {
    food_name: name,
    meal_type: document.getElementById('logMealType').value,
    quantity: document.getElementById('logQty').value,
    log_date: logDate,
    calories: document.getElementById('logCal').value || 0,
    protein: document.getElementById('logProt').value || 0,
    carbs: document.getElementById('logCarbs').value || 0,
    fat: document.getElementById('logFat').value || 0,
    fiber: document.getElementById('logFiber').value || 0,
  };

  await api('members.php?action=nutrition_log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  showToast('Entry added!', 'success');
  document.getElementById('logFoodName').value = '';
  ['logCal','logProt','logCarbs','logFat','logFiber'].forEach(id => document.getElementById(id).value = '');
  loadNutritionLog();
}

async function aiAutoFillLog() {
  const name = document.getElementById('logFoodName').value.trim();
  if (!name) return showToast('Enter food name first', 'error');

  showToast('Asking AI...', 'info');
  try {
    const res = await api('ai.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'nutrition_fill', food_name: name }),
    });
    if (res.success && res.data) {
      const d = res.data;
      document.getElementById('logCal').value = d.calories || '';
      document.getElementById('logProt').value = d.protein || '';
      document.getElementById('logCarbs').value = d.carbs || '';
      document.getElementById('logFat').value = d.fat || '';
      document.getElementById('logFiber').value = d.fiber || '';
      showToast('Nutrition filled by AI ✓', 'success');
    } else {
      showToast(res.error || 'AI fill failed', 'error');
    }
  } catch (e) { showToast('AI request failed', 'error'); }
}

async function deleteLogEntry(id) {
  await api(`members.php?action=nutrition_log&id=${id}`, { method: 'DELETE' });
  showToast('Entry removed');
  loadNutritionLog();
}

// ---- LEADERBOARD ----
async function loadLeaderboard() {
  try {
    const res = await api('members.php?action=leaderboard');
    const members = res.data || [];
    const rankIcons = ['🥇', '🥈', '🥉'];
    document.getElementById('leaderboardList').innerHTML = members.map((m, i) => `
      <div class="lb-item">
        <div class="lb-rank ${i===0?'gold':i===1?'silver':i===2?'bronze':''}">${rankIcons[i] || (i+1)}</div>
        <div class="lb-name">
          ${m.full_name || m.username}
          <span class="tier-chip ${m.membership_tier}" style="margin-left:6px">${m.membership_tier}</span>
        </div>
        <div class="lb-streak">🔥 ${m.check_in_streak} day${m.check_in_streak !== 1 ? 's' : ''}</div>
        <div style="font-size:0.8rem;color:var(--text-muted);margin-left:8px">⭐ ${m.points}</div>
      </div>`).join('');
  } catch (e) { showToast('Failed to load leaderboard', 'error'); }
}

// ---- PREMIUM ----
function loadPremium() {
  const tier = memberData?.membership_tier || 'basic';
  const premiumContent = document.getElementById('premiumContent');
  const banner = document.getElementById('premiumBanner');

  if (tier === 'premium') {
    banner.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
    banner.querySelector('h2').textContent = '⭐ You are Premium!';
    banner.querySelector('p').textContent = 'Enjoy all premium features. Thank you for your dedication!';
    premiumContent.innerHTML = `<button class="btn-download" onclick="downloadReport()">📥 Download Nutrition Report (Excel)</button>`;
  } else {
    const streak = memberData?.check_in_streak || 0;
    const remaining = Math.max(0, 15 - streak);
    banner.querySelector('p').textContent = `${remaining} more consecutive days needed for Premium!`;
    premiumContent.innerHTML = `<div style="background:rgba(255,255,255,0.2);border-radius:10px;height:8px;margin-top:8px"><div style="background:white;border-radius:10px;height:100%;width:${Math.min(streak/15*100,100)}%"></div></div><div style="font-size:0.8rem;margin-top:6px;opacity:0.9">${streak}/15 days</div>`;
  }
}

async function downloadReport() {
  // Fetch 7 days of nutrition history for Excel-like CSV export
  try {
    const res = await api('members.php?action=nutrition_history&days=7');
    const data = res.data || [];
    const rows = [['Date', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)']];
    data.forEach(d => rows.push([d.log_date, d.total_calories, d.total_protein, d.total_carbs, d.total_fat]));
    const csv = rows.map(r => r.join(',')).join('\n');

    // Use SheetJS-compatible approach — simple CSV download
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutra_nutrition_report_${today()}.csv`;
    a.click();
    showToast('Report downloaded!', 'success');
  } catch (e) { showToast('Download failed', 'error'); }
}

// ---- PROFILE ----
async function loadProfile() {
  try {
    const res = await api('members.php?action=profile');
    if (!res.success) return;
    const p = res.data;
    document.getElementById('editName').value = p.full_name || '';
    document.getElementById('editPhone').value = p.phone || '';
    document.getElementById('editCalGoal').value = p.daily_calorie_goal || 2000;
  } catch (e) {}
}

async function updateProfile() {
  const data = {
    full_name: document.getElementById('editName').value,
    phone: document.getElementById('editPhone').value,
    daily_calorie_goal: document.getElementById('editCalGoal').value,
  };
  await api('members.php?action=update_profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  memberData.full_name = data.full_name;
  document.getElementById('headerName').textContent = data.full_name;
  showToast('Profile updated!', 'success');
}

// ---- UTILS ----
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show' + (type ? ' ' + type : '');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), 2800);
}

// Close modal on overlay click
document.getElementById('checkinModal').addEventListener('click', e => {
  if (e.target === document.getElementById('checkinModal')) document.getElementById('checkinModal').classList.remove('open');
});
