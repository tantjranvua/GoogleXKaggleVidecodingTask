/**
 * BigQuery Release Notes Explorer - Application Logic
 * Implements filtering, search, bookmarks, statistics dashboard, SVG charts, 
 * detail drawer, export actions, and light/dark theme toggle.
 */

document.addEventListener('DOMContentLoaded', () => {
    // App State
    let state = {
        allEntries: [],        // Raw entries from API
        filteredEntries: [],   // Entries after filtering and search
        bookmarks: [],         // Array of entry IDs that are bookmarked
        activeCategory: 'all', // Current category filter
        searchQuery: '',       // Current search text
        sortOrder: 'newest',   // Current sort: 'newest' | 'oldest'
        currentView: 'dashboard', // 'dashboard' | 'bookmarks' | 'stats'
        theme: 'dark'          // 'dark' | 'light'
    };

    // DOM Elements
    const feedContainer = document.getElementById('feed-container');
    const loadingState = document.getElementById('feed-loading');
    const emptyState = document.getElementById('feed-empty');
    const visibleCountLabel = document.getElementById('visible-entries-count');
    const feedTitle = document.getElementById('feed-title');
    
    // Search & Actions Elements
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const sortOrderSelect = document.getElementById('sort-order-select');
    const categoryChips = document.getElementById('category-chips');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');
    
    // Stats Elements
    const lastUpdatedLabel = document.getElementById('sync-status');
    const totalDatesStat = document.getElementById('stat-total-dates');
    const totalNotesStat = document.getElementById('stat-total-notes');
    const featuresCountStat = document.getElementById('stat-features-count');
    const issuesCountStat = document.getElementById('stat-issues-count');
    
    // Navigation Elements
    const navDashboard = document.getElementById('nav-dashboard');
    const navBookmarks = document.getElementById('nav-bookmarks');
    const navStats = document.getElementById('nav-stats');
    const bookmarkBadge = document.getElementById('bookmark-badge');
    
    // Sidebar Footer / Settings
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    const analyticsPanel = document.getElementById('analytics-panel');
    
    // Drawer Elements
    const detailsDrawer = document.getElementById('details-drawer');
    const drawerOverlay = document.getElementById('drawer-overlay');
    const drawerCloseBtn = document.getElementById('drawer-close-btn');
    const drawerDate = document.getElementById('drawer-date');
    const drawerTitle = document.getElementById('drawer-title');
    const drawerBody = document.getElementById('drawer-body');
    const drawerBookmarkBtn = document.getElementById('drawer-bookmark-btn');
    const drawerCopyBtn = document.getElementById('drawer-copy-btn');
    const drawerLinkBtn = document.getElementById('drawer-link-btn');
    const drawerShareLinkedinBtn = document.getElementById('drawer-share-linkedin-btn');
    
    // Export Elements
    const exportDropdownBtn = document.getElementById('export-dropdown-btn');
    const exportMenu = document.getElementById('export-menu');
    const exportJsonLink = document.getElementById('export-json');
    const exportCsvLink = document.getElementById('export-csv');

    // Drawer Active ID Tracker
    let activeDrawerEntry = null;

    /* ==========================================================================
       Initialization
       ========================================================================== */
    function init() {
        loadBookmarks();
        loadTheme();
        registerEventListeners();
        fetchFeed();
    }

    /* ==========================================================================
       API / Fetching Logic
       ========================================================================== */
    function fetchFeed(forceRefresh = false) {
        setLoading(true);
        const url = forceRefresh ? '/api/refresh' : '/api/releases';
        
        if (forceRefresh) {
            refreshIcon.classList.add('spin-animation');
        }

        fetch(url)
            .then(response => {
                if (!response.ok) {
                    throw new Error('Network response was not ok');
                }
                return response.json();
            })
            .then(data => {
                if (data.success) {
                    state.allEntries = data.entries;
                    updateDashboardStats(data);
                    applyFiltersAndRender();
                } else {
                    showErrorState(data.error || 'Failed to fetch release notes.');
                }
            })
            .catch(error => {
                console.error('Error fetching release notes:', error);
                showErrorState('Error connecting to the backend server. Make sure Flask is running.');
            })
            .finally(() => {
                setLoading(false);
                if (forceRefresh) {
                    refreshIcon.classList.remove('spin-animation');
                }
            });
    }

    function setLoading(isLoading) {
        if (isLoading) {
            feedContainer.style.display = 'none';
            emptyState.style.display = 'none';
            loadingState.style.display = 'flex';
        } else {
            loadingState.style.display = 'none';
        }
    }

    function showErrorState(message) {
        loadingState.style.display = 'none';
        feedContainer.style.display = 'none';
        emptyState.style.display = 'flex';
        emptyState.querySelector('h3').textContent = 'An Error Occurred';
        emptyState.querySelector('p').textContent = message;
    }

    /* ==========================================================================
       Theme Logic
       ========================================================================== */
    function loadTheme() {
        const savedTheme = localStorage.getItem('bq-theme') || 'dark';
        state.theme = savedTheme;
        document.documentElement.setAttribute('data-theme', savedTheme);
        updateThemeUI();
    }

    function toggleTheme() {
        const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
        state.theme = nextTheme;
        document.documentElement.setAttribute('data-theme', nextTheme);
        localStorage.setItem('bq-theme', nextTheme);
        updateThemeUI();
        // Re-draw SVG chart to update colors for the theme if analytics is open
        if (state.currentView === 'stats') {
            renderSvgChart();
        }
    }

    function updateThemeUI() {
        if (state.theme === 'dark') {
            themeToggleBtn.querySelector('i').className = 'fa-solid fa-sun';
            themeToggleBtn.querySelector('span').textContent = 'Light Mode';
        } else {
            themeToggleBtn.querySelector('i').className = 'fa-solid fa-moon';
            themeToggleBtn.querySelector('span').textContent = 'Dark Mode';
        }
    }

    /* ==========================================================================
       Bookmarks Local Storage Logic
       ========================================================================== */
    function loadBookmarks() {
        try {
            const saved = localStorage.getItem('bq-bookmarks');
            state.bookmarks = saved ? JSON.parse(saved) : [];
        } catch (e) {
            console.error('Failed to parse bookmarks from localStorage', e);
            state.bookmarks = [];
        }
        updateBookmarkBadge();
    }

    function saveBookmarks() {
        localStorage.setItem('bq-bookmarks', JSON.stringify(state.bookmarks));
        updateBookmarkBadge();
    }

    function toggleBookmark(entryId) {
        const index = state.bookmarks.indexOf(entryId);
        if (index === -1) {
            state.bookmarks.push(entryId);
        } else {
            state.bookmarks.splice(index, 1);
        }
        saveBookmarks();
        
        // Update current views
        if (state.currentView === 'bookmarks') {
            applyFiltersAndRender();
        } else {
            // Re-render only the affected card bookmark icon
            const cards = document.querySelectorAll(`[data-entry-id="${entryId}"] .bookmark-card-btn`);
            cards.forEach(btn => {
                const isBookmarked = state.bookmarks.includes(entryId);
                btn.className = `bookmark-card-btn btn-icon ${isBookmarked ? 'bookmarked' : ''}`;
                btn.querySelector('i').className = isBookmarked ? 'fa-solid fa-bookmark' : 'fa-regular fa-bookmark';
            });
        }

        // Update drawer button if currently viewing it
        if (activeDrawerEntry && activeDrawerEntry.id === entryId) {
            updateDrawerBookmarkBtnState();
        }
    }

    function updateBookmarkBadge() {
        bookmarkBadge.textContent = state.bookmarks.length;
        if (state.bookmarks.length > 0) {
            bookmarkBadge.style.display = 'inline-block';
        } else {
            bookmarkBadge.style.display = 'none';
        }
    }

    /* ==========================================================================
       Statistics & Dashboard Summary Logic
       ========================================================================== */
    function updateDashboardStats(data) {
        // Formatted timestamp
        if (data.fetched_at) {
            const date = new Date(data.fetched_at);
            lastUpdatedLabel.innerHTML = `<i class="fa-solid fa-clock"></i> Last updated: ${date.toLocaleTimeString()} (${date.toLocaleDateString()})`;
        }

        // Count totals
        totalDatesStat.textContent = data.entries_count;

        let totalNotes = 0;
        let features = 0;
        let issues = 0;

        data.entries.forEach(entry => {
            entry.notes.forEach(note => {
                totalNotes++;
                const noteType = note.type.toLowerCase();
                if (noteType.includes('feature')) {
                    features++;
                } else if (noteType.includes('issue') || noteType.includes('bug') || noteType.includes('fix')) {
                    issues++;
                }
            });
        });

        totalNotesStat.textContent = totalNotes;
        featuresCountStat.textContent = features;
        issuesCountStat.textContent = issues;
    }

    /* ==========================================================================
       Filtering & Sorting Engine
       ========================================================================== */
    function applyFiltersAndRender() {
        let entries = [...state.allEntries];

        // 1. Navigation View Filtering (Dashboard vs Bookmarks)
        if (state.currentView === 'bookmarks') {
            entries = entries.filter(e => state.bookmarks.includes(e.id));
            feedTitle.textContent = "Bookmarked Releases";
        } else {
            feedTitle.textContent = "All Release Notes";
        }

        // 2. Search Query and Category Filtering
        let matchedEntries = [];

        entries.forEach(entry => {
            // Filter individual note items within each entry date
            const filteredNotes = entry.notes.filter(note => {
                // Category filtering
                const matchesCategory = (state.activeCategory === 'all' || 
                    note.type.toLowerCase() === state.activeCategory.toLowerCase());

                if (!matchesCategory) return false;

                // Search filtering
                if (state.searchQuery) {
                    const query = state.searchQuery.toLowerCase();
                    const inDate = entry.date.toLowerCase().includes(query);
                    const inType = note.type.toLowerCase().includes(query);
                    const inHtml = note.html.toLowerCase().includes(query);
                    
                    return inDate || inType || inHtml;
                }

                return true;
            });

            // If entry contains matching note items, include it
            if (filteredNotes.length > 0) {
                matchedEntries.push({
                    ...entry,
                    notes: filteredNotes // Only keep the matched notes
                });
            }
        });

        // 3. Sorting (Newest vs Oldest)
        matchedEntries.sort((a, b) => {
            // The API returns title as the date (e.g., "June 17, 2026")
            const dateA = new Date(a.date);
            const dateB = new Date(b.date);
            
            if (state.sortOrder === 'newest') {
                return dateB - dateA;
            } else {
                return dateA - dateB;
            }
        });

        state.filteredEntries = matchedEntries;
        
        // Update matching counter
        let totalFilteredNotes = 0;
        state.filteredEntries.forEach(e => totalFilteredNotes += e.notes.length);
        visibleCountLabel.textContent = `${totalFilteredNotes} notes in ${state.filteredEntries.length} release days`;

        // Render feed list
        renderFeed();

        // Render analytics chart if in stats mode
        if (state.currentView === 'stats') {
            renderSvgChart();
            updateDetailedStats();
        }
    }

    /* ==========================================================================
       DOM Rendering: Feed List
       ========================================================================== */
    function renderFeed() {
        feedContainer.innerHTML = '';
        
        if (state.filteredEntries.length === 0) {
            feedContainer.style.display = 'none';
            emptyState.style.display = 'flex';
            return;
        }

        emptyState.style.display = 'none';
        feedContainer.style.display = 'flex';

        state.filteredEntries.forEach((entry, index) => {
            const isBookmarked = state.bookmarks.includes(entry.id);
            const card = document.createElement('article');
            card.className = 'release-card';
            card.style.animationDelay = `${Math.min(index * 0.05, 0.5)}s`;
            card.setAttribute('data-entry-id', entry.id);

            // Card structure
            let notesHtml = '';
            entry.notes.forEach(note => {
                const categoryClass = getCategoryClass(note.type);
                const tagClass = getTagClass(note.type);
                
                // Highlight search matches
                let highlightedHtml = note.html;
                let highlightedType = note.type;
                if (state.searchQuery) {
                    highlightedHtml = highlightText(note.html, state.searchQuery);
                    highlightedType = highlightText(note.type, state.searchQuery);
                }

                notesHtml += `
                    <div class="release-note-item ${categoryClass}">
                        <div class="note-meta">
                            <span class="tag ${tagClass}">${highlightedType}</span>
                        </div>
                        <div class="note-content">
                            ${highlightedHtml}
                        </div>
                    </div>
                `;
            });

            let highlightedDate = entry.date;
            if (state.searchQuery) {
                highlightedDate = highlightText(entry.date, state.searchQuery);
            }

            card.innerHTML = `
                <div class="release-header">
                    <div class="release-date-badge">
                        <i class="fa-solid fa-calendar-day"></i>
                        <span>${highlightedDate}</span>
                    </div>
                    <div class="release-card-actions">
                        <button class="bookmark-card-btn btn-icon ${isBookmarked ? 'bookmarked' : ''}" title="${isBookmarked ? 'Remove bookmark' : 'Bookmark release'}">
                            <i class="${isBookmarked ? 'fa-solid' : 'fa-regular'} fa-bookmark"></i>
                        </button>
                        <button class="share-card-btn btn-icon" title="Share on LinkedIn">
                            <i class="fa-brands fa-linkedin" style="color: #0a66c2;"></i>
                        </button>
                        <button class="open-drawer-btn btn-icon" title="View detailed release">
                            <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
                        </button>
                    </div>
                </div>
                <div class="release-notes-list">
                    ${notesHtml}
                </div>
            `;

            // Attach event listeners to card actions
            const bookmarkBtn = card.querySelector('.bookmark-card-btn');
            bookmarkBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleBookmark(entry.id);
            });

            const shareBtn = card.querySelector('.share-card-btn');
            shareBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                shareOnLinkedIn(entry);
            });

            const openDrawerBtn = card.querySelector('.open-drawer-btn');
            openDrawerBtn.addEventListener('click', () => {
                openDrawer(entry);
            });

            // Card background click to open drawer (excluding button clicks)
            card.addEventListener('click', (e) => {
                if (!e.target.closest('.btn-icon') && !e.target.closest('a')) {
                    openDrawer(entry);
                }
            });

            feedContainer.appendChild(card);
        });
    }

    /* ==========================================================================
       SVG Analytics Chart Rendering
       ========================================================================== */
    function renderSvgChart() {
        const wrapper = document.getElementById('svg-chart-container');
        wrapper.innerHTML = '';

        // Count category distributions from currently filtered dataset
        const counts = {
            'Feature': 0,
            'Announcement': 0,
            'Issue': 0,
            'Deprecation': 0,
            'General': 0
        };

        let total = 0;
        state.filteredEntries.forEach(entry => {
            entry.notes.forEach(note => {
                const type = note.type;
                if (counts[type] !== undefined) {
                    counts[type]++;
                    total++;
                } else {
                    counts['General']++;
                    total++;
                }
            });
        });

        if (total === 0) {
            wrapper.innerHTML = '<p class="text-muted">No data available for chart</p>';
            return;
        }

        // SVG parameters
        const width = 180;
        const height = 180;
        const cx = width / 2;
        const cy = height / 2;
        const r = 55;
        const strokeWidth = 14;

        // Theme colors lookup
        const colors = {
            'Feature': '#10b981',      // Green
            'Announcement': '#8b5cf6', // Purple
            'Issue': '#ef4444',        // Red
            'Deprecation': '#f59e0b',  // Orange
            'General': '#6b7280'       // Grey
        };

        let currentAngle = -90; // Start at top center

        let svgHtml = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;

        // Render donut slices
        Object.entries(counts).forEach(([category, count]) => {
            if (count === 0) return;

            const percentage = count / total;
            const angleDelta = percentage * 360;
            
            // Slice details
            const startAngle = currentAngle;
            const endAngle = currentAngle + angleDelta;
            currentAngle = endAngle;

            // Convert polar to cartesian
            const radStart = (startAngle * Math.PI) / 180;
            const radEnd = (endAngle * Math.PI) / 180;

            const x1 = cx + r * Math.cos(radStart);
            const y1 = cy + r * Math.sin(radStart);
            const x2 = cx + r * Math.cos(radEnd);
            const y2 = cy + r * Math.sin(radEnd);

            const largeArcFlag = angleDelta > 180 ? 1 : 0;

            // Arc path
            const pathData = (angleDelta >= 360) 
                ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r}`
                : `M ${x1} ${y1} A ${r} ${r} 0 ${largeArcFlag} 1 ${x2} ${y2}`;

            svgHtml += `
                <path d="${pathData}" 
                      fill="none" 
                      stroke="${colors[category]}" 
                      stroke-width="${strokeWidth}"
                      stroke-linecap="round"
                      style="transition: stroke-width 0.2s ease; cursor: pointer;"
                      onmouseover="this.setAttribute('stroke-width', '${strokeWidth + 4}')"
                      onmouseout="this.setAttribute('stroke-width', '${strokeWidth}')"
                      title="${category}: ${count} (${Math.round(percentage * 100)}%)">
                </path>
            `;
        });

        // Add inner circle text
        const isDark = state.theme === 'dark';
        const textMainColor = isDark ? '#f3f4f6' : '#0f172a';
        const textSubColor = isDark ? '#6b7280' : '#94a3b8';

        svgHtml += `
            <circle cx="${cx}" cy="${cy}" r="${r - strokeWidth/2 - 2}" fill="transparent" />
            <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-family="'Outfit', sans-serif" font-weight="700" font-size="20px" fill="${textMainColor}">${total}</text>
            <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="600" font-size="10px" fill="${textSubColor}" letter-spacing="1px">NOTES</text>
        </svg>`;

        wrapper.innerHTML = svgHtml;

        // Custom chart legends rendering
        const statsList = document.querySelector('.list-stats');
        // Clear previous legends if any (keep bottom metrics, remove old chips)
        const oldLegends = statsList.querySelectorAll('.legend-chip-item');
        oldLegends.forEach(el => el.remove());

        // Insert legends before the bottom statistics
        const divider = statsList.querySelector('.list-stat-item');
        
        Object.entries(counts).forEach(([category, count]) => {
            if (count === 0 && state.activeCategory !== 'all') return;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            const legendHtml = document.createElement('div');
            legendHtml.className = 'list-stat-item legend-chip-item';
            legendHtml.innerHTML = `
                <span style="display: flex; align-items: center; gap: 8px;">
                    <span class="dot" style="background-color: ${colors[category]}; width: 10px; height: 10px;"></span>
                    ${category}
                </span>
                <strong>${count} (${pct}%)</strong>
            `;
            statsList.insertBefore(legendHtml, divider);
        });
    }

    function updateDetailedStats() {
        const topCatEl = document.getElementById('stat-top-category');
        const latestDateEl = document.getElementById('stat-latest-date');
        const oldestDateEl = document.getElementById('stat-oldest-date');

        if (state.filteredEntries.length === 0) {
            topCatEl.textContent = '-';
            latestDateEl.textContent = '-';
            oldestDateEl.textContent = '-';
            return;
        }

        // Top category calc
        const cats = {};
        state.filteredEntries.forEach(e => {
            e.notes.forEach(n => {
                cats[n.type] = (cats[n.type] || 0) + 1;
            });
        });
        
        let topCat = '-';
        let maxCount = 0;
        Object.entries(cats).forEach(([cat, val]) => {
            if (val > maxCount) {
                maxCount = val;
                topCat = cat;
            }
        });
        topCatEl.textContent = `${topCat} (${maxCount})`;

        // Latest & Oldest release dates
        // Since list is already sorted, first and last have the dates
        // But we need absolute dates in correct sorting order to be safe
        const dates = state.filteredEntries.map(e => new Date(e.date));
        const maxDate = new Date(Math.max(...dates));
        const minDate = new Date(Math.min(...dates));

        const options = { month: 'short', day: 'numeric', year: 'numeric' };
        latestDateEl.textContent = maxDate.toLocaleDateString('en-US', options);
        oldestDateEl.textContent = minDate.toLocaleDateString('en-US', options);
    }

    /* ==========================================================================
       Drawer Panel (Details View)
       ========================================================================== */
    function openDrawer(entry) {
        activeDrawerEntry = entry;
        drawerDate.textContent = entry.date;
        
        // Render content inside drawer body
        drawerBody.innerHTML = '';
        
        entry.notes.forEach((note, index) => {
            const tagClass = getTagClass(note.type);
            const block = document.createElement('div');
            block.className = 'drawer-note-block';
            block.style.marginBottom = '32px';

            block.innerHTML = `
                <div class="note-meta" style="margin-bottom: 12px;">
                    <span class="tag ${tagClass}">${note.type}</span>
                </div>
                <div class="note-content">
                    ${note.html}
                </div>
            `;
            drawerBody.appendChild(block);
        });

        // Set action link
        if (entry.link) {
            drawerLinkBtn.style.display = 'inline-flex';
            drawerLinkBtn.href = entry.link;
        } else {
            drawerLinkBtn.style.display = 'none';
        }

        updateDrawerBookmarkBtnState();

        // Slide drawer in
        detailsDrawer.classList.add('active');
        drawerOverlay.classList.add('active');
        document.body.style.overflow = 'hidden'; // Lock main scroll
    }

    function closeDrawer() {
        detailsDrawer.classList.remove('active');
        drawerOverlay.classList.remove('active');
        document.body.style.overflow = ''; // Unlock scroll
        activeDrawerEntry = null;
    }

    function updateDrawerBookmarkBtnState() {
        if (!activeDrawerEntry) return;
        const isBookmarked = state.bookmarks.includes(activeDrawerEntry.id);
        if (isBookmarked) {
            drawerBookmarkBtn.innerHTML = '<i class="fa-solid fa-bookmark text-orange"></i> Bookmarked';
            drawerBookmarkBtn.classList.add('active');
        } else {
            drawerBookmarkBtn.innerHTML = '<i class="fa-regular fa-bookmark"></i> Bookmark';
            drawerBookmarkBtn.classList.remove('active');
        }
    }

    function copyDrawerContentAsMarkdown() {
        if (!activeDrawerEntry) return;

        // Simple converter HTML to markdown
        let text = `# BigQuery Release Notes - ${activeDrawerEntry.date}\n\n`;
        
        activeDrawerEntry.notes.forEach(note => {
            text += `## [${note.type}]\n`;
            
            // basic stripping/transforming of paragraph tags & links
            let md = note.html
                .replace(/<h3>.*?<\/h3>/g, '') // remove h3 headers (already have type)
                .replace(/<p>(.*?)<\/p>/gs, '$1\n\n')
                .replace(/<code[^>]*>(.*?)<\/code>/g, '`$1`')
                .replace(/<pre[^>]*><code[^>]*>(.*?)<\/code><\/pre>/gs, '```\n$1\n```\n\n')
                .replace(/<a\s+href="([^"]+)"[^>]*>(.*?)<\/a>/g, '[$2]($1)')
                .replace(/<ul>(.*?)<\/ul>/gs, (m, content) => {
                    return content.replace(/<li>(.*?)<\/li>/gs, '* $1\n') + '\n';
                })
                .replace(/<ol>(.*?)<\/ol>/gs, (m, content) => {
                    let idx = 1;
                    return content.replace(/<li>(.*?)<\/li>/gs, () => `${idx++}. $1\n`) + '\n';
                })
                .replace(/<br\s*\/?>/g, '\n')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&amp;/g, '&')
                .replace(/&quot;/g, '"');
                
            // Clean up extra spacing
            md = md.replace(/\n{3,}/g, '\n\n').trim();
            text += md + '\n\n';
        });

        // Fallback to original URL link if available
        if (activeDrawerEntry.link) {
            text += `Original Link: ${activeDrawerEntry.link}\n`;
        }

        // Copy to clipboard
        navigator.clipboard.writeText(text)
            .then(() => {
                const originalText = drawerCopyBtn.innerHTML;
                drawerCopyBtn.innerHTML = '<i class="fa-solid fa-check text-green"></i> Copied!';
                setTimeout(() => {
                    drawerCopyBtn.innerHTML = originalText;
                }, 2000);
            })
            .catch(err => {
                console.error('Could not copy markdown: ', err);
                alert('Failed to copy text to clipboard.');
            });
    }

    function shareOnLinkedIn(entry) {
        const link = entry.link || 'https://cloud.google.com/bigquery/docs/release-notes';
        const shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`;
        window.open(shareUrl, '_blank', 'noopener,noreferrer,width=600,height=600');
    }

    /* ==========================================================================
       Export Engine (JSON / CSV)
       ========================================================================== */
    function exportFilteredJSON() {
        if (state.filteredEntries.length === 0) {
            alert('No release notes available to export.');
            return;
        }

        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state.filteredEntries, null, 2));
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", dataStr);
        downloadAnchor.setAttribute("download", `bigquery-release-notes_${state.activeCategory}_${new Date().toISOString().split('T')[0]}.json`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
    }

    function exportFilteredCSV() {
        if (state.filteredEntries.length === 0) {
            alert('No release notes available to export.');
            return;
        }

        // CSV Header
        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += '"Date","Category","Description (Plaintext)","Link"\r\n';

        state.filteredEntries.forEach(entry => {
            entry.notes.forEach(note => {
                // Strip HTML tags for clean plaintext CSV column
                const plainTextDesc = note.html
                    .replace(/<[^>]*>/g, '') // remove HTML tags
                    .replace(/"/g, '""')     // escape double quotes
                    .trim();

                csvContent += `"${entry.date}","${note.type}","${plainTextDesc}","${entry.link}"\r\n`;
            });
        });

        const encodedUri = encodeURI(csvContent);
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", encodedUri);
        downloadAnchor.setAttribute("download", `bigquery-release-notes_${state.activeCategory}_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
    }

    /* ==========================================================================
       Helpers & Utility Methods
       ========================================================================== */
    function getCategoryClass(type) {
        const t = type.toLowerCase();
        if (t.includes('feature')) return 'category-feature';
        if (t.includes('announcement')) return 'category-announcement';
        if (t.includes('issue') || t.includes('bug') || t.includes('fix')) return 'category-issue';
        if (t.includes('deprecation')) return 'category-deprecation';
        return 'category-general';
    }

    function getTagClass(type) {
        const t = type.toLowerCase();
        if (t.includes('feature')) return 'tag-feature';
        if (t.includes('announcement')) return 'tag-announcement';
        if (t.includes('issue') || t.includes('bug') || t.includes('fix')) return 'tag-issue';
        if (t.includes('deprecation')) return 'tag-deprecation';
        return 'tag-general';
    }

    function highlightText(text, search) {
        if (!search || !text) return text;
        
        // Escape special regex chars
        const escapedSearch = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        // Match search case insensitively but preserve original capitalization of matched content
        const regex = new RegExp(`(${escapedSearch})`, 'gi');
        
        // Don't highlight inside html tags. This is a simple parser that avoids breaking <a href="..."> links
        // We split by tags and highlight only non-tag contents.
        const tokens = text.split(/(<[^>]+>)/g);
        const highlightedTokens = tokens.map(token => {
            if (token.startsWith('<') && token.endsWith('>')) {
                return token; // Leave tags alone
            }
            return token.replace(regex, '<mark class="highlight">$1</mark>');
        });
        
        return highlightedTokens.join('');
    }

    /* ==========================================================================
       Event Listeners Registration
       ========================================================================== */
    function registerEventListeners() {
        // Search Inputs
        searchInput.addEventListener('input', (e) => {
            state.searchQuery = e.target.value;
            if (state.searchQuery) {
                clearSearchBtn.style.display = 'block';
            } else {
                clearSearchBtn.style.display = 'none';
            }
            applyFiltersAndRender();
        });

        clearSearchBtn.addEventListener('click', () => {
            searchInput.value = '';
            state.searchQuery = '';
            clearSearchBtn.style.display = 'none';
            applyFiltersAndRender();
        });

        // Sync Feed
        refreshBtn.addEventListener('click', () => {
            fetchFeed(true);
        });

        // Filter Sorters
        sortOrderSelect.addEventListener('change', (e) => {
            state.sortOrder = e.target.value;
            applyFiltersAndRender();
        });

        // Filter Chips Toggle
        categoryChips.addEventListener('click', (e) => {
            const chip = e.target.closest('.chip');
            if (!chip) return;

            // Remove active class from all
            categoryChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');

            state.activeCategory = chip.getAttribute('data-type');
            applyFiltersAndRender();
        });

        resetFiltersBtn.addEventListener('click', () => {
            // Reset Category
            categoryChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
            categoryChips.querySelector('[data-type="all"]').classList.add('active');
            state.activeCategory = 'all';

            // Reset Search
            searchInput.value = '';
            state.searchQuery = '';
            clearSearchBtn.style.display = 'none';

            // Reset Sorter
            sortOrderSelect.value = 'newest';
            state.sortOrder = 'newest';

            applyFiltersAndRender();
        });

        // View Toggles (Navigation sidebar)
        navDashboard.addEventListener('click', (e) => {
            e.preventDefault();
            switchView('dashboard');
        });

        navBookmarks.addEventListener('click', (e) => {
            e.preventDefault();
            switchView('bookmarks');
        });

        navStats.addEventListener('click', (e) => {
            e.preventDefault();
            switchView('stats');
        });

        // Drawer Closers
        drawerCloseBtn.addEventListener('click', closeDrawer);
        drawerOverlay.addEventListener('click', closeDrawer);
        
        // Drawer Actions
        drawerBookmarkBtn.addEventListener('click', () => {
            if (activeDrawerEntry) {
                toggleBookmark(activeDrawerEntry.id);
            }
        });
        drawerCopyBtn.addEventListener('click', copyDrawerContentAsMarkdown);
        drawerShareLinkedinBtn.addEventListener('click', () => {
            if (activeDrawerEntry) {
                shareOnLinkedIn(activeDrawerEntry);
            }
        });

        // Export Dropdown Click Listeners
        exportJsonLink.addEventListener('click', (e) => {
            e.preventDefault();
            exportFilteredJSON();
        });
        exportCsvLink.addEventListener('click', (e) => {
            e.preventDefault();
            exportFilteredCSV();
        });

        // Theme Switcher Click
        themeToggleBtn.addEventListener('click', toggleTheme);

        // Escape Key to close details drawer
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeDrawer();
            }
        });
    }

    function switchView(viewName) {
        state.currentView = viewName;

        // Reset nav states UI
        navDashboard.classList.remove('active');
        navBookmarks.classList.remove('active');
        navStats.classList.remove('active');

        // Toggle layout classes/styles
        if (viewName === 'dashboard') {
            navDashboard.classList.add('active');
            analyticsPanel.style.display = 'none';
        } else if (viewName === 'bookmarks') {
            navBookmarks.classList.add('active');
            analyticsPanel.style.display = 'none';
        } else if (viewName === 'stats') {
            navStats.classList.add('active');
            analyticsPanel.style.display = 'block';
        }

        applyFiltersAndRender();
    }
    
    // Self Execute init on load
    init();
});
