window.history.scrollRestoration = 'manual';

let currentMoviesList = [];
let displayItems = []; 
let currentRotation = 0;
let lastWidth = window.innerWidth;
let hasSpun = false;
let pendingMovies = null;
let pendingWinnerIndex = null;
let currentWinnerIndex = 0; // tracks which item is at the front

function getDynamicRadius(totalItems) {
    if (window.innerWidth >= 768) {
        return 950; // Desktop: generous spacing, works great as-is
    }
    // Mobile: calculate radius so all posters fit snugly around the carousel.
    // Formula: r = effectivePosterWidth / (2 * tan(π / totalItems))
    // We read the actual stage width from the DOM so it always matches the CSS.
    const posterWidth = document.querySelector('.stage')?.offsetWidth || 150;
    const gap = 12; // px of breathing room between posters
    return (posterWidth + gap) / (2 * Math.tan(Math.PI / totalItems));
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

async function getMovies() {
    const yf = document.getElementById('year-from').value;
    const yt = document.getElementById('year-to').value;
    const type = document.getElementById('media-type').value;
    const genres = Array.from(document.querySelectorAll('.genre-item input:checked')).map(i => i.value);
    const minRating = document.getElementById('min-rating').value;

    const yearParam = type === 'tv' ? 'first_air_date' : 'primary_release_date';
    const yearQuery = (yf && yt) ? `&${yearParam}.gte=${yf}-01-01&${yearParam}.lte=${yt}-12-31` : '';
    const genreQuery = genres.length ? `&with_genres=${genres.join(',')}` : '';
    const minRatingQuery = minRating ? `&vote_average.gte=${minRating}` : '';
    const languageQuery = selectedLanguages.length ? `&with_original_language=${selectedLanguages.join('|')}` : '';
    const countryQuery = selectedCountries.length ? `&with_origin_country=${selectedCountries.join('|')}` : '';

    const randomPage = Math.floor(Math.random() * 5) + 1;

    const res = await fetch(`https://api.themoviedb.org/3/discover/${type}?api_key=${apiKey}${yearQuery}${genreQuery}${minRatingQuery}${languageQuery}${countryQuery}&sort_by=popularity.desc&include_adult=false&page=${randomPage}`);
    const data = await res.json();
    return data.results;
}

function setupWheel() {
    const track = document.getElementById('wheel-track');
    track.innerHTML = '';
    
    const maxItems = window.innerWidth < 768 ? 10 : 15;
    
    displayItems = [...currentMoviesList].slice(0, maxItems);
    while(displayItems.length < maxItems && currentMoviesList.length > 0) {
        displayItems = [...displayItems, ...currentMoviesList].slice(0, maxItems);
    }

    const totalItems = displayItems.length;
    const theta = 360 / totalItems; 
    const radius = getDynamicRadius(totalItems);

    displayItems.forEach((movie, i) => {
        const item = document.createElement('div');
        item.classList.add('poster-item');
        item.style.transform = `rotateY(${theta * i}deg) translateZ(${radius}px)`;
        
        const path = movie.poster_path 
            ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` 
            : 'https://via.placeholder.com/342x513?text=No+Poster';
            
        item.innerHTML = `<img src="${path}" loading="lazy">`;
        track.appendChild(item);
    });

    track.style.transition = 'none';
    // Use translateZ(0) here to keep GPU active
    track.style.transform = `rotateY(${-currentRotation}deg) translateZ(0)`;
}

async function initShowcase() {
    const results = await getMovies();
    if (results.length > 0) {
        currentRotation = 0;
        currentMoviesList = shuffleArray(results);
        setupWheel();
        // Only update title if not spinning and wheel has been spun at least once
        if (document.getElementById('spin-button').disabled === false && hasSpun) {
            updateTitle(displayItems[0]);
        } else if (!hasSpun) {
            document.getElementById('movie-title').innerHTML = `Ready to Spin?`;
        }
    }
}

function updateTitle(movie) {
    if(!movie) return;
    const name = movie.title || movie.name;
    const date = (movie.release_date || movie.first_air_date || "").split('-')[0];
    document.getElementById('movie-title').innerHTML = `${name} <span style="opacity:0.5; font-weight:300;">(${date})</span>`;
}

function spinWheel() {
    if (displayItems.length < 2) return;
    
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const track = document.getElementById('wheel-track');
    const btn = document.getElementById('spin-button');
    btn.disabled = true;

    // Close sidebar if open when spin starts (mobile only)
    if (isMobile()) closeSidebar();

    // Hide More Info button and close modal if open when a new spin starts
    const moreInfoBtn = document.getElementById('more-info-button');
    moreInfoBtn.style.display = 'none';
    closeMovieModal();

    // Apply pending poster swaps after a short delay — gives visible posters
    // time to rotate off screen before their images change
    if (pendingMovies) {
        setTimeout(() => {
            const posterItems = document.querySelectorAll('.poster-item');
            let newIndex = 0;
            posterItems.forEach((item, i) => {
                if (i === pendingWinnerIndex) return;
                while (newIndex < pendingMovies.length && pendingMovies[newIndex].id === displayItems[pendingWinnerIndex]?.id) newIndex++;
                if (newIndex >= pendingMovies.length) return;
                const movie = pendingMovies[newIndex++];
                const path = movie.poster_path
                    ? `https://image.tmdb.org/t/p/w342${movie.poster_path}`
                    : 'https://via.placeholder.com/342x513?text=No+Poster';
                item.querySelector('img').src = path;
                displayItems[i] = movie;
            });
            currentMoviesList = pendingMovies;
            pendingMovies = null;
            pendingWinnerIndex = null;
        }, 1000);
    }

    document.getElementById('movie-title').innerHTML = `Spinning...`;

    const totalItems = displayItems.length;
    const theta = 360 / totalItems;
    const winnerIndex = Math.floor(Math.random() * totalItems);
    
    const currentActualAngle = currentRotation % 360;
    const targetAngle = winnerIndex * theta;
    const relativeRotation = targetAngle - currentActualAngle;
    
    const spins = 360 * 5; 
    currentRotation += (spins + relativeRotation);
    
    track.style.transition = 'transform 6s cubic-bezier(0.15, 0, 0.15, 1)';
    track.style.transform = `rotateY(${-currentRotation}deg) translateZ(0)`;

    setTimeout(async () => {
        hasSpun = true;
        btn.disabled = false;
        currentWinnerIndex = winnerIndex;
        updateTitle(displayItems[winnerIndex]);
        addToHistory(displayItems[winnerIndex]);

        // Show the More Info button and wire it to the winner
        const moreInfoBtn = document.getElementById('more-info-button');
        moreInfoBtn.style.display = '';
        moreInfoBtn.textContent = 'MORE INFO';
        moreInfoBtn.onclick = () => openMovieModal(displayItems[winnerIndex]);

        // Fetch fresh movies in background and store them, but don't swap yet
        const results = await getMovies();
        if (results.length > 0) {
            pendingMovies = shuffleArray(results);
            pendingWinnerIndex = winnerIndex;
        }
    }, 6000);
}

window.addEventListener('resize', () => {
    if (window.innerWidth !== lastWidth) {
        lastWidth = window.innerWidth;
        if (currentMoviesList.length > 0) {
            // Rebuild wheel geometry for new screen size
            setupWheel();
            // Recompute rotation using the new item count's theta so winner stays centered
            const newTheta = 360 / displayItems.length;
            currentRotation = currentWinnerIndex * newTheta;
            const track = document.getElementById('wheel-track');
            track.style.transition = 'none';
            track.style.transform = `rotateY(${-currentRotation}deg) translateZ(0)`;
        }
    }
});

function populateYears() {
    const f = document.getElementById('year-from');
    const t = document.getElementById('year-to');
    const cur = new Date().getFullYear();
    f.add(new Option('From', ''));
    t.add(new Option('To', ''));
    for(let i=cur; i>=1900; i--) { 
        f.add(new Option(i, i)); 
        t.add(new Option(i, i)); 
    }
}

async function populateGenreFilter() {
    const res = await fetch(`https://api.themoviedb.org/3/genre/movie/list?api_key=${apiKey}&language=en-US`);
    const data = await res.json();
    const container = document.getElementById('genre-filter');
    data.genres.forEach(g => {
        const div = document.createElement('div');
        div.classList.add('genre-item');
        div.innerHTML = `<input type="checkbox" id="g-${g.id}" value="${g.id}" class="auto-filter"><label for="g-${g.id}">${g.name}</label>`;
        container.appendChild(div);
    });
    document.querySelectorAll('.auto-filter').forEach(el => el.addEventListener('change', initShowcase));
}

// ── HISTORY SIDEBAR ──
let spinHistory = [];

function addToHistory(movie) {
    // Remove duplicate from array
    spinHistory = spinHistory.filter(m => m.id !== movie.id);
    // Remove duplicate DOM element if present
    const existing = document.querySelector(`.history-item[data-id="${movie.id}"]`);
    if (existing) existing.remove();
    // Add to front of array
    spinHistory.unshift(movie);

    const list = document.getElementById('history-list');

    // Remove empty message if present
    const empty = list.querySelector('.history-empty');
    if (empty) empty.remove();

    // Build item
    const item = document.createElement('div');
    item.classList.add('history-item');
    item.dataset.id = movie.id;

    const poster = movie.poster_path
        ? `https://image.tmdb.org/t/p/w92${movie.poster_path}`
        : 'https://via.placeholder.com/44x66?text=?';
    const name = movie.title || movie.name;
    const year = (movie.release_date || movie.first_air_date || '').split('-')[0];

    item.innerHTML = `
        <img src="${poster}" alt="${name}">
        <div class="history-item-info">
            <div class="history-item-title">${name}</div>
            <div class="history-item-year">${year}</div>
        </div>
    `;

    item.addEventListener('click', () => {
        closeSidebar();
        openMovieModal(movie, true);
    });

    // Insert at top
    list.insertBefore(item, list.firstChild);
}

function isMobile() { return window.innerWidth <= 768; }

function openSidebar() {
    document.getElementById('history-sidebar').classList.add('open');
    if (isMobile()) {
        document.getElementById('history-backdrop').classList.add('open');
        document.body.style.overflow = 'hidden';
    } else {
        document.body.classList.add('sidebar-open');
    }
}

function closeSidebar() {
    document.getElementById('history-sidebar').classList.remove('open');
    document.getElementById('history-backdrop').classList.remove('open');
    document.body.style.overflow = '';
    document.body.classList.remove('sidebar-open');
}

function initSidebar() {
    document.getElementById('history-toggle').addEventListener('click', () => {
        const isOpen = document.getElementById('history-sidebar').classList.contains('open');
        isOpen ? closeSidebar() : openSidebar();
    });
    document.getElementById('history-close').addEventListener('click', closeSidebar);
    document.getElementById('history-backdrop').addEventListener('click', closeSidebar);

    // Swipe left to close on mobile
    const sidebar = document.getElementById('history-sidebar');
    let touchStartX = 0;
    sidebar.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
    sidebar.addEventListener('touchend', e => {
        const diff = touchStartX - e.changedTouches[0].clientX;
        if (diff > 60) closeSidebar();
    }, { passive: true });

    // Open by default on desktop — disabled, user opens manually
    // if (!isMobile()) openSidebar();
}

// ── MOVIE MODAL ──
// Reusable: call openMovieModal(movie) from anywhere (wheel result, history sidebar, etc.)
let currentModalMovie = null;
let modalOpenedFromHistory = false;

async function openMovieModal(movie, fromHistory = false) {
    currentModalMovie = movie;
    modalOpenedFromHistory = fromHistory;
    const overlay = document.getElementById('movie-modal');
    const type = document.getElementById('media-type').value;

    // Show modal immediately with what we have
    const name = movie.title || movie.name;
    const year = (movie.release_date || movie.first_air_date || '').split('-')[0];
    const posterPath = movie.poster_path
        ? `https://image.tmdb.org/t/p/w342${movie.poster_path}`
        : 'https://via.placeholder.com/342x513?text=No+Poster';

    document.getElementById('modal-poster').src = posterPath;
    document.getElementById('modal-title').textContent = name;
    document.getElementById('modal-year').textContent = year;
    document.getElementById('modal-rating').className = 'meta-rating';
    document.getElementById('modal-rating').textContent = movie.vote_average ? `★ ${movie.vote_average.toFixed(1)}` : '';
    document.getElementById('modal-runtime').textContent = '';
    document.getElementById('modal-overview').textContent = movie.overview || '';
    document.getElementById('modal-trailer-wrap').style.display = 'none';
    document.getElementById('modal-trailer-wrap').innerHTML = '';

    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';

    // Slide the fixed bar down out of view on mobile
    const resultArea = document.getElementById('result-area-section');
    if (resultArea) resultArea.classList.add('hidden-down');

    // Fetch full details + trailer in background
    try {
        const [detailsRes, videosRes] = await Promise.all([
            fetch(`https://api.themoviedb.org/3/${type}/${movie.id}?api_key=${apiKey}&language=en-US`),
            fetch(`https://api.themoviedb.org/3/${type}/${movie.id}/videos?api_key=${apiKey}&language=en-US`)
        ]);
        const details = await detailsRes.json();
        const videos = await videosRes.json();

        // Runtime (movies only)
        if (details.runtime) {
            document.getElementById('modal-runtime').textContent = `${details.runtime} min`;
        }

        const trailerWrap = document.getElementById('modal-trailer-wrap');
        const trailer = (videos.results || []).find(v => v.type === 'Trailer' && v.site === 'YouTube')
            || (videos.results || []).find(v => v.site === 'YouTube');
        if (trailer) {
            trailerWrap.style.display = '';
            trailerWrap.innerHTML =
                `<iframe src="https://www.youtube.com/embed/${trailer.key}?rel=0" allowfullscreen></iframe>`;
        } else {
            trailerWrap.style.display = 'none';
            trailerWrap.innerHTML = '';
        }
    } catch (e) {
        document.getElementById('modal-trailer-wrap').innerHTML = '<p class="modal-loading">Could not load trailer.</p>';
    }
}

function closeMovieModal() {
    const overlay = document.getElementById('movie-modal');
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    document.getElementById('modal-trailer-wrap').innerHTML = '';
    const wasFromHistory = modalOpenedFromHistory;
    currentModalMovie = null;
    modalOpenedFromHistory = false;
    document.getElementById('poster-fullscreen').classList.remove('open');

    // Slide the fixed bar back up
    const resultArea = document.getElementById('result-area-section');
    if (resultArea) resultArea.classList.remove('hidden-down');

    const btn = document.getElementById('more-info-button');
    btn.textContent = 'MORE INFO';

    // Reopen sidebar if modal was triggered from history
    if (wasFromHistory) openSidebar();
}

// ── AUTOCOMPLETE DATA ──
const ALL_LANGUAGES = [
    { code: 'en', name: 'English' }, { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' }, { code: 'es', name: 'Spanish' },
    { code: 'it', name: 'Italian' }, { code: 'ja', name: 'Japanese' },
    { code: 'ko', name: 'Korean' }, { code: 'zh', name: 'Chinese' },
    { code: 'pt', name: 'Portuguese' }, { code: 'ru', name: 'Russian' },
    { code: 'hi', name: 'Hindi' }, { code: 'te', name: 'Telugu' },
    { code: 'ta', name: 'Tamil' }, { code: 'ar', name: 'Arabic' },
    { code: 'nl', name: 'Dutch' }, { code: 'pl', name: 'Polish' },
    { code: 'sv', name: 'Swedish' }, { code: 'da', name: 'Danish' },
    { code: 'fi', name: 'Finnish' }, { code: 'no', name: 'Norwegian' },
    { code: 'tr', name: 'Turkish' }, { code: 'cs', name: 'Czech' },
    { code: 'hu', name: 'Hungarian' }, { code: 'ro', name: 'Romanian' },
    { code: 'uk', name: 'Ukrainian' }, { code: 'he', name: 'Hebrew' },
    { code: 'th', name: 'Thai' }, { code: 'id', name: 'Indonesian' },
];

const ALL_COUNTRIES = [
    { code: 'US', name: 'United States' }, { code: 'GB', name: 'United Kingdom' },
    { code: 'FR', name: 'France' }, { code: 'DE', name: 'Germany' },
    { code: 'IT', name: 'Italy' }, { code: 'ES', name: 'Spain' },
    { code: 'JP', name: 'Japan' }, { code: 'KR', name: 'South Korea' },
    { code: 'CN', name: 'China' }, { code: 'IN', name: 'India' },
    { code: 'AU', name: 'Australia' }, { code: 'CA', name: 'Canada' },
    { code: 'BR', name: 'Brazil' }, { code: 'MX', name: 'Mexico' },
    { code: 'RU', name: 'Russia' }, { code: 'SE', name: 'Sweden' },
    { code: 'DK', name: 'Denmark' }, { code: 'NO', name: 'Norway' },
    { code: 'FI', name: 'Finland' }, { code: 'NL', name: 'Netherlands' },
    { code: 'BE', name: 'Belgium' }, { code: 'CH', name: 'Switzerland' },
    { code: 'AT', name: 'Austria' }, { code: 'PL', name: 'Poland' },
    { code: 'TR', name: 'Turkey' }, { code: 'PK', name: 'Pakistan' },
    { code: 'NG', name: 'Nigeria' }, { code: 'ZA', name: 'South Africa' },
    { code: 'AR', name: 'Argentina' }, { code: 'TH', name: 'Thailand' },
    { code: 'ID', name: 'Indonesia' }, { code: 'PH', name: 'Philippines' },
    { code: 'IL', name: 'Israel' }, { code: 'IR', name: 'Iran' },
    { code: 'HK', name: 'Hong Kong' }, { code: 'TW', name: 'Taiwan' },
    { code: 'PT', name: 'Portugal' }, { code: 'GR', name: 'Greece' },
    { code: 'CZ', name: 'Czech Republic' }, { code: 'HU', name: 'Hungary' },
    { code: 'RO', name: 'Romania' }, { code: 'UA', name: 'Ukraine' },
    { code: 'LV', name: 'Latvia' }, { code: 'LT', name: 'Lithuania' },
    { code: 'EE', name: 'Estonia' },
];

let selectedLanguages = [];
let selectedCountries = [];

function setupAutocomplete(inputId, dropdownId, chipsId, dataList, selectedArr) {
    const input = document.getElementById(inputId);
    const dropdown = document.getElementById(dropdownId);
    const chipsContainer = document.getElementById(chipsId);

    function renderDropdown(query) {
        const q = query.toLowerCase().trim();
        if (!q) { dropdown.classList.remove('open'); return; }
        const matches = dataList.filter(item =>
            item.name.toLowerCase().includes(q) && !selectedArr.includes(item.code)
        ).slice(0, 6);
        if (!matches.length) { dropdown.classList.remove('open'); return; }
        dropdown.innerHTML = matches.map(item =>
            `<div class="autocomplete-option" data-code="${item.code}" data-name="${item.name}">${item.name}</div>`
        ).join('');
        dropdown.classList.add('open');
    }

    function addChip(code, name) {
        if (selectedArr.includes(code)) return;
        selectedArr.push(code);
        const chip = document.createElement('div');
        chip.classList.add('mini-chip');
        chip.dataset.code = code;
        chip.innerHTML = `${name}<span class="mini-chip-remove" title="Remove">✕</span>`;
        chip.querySelector('.mini-chip-remove').addEventListener('click', () => {
            selectedArr.splice(selectedArr.indexOf(code), 1);
            chip.remove();
            initShowcase();
        });
        chipsContainer.appendChild(chip);
        input.value = '';
        dropdown.classList.remove('open');
        initShowcase();
    }

    input.addEventListener('input', () => renderDropdown(input.value));
    input.addEventListener('focus', () => renderDropdown(input.value));

    dropdown.addEventListener('mousedown', (e) => {
        const option = e.target.closest('.autocomplete-option');
        if (option) addChip(option.dataset.code, option.dataset.name);
    });

    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.classList.remove('open');
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    initSidebar();
    populateYears();
    await populateGenreFilter();

    setupAutocomplete('language-input', 'language-dropdown', 'language-chips', ALL_LANGUAGES, selectedLanguages);
    setupAutocomplete('country-input', 'country-dropdown', 'country-chips', ALL_COUNTRIES, selectedCountries);

    // Fullscreen poster
    const posterFullscreen = document.getElementById('poster-fullscreen');
    const posterFullscreenImg = document.getElementById('poster-fullscreen-img');

    document.getElementById('modal-poster').addEventListener('click', () => {
        const src = document.getElementById('modal-poster').src;
        posterFullscreenImg.src = src.replace('/w342/', '/w780/');
        posterFullscreen.classList.add('open');
    });

    posterFullscreen.addEventListener('click', () => {
        posterFullscreen.classList.remove('open');
    });

    // Close modal on overlay click or either close button
    document.getElementById('movie-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('movie-modal')) closeMovieModal();
    });
    document.getElementById('modal-close-btn').addEventListener('click', closeMovieModal);
    document.querySelector('.modal-close-bottom-btn').addEventListener('click', closeMovieModal);

    document.getElementById('media-type').addEventListener('change', initShowcase);
    document.getElementById('year-from').addEventListener('change', initShowcase);
    document.getElementById('year-to').addEventListener('change', initShowcase);
    document.getElementById('min-rating').addEventListener('change', initShowcase);
    document.getElementById('spin-button').onclick = spinWheel;
    initShowcase();
});