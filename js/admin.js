/* ---------------------------------------------------------------------------
 * 물섬(MULSEOM) 개발계 전용 통합 관리자 스크립트 (js/admin.js)
 * ---------------------------------------------------------------------------
 * 1. 📊 이용자 통계 (DB): 운영계 D1 읽기 전용(SELECT) 통계 조회 (/admin/analytics)
 * 2. 🐚 쪽지(조개편지) 관리: 운영계 해변 조개편지 전 채널 조회·숨김·삭제 (/admin/moderation)
 * 3. 🟢 접속자 · 강퇴 관리: 운영계 실시간 접속 다이버 조회 및 즉시 강퇴 (/admin/moderation)
 * --------------------------------------------------------------------------- */
(function () {
  'use strict';

  var DEV_API_BASE = 'https://mulseom-realtime-dev.hazeyourmind.workers.dev';
  var DEV_ANALYTICS_API = DEV_API_BASE + '/admin/analytics';
  var DEV_MODERATION_API = DEV_API_BASE + '/admin/moderation';
  var SESSION_STORAGE_KEY = 'mulseom_admin_analytics_pw_v1';

  var SPACE_LABELS = {
    public: '🌊 윤슬 해변 (메인 해변)',
    my_sanctuary: '🏝️ 내 섬 (개인 아지트)',
    jelly_haven: '🪼 해파리 안식처',
    turtle_cove: '🐢 바다거북 만',
    coral_garden: '🪸 산호 정원',
    star_abyss: '🌌 별빛 심해',
    blue_cave: '💙 푸른 동굴',
    kelp_forest: '🌿 해초 숲',
    sea_of_light: '✨ 빛의 바다'
  };

  function formatSpaceLabel(rawSpace, peerName) {
    var s = String(rawSpace || 'public').trim();
    if (SPACE_LABELS[s]) return SPACE_LABELS[s];
    if (s.indexOf('sanctuary:') === 0) {
      var owner = s.slice(10).trim();
      var pName = String(peerName || '').trim();
      var ownerBase = owner.replace(/\d+$/, '').trim();
      var pBase = pName.replace(/\d+$/, '').trim();
      if (!owner || !pName || owner === pName || (ownerBase && ownerBase === pBase)) {
        return '🏝️ 내 섬 (개인 아지트)';
      }
      return '🏝️ 이웃 섬 (' + owner + ')';
    }
    if (s.indexOf('visit_') === 0) {
      return '🏝️ 이웃 섬';
    }
    return s || '🌊 윤슬 해변 (메인 해변)';
  }

  var REPORT_REASON_LABELS = {
    profanity: '욕설·비속어',
    sexual: '음담패설·성희롱',
    contact_ad: '연락처·광고',
    harassment_spam: '혐오·도배'
  };

  function isProductionHostname(host) {
    var h = String(host || '').toLowerCase();
    return h === 'mulseom.com' || h === 'www.mulseom.com' || h === 'mulseom.pages.dev';
  }

  var envBlockEl = document.getElementById('admin-env-block');
  var authGateEl = document.getElementById('admin-auth-gate');
  var dashboardEl = document.getElementById('admin-dashboard-view');

  if (typeof window !== 'undefined' && isProductionHostname(window.location.hostname)) {
    if (authGateEl) {
      authGateEl.classList.add('hidden');
      authGateEl.hidden = true;
    }
    if (dashboardEl) {
      dashboardEl.classList.add('hidden');
      dashboardEl.hidden = true;
    }
    if (envBlockEl) {
      envBlockEl.classList.remove('hidden');
      envBlockEl.hidden = false;
    }
    return;
  }

  var state = {
    password: '',
    authenticated: false,
    activeMenu: 'analytics', // 'analytics' | 'letters' | 'kick'
    currentRange: 'today',
    loading: false,
    analyticsData: null,
    moderationData: null,
    letterChannelFilter: 'all',
    letterStateFilter: 'all',
    inquiryStatusFilter: 'all',
    inquiryCategoryFilter: 'all'
  };

  var authForm = document.getElementById('admin-auth-form');
  var authPwInput = document.getElementById('admin-auth-pw');
  var authSubmitBtn = document.getElementById('admin-auth-submit');
  var authErrorEl = document.getElementById('admin-auth-error');

  var refreshBtn = document.getElementById('admin-refresh-btn');
  var logoutBtn = document.getElementById('admin-logout-btn');
  var statusBannerEl = document.getElementById('admin-status-banner');
  var navBtns = document.querySelectorAll('#admin-nav-tabs .admin-nav-btn[data-menu]');
  var rangeBtns = document.querySelectorAll('.admin-range-btn[data-range]');
  var operatorExcludeChk = document.getElementById('chk-operator-exclude');

  var lettersChannelSelect = document.getElementById('letters-channel-select');
  var lettersStateSelect = document.getElementById('letters-state-select');
  var clearReportedBtn = document.getElementById('btn-clear-reported-letters');
  var clearUserReportsBtn = document.getElementById('btn-clear-user-reports');

  var inquiriesStatusSelect = document.getElementById('inquiries-status-select');
  var inquiriesCategorySelect = document.getElementById('inquiries-category-select');
  var clearResolvedInquiriesBtn = document.getElementById('btn-clear-resolved-inquiries');
  var clearAllInquiriesBtn = document.getElementById('btn-clear-all-inquiries');

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(n) {
    var num = Number(n);
    if (!Number.isFinite(num)) return '0';
    return Math.round(num).toLocaleString('ko-KR');
  }

  function formatDurationKo(rawSec) {
    var sec = Math.max(0, Math.round(Number(rawSec) || 0));
    if (sec <= 0) return '0초';
    if (sec < 60) return sec + '초';
    if (sec < 3600) {
      var m = Math.floor(sec / 60);
      var s = sec % 60;
      return s > 0 ? m + '분 ' + s + '초' : m + '분';
    }
    var h = Math.floor(sec / 3600);
    var remM = Math.floor((sec % 3600) / 60);
    return remM > 0 ? h + '시간 ' + remM + '분' : h + '시간';
  }

  function formatKstDateTime(epochMs) {
    if (!epochMs) return '-';
    var kst = new Date(Number(epochMs) + 9 * 3600 * 1000);
    return kst.toISOString().slice(0, 19).replace('T', ' ');
  }

  function formatKstShortTime(epochMs) {
    if (!epochMs) return '-';
    var kst = new Date(Number(epochMs) + 9 * 3600 * 1000);
    return kst.toISOString().slice(5, 16).replace('T', ' ');
  }

  function formatChannelBadge(room) {
    var r = String(room || 'island-1');
    var num = r.replace('island-', '');
    return '<span class="tag-channel">채널 ' + escapeHtml(num) + '</span>';
  }

  function formatActivitySummaryHtml(summaryText) {
    var s = String(summaryText || '').trim();
    if (!s) {
      return '<span class="sub-dim">수집 이전 또는 기록 없음</span>';
    }
    if (s.indexOf('이동 없음') === 0 || /→\s*이동 없음$/.test(s)) {
      return '<div class="act-flow-wrap"><span class="kpi-status-pill pill-alert">' + escapeHtml(s) + '</span></div>';
    }
    if (s.indexOf('→') >= 0) {
      var tokens = s
        .split('→')
        .map(function (t) { return t.trim(); })
        .filter(Boolean);
      if (tokens.length === 0) {
        return '<span class="sub-dim">기록 없음</span>';
      }
      var stepsHtml = tokens
        .map(function (tok, idx) {
          if (tok === '…') {
            return '<span class="act-step-ellipsis">…</span>';
          }
          var cls = idx === tokens.length - 1 ? 'act-step act-step-last' : 'act-step';
          return '<span class="' + cls + '">' + escapeHtml(tok) + '</span>';
        })
        .join('<span class="act-arrow">→</span>');
      return '<div class="act-flow-wrap"><span class="act-flow-label">순서</span>' + stepsHtml + '</div>';
    }
    if (s === '해변산책만 함' || s === '해변산책 · 바다수영만 함') {
      return '<div class="act-flow-wrap"><span class="kpi-status-pill pill-partial">' + escapeHtml(s) + '</span></div>';
    }
    if (s.indexOf('·') >= 0) {
      var legacyParts = s
        .split('·')
        .map(function (t) { return t.trim(); })
        .filter(Boolean);
      var shown = legacyParts.slice(0, 5).map(function (tok) {
        return '<span class="act-step">' + escapeHtml(tok) + '</span>';
      }).join('');
      var extraCount = legacyParts.length - 5;
      var extraHtml = extraCount > 0
        ? '<span class="sub-dim" title="' + escapeHtml(s) + '">외 ' + extraCount + '개 (구형식)</span>'
        : '';
      return '<div class="act-flow-wrap" title="' + escapeHtml(s) + '">' + shown + extraHtml + '</div>';
    }
    return '<div class="act-flow-wrap"><span class="act-step">' + escapeHtml(s) + '</span></div>';
  }

  function formatLastActionHtml(actionText, opts) {
    var a = String(actionText || '').trim();
    if (!a) {
      return '<span class="sub-dim">-</span>';
    }
    var options = opts || {};
    var m = /^\[([^\]]+)\]\s*(.*)$/.exec(a);
    var spaceTag = m ? m[1].trim() : '';
    var body = m ? String(m[2] || '').trim() : a;
    var parts = ['<div class="act-status-line">'];
    if (options.prefixBadge === '현재') {
      parts.push('<span class="act-badge-now">현재</span>');
    } else if (options.prefixBadge === '이탈 직전') {
      parts.push('<span class="act-badge-exit">이탈 직전</span>');
    }
    if (!options.hideSpacePrefix && spaceTag) {
      parts.push('<span class="act-badge-space">' + escapeHtml(spaceTag) + '</span>');
    }
    var displayBody = body || spaceTag;
    if (displayBody.indexOf('이동 없이 대기') >= 0 || displayBody.indexOf('이동 없이 이탈') >= 0) {
      parts.push('<span style="color:#fda4af;font-weight:700;">' + escapeHtml(displayBody) + '</span>');
    } else {
      parts.push('<strong>' + escapeHtml(displayBody) + '</strong>');
    }
    parts.push('</div>');
    return parts.join('');
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function setHtml(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function setStatusBanner(msg, isError) {
    if (!statusBannerEl) return;
    if (!msg) {
      statusBannerEl.classList.add('hidden');
      statusBannerEl.textContent = '';
      return;
    }
    statusBannerEl.textContent = msg;
    statusBannerEl.style.borderColor = isError ? 'rgba(244,63,94,0.5)' : 'rgba(56,189,248,0.35)';
    statusBannerEl.style.color = isError ? '#fecdd3' : '#e0f2fe';
    statusBannerEl.classList.remove('hidden');
  }

  function showDashboardView() {
    if (authGateEl) {
      authGateEl.classList.add('hidden');
      authGateEl.hidden = true;
    }
    if (dashboardEl) {
      dashboardEl.classList.remove('hidden');
      dashboardEl.hidden = false;
    }
  }

  function showAuthGateView(errMsg) {
    state.authenticated = false;
    state.password = '';
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch (e) {}

    if (dashboardEl) {
      dashboardEl.classList.add('hidden');
      dashboardEl.hidden = true;
    }
    if (authGateEl) {
      authGateEl.classList.remove('hidden');
      authGateEl.hidden = false;
    }
    if (authErrorEl) {
      if (errMsg) {
        authErrorEl.textContent = errMsg;
        authErrorEl.classList.remove('hidden');
      } else {
        authErrorEl.textContent = '';
        authErrorEl.classList.add('hidden');
      }
    }
    if (authPwInput) {
      authPwInput.value = '';
      setTimeout(function () {
        authPwInput.focus();
      }, 30);
    }
  }

  function switchMenu(menuKey) {
    state.activeMenu = menuKey || 'analytics';
    navBtns.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-menu') === state.activeMenu);
    });

    var views = {
      analytics: document.getElementById('view-analytics'),
      letters: document.getElementById('view-letters'),
      kick: document.getElementById('view-kick'),
      inquiries: document.getElementById('view-inquiries')
    };

    Object.keys(views).forEach(function (k) {
      var el = views[k];
      if (!el) return;
      var show = k === state.activeMenu;
      el.classList.toggle('hidden', !show);
      el.hidden = !show;
    });

    if (state.activeMenu === 'letters' || state.activeMenu === 'kick' || state.activeMenu === 'inquiries') {
      fetchModerationData('list', {});
    }
  }

  function updateRangeTabUI(activeKey) {
    rangeBtns.forEach(function (btn) {
      var k = btn.getAttribute('data-range');
      var isAct = k === activeKey;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
  }

  // -------------------------------------------------------------------------
  // 1) 이용자 통계 (DB) 렌더링
  // -------------------------------------------------------------------------
  var DEVICE_ENV_LABELS = {
    inapp_ig: '📱 인스타 인앱',
    inapp_threads: '🧵 스레드 인앱',
    inapp_kakao: '💬 카톡 인앱',
    inapp_naver: '🟢 네이버 인앱',
    inapp_fb: '📘 페북 인앱',
    inapp_line: '💚 라인 인앱',
    inapp_other: '📱 기타 인앱',
    pwa: '📲 PWA 앱',
    mobile_web: '🌐 모바일 웹',
    pc: '💻 PC 웹',
    unknown: '미수집(이전)'
  };

  function formatDeviceEnvTag(env, loadMs, inflowKey, inflowLabel) {
    var e = String(env || '').trim();
    var ms = Number(loadMs) || 0;
    var iKey = String(inflowKey || '').trim();
    var iLabel = String(inflowLabel || '').trim();
    var showInflow = false;
    if (iKey && iKey !== 'direct' && iLabel) {
      var redundantInapp =
        (e === 'inapp_naver' && iKey === 'naver_app') ||
        (e === 'inapp_kakao' && iKey === 'kakao') ||
        (e === 'inapp_other' && iKey === 'inapp_other') ||
        (e === 'pwa' && iKey === 'pwa');
      if (!redundantInapp) showInflow = true;
    }
    if (!e && ms <= 0 && !showInflow) return '';
    var parts = [];
    if (e) parts.push(DEVICE_ENV_LABELS[e] || e);
    if (ms > 0) parts.push((ms / 1000).toFixed(1) + '초');
    if (showInflow) parts.push(iLabel);
    return '<div class="sub-dim" style="margin-top:2px;">' + escapeHtml(parts.join(' · ')) + '</div>';
  }

  function formatInflowRefLabel(ref, serverLabel) {
    if (serverLabel) return String(serverLabel);
    var r = String(ref || 'direct');
    var map = {
      direct: '🌐 direct (직접 유입)',
      banggooso: '🧪 banggooso (방구석연구소)',
      'inapp:banggooso': '🧪 inapp:banggooso (방구석연구소 앱)',
      'site:banggooso.com': '🧪 site:banggooso.com (방구석연구소)',
      'inapp:ig': '📱 inapp:ig (인스타 인앱)',
      'inapp:kakao': '💬 inapp:kakao (카톡 인앱)',
      'inapp:threads': '🧵 inapp:threads (스레드 인앱)',
      'inapp:naver': '🟢 inapp:naver (네이버 인앱)',
      'inapp:fb': '📘 inapp:fb (페북 인앱)',
      'inapp:line': '💚 inapp:line (라인 인앱)',
      'inapp:other': '📱 inapp:other (기타 인앱)',
      pwa: '📲 pwa (설치 앱)',
      seo_asmr: '🔎 seo_asmr (검색/ASMR)',
      seo_guide: '🔎 seo_guide (검색/가이드)',
      itch: '🕹️ itch (itch.io)',
      ad_video_ko: '🎬 ad_video_ko (영상광고·한국)',
      ad_video_ja: '🎬 ad_video_ja (영상광고·일본)',
      ad_video_en: '🎬 ad_video_en (영상광고·영어)'
    };
    return map[r] || r;
  }

  var _inflowViewMode = 'cohort';
  var _lastInflowData = null;
  var _lastInflowRangeLabel = '';

  // 홍보 채널별 유입 경로 & 사이트별 진짜 효과 성적표 카드
  function renderInflowSources(inflow, rangeLabel) {
    _lastInflowData = inflow;
    _lastInflowRangeLabel = rangeLabel;
    var anchor = document.getElementById('admin-range-summary');
    if (!anchor || !anchor.parentNode) return;
    var box = document.getElementById('admin-inflow-sources');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admin-inflow-sources';
      box.style.cssText = 'margin:12px 0 4px;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);font-size:13px;line-height:1.6;';
      anchor.parentNode.insertBefore(box, anchor.nextSibling);
      box.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('[data-inflow-tab]') : null;
        if (!btn) return;
        var nextMode = btn.getAttribute('data-inflow-tab');
        if (nextMode && nextMode !== _inflowViewMode) {
          _inflowViewMode = nextMode;
          renderInflowSources(_lastInflowData, _lastInflowRangeLabel);
        }
      });
    }
    var esc = function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    };
    if (!inflow || inflow.status !== 'collected') {
      box.innerHTML = '<strong>📣 유입 사이트 · 채널별 효과 성적표</strong><br />아직 수집된 데이터가 없어요. 서버(Worker) 배포 후 접속부터 기록됩니다.';
      return;
    }

    var cohortRows = Array.isArray(inflow.byChannelCohort) ? inflow.byChannelCohort : [];
    var sessionRows = Array.isArray(inflow.bySessionRef) ? inflow.bySessionRef : [];
    var useCohort = _inflowViewMode === 'cohort' && cohortRows.length > 0;

    var tabBtnStyle = function (active) {
      return 'cursor:pointer;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:600;border:1px solid ' +
        (active ? 'rgba(125,211,252,0.55);background:rgba(56,189,248,0.2);color:#e0f2fe;' : 'rgba(255,255,255,0.14);background:rgba(255,255,255,0.04);color:rgba(255,255,255,0.72);');
    };

    var html = '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">' +
      '<div><strong>📣 유입 사이트 · 채널별 효과 성적표 · ' + esc(rangeLabel || '') + '</strong> ' +
      '<span style="opacity:.7;font-size:12px;">(' +
      (useCohort
        ? '최초 유입 기준 중복제거 ' + formatNumber(Number(inflow.totalCohortUsers) || 0) + '명'
        : '당일 방문 경로 합산 ' + formatNumber(Number(inflow.totalVisitors) || 0) + '건') +
      ' · 운영자 제외)</span></div>' +
      '<div style="display:flex;gap:6px;">' +
      '<button type="button" data-inflow-tab="cohort" style="' + tabBtnStyle(useCohort) + '">🏆 사이트별 진짜 효과</button>' +
      '<button type="button" data-inflow-tab="session" style="' + tabBtnStyle(!useCohort) + '">📅 당일 세부 경로</button>' +
      '</div></div>';

    if (useCohort) {
      var totalUsers = Math.max(1, Number(inflow.totalCohortUsers) || 0);
      html += '<div style="overflow-x:auto;margin-top:8px;"><table style="width:100%;border-collapse:collapse;min-width:600px;">';
      html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.14);opacity:.78;font-size:12px;">' +
        '<th style="text-align:left;padding:4px 6px 4px 0;">유입 사이트 / 채널</th>' +
        '<th style="text-align:right;padding:4px 6px;">순수 유입</th>' +
        '<th style="text-align:right;padding:4px 6px;">15초 이탈</th>' +
        '<th style="text-align:right;padding:4px 6px;">3분+ 몰입</th>' +
        '<th style="text-align:right;padding:4px 6px;">평균 누적체류</th>' +
        '<th style="text-align:right;padding:4px 6px;">재방문</th>' +
        '<th style="text-align:right;padding:4px 0 4px 6px;">회원 전환</th></tr>';

      cohortRows.forEach(function (r) {
        var uCnt = Number(r.users) || 0;
        var sharePct = Math.round((uCnt / totalUsers) * 1000) / 10;
        var bouncePct = Number(r.bouncePct) || 0;
        var engPct = Number(r.engaged3mPct) || 0;
        var engCnt = Number(r.engaged3m) || 0;
        var avgStay = Number(r.avgStaySec) || 0;
        var retCnt = Number(r.returnedUsers) || 0;
        var retPct = Number(r.returnedPct) || 0;
        var memCnt = Number(r.members) || 0;
        var memPct = Number(r.memberPct) || 0;

        var rawSub = '';
        if (Array.isArray(r.rawBreakdown) && (r.rawBreakdown.length > 1 || (r.rawBreakdown.length === 1 && r.rawBreakdown[0].ref !== r.key))) {
          var subParts = r.rawBreakdown.map(function (b) {
            return b.ref + (r.rawBreakdown.length > 1 ? ' ' + b.count : '');
          });
          rawSub = '<div style="font-size:11px;opacity:.55;line-height:1.3;">' + esc(subParts.join(' · ')) + '</div>';
        }

        var bounceStyle = bouncePct >= 40 ? 'color:#fca5a5;' : (bouncePct <= 15 && uCnt >= 3 ? 'color:#86efac;' : 'opacity:.85;');
        var engStyle = engPct >= 30 ? 'color:#7dd3fc;font-weight:600;' : '';
        var retText = retCnt > 0 ? (formatNumber(retCnt) + '명 <span style="opacity:.65">(' + retPct + '%)</span>') : '<span style="opacity:.45">-</span>';
        var memText = memCnt > 0 ? ('<strong style="color:#fde68a">' + formatNumber(memCnt) + '명</strong> <span style="opacity:.7">(' + memPct + '%)</span>') : '<span style="opacity:.45">-</span>';

        html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.05);">' +
          '<td style="padding:5px 6px 5px 0;"><strong>' + esc(r.label || r.key) + '</strong>' + rawSub + '</td>' +
          '<td style="text-align:right;padding:5px 6px;white-space:nowrap;">' + formatNumber(uCnt) + '명 <span style="opacity:.62">(' + sharePct + '%)</span></td>' +
          '<td style="text-align:right;padding:5px 6px;white-space:nowrap;' + bounceStyle + '">' + bouncePct + '%</td>' +
          '<td style="text-align:right;padding:5px 6px;white-space:nowrap;' + engStyle + '">' + engPct + '% <span style="opacity:.65;font-weight:400;">(' + formatNumber(engCnt) + '명)</span></td>' +
          '<td style="text-align:right;padding:5px 6px;white-space:nowrap;">' + formatDurationKo(avgStay) + '</td>' +
          '<td style="text-align:right;padding:5px 6px;white-space:nowrap;">' + retText + '</td>' +
          '<td style="text-align:right;padding:5px 0 5px 6px;white-space:nowrap;">' + memText + '</td></tr>';
      });
      html += '</table></div>';
    } else if (sessionRows.length === 0) {
      html += '<div style="margin-top:8px;opacity:.75;">이 구간에 기록된 유입이 없어요.</div>';
    } else {
      var totalVis = Math.max(1, Number(inflow.totalVisitors) || 0);
      html += '<div style="overflow-x:auto;margin-top:8px;"><table style="width:100%;border-collapse:collapse;min-width:520px;">';
      html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.14);opacity:.78;font-size:12px;">' +
        '<th style="text-align:left;padding:4px 6px 4px 0;">당일 세부 경로 (원본)</th>' +
        '<th style="text-align:right;padding:4px 6px;">방문자(비중)</th>' +
        '<th style="text-align:right;padding:4px 6px;">15초 이탈</th>' +
        '<th style="text-align:right;padding:4px 6px;">3분+ 몰입</th>' +
        '<th style="text-align:right;padding:4px 6px;">평균체류</th>' +
        '<th style="text-align:right;padding:4px 0 4px 6px;">회원</th></tr>';
      sessionRows.forEach(function (r) {
        var vis = Number(r.visitors) || 0;
        var pct = Math.round((vis / totalVis) * 1000) / 10;
        var avgStay = Number(r.avgStaySec) || 0;
        var u15Pct = Number(r.under15sPct) || 0;
        var over3mPct = Number(r.over3mPct) || 0;
        var members = Number(r.members) || 0;
        html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.05);">' +
          '<td style="padding:4px 6px 4px 0;">' + esc(formatInflowRefLabel(r.ref, r.label)) + ' <span style="opacity:.52;font-size:11px;">(' + esc(r.ref) + ')</span></td>' +
          '<td style="text-align:right;padding:4px 6px;white-space:nowrap;">' + formatNumber(vis) + '명 <span style="opacity:.65">(' + pct + '%)</span></td>' +
          '<td style="text-align:right;padding:4px 6px;white-space:nowrap;">' + u15Pct + '%</td>' +
          '<td style="text-align:right;padding:4px 6px;white-space:nowrap;">' + over3mPct + '%</td>' +
          '<td style="text-align:right;padding:4px 6px;white-space:nowrap;">' + formatDurationKo(avgStay) + '</td>' +
          '<td style="text-align:right;padding:4px 0 4px 6px;white-space:nowrap;">' + formatNumber(members) + '명</td></tr>';
      });
      html += '</table></div>';
    }

    html += '<div style="margin-top:8px;padding:7px 10px;border-radius:8px;background:rgba(56,189,248,0.08);border:1px solid rgba(56,189,248,0.18);font-size:11.5px;line-height:1.5;">' +
      '💡 <strong>홍보 링크 추적 팁:</strong> 외부 사이트·앱에 등록할 때 <code style="background:rgba(0,0,0,0.28);padding:1px 5px;border-radius:4px;">https://mulseom.pages.dev/?ref=banggooso</code> 처럼 <code style="background:rgba(0,0,0,0.28);padding:1px 5px;border-radius:4px;">?ref=이름</code>(또는 <code style="background:rgba(0,0,0,0.28);padding:1px 5px;border-radius:4px;">?utm_source=이름</code>)을 붙이면 인앱 웹뷰나 리퍼러 차단 환경에서도 100% 분리 집계됩니다.' +
      '</div>';
    if (inflow.note) {
      html += '<div style="margin-top:5px;font-size:11.5px;opacity:.65;">' + esc(inflow.note) + '</div>';
    }
    box.innerHTML = html;
  }

  function renderDeviceBreakdown(deviceBreakdown, rangeLabel) {
    var inflowBox = document.getElementById('admin-inflow-sources');
    var anchor = inflowBox || document.getElementById('admin-range-summary');
    if (!anchor || !anchor.parentNode) return;
    var box = document.getElementById('admin-device-breakdown');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admin-device-breakdown';
      box.style.cssText = 'margin:12px 0 4px;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);font-size:13px;line-height:1.6;';
      anchor.parentNode.insertBefore(box, anchor.nextSibling);
    }
    if (!deviceBreakdown || deviceBreakdown.status !== 'collected') {
      box.innerHTML = '<strong>📱 실행 환경별 이탈 · 로딩 진단</strong><br /><span style="opacity:.75">새 버전 접속부터 환경과 3D 로딩 시간이 수집됩니다.</span>';
      return;
    }
    var items = Array.isArray(deviceBreakdown.items) ? deviceBreakdown.items : [];
    var html = '<strong>📱 실행 환경별 이탈 · 로딩 진단 · ' + escapeHtml(rangeLabel || '') + '</strong> <span style="opacity:.7">(인앱 3D 랙 vs 일반 웹 비교)</span>';
    if (items.length === 0) {
      html += '<div style="margin-top:6px;opacity:.75;">이 구간에 기록된 환경 데이터가 없어요.</div>';
    } else {
      html += '<table style="width:100%;margin-top:8px;border-collapse:collapse">' +
        '<tr style="border-bottom:1px solid rgba(255,255,255,0.12);opacity:.75;font-size:12px;">' +
        '<th style="text-align:left;padding:3px 0;">실행 환경</th>' +
        '<th style="text-align:right;padding:3px 6px;">방문자</th>' +
        '<th style="text-align:right;padding:3px 6px;">평균 로딩</th>' +
        '<th style="text-align:right;padding:3px 6px;">15초 이탈</th>' +
        '<th style="text-align:right;padding:3px 6px;">무이동 이탈</th>' +
        '<th style="text-align:right;padding:3px 6px;">3분+ 몰입</th>' +
        '<th style="text-align:right;padding:3px 0;">평균 체류</th></tr>';
      items.forEach(function (it) {
        var envLabel = DEVICE_ENV_LABELS[it.deviceEnv] || it.deviceEnv;
        var loadStr = it.avgLoadMs > 0 ? (it.avgLoadMs / 1000).toFixed(1) + '초' : '-';
        html += '<tr>' +
          '<td style="padding:3px 0;">' + escapeHtml(envLabel) + '</td>' +
          '<td style="text-align:right;padding:3px 6px;white-space:nowrap;">' + formatNumber(it.visitors) + '명</td>' +
          '<td style="text-align:right;padding:3px 6px;white-space:nowrap;">' + escapeHtml(loadStr) + '</td>' +
          '<td style="text-align:right;padding:3px 6px;white-space:nowrap;">' + escapeHtml(String(it.bounce15sPct)) + '%</td>' +
          '<td style="text-align:right;padding:3px 6px;white-space:nowrap;">' + escapeHtml(String(it.zeroMovePct)) + '%</td>' +
          '<td style="text-align:right;padding:3px 6px;white-space:nowrap;">' + escapeHtml(String(it.over3mPct)) + '%</td>' +
          '<td style="text-align:right;padding:3px 0;white-space:nowrap;">' + formatDurationKo(it.avgStaySec) + '</td>' +
          '</tr>';
      });
      html += '</table>';
    }
    box.innerHTML = html;
  }

  var RIDER_SPECIES_KO = {
    shark: '상어',
    manta: '가오리',
    seal: '물범',
    puffer: '복어',
    turtle: '거북이'
  };

  function formatRaceTimeMs(ms) {
    var total = Math.max(0, Math.floor(Number(ms) || 0));
    if (total <= 0) return '-';
    var min = Math.floor(total / 60000);
    var sec = Math.floor((total % 60000) / 1000);
    var cs = Math.floor((total % 1000) / 10);
    var pad2 = function (n) { return n < 10 ? '0' + n : String(n); };
    return pad2(min) + ':' + pad2(sec) + '.' + pad2(cs);
  }

  function renderRiderPopupFunnel(funnel, rangeLabel) {
    var deviceBox = document.getElementById('admin-device-breakdown');
    var inflowBox = document.getElementById('admin-inflow-sources');
    var anchor = deviceBox || inflowBox || document.getElementById('admin-range-summary');
    if (!anchor || !anchor.parentNode) return;
    var box = document.getElementById('admin-rider-popup-funnel');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admin-rider-popup-funnel';
      box.style.cssText = 'margin:12px 0 4px;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);font-size:13px;line-height:1.6;';
      anchor.parentNode.insertBefore(box, anchor.nextSibling);
    }
    var esc = function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    };
    if (!funnel || funnel.status !== 'collected') {
      box.innerHTML = '<strong>🏁 입장 팝업 &amp; 물섬 라이더 현황</strong><br /><span style="opacity:.75">서버 배포 후부터 데이터가 수집됩니다.</span>';
      return;
    }

    var pop = funnel.popup || {};
    var rd = funnel.rider || {};
    var lb = funnel.leaderboard || {};

    var popShownU = Number(pop.shownUsers) || 0;
    var popShownCnt = Number(pop.shownUses) || 0;
    var popCtaU = Number(pop.ctaUsers) || 0;
    var popCtaCnt = Number(pop.ctaUses) || 0;
    var popCtaPct = Number(pop.ctaRatePct) || 0;
    var popHideU = Number(pop.hideTodayUsers) || 0;
    var popHidePct = Number(pop.hideRatePct) || 0;

    var gPromptU = Number(rd.guestPromptUsers) || 0;
    var gPromptCnt = Number(rd.guestPromptUses) || 0;
    var gLoginU = Number(rd.guestLoginUsers) || 0;
    var gLoginPct = Number(rd.guestLoginRatePct) || 0;
    var lobbyU = Number(rd.lobbyUsers) || 0;
    var lobbyCnt = Number(rd.lobbyUses) || 0;
    var noAdultU = Number(rd.noAdultUsers) || 0;
    var raceCnt = Number(rd.raceUses) || 0;
    var raceU = Number(rd.raceUsers) || 0;
    var raceStd = Number(rd.raceStdUses) || 0;
    var raceTuned = Number(rd.raceTunedUses) || 0;
    var finCnt = Number(rd.finishUses) || 0;
    var finU = Number(rd.finishUsers) || 0;
    var finStd = Number(rd.finishStdUses) || 0;
    var finTuned = Number(rd.finishTunedUses) || 0;
    var finPct = Number(rd.finishRatePct) || 0;

    var cardPill = 'padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.045);border:1px solid rgba(255,255,255,0.09);';
    var html = '<div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px;">' +
      '<strong>🏁 입장 팝업 &amp; 물섬 라이더 퍼널 · ' + esc(rangeLabel || '') + '</strong>' +
      '<span style="font-size:11.5px;opacity:.68;">운영자 제외 · 일별 순 이용자 합계 기준</span></div>';

    // 1) 입장 소식 팝업 전환율
    html += '<div style="margin-top:10px;' + cardPill + '">' +
      '<div style="font-size:12px;font-weight:600;color:#bae6fd;margin-bottom:4px;">📰 입장 시 「물섬 소식」 팝업 반응</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:14px;font-size:12.5px;">' +
      '<span>팝업 열람: <strong>' + formatNumber(popShownU) + '명</strong> <span style="opacity:.65">(' + formatNumber(popShownCnt) + '회)</span></span>' +
      '<span>→ 바로가기 클릭: <strong style="color:#7dd3fc;">' + formatNumber(popCtaU) + '명</strong> <span style="opacity:.75">(' + popCtaPct + '% · ' + formatNumber(popCtaCnt) + '회)</span></span>' +
      '<span>· 오늘 안 보기: <strong>' + formatNumber(popHideU) + '명</strong> <span style="opacity:.65">(' + popHidePct + '%)</span></span>' +
      '</div></div>';

    // 2) 물섬 라이더 진입·주행·완주 퍼널
    var raceModeBreak = (raceStd > 0 || raceTuned > 0)
      ? ' <span style="opacity:.65">(기본 ' + formatNumber(raceStd) + ' · 성능 ' + formatNumber(raceTuned) + ')</span>'
      : '';
    var finModeBreak = (finStd > 0 || finTuned > 0)
      ? ' <span style="opacity:.65">(기본 ' + formatNumber(finStd) + ' · 성능 ' + formatNumber(finTuned) + ')</span>'
      : '';

    html += '<div style="margin-top:8px;' + cardPill + '">' +
      '<div style="font-size:12px;font-weight:600;color:#99f6e4;margin-bottom:4px;">🐬 물섬 라이더 진입 · 플레이 · 완주 퍼널</div>' +
      '<div style="font-size:12.5px;display:flex;flex-direction:column;gap:4px;">' +
      '<div>• <strong>비회원 로그인 유도:</strong> 안내창 노출 <strong>' + formatNumber(gPromptU) + '명</strong> <span style="opacity:.65">(' + formatNumber(gPromptCnt) + '회)</span>' +
      ' → 간편 로그인 클릭 <strong style="color:#fde68a;">' + formatNumber(gLoginU) + '명</strong> <span style="opacity:.75">(' + gLoginPct + '%)</span></div>' +
      '<div>• <strong>회원 플레이 흐름:</strong> 대기실 입장 <strong>' + formatNumber(lobbyU) + '명</strong> <span style="opacity:.65">(' + formatNumber(lobbyCnt) + '회' +
      (noAdultU > 0 ? ' · 성체 미보유 안내 ' + formatNumber(noAdultU) + '명' : '') + ')</span>' +
      ' → 출발 <strong style="color:#7dd3fc;">' + formatNumber(raceCnt) + '판</strong> <span style="opacity:.7">(' + formatNumber(raceU) + '명)</span>' + raceModeBreak +
      ' → 완주 <strong style="color:#86efac;">' + formatNumber(finCnt) + '판</strong> <span style="opacity:.75">(' + formatNumber(finU) + '명' +
      (raceCnt > 0 ? ' · 완주율 ' + finPct + '%' : '') + ')</span>' + finModeBreak + '</div>' +
      '</div></div>';

    // 3) 리더보드 참가 현황 (실제 완주 기록 보유 일반 회원)
    var renderModeBoard = function (title, totalCnt, topRows) {
      var sub = '<div style="' + cardPill + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
        '<strong style="font-size:12px;">' + esc(title) + '</strong>' +
        '<span style="font-size:11.5px;opacity:.72;">참가 ' + formatNumber(totalCnt) + '명</span></div>';
      if (!Array.isArray(topRows) || topRows.length === 0) {
        sub += '<div style="font-size:12px;opacity:.6;">아직 등록된 완주 기록이 없어요.</div>';
      } else {
        topRows.forEach(function (r) {
          var spKo = RIDER_SPECIES_KO[r.fishSpecies] || r.fishSpecies || '단짝';
          var medal = r.rank === 1 ? '🥇' : (r.rank === 2 ? '🥈' : (r.rank === 3 ? '🥉' : (r.rank + '위')));
          sub += '<div style="display:flex;justify-content:space-between;gap:6px;font-size:12px;padding:2px 0;border-top:1px solid rgba(255,255,255,0.05);">' +
            '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(medal) + ' <strong>' + esc(r.nickname) + '</strong> <span style="opacity:.65">(' + esc(r.fishName) + '·' + esc(spKo) + ')</span></span>' +
            '<span style="font-variant-numeric:tabular-nums;color:#e0f2fe;white-space:nowrap;">' + esc(formatRaceTimeMs(r.bestMs)) + '</span></div>';
        });
      }
      sub += '</div>';
      return sub;
    };

    html += '<div style="margin-top:8px;">' +
      '<div style="font-size:12px;opacity:.82;margin-bottom:5px;">🏆 <strong>순위표 완주 도전자</strong>: 전체 누적 <strong>' +
      formatNumber(Number(lb.uniqueRacersAllTime) || 0) + '명</strong>' +
      (Number(lb.periodUpdatedPlayers) > 0 ? ' · 이 구간 기록 달성 <strong>' + formatNumber(Number(lb.periodUpdatedPlayers) || 0) + '명</strong>' : '') +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;">' +
      renderModeBoard('⚡ 기본전 TOP 5', Number(lb.standardPlayers) || 0, lb.standardTop) +
      renderModeBoard('🔥 성능전 TOP 5', Number(lb.tunedPlayers) || 0, lb.tunedTop) +
      '</div></div>';

    box.innerHTML = html;
  }

  function renderFeatureUsage(featureUsage, rangeLabel) {
    var riderBox = document.getElementById('admin-rider-popup-funnel');
    var deviceBox = document.getElementById('admin-device-breakdown');
    var inflowBox = document.getElementById('admin-inflow-sources');
    var anchor = riderBox || deviceBox || inflowBox || document.getElementById('admin-range-summary');
    if (!anchor || !anchor.parentNode) return;
    var box = document.getElementById('admin-feature-usage');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admin-feature-usage';
      box.style.cssText = 'margin:12px 0 4px;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);font-size:13px;line-height:1.6;';
      anchor.parentNode.insertBefore(box, anchor.nextSibling);
    }
    var esc = function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    };
    if (!featureUsage || featureUsage.status !== 'collected') {
      box.innerHTML = '<strong>📊 기능별 이용량 · ' + esc(rangeLabel || '') + '</strong><br />아직 수집된 데이터가 없어요.';
      return;
    }
    var labels = {
      shell_write: '조개편지 쓰기',
      shell_reply: '조개편지 답장',
      fish_care: '물고기 돌봄',
      sanctuary_visit: '개인 해변 방문',
      upa_fortune: '우파 운세·궁합',
      zen_mode: '물멍 모드',
      dive_explore: '수중 잠수 탐험',
      social_signup: '소셜 회원가입',
      friend_invite_signup: '친구 초대 가입',
      rider_race: '🏁 물섬 라이더 경주'
    };
    var st = featureUsage.shellReplyStats || {};
    var html = '<strong>📊 기능별 이용량 · ' + esc(rangeLabel || '') + '</strong>';
    html += '<div style="margin-top:4px;font-size:12.5px;opacity:.9;">조개편지 사람 답장률: <strong>' +
      esc(String(st.humanReplyRatePct != null ? st.humanReplyRatePct : 0)) + '%</strong> (전체 ' +
      formatNumber(Number(st.totalLetters) || 0) + '통 중 사람 답장 ' +
      formatNumber(Number(st.humanRepliedLetters) || 0) + '통 · 주민 안전망 ' +
      formatNumber(Number(st.npcRepliedLetters) || 0) + '통)</div>';
    var items = Array.isArray(featureUsage.items) ? featureUsage.items : [];
    if (items.length === 0) {
      html += '<div style="margin-top:6px;opacity:.75;">이 구간에 기록된 기능 사용 내역이 없어요.</div>';
    } else {
      html += '<table style="width:100%;margin-top:8px;border-collapse:collapse">';
      html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.12);opacity:.75;font-size:12px;">' +
        '<th style="text-align:left;padding:3px 0;">기능</th>' +
        '<th style="text-align:right;padding:3px 8px;">사용 횟수</th>' +
        '<th style="text-align:right;padding:3px 0;">일별 이용자 합</th></tr>';
      items.forEach(function (it) {
        var name = labels[it.featureKey] || it.featureKey;
        html += '<tr><td style="padding:3px 0;">' + esc(name) + '</td>' +
          '<td style="text-align:right;padding:3px 8px;white-space:nowrap;">' + formatNumber(Number(it.uses) || 0) + '회</td>' +
          '<td style="text-align:right;padding:3px 0;white-space:nowrap;">' + formatNumber(Number(it.dailyUsers) || 0) + '명</td></tr>';
      });
      html += '</table>';
    }
    if (featureUsage.note) {
      html += '<div style="margin-top:6px;font-size:11.5px;opacity:.68;">' + esc(featureUsage.note) + '</div>';
    }
    box.innerHTML = html;
  }

  function renderAnalytics(data) {
    if (!data || !data.metrics) return;
    var range = data.range || { key: 'today', label: '오늘', days: 1, startDate: '-', endDate: '-' };
    try {
      renderInflowSources(data.inflowSources, range.label);
    } catch (e) {}
    try {
      renderDeviceBreakdown(data.deviceBreakdown, range.label);
    } catch (e) {}
    try {
      renderRiderPopupFunnel(data.riderPopupFunnel, range.label);
    } catch (e) {}
    try {
      renderFeatureUsage(data.featureUsage, range.label);
    } catch (e) {}
    var m = data.metrics;
    var schemaVer = String(data.schemaVersion || '');
    var isV4 = schemaVer === 'v4_foreground_stay';
    var isV3 = isV4 || schemaVer === 'v3_session';

    setText(
      'admin-meta-line',
      '운영계 실데이터 DB (mulseom-users) · 기준일(KST): ' +
        (data.todayDate || '-') +
        ' · 마지막 갱신: ' +
        formatKstDateTime(data.queriedAt) +
        ' KST'
    );

    setText(
      'admin-range-summary',
      '조회 구간: ' +
        range.label +
        ' (' +
        range.startDate +
        ' ~ ' +
        range.endDate +
        ', ' +
        range.days +
        '일간 · ' +
        (isV4
          ? '운영계 3·4단계 세션/전면체류 집계 적용됨'
          : isV3
          ? '운영계 3단계 세션 집계 적용됨'
          : '운영계 DB') +
        ')'
    );

    // 1. 전체 순 방문자 (Unique Visitors)
    var uv = m.uniqueVisitors || m.totalVisitors || {};
    var periodUV = Number(uv.periodCount) || 0;
    var allTimeUV = Number(uv.allTimeCount) || 0;
    var exclAdmins = Number(uv.excludedAdminVisitors) || 0;
    var linkedAnon = Number(uv.linkedAnonymousCount) || 0;
    setText('val-unique-visitors', formatNumber(periodUV) + '명');
    setText(
      'sub-unique-visitors',
      range.label +
        ' 순 방문자 ' +
        formatNumber(periodUV) +
        '명 (전체 누적 ' +
        formatNumber(allTimeUV) +
        '명)'
    );
    setText(
      'foot-unique-visitors',
      '운영자 제외: ' +
        formatNumber(exclAdmins) +
        '명 · 익명→회원 연결 병합: ' +
        formatNumber(linkedAnon) +
        '건 · 집계구간: ' +
        (uv.firstRecordedDate || '-') +
        ' ~ ' +
        (uv.lastRecordedDate || '-')
    );

    // 2. 전체 총 방문 횟수 (Total Visit Sessions)
    var tv = m.totalVisits || {};
    var cardTotalVisits = document.getElementById('card-total-visits');
    var pillTotalVisits = document.getElementById('pill-total-visits');
    var valTotalVisitsEl = document.getElementById('val-total-visits');
    var periodVisits = Number(tv.periodCount !== null && tv.periodCount !== undefined ? tv.periodCount : tv.referenceDailyTokenRows) || 0;
    var allTimeVisits = Number(tv.allTimeCount !== null && tv.allTimeCount !== undefined ? tv.allTimeCount : tv.allTimeReferenceRows) || 0;
    var avgPerUser = tv.avgVisitsPerVisitor ? tv.avgVisitsPerVisitor : periodUV > 0 ? (periodVisits / periodUV).toFixed(2) : '0';
    if (cardTotalVisits) cardTotalVisits.classList.remove('kpi-card-uncollected');
    if (valTotalVisitsEl) valTotalVisitsEl.classList.remove('kpi-value-muted');
    if (pillTotalVisits) {
      pillTotalVisits.className = 'kpi-status-pill pill-ok';
      pillTotalVisits.textContent = '30분 세션 기준';
    }
    setText('val-total-visits', formatNumber(periodVisits) + '회');
    setText(
      'sub-total-visits',
      '1인당 평균 방문 ' +
        avgPerUser +
        '회 · 전체 누적 ' +
        formatNumber(allTimeVisits) +
        '회'
    );
    setText(
      'foot-total-visits',
      tv.reason || '최초 접속 1회 · 새로고침/탭 이동 제외 · 30분 비활동 후 재접속 시 +1회'
    );

    // 3. 신규 방문자 (New Visitors)
    var nv = m.newVisitors || {};
    var periodNewVis = Number(nv.periodCount) || 0;
    var firstInPeriod = Number(nv.firstTimeInPeriodCount) || 0;
    var nvRatio = Number(nv.ratioPercent) || 0;
    setText('val-new-visitors', formatNumber(periodNewVis) + '명 (' + nvRatio + '%)');
    setText(
      'sub-new-visitors',
      range.label + ' 첫 방문(1회 세션) ' + formatNumber(periodNewVis) + '명 · 기간 내 첫 유입 ' + formatNumber(firstInPeriod) + '명'
    );
    setText(
      'foot-new-visitors',
      '이전 방문 기록이 없고 해당 기간에 처음 방문한 순 이용자'
    );

    // 4. 재방문자 (Returning Visitors)
    var rv = m.returningVisitors || {};
    var periodRetVis = Number(rv.periodCount) || 0;
    var priorDateRet = Number(rv.priorDateReturningCount) || 0;
    var rvRatio = Number(rv.ratioPercent) || 0;
    setText('val-returning-visitors', formatNumber(periodRetVis) + '명 (' + rvRatio + '%)');
    setText(
      'sub-returning-visitors',
      '2회+ 다회 세션 또는 이전 일자 재방문 ' +
        formatNumber(periodRetVis) +
        '명 (이전 일자 방문 이력: ' +
        formatNumber(priorDateRet) +
        '명)'
    );
    setText(
      'foot-returning-visitors',
      '전체 순 방문자(' + formatNumber(periodUV) + '명) = 신규(' + formatNumber(periodNewVis) + '명) + 재방문(' + formatNumber(periodRetVis) + '명)'
    );

    // 5. 회원 순 방문자 및 총 방문 횟수
    var mv = m.memberVisits || {};
    var memUV = Number(mv.uniqueVisitors) || 0;
    var memTV = mv.totalVisits !== null && mv.totalVisits !== undefined ? Number(mv.totalVisits) : memUV;
    var totalReg = Number(mv.totalRegistered) || 0;
    var periodNewMem = Number(mv.periodNewMembers) || 0;
    var todayNewMem = Number(mv.todayNewMembers) || 0;
    var yesterdayNewMem = Number(mv.yesterdayNewMembers) || 0;
    setText(
      'val-member-visits',
      formatNumber(memUV) + '명 / ' + formatNumber(memTV) + '회'
    );
    setText(
      'sub-member-visits',
      '순 방문자 ' +
        formatNumber(memUV) +
        '명 · 총 방문 ' +
        formatNumber(memTV) +
        '회 (전체 가입 회원 ' +
        formatNumber(totalReg) +
        '명)'
    );
    setText(
      'foot-member-visits',
      '오늘 신규: ' +
        formatNumber(todayNewMem) +
        '명 · 어제 신규: ' +
        formatNumber(yesterdayNewMem) +
        '명 · ' +
        range.label +
        ' 신규: ' +
        formatNumber(periodNewMem) +
        '명'
    );

    // 6. 비회원 순 방문자 및 총 방문 횟수
    var gv = m.guestVisits || {};
    var gstUV = Number(gv.uniqueVisitors) || 0;
    var gstTV = gv.totalVisits !== null && gv.totalVisits !== undefined ? Number(gv.totalVisits) : gstUV;
    var pillGuest = document.getElementById('pill-guest-visits');
    if (pillGuest) {
      pillGuest.className = 'kpi-status-pill pill-ok';
      pillGuest.textContent = 'anonymous_id 기준';
    }
    setText(
      'val-guest-visits',
      formatNumber(gstUV) + '명 / ' + formatNumber(gstTV) + '회'
    );
    setText(
      'sub-guest-visits',
      '순 방문자 ' +
        formatNumber(gstUV) +
        '명 · 총 방문 ' +
        formatNumber(gstTV) +
        '회 (로그인 병합 ' +
        formatNumber(gv.linkedToMemberCount) +
        '건)'
    );
    setHtml(
      'foot-guest-visits',
      '동일 브라우저 <code>anonymous_id</code> 유지 · <strong>타 기기/시크릿 모드는 회원 연결 불가</strong>'
    );

    // 7. 실시간 접속자 수
    var live = m.realtimeOnline || {};
    var liveCount = Number(live.totalOnline) || 0;
    var chList = Array.isArray(live.channels) ? live.channels : [];
    setText('val-realtime-online', formatNumber(liveCount) + '명');
    setText('nav-badge-online', formatNumber(liveCount) + '명');
    if (chList.length > 0) {
      var chText = chList
        .map(function (c) {
          return '채널' + c.num + '(' + formatNumber(c.onlineCount) + '명)';
        })
        .join(' · ');
      setText('sub-realtime-online', chText);
    } else {
      setText('sub-realtime-online', '운영계 전체 채널 합산 실시간 접속자');
    }

    // 8. 4단계: 방문 세션당 체류시간 5대 지표 (총 체류시간 / 평균 체류시간 / 중앙값 체류시간 / 회원 평균 / 비회원 평균)
    var st = m.stayTime || {};

    var totalStaySec = Number(st.totalStaySec) || 0;
    var avgStaySec = Number(st.avgStaySec) || 0;
    var medianStaySec = Number(st.medianStaySec) || 0;
    var memberAvgStaySec = Number(st.memberAvgStaySec) || 0;
    var memberMedianStaySec = Number(st.memberMedianStaySec) || 0;
    var memberTotalStaySec = Number(st.memberTotalStaySec) || 0;
    var memberSessionCnt = Number(st.memberSessionCount) || 0;
    var guestAvgStaySec = Number(st.guestAvgStaySec) || 0;
    var guestMedianStaySec = Number(st.guestMedianStaySec) || 0;
    var guestTotalStaySec = Number(st.guestTotalStaySec) || 0;
    var guestSessionCnt = Number(st.guestSessionCount) || 0;
    var totalSessionCnt = Number(st.totalSessionCount) || 0;

    // 8-1) 총 체류시간
    setText('val-stay-total', formatDurationKo(totalStaySec));
    setText(
      'sub-stay-total',
      '전체 ' + formatNumber(totalSessionCnt) + '개 방문 세션 합산'
    );
    setText(
      'foot-stay-total',
      '회원 총 ' + formatDurationKo(memberTotalStaySec) + ' · 비회원 총 ' + formatDurationKo(guestTotalStaySec)
    );

    // 8-2) 평균 체류시간 (방문 세션당)
    setText('val-stay-avg', totalSessionCnt > 0 ? formatDurationKo(avgStaySec) : '0초');
    setText(
      'sub-stay-avg',
      '방문 세션당 평균 (' +
        formatDurationKo(totalStaySec) +
        ' ÷ ' +
        formatNumber(totalSessionCnt) +
        '회 세션)'
    );
    setText(
      'foot-stay-avg',
      '브라우저 전면 활성화 시간 기준 (백그라운드 일시정지 · ASMR 무입력 포함)'
    );

    // 8-3) 중앙값 체류시간 (방문 세션당)
    setText('val-stay-median', totalSessionCnt > 0 ? formatDurationKo(medianStaySec) : '0초');
    setText(
      'sub-stay-median',
      '방문 세션 체류시간 분포의 50% 중앙값 (전체 ' + formatNumber(totalSessionCnt) + '개 세션)'
    );
    setText(
      'foot-stay-median',
      '극단치(초단기 이탈·장시간 켜둠) 영향을 제외한 체류시간 중앙값'
    );

    // 8-4) 회원 평균 체류시간 (회원 방문 세션당)
    setText('val-stay-member-avg', memberSessionCnt > 0 ? formatDurationKo(memberAvgStaySec) : '0초');
    setText(
      'sub-stay-member-avg',
      '회원 ' +
        formatNumber(memberSessionCnt) +
        '개 세션 기준 · 회원 중앙값 ' +
        (memberSessionCnt > 0 ? formatDurationKo(memberMedianStaySec) : '0초')
    );
    setText(
      'foot-stay-member-avg',
      '회원 누적 체류 ' + formatDurationKo(memberTotalStaySec)
    );

    // 8-5) 비회원 평균 체류시간 (비회원 방문 세션당)
    setText('val-stay-guest-avg', guestSessionCnt > 0 ? formatDurationKo(guestAvgStaySec) : '0초');
    setText(
      'sub-stay-guest-avg',
      '비회원 ' +
        formatNumber(guestSessionCnt) +
        '개 세션 기준 · 비회원 중앙값 ' +
        (guestSessionCnt > 0 ? formatDurationKo(guestMedianStaySec) : '0초')
    );
    setText(
      'foot-stay-guest-avg',
      '비회원 누적 체류 ' + formatDurationKo(guestTotalStaySec)
    );

    // 9. 카카오 · 네이버 · 구글 로그인 제공자별 회원 현황 테이블 렌더링
    var mbp = m.membersByProvider || {};
    var provMap = mbp.providers || {};
    var totalRegAll = Number(mbp.totalRegistered) || 0;
    var providerTbody = document.getElementById('admin-provider-tbody');
    var pKeys = [
      { key: 'kakao', badgeClass: 'provider-kakao', icon: '💬', label: '카카오 (Kakao)' },
      { key: 'naver', badgeClass: 'provider-naver', icon: '📗', label: '네이버 (Naver)' },
      { key: 'google', badgeClass: 'provider-google', icon: '🌐', label: '구글 (Google)' }
    ];
    if (providerTbody) {
      var rowsHtml = pKeys
        .map(function (meta) {
          var p = provMap[meta.key] || {};
          var reg = Number(p.totalRegistered) || 0;
          var share = totalRegAll > 0 ? ((reg / totalRegAll) * 100).toFixed(1) : '0.0';
          var tdNew = Number(p.todayNew) || 0;
          var yNew = Number(p.yesterdayNew) || 0;
          var prNew = Number(p.periodNew) || 0;
          var pUV = Number(p.periodUniqueVisitors) || 0;
          var pTV = Number(p.periodTotalVisits !== null && p.periodTotalVisits !== undefined ? p.periodTotalVisits : pUV) || 0;

          return (
            '<tr>' +
            '<td><span class="provider-badge ' +
            meta.badgeClass +
            '">' +
            meta.icon +
            ' ' +
            escapeHtml(meta.label) +
            '</span></td>' +
            '<td class="num"><strong>' +
            formatNumber(reg) +
            '명</strong><span class="sub-dim">(' +
            share +
            '%)</span></td>' +
            '<td class="num">오늘 <strong>' +
            formatNumber(tdNew) +
            '명</strong> <span class="sub-dim">(어제 ' +
            formatNumber(yNew) +
            '명)</span></td>' +
            '<td class="num">' +
            formatNumber(prNew) +
            '명</td>' +
            '<td class="num"><strong>' +
            formatNumber(pUV) +
            '명</strong></td>' +
            '<td class="num">' +
            formatNumber(pTV) +
            '회</td>' +
            '</tr>'
          );
        })
        .join('');

      var sumTodayNew = Number(mbp.todayNewMembers) || 0;
      var sumYesterdayNew = Number(mbp.yesterdayNewMembers) || 0;
      var sumPeriodNew = Number(mbp.periodNewMembers) || 0;
      rowsHtml +=
        '<tr style="background:rgba(56,189,248,0.06);font-weight:700;">' +
        '<td>전체 회원 합계</td>' +
        '<td class="num"><strong>' +
        formatNumber(totalRegAll) +
        '명</strong><span class="sub-dim">(100%)</span></td>' +
        '<td class="num">오늘 <strong>' +
        formatNumber(sumTodayNew) +
        '명</strong> <span class="sub-dim">(어제 ' +
        formatNumber(sumYesterdayNew) +
        '명)</span></td>' +
        '<td class="num">' +
        formatNumber(sumPeriodNew) +
        '명</td>' +
        '<td class="num"><strong>' +
        formatNumber(memUV) +
        '명</strong></td>' +
        '<td class="num">' +
        formatNumber(memTV) +
        '회</td>' +
        '</tr>';

      providerTbody.innerHTML = rowsHtml;
    }

    // 9-b. 최근 가입 소셜 회원 목록 렌더링
    var recentMembers = Array.isArray(mbp.recentMembers) ? mbp.recentMembers : [];
    setText('recent-members-title', '🆕 최근 가입 소셜 회원 목록 (' + formatNumber(totalRegAll) + '명)');
    var recentMembersTbody = document.getElementById('admin-recent-members-tbody');
    if (recentMembersTbody) {
      if (recentMembers.length === 0) {
        recentMembersTbody.innerHTML =
          '<tr><td colspan="5" class="admin-table-empty">가입한 소셜 회원이 아직 없습니다.</td></tr>';
      } else {
        var provMetaMap = {};
        pKeys.forEach(function (item) {
          provMetaMap[item.key] = item;
        });
        var todayStr = String(data.todayDate || '');
        recentMembersTbody.innerHTML = recentMembers
          .map(function (u) {
            var meta = provMetaMap[u.provider] || {
              badgeClass: 'provider-google',
              icon: '🔑',
              label: u.provider || '소셜'
            };
            var isTodayJoined = todayStr && u.createdDateKst === todayStr;
            var joinBadge = isTodayJoined
              ? '<span class="kpi-status-pill pill-ok">오늘 가입</span>'
              : '<span class="sub-dim">기존 회원</span>';

            return (
              '<tr>' +
              '<td>' +
              escapeHtml(formatKstShortTime(u.createdAt)) +
              '</td>' +
              '<td><span class="provider-badge ' +
              meta.badgeClass +
              '">' +
              meta.icon +
              ' ' +
              escapeHtml(meta.label) +
              '</span></td>' +
              '<td><strong>' +
              escapeHtml(u.nickname || '별명 미설정') +
              '</strong></td>' +
              '<td>' +
              escapeHtml(formatKstShortTime(u.lastLoginAt)) +
              '</td>' +
              '<td>' +
              joinBadge +
              '</td>' +
              '</tr>'
            );
          })
          .join('');
      }
    }

    // 9-c. 최근 방문자 이탈 지점 · 체험 콘텐츠 분석 렌더링 (최신 30명)
    var recentActs = Array.isArray(data.recentVisitorActivities) ? data.recentVisitorActivities : [];
    setText(
      'recent-activity-title',
      '🧭 최근 방문자 이탈 지점 · 체험 콘텐츠 분석 (최신 ' + formatNumber(recentActs.length) + '명)'
    );
    var recentActTbody = document.getElementById('admin-recent-activity-tbody');
    if (recentActTbody) {
      if (recentActs.length === 0) {
        recentActTbody.innerHTML =
          '<tr><td colspan="6" class="admin-table-empty">조회 기간 내 최근 방문자 활동 기록이 없습니다.</td></tr>';
      } else {
        recentActTbody.innerHTML = recentActs
          .map(function (v) {
            var memBadge = v.isMember
              ? (v.isLoggedInMember === false
                  ? '<span class="tag-member" style="opacity:.82;border-style:dashed;" title="이전에 로그인한 적 있는 기기에서 비로그인 상태로 방문">회원 기기(비로그인)</span>' +
                    (v.linkedMemberNickname
                      ? '<div class="sub-dim" style="margin-top:2px;">가입 별명: ' + escapeHtml(v.linkedMemberNickname) + '</div>'
                      : '')
                  : '<span class="tag-member">회원</span>')
              : '<span class="tag-guest">비회원</span>';
            var sessCnt = Math.max(1, Number(v.sessionCount) || 1);
            return (
              '<tr>' +
              '<td>' +
              escapeHtml(formatKstShortTime(v.lastSeenAt)) +
              '</td>' +
              '<td>' +
              formatChannelBadge(v.room) +
              ' <strong>' +
              escapeHtml(v.nickname || '바다 여행자') +
              '</strong>' +
              formatDeviceEnvTag(v.deviceEnv, v.loadMs, v.inflowKey, v.inflowLabel) +
              '</td>' +
              '<td>' +
              memBadge +
              '</td>' +
              '<td class="num">' +
              formatDurationKo(v.staySec) +
              ' <span class="sub-dim">(' +
              formatNumber(sessCnt) +
              '회)</span></td>' +
              '<td class="letter-msg-cell">' +
              formatLastActionHtml(v.lastAction, { prefixBadge: '이탈 직전' }) +
              '</td>' +
              '<td class="letter-msg-cell">' +
              formatActivitySummaryHtml(v.activitySummary) +
              '</td>' +
              '</tr>'
            );
          })
          .join('');
      }
    }

    // 10. 일별 상세 추이 테이블 렌더링
    setText(
      'admin-table-title',
      range.label + ' 일자별 상세 추이 (' + range.startDate + ' ~ ' + range.endDate + ', KST)'
    );

    var dailyTbodyEl = document.getElementById('admin-daily-tbody');
    var series = Array.isArray(data.dailySeries) ? data.dailySeries : [];
    if (!dailyTbodyEl) return;

    if (series.length === 0) {
      dailyTbodyEl.innerHTML = '<tr><td colspan="9" class="admin-table-empty">조회된 기간 데이터가 없습니다.</td></tr>';
      return;
    }

    dailyTbodyEl.innerHTML = series
      .map(function (row) {
        var uVis = Number(row.uniqueVisitors !== undefined ? row.uniqueVisitors : row.visitors) || 0;
        var tVis = Number(row.totalVisits !== null && row.totalVisits !== undefined ? row.totalVisits : uVis) || 0;
        var nVis = Number(row.newVisitors) || 0;
        var rVis = Number(row.returningVisitors) || 0;
        var memU = Number(row.memberUniqueVisitors !== undefined ? row.memberUniqueVisitors : row.memberVisitors) || 0;
        var memT = Number(row.memberTotalVisits !== null && row.memberTotalVisits !== undefined ? row.memberTotalVisits : memU) || 0;
        var gstU = Number(row.guestUniqueVisitors !== undefined ? row.guestUniqueVisitors : row.guestVisitors) || 0;
        var gstT = Number(row.guestTotalVisits !== null && row.guestTotalVisits !== undefined ? row.guestTotalVisits : gstU) || 0;
        var avgS = Number(row.avgStaySec) || 0;
        var medS = Number(row.medianStaySec) || 0;
        var totS = Number(row.totalStaySec) || 0;
        var memAvgS = Number(row.memberAvgStaySec) || 0;
        var gstAvgS = Number(row.guestAvgStaySec) || 0;
        var newM = Number(row.newMembers) || 0;

        var totalVisitsCell = '<strong>' + formatNumber(tVis) + '회</strong>';

        var newRetCell =
          '신규 ' + formatNumber(nVis) + '명 <span class="sub-dim">/ 재방문 ' + formatNumber(rVis) + '명</span>';

        var memCell =
          formatNumber(memU) + '명<span class="sub-dim">(' + formatNumber(memT) + '회)</span>';

        var gstCell =
          formatNumber(gstU) + '명<span class="sub-dim">(' + formatNumber(gstT) + '회)</span>';

        var stayCell =
          uVis > 0
            ? '평균 ' +
              formatDurationKo(avgS) +
              ' · 중앙 ' +
              formatDurationKo(medS) +
              '<span class="sub-dim">(총 ' +
              formatDurationKo(totS) +
              ')</span>'
            : '-';

        var memGstStayCell =
          uVis > 0
            ? '회원 ' +
              (memU > 0 ? formatDurationKo(memAvgS) : '-') +
              ' <span class="sub-dim">/ 비회원 ' +
              (gstU > 0 ? formatDurationKo(gstAvgS) : '-') +
              '</span>'
            : '-';

        var newMemCell =
          formatNumber(newM) +
          '명' +
          (newM > 0
            ? '<span class="sub-dim">(카' +
              formatNumber(row.kakaoNew) +
              '·네' +
              formatNumber(row.naverNew) +
              '·구' +
              formatNumber(row.googleNew) +
              ')</span>'
            : '');

        return (
          '<tr>' +
          '<td>' +
          escapeHtml(row.date || '-') +
          '</td>' +
          '<td class="num"><strong>' +
          formatNumber(uVis) +
          '명</strong></td>' +
          '<td class="num">' +
          totalVisitsCell +
          '</td>' +
          '<td class="num">' +
          newRetCell +
          '</td>' +
          '<td class="num">' +
          memCell +
          '</td>' +
          '<td class="num">' +
          gstCell +
          '</td>' +
          '<td class="num">' +
          stayCell +
          '</td>' +
          '<td class="num">' +
          memGstStayCell +
          '</td>' +
          '<td class="num">' +
          newMemCell +
          '</td>' +
          '</tr>'
        );
      })
      .join('');
  }

  // -------------------------------------------------------------------------
  // 2) 쪽지(조개편지) 관리 & 3) 접속자 · 강퇴 관리 렌더링
  // -------------------------------------------------------------------------
  function renderModerationViews(modData) {
    if (!modData) return;

    var allLetters = Array.isArray(modData.letters) ? modData.letters : [];
    var reportedTotal = allLetters.filter(function (l) {
      return (Number(l.reportCount) || 0) > 0;
    }).length;
    var hiddenTotal = allLetters.filter(function (l) {
      return Boolean(l.hidden);
    }).length;

    // 상단 메뉴 배지 업데이트
    var navLettersBadge = document.getElementById('nav-badge-letters');
    if (navLettersBadge) {
      navLettersBadge.textContent =
        allLetters.length + (reportedTotal > 0 ? ' · 🚨' + reportedTotal : '');
      navLettersBadge.classList.toggle('pill-alert', reportedTotal > 0);
    }

    var onlinePeers = Array.isArray(modData.onlinePeers) ? modData.onlinePeers : [];
    var userReports = Array.isArray(modData.userReports) ? modData.userReports : [];
    var bannedUsers = Array.isArray(modData.bannedUsers) ? modData.bannedUsers : [];
    var pendingReportsCount = userReports.filter(function (r) {
      return r && r.status === 'pending';
    }).length;

    var navOnlineBadge = document.getElementById('nav-badge-online');
    if (navOnlineBadge) {
      navOnlineBadge.textContent =
        formatNumber(onlinePeers.length) +
        '명' +
        (pendingReportsCount > 0 ? ' · 🚨' + pendingReportsCount : '');
      navOnlineBadge.classList.toggle('pill-alert', pendingReportsCount > 0);
    }

    var allInquiries = Array.isArray(modData.userInquiries) ? modData.userInquiries : [];
    var pendingInquiriesCount = allInquiries.filter(function (inq) {
      return inq && inq.status === 'pending';
    }).length;
    var resolvedInquiriesCount = allInquiries.filter(function (inq) {
      return inq && inq.status === 'resolved';
    }).length;

    var navInquiriesBadge = document.getElementById('nav-badge-inquiries');
    if (navInquiriesBadge) {
      navInquiriesBadge.textContent =
        formatNumber(allInquiries.length) +
        (pendingInquiriesCount > 0 ? ' · 💌' + pendingInquiriesCount : '');
      navInquiriesBadge.classList.toggle('pill-alert', pendingInquiriesCount > 0);
    }

    // 필터 적용
    var liveTotal = allLetters.filter(function (l) {
      return l.isLiveOnBeach !== false;
    }).length;
    var archivedTotal = allLetters.filter(function (l) {
      return l.isLiveOnBeach === false;
    }).length;

    var filteredLetters = allLetters.filter(function (item) {
      if (state.letterChannelFilter !== 'all' && item.room !== state.letterChannelFilter) {
        return false;
      }
      if (state.letterStateFilter === 'live' && item.isLiveOnBeach === false) {
        return false;
      }
      if (state.letterStateFilter === 'archived' && item.isLiveOnBeach !== false) {
        return false;
      }
      if (state.letterStateFilter === 'reported' && (Number(item.reportCount) || 0) <= 0) {
        return false;
      }
      if (state.letterStateFilter === 'hidden' && !item.hidden) {
        return false;
      }
      return true;
    });

    setText(
      'letters-summary-text',
      '조회된 쪽지 ' +
        formatNumber(filteredLetters.length) +
        '건 (전체 누적 ' +
        formatNumber(allLetters.length) +
        '건 · 🌊해변 노출 ' +
        formatNumber(liveTotal) +
        '건 · 📚DB 보관 ' +
        formatNumber(archivedTotal) +
        '건 · 🚨신고 ' +
        formatNumber(reportedTotal) +
        '건)'
    );

    if (clearReportedBtn) {
      clearReportedBtn.classList.toggle('hidden', reportedTotal + hiddenTotal <= 0);
    }

    var lettersTbody = document.getElementById('admin-letters-tbody');
    if (lettersTbody) {
      if (filteredLetters.length === 0) {
        lettersTbody.innerHTML =
          '<tr><td colspan="8" class="admin-table-empty">해당 조건의 해변 조개편지(쪽지)가 없습니다.</td></tr>';
      } else {
        lettersTbody.innerHTML = filteredLetters
          .map(function (sh) {
            var rCount = Number(sh.reportCount) || 0;
            var isLive = sh.isLiveOnBeach !== false;
            var rowClass = rCount > 0 ? 'row-reported' : sh.hidden ? 'row-hidden' : '';

            var statusHtml = '';
            if (rCount > 0) {
              var reasons = Array.isArray(sh.reasons)
                ? sh.reasons
                    .map(function (r) {
                      return REPORT_REASON_LABELS[r] || r;
                    })
                    .join(', ')
                : '';
              statusHtml =
                '<span class="kpi-status-pill pill-none">🚨 신고 ' +
                rCount +
                '건' +
                (reasons ? ' (' + escapeHtml(reasons) + ')' : '') +
                '</span>';
            } else if (sh.hidden) {
              statusHtml = '<span class="kpi-status-pill pill-partial">🙈 숨김 중</span>';
            } else if (isLive) {
              statusHtml = '<span class="kpi-status-pill pill-ok">🌊 해변 노출 중</span>';
            } else {
              statusHtml = '<span class="kpi-status-pill pill-partial">📚 DB 영구보관</span>';
            }

            var remainH = Math.max(0, Math.ceil(((Number(sh.expiresAt) || 0) - Date.now()) / 3600000));
            var beachStateText = isLive ? '해변 약 ' + remainH + '시간' : '24h 만료 · 보관됨';
            var likes = Number(sh.likes) || 0;
            var room = String(sh.room || 'island-1');
            var shId = String(sh.id || '');
            var nextHideAction = sh.hidden ? 'unhide' : 'hide';
            var nextHideLabel = sh.hidden ? '숨김해제' : '숨기기';
            var authorName = String(sh.author || '익명');
            var authorKey = String(sh.authorKey || '');
            var authorUid = String(sh.authorUid || '');
            var authorAnonId = String(sh.authorAnonId || '');
            var authorIp = String(sh.authorIp || '');

            return (
              '<tr class="' +
              rowClass +
              '">' +
              '<td>' +
              formatChannelBadge(room) +
              '</td>' +
              '<td>' +
              escapeHtml(formatKstShortTime(sh.createdAt)) +
              '</td>' +
              '<td>' +
              statusHtml +
              '</td>' +
              '<td><strong>' +
              escapeHtml(authorName) +
              '</strong></td>' +
              '<td class="letter-msg-cell">' +
              escapeHtml(sh.message || '') +
              '</td>' +
              '<td class="num">❤️ ' +
              formatNumber(likes) +
              '</td>' +
              '<td class="num">' +
              escapeHtml(beachStateText) +
              '</td>' +
              '<td class="num">' +
              (isLive
                ? '<button type="button" class="tbl-btn js-letter-act" data-action="' +
                  nextHideAction +
                  '" data-id="' +
                  escapeHtml(shId) +
                  '" data-room="' +
                  escapeHtml(room) +
                  '">' +
                  nextHideLabel +
                  '</button> '
                : '') +
              '<button type="button" class="tbl-btn tbl-btn-danger js-letter-act" data-action="delete" data-id="' +
              escapeHtml(shId) +
              '" data-room="' +
              escapeHtml(room) +
              '">영구삭제</button>' +
              (authorKey || authorUid || authorAnonId
                ? ' <button type="button" class="tbl-btn tbl-btn-danger js-ban-btn" data-name="' +
                  escapeHtml(authorName) +
                  '" data-uid="' +
                  escapeHtml(authorUid) +
                  '" data-anon="' +
                  escapeHtml(authorAnonId) +
                  '" data-token="' +
                  escapeHtml(authorKey) +
                  '" data-ip="' +
                  escapeHtml(authorIp) +
                  '" data-reason="' +
                  escapeHtml('불량 조개편지 작성: ' + String(sh.message || '').slice(0, 60)) +
                  '">작성자차단</button>'
                : '') +
              '</td>' +
              '</tr>'
            );
          })
          .join('');

        lettersTbody.querySelectorAll('.js-letter-act').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var act = btn.getAttribute('data-action');
            var id = btn.getAttribute('data-id');
            var room = btn.getAttribute('data-room') || 'island-1';
            if (act === 'delete' && !window.confirm('이 조개편지를 영구 삭제할까요?')) {
              return;
            }
            fetchModerationData(act, { id: id, room: room });
          });
        });
      }
    }

    // 2) 채팅 · 비매너 사용자 신고 접수 내역 렌더링
    setText(
      'user-reports-title',
      '🚨 채팅 · 비매너 사용자 신고 내역 (' +
        formatNumber(userReports.length) +
        '건 · 미처리 ' +
        formatNumber(pendingReportsCount) +
        '건)'
    );
    if (clearUserReportsBtn) {
      clearUserReportsBtn.classList.toggle('hidden', userReports.length === 0);
    }
    var userReportsTbody = document.getElementById('admin-user-reports-tbody');
    if (userReportsTbody) {
      if (userReports.length === 0) {
        userReportsTbody.innerHTML =
          '<tr><td colspan="7" class="admin-table-empty">접수된 채팅·비매너 사용자 신고 내역이 없습니다.</td></tr>';
      } else {
        userReportsTbody.innerHTML = userReports
          .map(function (rep) {
            var repId = String(rep.id || '');
            var room = String(rep.room || 'island-1');
            var spaceLabel = SPACE_LABELS[rep.space] || rep.space || '윤슬 해변';
            var tName = String(rep.targetName || '익명');
            var tUid = String(rep.targetUid || '');
            var tAnon = String(rep.targetAnonId || '');
            var tToken = String(rep.targetToken || '');
            var tIp = String(rep.targetIp || '');
            var tSocketId = String(rep.targetId || '');
            var rName = String(rep.reporterName || '익명');
            var status = String(rep.status || 'pending');
            var repText = String(rep.reportedText || '(대화 내용 없음)');
            var recentChats = String(rep.recentChats || '');

            var rowClass = status === 'pending' ? 'row-reported' : status === 'banned' ? 'row-hidden' : '';
            var statusBadge = '';
            if (status === 'banned' || rep.isBanned) {
              statusBadge = '<span class="kpi-status-pill pill-none">🚫 영구차단됨</span>';
            } else if (status === 'kicked') {
              statusBadge = '<span class="kpi-status-pill pill-partial">⚡ 강퇴 완료</span>';
            } else {
              statusBadge = '<span class="kpi-status-pill pill-alert">🚨 조치 대기</span>';
            }

            var targetSubInfo = [];
            if (tUid) targetSubInfo.push('회원: ' + tUid.slice(0, 16));
            else if (tAnon) targetSubInfo.push('익명: ' + tAnon.slice(0, 12));
            else if (tToken) targetSubInfo.push('토큰: ' + tToken.slice(0, 8));

            var chatHtml =
              '<div><strong>' +
              escapeHtml(repText) +
              '</strong></div>' +
              (recentChats && recentChats !== repText
                ? '<div class="sub-dim" style="margin-top:3px;">최근 대화: ' +
                  escapeHtml(recentChats) +
                  '</div>'
                : '');

            return (
              '<tr class="' +
              rowClass +
              '">' +
              '<td>' +
              escapeHtml(formatKstShortTime(rep.createdAt)) +
              '</td>' +
              '<td>' +
              formatChannelBadge(room) +
              '<div class="sub-dim" style="margin-top:2px;">' +
              escapeHtml(spaceLabel) +
              '</div></td>' +
              '<td><strong>' +
              escapeHtml(tName) +
              '</strong>' +
              (targetSubInfo.length > 0
                ? '<div class="sub-dim"><code>' + escapeHtml(targetSubInfo.join(' · ')) + '</code></div>'
                : '') +
              '</td>' +
              '<td class="letter-msg-cell">' +
              chatHtml +
              '</td>' +
              '<td>' +
              escapeHtml(rName) +
              '</td>' +
              '<td>' +
              statusBadge +
              '</td>' +
              '<td class="num">' +
              '<button type="button" class="tbl-btn js-kick-btn" data-id="' +
              escapeHtml(tSocketId) +
              '" data-token="' +
              escapeHtml(tToken) +
              '" data-uid="' +
              escapeHtml(tUid) +
              '" data-anon="' +
              escapeHtml(tAnon) +
              '" data-ip="' +
              escapeHtml(tIp) +
              '" data-name="' +
              escapeHtml(tName) +
              '" data-report-id="' +
              escapeHtml(repId) +
              '">즉시강퇴</button> ' +
              '<button type="button" class="tbl-btn tbl-btn-danger js-ban-btn" data-id="' +
              escapeHtml(tSocketId) +
              '" data-token="' +
              escapeHtml(tToken) +
              '" data-uid="' +
              escapeHtml(tUid) +
              '" data-anon="' +
              escapeHtml(tAnon) +
              '" data-ip="' +
              escapeHtml(tIp) +
              '" data-name="' +
              escapeHtml(tName) +
              '" data-report-id="' +
              escapeHtml(repId) +
              '" data-reason="' +
              escapeHtml('신고된 채팅: ' + repText.slice(0, 80)) +
              '">영구차단</button> ' +
              '<button type="button" class="tbl-btn js-del-report-btn" data-report-id="' +
              escapeHtml(repId) +
              '">삭제</button>' +
              '</td>' +
              '</tr>'
            );
          })
          .join('');
      }
    }

    // 3) 실시간 접속 다이버 및 강퇴·영구차단 테이블 렌더링
    setText('kick-live-title', '🟢 현재 실시간 접속 다이버 (' + formatNumber(onlinePeers.length) + '명)');
    var livePeersTbody = document.getElementById('admin-live-peers-tbody');
    if (livePeersTbody) {
      if (onlinePeers.length === 0) {
        livePeersTbody.innerHTML =
          '<tr><td colspan="7" class="admin-table-empty">현재 접속 중인 다이버가 없습니다.</td></tr>';
      } else {
        livePeersTbody.innerHTML = onlinePeers
          .map(function (p) {
            var pName = String(p.name || '윤슬다이버');
            var pId = String(p.id || '');
            var pToken = String(p.visitToken || '');
            var pTokenFull = String(p.visitTokenFull || pToken);
            var pUid = String(p.userId || '');
            var pAnon = String(p.anonymousId || '');
            var pIp = String(p.ipKey || '');
            var pLastChat = String(p.lastChatText || '');
            var pRoom = String(p.room || 'island-1');
            var pSpace = formatSpaceLabel(p.space, pName);
            var pLastAction = String(p.lastAction || '');
            var pActivitySummary = String(p.activitySummary || '');
            var memBadge = p.member
              ? '<span class="tag-member">회원</span>'
              : '<span class="tag-guest">비회원</span>';

            return (
              '<tr>' +
              '<td>' +
              formatChannelBadge(pRoom) +
              '</td>' +
              '<td><strong>' +
              escapeHtml(pName) +
              '</strong></td>' +
              '<td>' +
              memBadge +
              '</td>' +
              '<td class="letter-msg-cell">' +
              '<div style="margin-bottom:4px;"><span class="kpi-status-pill pill-ok">' +
              escapeHtml(pSpace) +
              '</span></div>' +
              (pLastAction
                ? formatLastActionHtml(pLastAction, { hideSpacePrefix: true, prefixBadge: '현재' })
                : '') +
              (pActivitySummary
                ? formatActivitySummaryHtml(pActivitySummary)
                : '') +
              '</td>' +
              '<td class="letter-msg-cell">' +
              (pLastChat ? escapeHtml(pLastChat) : '<span class="sub-dim">-</span>') +
              '</td>' +
              '<td><code>' +
              escapeHtml(pToken || '-') +
              '</code></td>' +
              '<td class="num">' +
              '<button type="button" class="tbl-btn js-kick-btn" data-id="' +
              escapeHtml(pId) +
              '" data-token="' +
              escapeHtml(pTokenFull) +
              '" data-uid="' +
              escapeHtml(pUid) +
              '" data-anon="' +
              escapeHtml(pAnon) +
              '" data-ip="' +
              escapeHtml(pIp) +
              '" data-name="' +
              escapeHtml(pName) +
              '">강퇴</button> ' +
              '<button type="button" class="tbl-btn tbl-btn-danger js-ban-btn" data-id="' +
              escapeHtml(pId) +
              '" data-token="' +
              escapeHtml(pTokenFull) +
              '" data-uid="' +
              escapeHtml(pUid) +
              '" data-anon="' +
              escapeHtml(pAnon) +
              '" data-ip="' +
              escapeHtml(pIp) +
              '" data-name="' +
              escapeHtml(pName) +
              '" data-reason="' +
              escapeHtml(pLastChat ? '실시간 접속자 차단 (대화: ' + pLastChat + ')' : '운영자 실시간 영구차단') +
              '">영구차단</button>' +
              '</td>' +
              '</tr>'
            );
          })
          .join('');
      }
    }

    // 4) 최근 방문 다이버 50건 렌더링
    var recentVisitors = Array.isArray(modData.recentVisitors) ? modData.recentVisitors : [];
    var recentTbody = document.getElementById('admin-recent-visitors-tbody');
    if (recentTbody) {
      if (recentVisitors.length === 0) {
        recentTbody.innerHTML =
          '<tr><td colspan="7" class="admin-table-empty">집계된 최근 방문 기록이 없습니다.</td></tr>';
      } else {
        recentTbody.innerHTML = recentVisitors
          .map(function (v) {
            var vName = String(v.nickname || '바다 여행자');
            var vToken = String(v.visitToken || '');
            var vTokenFull = String(v.visitTokenFull || vToken);
            var vUid = String(v.userId || '');
            var vAnon = String(v.anonymousId || '');
            var memBadge = v.isMember
              ? '<span class="tag-member">회원</span>'
              : '<span class="tag-guest">비회원</span>';
            var stateBadge = v.isOnline
              ? '<span class="tag-online">● 접속중</span>'
              : '<span class="sub-dim">오프라인</span>';
            var actBtnsHtml =
              (v.isOnline
                ? '<button type="button" class="tbl-btn js-kick-btn" data-id="" data-token="' +
                  escapeHtml(vTokenFull) +
                  '" data-uid="' +
                  escapeHtml(vUid) +
                  '" data-anon="' +
                  escapeHtml(vAnon) +
                  '" data-name="' +
                  escapeHtml(vName) +
                  '">강퇴</button> '
                : '') +
              '<button type="button" class="tbl-btn tbl-btn-danger js-ban-btn" data-id="" data-token="' +
              escapeHtml(vTokenFull) +
              '" data-uid="' +
              escapeHtml(vUid) +
              '" data-anon="' +
              escapeHtml(vAnon) +
              '" data-name="' +
              escapeHtml(vName) +
              '" data-reason="최근 방문 기록에서 운영자 영구차단">영구차단</button>';

            var vSessionCount = Math.max(1, Number(v.sessionCount) || 1);
            var actCellHtml =
              formatLastActionHtml(v.lastAction, { prefixBadge: v.isOnline ? '현재' : '이탈 직전' }) +
              formatActivitySummaryHtml(v.activitySummary);
            return (
              '<tr>' +
              '<td>' +
              escapeHtml(formatKstShortTime(v.lastSeenAt)) +
              '</td>' +
              '<td><strong>' +
              escapeHtml(vName) +
              '</strong>' +
              formatDeviceEnvTag(v.deviceEnv, v.loadMs) +
              '</td>' +
              '<td>' +
              memBadge +
              '</td>' +
              '<td>' +
              stateBadge +
              '</td>' +
              '<td class="num">' +
              formatDurationKo(v.staySec) +
              ' <span class="sub-dim">(' +
              formatNumber(vSessionCount) +
              '회)</span></td>' +
              '<td class="letter-msg-cell">' +
              actCellHtml +
              '</td>' +
              '<td class="num">' +
              actBtnsHtml +
              '</td>' +
              '</tr>'
            );
          })
          .join('');
      }
    }

    // 5) 영구 차단(블랙리스트) 목록 렌더링
    setText('banned-users-title', '🚫 영구 차단(블랙리스트) 목록 (' + formatNumber(bannedUsers.length) + '명)');
    var bannedTbody = document.getElementById('admin-banned-users-tbody');
    if (bannedTbody) {
      if (bannedUsers.length === 0) {
        bannedTbody.innerHTML =
          '<tr><td colspan="5" class="admin-table-empty">현재 영구 차단된 사용자가 없습니다.</td></tr>';
      } else {
        bannedTbody.innerHTML = bannedUsers
          .map(function (b) {
            var banId = String(b.banId || '');
            var bName = String(b.nickname || '차단 대상');
            var bReason = String(b.reason || '운영 정책 위반');
            var idParts = [];
            if (b.userId) idParts.push('회원ID: ' + b.userId);
            if (b.anonymousId) idParts.push('기기ID: ' + b.anonymousId.slice(0, 16));
            if (b.visitToken) idParts.push('토큰: ' + b.visitToken.slice(0, 12));
            if (b.ipKey && b.ipKey !== 'unknown') idParts.push('IP: ' + b.ipKey);

            return (
              '<tr>' +
              '<td>' +
              escapeHtml(formatKstShortTime(b.createdAt)) +
              '</td>' +
              '<td><strong>' +
              escapeHtml(bName) +
              '</strong></td>' +
              '<td><code>' +
              escapeHtml(idParts.join(' / ') || '-') +
              '</code></td>' +
              '<td class="letter-msg-cell">' +
              escapeHtml(bReason) +
              '</td>' +
              '<td class="num">' +
              '<button type="button" class="tbl-btn js-unban-btn" data-ban-id="' +
              escapeHtml(banId) +
              '" data-name="' +
              escapeHtml(bName) +
              '">차단 해제</button>' +
              '</td>' +
              '</tr>'
            );
          })
          .join('');
      }
    }

    // 강퇴 버튼 이벤트 바인딩
    document.querySelectorAll('.js-kick-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kickId = btn.getAttribute('data-id') || '';
        var kickToken = btn.getAttribute('data-token') || '';
        var kickUid = btn.getAttribute('data-uid') || '';
        var kickAnon = btn.getAttribute('data-anon') || '';
        var kickIp = btn.getAttribute('data-ip') || '';
        var kickName = btn.getAttribute('data-name') || '다이버';
        var reportId = btn.getAttribute('data-report-id') || '';
        if (!window.confirm('[' + kickName + '] 다이버를 즉시 강퇴할까요?')) {
          return;
        }
        fetchModerationData('kick', {
          id: kickId,
          visitToken: kickToken,
          userId: kickUid,
          anonymousId: kickAnon,
          ipKey: kickIp,
          name: kickName,
          reportId: reportId
        });
      });
    });

    // 영구차단 버튼 이벤트 바인딩
    document.querySelectorAll('.js-ban-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var banSocketId = btn.getAttribute('data-id') || '';
        var banToken = btn.getAttribute('data-token') || '';
        var banUid = btn.getAttribute('data-uid') || '';
        var banAnon = btn.getAttribute('data-anon') || '';
        var banIp = btn.getAttribute('data-ip') || '';
        var banName = btn.getAttribute('data-name') || '다이버';
        var reportId = btn.getAttribute('data-report-id') || '';
        var defaultReason = btn.getAttribute('data-reason') || '비매너 채팅/행위 신고 처리';
        var inputReason = window.prompt(
          '[' +
            banName +
            '] 사용자를 영구 차단(블랙리스트 등록 및 즉시 강퇴)합니다.\n차단 사유를 확인하거나 입력해 주세요:',
          defaultReason
        );
        if (inputReason === null) {
          return;
        }
        fetchModerationData('ban_user', {
          id: banSocketId,
          visitToken: banToken,
          userId: banUid,
          anonymousId: banAnon,
          ipKey: banIp,
          name: banName,
          reportId: reportId,
          reason: String(inputReason || defaultReason).trim()
        });
      });
    });

    // 차단 해제 버튼 이벤트 바인딩
    document.querySelectorAll('.js-unban-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var banId = btn.getAttribute('data-ban-id') || '';
        var bName = btn.getAttribute('data-name') || '사용자';
        if (!banId) return;
        if (!window.confirm('[' + bName + '] 사용자의 영구 차단을 해제할까요?')) {
          return;
        }
        fetchModerationData('unban_user', { banId: banId });
      });
    });

    // 개별 신고 내역 삭제 버튼 이벤트 바인딩
    document.querySelectorAll('.js-del-report-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var repId = btn.getAttribute('data-report-id') || '';
        if (!repId) return;
        fetchModerationData('delete_report', { reportId: repId });
      });
    });

    // 6) 문의 · 건의사항 목록 렌더링
    var filteredInquiries = allInquiries.filter(function (inq) {
      if (!inq) return false;
      if (state.inquiryStatusFilter !== 'all' && inq.status !== state.inquiryStatusFilter) {
        return false;
      }
      if (state.inquiryCategoryFilter !== 'all' && inq.category !== state.inquiryCategoryFilter) {
        return false;
      }
      return true;
    });

    setText(
      'inquiries-summary-text',
      '조회된 문의 ' +
        formatNumber(filteredInquiries.length) +
        '건 (전체 ' +
        formatNumber(allInquiries.length) +
        '건 · ⏳미확인 ' +
        formatNumber(pendingInquiriesCount) +
        '건 · ✅확인완료 ' +
        formatNumber(resolvedInquiriesCount) +
        '건)'
    );

    if (clearResolvedInquiriesBtn) {
      clearResolvedInquiriesBtn.classList.toggle('hidden', resolvedInquiriesCount <= 0);
    }
    if (clearAllInquiriesBtn) {
      clearAllInquiriesBtn.classList.toggle('hidden', allInquiries.length <= 0);
    }

    var inquiriesTbody = document.getElementById('admin-inquiries-tbody');
    if (inquiriesTbody) {
      if (filteredInquiries.length === 0) {
        inquiriesTbody.innerHTML =
          '<tr><td colspan="6" class="admin-table-empty">해당 조건의 문의 · 건의사항이 없습니다.</td></tr>';
      } else {
        inquiriesTbody.innerHTML = filteredInquiries
          .map(function (inq) {
            var inqId = String(inq.id || '');
            var cat = String(inq.category || '건의사항');
            var authorName = String(inq.authorName || '윤슬다이버');
            var userId = String(inq.userId || '');
            var anonId = String(inq.anonymousId || '');
            var room = String(inq.room || 'island-1');
            var content = String(inq.content || '');
            var isPending = inq.status === 'pending';
            var rowClass = isPending ? 'row-reported' : '';

            var catIcon = cat.indexOf('버그') >= 0 ? '🐛 ' : cat.indexOf('기타') >= 0 ? '💬 ' : '💡 ';
            var catBadge =
              '<span class="kpi-status-pill ' +
              (cat.indexOf('버그') >= 0 ? 'pill-partial' : 'pill-ok') +
              '">' +
              catIcon +
              escapeHtml(cat) +
              '</span>';

            var memBadge = userId
              ? '<span class="tag-member">회원</span>'
              : '<span class="tag-guest">비회원</span>';

            var idSub = userId
              ? 'ID: ' + userId.slice(0, 14)
              : anonId
                ? '기기: ' + anonId.slice(0, 12)
                : '';

            var statusBadge = isPending
              ? '<span class="kpi-status-pill pill-alert">⏳ 미확인</span>'
              : '<span class="kpi-status-pill pill-ok">✅ 확인완료</span>';

            var nextStatus = isPending ? 'resolved' : 'pending';
            var toggleLabel = isPending ? '확인완료' : '미확인으로';

            return (
              '<tr class="' +
              rowClass +
              '">' +
              '<td>' +
              escapeHtml(formatKstShortTime(inq.createdAt)) +
              '</td>' +
              '<td>' +
              catBadge +
              '</td>' +
              '<td><div><strong>' +
              escapeHtml(authorName) +
              '</strong> ' +
              memBadge +
              '</div><div class="sub-dim" style="margin-top:3px;">' +
              formatChannelBadge(room) +
              (idSub ? ' <code>' + escapeHtml(idSub) + '</code>' : '') +
              '</div></td>' +
              '<td class="letter-msg-cell" style="white-space:pre-wrap;word-break:break-word;line-height:1.55;">' +
              escapeHtml(content) +
              '</td>' +
              '<td>' +
              statusBadge +
              '</td>' +
              '<td class="num">' +
              '<button type="button" class="tbl-btn js-inquiry-status-btn" data-id="' +
              escapeHtml(inqId) +
              '" data-status="' +
              escapeHtml(nextStatus) +
              '">' +
              toggleLabel +
              '</button> ' +
              '<button type="button" class="tbl-btn tbl-btn-danger js-inquiry-del-btn" data-id="' +
              escapeHtml(inqId) +
              '">삭제</button>' +
              '</td>' +
              '</tr>'
            );
          })
          .join('');

        inquiriesTbody.querySelectorAll('.js-inquiry-status-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id') || '';
            var nextSt = btn.getAttribute('data-status') || 'resolved';
            if (!id) return;
            fetchModerationData('resolve_inquiry', { inquiryId: id, status: nextSt });
          });
        });

        inquiriesTbody.querySelectorAll('.js-inquiry-del-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id') || '';
            if (!id) return;
            if (!window.confirm('이 문의 · 건의사항을 삭제할까요?')) return;
            fetchModerationData('delete_inquiry', { inquiryId: id });
          });
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // API 통신 함수
  // -------------------------------------------------------------------------
  function fetchAnalytics(rangeKey, customPassword, isInitialLogin) {
    var pw = String(customPassword !== undefined ? customPassword : state.password).trim();
    if (!pw) {
      showAuthGateView('운영자 비밀번호를 입력해 주세요.');
      return Promise.resolve(false);
    }

    state.loading = true;
    if (authSubmitBtn) {
      authSubmitBtn.disabled = true;
      authSubmitBtn.textContent = '인증 및 데이터 불러오는 중...';
    }
    if (refreshBtn) refreshBtn.disabled = true;

    var targetRange = rangeKey || state.currentRange || 'today';
    var url = DEV_ANALYTICS_API + '?range=' + encodeURIComponent(targetRange);

    return fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + pw
      }
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return { ok: false, error: '서버 응답을 해석하지 못했어요.' };
          })
          .then(function (body) {
            return { status: res.status, body: body };
          });
      })
      .then(function (result) {
        state.loading = false;
        if (authSubmitBtn) {
          authSubmitBtn.disabled = false;
          authSubmitBtn.textContent = '관리자 인증 및 입장';
        }
        if (refreshBtn) refreshBtn.disabled = false;

        var status = result.status;
        var body = result.body || {};

        if (status === 401 || status === 403 || status === 429) {
          showAuthGateView(body.error || '운영자 인증에 실패했어요.');
          return false;
        }

        if (!body.ok) {
          if (isInitialLogin) {
            showAuthGateView(body.error || '데이터 조회 중 오류가 발생했어요.');
          } else {
            setStatusBanner(body.error || '데이터 조회 중 오류가 발생했어요.', true);
          }
          return false;
        }

        state.password = pw;
        state.authenticated = true;
        state.currentRange = (body.range && body.range.key) || targetRange;
        state.analyticsData = body;

        try {
          sessionStorage.setItem(SESSION_STORAGE_KEY, pw);
          sessionStorage.setItem('mulseom_admin_pw', pw);
          sessionStorage.setItem('mulseom_dev_gate_ok', '1');
        } catch (e) {}

        showDashboardView();
        updateRangeTabUI(state.currentRange);
        setStatusBanner('', false);
        renderAnalytics(body);

        // 첫 로그인 시 쪽지/접속자 건수 배지도 백그라운드로 함께 갱신
        if (isInitialLogin) {
          fetchModerationData('list', {}, true);
        }
        return true;
      })
      .catch(function () {
        state.loading = false;
        if (authSubmitBtn) {
          authSubmitBtn.disabled = false;
          authSubmitBtn.textContent = '관리자 인증 및 입장';
        }
        if (refreshBtn) refreshBtn.disabled = false;

        var msg = '개발계 관리자 서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
        if (isInitialLogin) {
          showAuthGateView(msg);
        } else {
          setStatusBanner(msg, true);
        }
        return false;
      });
  }

  function fetchModerationData(action, extraPayload, silent) {
    if (!state.password) return Promise.resolve(false);
    var act = action || 'list';
    if (!silent) {
      if (refreshBtn) refreshBtn.disabled = true;
    }

    var payload = Object.assign({ action: act, room: 'all' }, extraPayload || {});
    return fetch(DEV_MODERATION_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: 'Bearer ' + state.password
      },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return { ok: false, error: '응답 파싱 실패' };
          })
          .then(function (body) {
            return { status: res.status, body: body };
          });
      })
      .then(function (result) {
        if (refreshBtn) refreshBtn.disabled = false;
        var body = result.body || {};
        if (!body.ok) {
          if (!silent) {
            setStatusBanner(body.error || '요청을 처리하지 못했어요.', true);
          }
          return false;
        }
        state.moderationData = body;
        renderModerationViews(body);

        var actionMessages = {
          hide: '선택한 쪽지를 숨김 처리했어요.',
          unhide: '선택한 쪽지의 숨김을 해제했어요.',
          delete: '선택한 쪽지를 영구 삭제했어요.',
          clear_reported: '신고·숨김 처리된 쪽지를 일괄 삭제했어요.',
          kick: '선택한 다이버를 즉시 강퇴했어요.',
          ban_user: '선택한 사용자를 영구 차단(블랙리스트 등록 및 강제 퇴장)했어요.',
          unban_user: '선택한 사용자의 영구 차단을 해제했어요.',
          delete_report: '선택한 신고 내역을 삭제했어요.',
          clear_reports: '신고 내역을 모두 비웠어요.',
          resolve_inquiry: '문의 확인 상태를 변경했어요.',
          delete_inquiry: '선택한 문의 내역을 삭제했어요.',
          clear_inquiries: '문의 내역을 정리했어요.'
        };
        if (actionMessages[act]) {
          setStatusBanner('✅ ' + actionMessages[act], false);
        } else if (!silent) {
          setStatusBanner('', false);
        }
        return true;
      })
      .catch(function () {
        if (refreshBtn) refreshBtn.disabled = false;
        if (!silent) {
          setStatusBanner('운영계 관리 서버 통신 중 오류가 발생했어요.', true);
        }
        return false;
      });
  }

  // -------------------------------------------------------------------------
  // 이벤트 바인딩
  // -------------------------------------------------------------------------
  if (authForm) {
    authForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.loading) return;
      var pw = authPwInput ? String(authPwInput.value || '').trim() : '';
      if (!pw) {
        showAuthGateView('운영자 비밀번호를 입력해 주세요.');
        return;
      }
      fetchAnalytics(state.currentRange, pw, true);
    });
  }

  navBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!state.authenticated) return;
      var targetMenu = btn.getAttribute('data-menu') || 'analytics';
      switchMenu(targetMenu);
    });
  });

  rangeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!state.authenticated || state.loading) return;
      var nextRange = btn.getAttribute('data-range') || 'today';
      state.currentRange = nextRange;
      updateRangeTabUI(nextRange);
      fetchAnalytics(nextRange, state.password, false);
    });
  });

  if (operatorExcludeChk) {
    try {
      var savedOpFlag = localStorage.getItem('mulseom_is_admin_account');
      if (savedOpFlag === null) {
        localStorage.setItem('mulseom_is_admin_account', '1');
        operatorExcludeChk.checked = true;
      } else {
        operatorExcludeChk.checked = savedOpFlag === '1';
      }
    } catch (e) {}
    operatorExcludeChk.addEventListener('change', function () {
      try {
        if (operatorExcludeChk.checked) {
          localStorage.setItem('mulseom_is_admin_account', '1');
          sessionStorage.setItem('mulseom_is_admin_account', '1');
          setStatusBanner('✅ 이 브라우저에서의 게임 접속은 운영자 계정(is_admin=1)으로 분류되어 일반 방문자 통계에서 제외됩니다.', false);
        } else {
          localStorage.setItem('mulseom_is_admin_account', '0');
          sessionStorage.removeItem('mulseom_is_admin_account');
          setStatusBanner('ℹ️ 이 브라우저의 운영자 통계 제외 설정을 해제했습니다. (일반 이용자로 집계됨)', false);
        }
      } catch (e) {}
    });
  }

  if (lettersChannelSelect) {
    lettersChannelSelect.addEventListener('change', function () {
      state.letterChannelFilter = lettersChannelSelect.value || 'all';
      if (state.moderationData) renderModerationViews(state.moderationData);
    });
  }

  if (lettersStateSelect) {
    lettersStateSelect.addEventListener('change', function () {
      state.letterStateFilter = lettersStateSelect.value || 'all';
      if (state.moderationData) renderModerationViews(state.moderationData);
    });
  }

  if (clearReportedBtn) {
    clearReportedBtn.addEventListener('click', function () {
      if (!window.confirm('신고되었거나 숨김 처리된 쪽지를 모두 영구 삭제할까요?')) {
        return;
      }
      fetchModerationData('clear_reported', { room: state.letterChannelFilter });
    });
  }

  if (clearUserReportsBtn) {
    clearUserReportsBtn.addEventListener('click', function () {
      if (!window.confirm('접수된 채팅·비매너 사용자 신고 내역을 모두 비울까요?')) {
        return;
      }
      fetchModerationData('clear_reports', {});
    });
  }

  if (inquiriesStatusSelect) {
    inquiriesStatusSelect.addEventListener('change', function () {
      state.inquiryStatusFilter = inquiriesStatusSelect.value || 'all';
      if (state.moderationData) renderModerationViews(state.moderationData);
    });
  }

  if (inquiriesCategorySelect) {
    inquiriesCategorySelect.addEventListener('change', function () {
      state.inquiryCategoryFilter = inquiriesCategorySelect.value || 'all';
      if (state.moderationData) renderModerationViews(state.moderationData);
    });
  }

  if (clearResolvedInquiriesBtn) {
    clearResolvedInquiriesBtn.addEventListener('click', function () {
      if (!window.confirm('확인완료 처리된 문의 내역을 모두 삭제할까요?')) {
        return;
      }
      fetchModerationData('clear_inquiries', { scope: 'resolved' });
    });
  }

  if (clearAllInquiriesBtn) {
    clearAllInquiriesBtn.addEventListener('click', function () {
      if (!window.confirm('접수된 모든 문의 · 건의사항 내역을 비울까요?')) {
        return;
      }
      fetchModerationData('clear_inquiries', { scope: 'all' });
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', function () {
      if (!state.authenticated || state.loading) return;
      fetchAnalytics(state.currentRange, state.password, false);
      fetchModerationData('list', {}, false);
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', function () {
      showAuthGateView('');
    });
  }

  try {
    var savedPw =
      sessionStorage.getItem(SESSION_STORAGE_KEY) ||
      sessionStorage.getItem('mulseom_admin_pw') ||
      '';
    if (savedPw && savedPw.trim()) {
      fetchAnalytics('today', savedPw.trim(), true);
    }
  } catch (e) {}
})();
