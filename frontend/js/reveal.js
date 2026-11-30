// reveal.js – scroll animations, parallax and progress bar
(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Reveal on scroll ---------- */
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });

    document
        .querySelectorAll('.reveal, .reveal-group, .feature')
        .forEach(el => observer.observe(el));

    /* ---------- Plant cards (created later by plants.js) ---------- */
    const grid = document.getElementById('plantGrid');

    function watchCards() {
        if (!grid) return;
        grid.querySelectorAll('.plant-detail-link:not([data-seen])').forEach((card, i) => {
            card.dataset.seen = '1';
            card.style.setProperty('--i', i % 6);   // stagger within each row-ish batch
            observer.observe(card);
        });
    }

    if (grid) {
        new MutationObserver(watchCards).observe(grid, { childList: true });
        watchCards();
    }

    /* ---------- Scroll progress + hero parallax ---------- */
    const bar = document.querySelector('.scroll-progress');
    const hero = document.querySelector('.hero');
    let ticking = false;

    function onScroll() {
        if (ticking) return;
        ticking = true;

        requestAnimationFrame(() => {
            const y = window.scrollY;
            const max = document.documentElement.scrollHeight - window.innerHeight;

            if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;

            if (!reduceMotion && hero && y < window.innerHeight * 1.3) {
                hero.style.setProperty('--shift', `${(y * 0.28).toFixed(1)}px`);
                hero.style.setProperty('--fade', Math.max(0, 1 - y / (window.innerHeight * 0.85)).toFixed(3));
            }

            ticking = false;
        });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* ---------- "Browse ..." links set the category filter ---------- */
    document.querySelectorAll('[data-filter]').forEach(link => {
        link.addEventListener('click', () => {
            const select = document.getElementById('publicCategory');
            if (!select) return;

            const key = link.dataset.filter.toLowerCase();
            const match = [...select.options].find(o => o.value && o.value.includes(key));

            select.value = match ? match.value : '';
            select.dispatchEvent(new Event('change'));
        });
    });
})();