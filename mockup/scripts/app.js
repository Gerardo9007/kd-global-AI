/**
 * KD Global Tec MES — Mockup App
 * Phase 3: Interactive prototype (no framework, vanilla JS)
 */

/* ============================================================
   1. THEME (Dark Mode)
   ============================================================ */
const themeToggle = () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('mes-theme', next);
};

const initTheme = () => {
  const saved = localStorage.getItem('mes-theme');
  const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', saved || preferred);
};

/* ============================================================
   2. NAVIGATION — Active LNB Item
   ============================================================ */
const initNav = () => {
  const page = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.lnb-item').forEach(item => {
    const href = item.getAttribute('href') || '';
    if (href.includes(page)) {
      item.classList.add('active');
    }
  });
};

/* ============================================================
   3. TOAST NOTIFICATIONS
   ============================================================ */
const toast = (() => {
  let container = null;

  const getContainer = () => {
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    return container;
  };

  const show = (message, type = 'info', duration = 3000) => {
    const el = document.createElement('div');
    const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
    getContainer().appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, duration);
    return el;
  };

  return { show, success: m => show(m, 'success'), warning: m => show(m, 'warning'), error: m => show(m, 'error') };
})();

/* ============================================================
   4. MODAL
   ============================================================ */
const modal = {
  open(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('hidden'); document.body.style.overflow = 'hidden'; }
  },
  close(id) {
    const el = document.getElementById(id);
    if (el) { el.classList.add('hidden'); document.body.style.overflow = ''; }
  },
  init() {
    document.querySelectorAll('[data-modal-open]').forEach(btn => {
      btn.addEventListener('click', () => modal.open(btn.dataset.modalOpen));
    });
    document.querySelectorAll('[data-modal-close]').forEach(btn => {
      btn.addEventListener('click', () => modal.close(btn.dataset.modalClose));
    });
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', e => {
        if (e.target === overlay) modal.close(overlay.id);
      });
    });
  }
};

/* ============================================================
   5. JSON DATA LOADER
   ============================================================ */
const loadData = async (file) => {
  try {
    const res = await fetch(`../data/${file}`);
    return await res.json();
  } catch (e) {
    console.warn(`[MES] Data load failed: ${file}`, e);
    return null;
  }
};

/* ============================================================
   6. CHART HELPERS (pure CSS/SVG bars)
   ============================================================ */
const renderBarChart = (container, data, { height = 200, colorFn } = {}) => {
  if (!container) return;
  const max = Math.max(...data.map(d => d.value), 1);
  container.innerHTML = '';
  container.style.display = 'flex';
  container.style.alignItems = 'flex-end';
  container.style.gap = '6px';
  container.style.height = height + 'px';
  container.style.padding = '8px 16px 16px';
  container.style.background = 'var(--color-bg)';
  container.style.borderRadius = 'var(--radius-md)';

  data.forEach(d => {
    const col = document.createElement('div');
    col.style.flex = '1';
    col.style.display = 'flex';
    col.style.flexDirection = 'column';
    col.style.alignItems = 'center';
    col.style.gap = '4px';
    col.style.minWidth = '20px';

    const bar = document.createElement('div');
    const pct = Math.round((d.value / max) * 100);
    bar.style.width = '100%';
    bar.style.height = pct + '%';
    bar.style.minHeight = '4px';
    bar.style.background = colorFn ? colorFn(d) : 'var(--color-primary-light)';
    bar.style.borderRadius = '4px 4px 0 0';
    bar.style.opacity = '.85';
    bar.style.transition = 'opacity .2s';
    bar.title = `${d.label}: ${d.value}`;
    bar.addEventListener('mouseenter', () => bar.style.opacity = '1');
    bar.addEventListener('mouseleave', () => bar.style.opacity = '.85');

    const label = document.createElement('div');
    label.style.fontSize = '10px';
    label.style.color = 'var(--color-text-muted)';
    label.style.textAlign = 'center';
    label.textContent = d.label;

    col.appendChild(bar);
    col.appendChild(label);
    container.appendChild(col);
  });
};

/* ============================================================
   7. TABLE HELPERS
   ============================================================ */
const renderTable = (tbody, rows, columns) => {
  if (!tbody) return;
  tbody.innerHTML = rows.map(row => `
    <tr>
      ${columns.map(col => `<td>${col.render ? col.render(row) : (row[col.key] ?? '—')}</td>`).join('')}
    </tr>
  `).join('');
};

/* ============================================================
   8. PROGRESS BAR
   ============================================================ */
const animateProgress = (barEl, targetPct, duration = 800) => {
  if (!barEl) return;
  let start = null;
  const step = (ts) => {
    if (!start) start = ts;
    const elapsed = ts - start;
    const pct = Math.min((elapsed / duration) * targetPct, targetPct);
    barEl.style.width = pct + '%';
    if (pct < targetPct) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

/* ============================================================
   9. TABS
   ============================================================ */
const initTabs = () => {
  document.querySelectorAll('[data-tabs]').forEach(container => {
    const tabs = container.querySelectorAll('.tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const target = tab.dataset.tab;
        container.querySelectorAll('[data-tab-panel]').forEach(panel => {
          panel.style.display = panel.dataset.tabPanel === target ? '' : 'none';
        });
      });
    });
  });
};

/* ============================================================
   10. FILTER BAR — live search
   ============================================================ */
const initFilterSearch = (inputSel, rowSel) => {
  const input = document.querySelector(inputSel);
  if (!input) return;
  input.addEventListener('input', () => {
    const q = input.value.toLowerCase();
    document.querySelectorAll(rowSel).forEach(row => {
      row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });
};

/* ============================================================
   11. SEGMENT CONTROL (period selector)
   ============================================================ */
const initSegments = () => {
  document.querySelectorAll('.segment-group').forEach(group => {
    group.querySelectorAll('.segment-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        group.querySelectorAll('.segment-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  });
};

/* ============================================================
   12. AUTO REFRESH INDICATOR
   ============================================================ */
const startAutoRefresh = (intervalMs = 30000, onRefresh = () => {}) => {
  const indicator = document.querySelector('.auto-refresh-status');
  let timer = setInterval(() => {
    if (indicator) {
      indicator.textContent = '갱신 중…';
      indicator.style.color = 'var(--color-warning)';
    }
    onRefresh();
    setTimeout(() => {
      if (indicator) {
        indicator.textContent = `${new Date().toLocaleTimeString('ko-KR')} 기준`;
        indicator.style.color = 'var(--color-text-muted)';
      }
    }, 600);
  }, intervalMs);
  return () => clearInterval(timer);
};

/* ============================================================
   13. INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNav();
  modal.init();
  initTabs();
  initSegments();

  // Theme toggle button
  const themeBtn = document.querySelector('[data-theme-toggle]');
  if (themeBtn) themeBtn.addEventListener('click', themeToggle);

  // Animate progress bars on load
  document.querySelectorAll('.progress-bar[data-value]').forEach(bar => {
    animateProgress(bar, parseInt(bar.dataset.value, 10));
  });

  // LNB collapse toggle
  const lnbToggle = document.querySelector('[data-lnb-toggle]');
  const shell = document.querySelector('.shell');
  if (lnbToggle && shell) {
    lnbToggle.addEventListener('click', () => {
      shell.classList.toggle('lnb-collapsed');
    });
  }
});

/* Export for module pages */
window.MES = { toast, modal, loadData, renderBarChart, renderTable, animateProgress, startAutoRefresh };
