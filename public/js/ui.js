export function showToast(message, type = 'info', duration = 3800) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = {
        success: '✓',
        error: '!',
        warn: '▲',
        info: 'i'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span style="
            width:22px;height:22px;border-radius:50%;flex-shrink:0;
            display:grid;place-items:center;font-weight:800;font-size:0.75rem;
            background:${type === 'success' ? 'rgba(16,185,129,0.22)' : type === 'error' ? 'rgba(244,63,94,0.22)' : type === 'warn' ? 'rgba(245,184,65,0.22)' : 'rgba(56,189,248,0.22)'};
            color:${type === 'success' ? '#34d399' : type === 'error' ? '#fda4af' : type === 'warn' ? '#fcd34d' : '#7dd3fc'};
        ">${icons[type] || 'i'}</span>
        <div style="line-height:1.4;">${message}</div>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('leaving');
        setTimeout(() => toast.remove(), 260);
    }, duration);
}

export function animateNumber(el, target, formatter = (v) => String(Math.round(v)), duration = 450) {
    if (!el) return;
    const start = Number(el.dataset.val || 0);
    const diff = target - start;
    if (diff === 0) {
        el.textContent = formatter(target);
        return;
    }
    const startTime = performance.now();
    function frame(now) {
        const p = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const current = start + diff * eased;
        el.textContent = formatter(current);
        if (p < 1) requestAnimationFrame(frame);
        else {
            el.dataset.val = String(target);
            el.textContent = formatter(target);
        }
    }
    requestAnimationFrame(frame);
}

export function launchConfetti(count = 28) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#38bdf8', '#f5b841', '#10b981', '#e0f2fe', '#fcd34d'];
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.28;

    for (let i = 0; i < count; i++) {
        const piece = document.createElement('div');
        piece.className = 'confetti-piece';
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const velocity = 90 + Math.random() * 210;
        piece.style.left = `${cx}px`;
        piece.style.top = `${cy}px`;
        piece.style.background = colors[i % colors.length];
        piece.style.setProperty('--dx', `${Math.cos(angle) * velocity}px`);
        piece.style.setProperty('--dy', `${Math.sin(angle) * velocity + 240}px`);
        piece.style.setProperty('--rot', `${(Math.random() - 0.5) * 720}deg`);
        document.body.appendChild(piece);
        setTimeout(() => piece.remove(), 1850);
    }
}

export function initThemeToggle() {
    const saved = localStorage.getItem('skyline-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);

    const btn = document.getElementById('theme-toggle-btn');
    const syncIcon = () => {
        const current = document.documentElement.getAttribute('data-theme');
        if (btn) btn.textContent = current === 'light' ? '🌙' : '☀';
        if (btn) btn.title = current === 'light' ? 'Switch to Cockpit Dark Mode' : 'Switch to Daylight Mode';
    };
    syncIcon();

    if (btn) {
        btn.addEventListener('click', () => {
            const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', next);
            localStorage.setItem('skyline-theme', next);
            syncIcon();
            showToast(next === 'light' ? 'Daylight theme enabled' : 'Cockpit dark mode enabled', 'info', 1800);
        });
    }
}

export function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
}

export function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
}

export function switchTab(tabId) {
    document.querySelectorAll('.tab-btn, .tab-content').forEach(el => el.classList.remove('active'));
    const btn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
    const panel = document.getElementById(tabId);
    if (btn) btn.classList.add('active');
    if (panel) panel.classList.add('active');
}
