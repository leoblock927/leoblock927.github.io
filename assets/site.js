(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // mobile menu
  var btn = document.querySelector('.plusbtn');
  if (btn) {
    btn.addEventListener('click', function(){
      var open = document.documentElement.classList.toggle('menu-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.querySelectorAll('.mmenu a').forEach(function(a){
      a.addEventListener('click', function(){ document.documentElement.classList.remove('menu-open'); btn.setAttribute('aria-expanded','false'); });
    });
  }

  // desktop nav: close the dropdown after a click so it doesn't stay open on focus
  document.querySelectorAll('.pill a').forEach(function(a){
    a.addEventListener('click', function(){ a.blur(); });
  });

  // diagrams send a pulse once when they scroll into view
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add('live'); io.unobserve(e.target); } });
    }, {threshold: .6});
    document.querySelectorAll('.fig').forEach(function(f){ io.observe(f); });
  }

  // about statement: the words fill in as the page scrolls past
  var say = document.querySelector('.say');
  if (say && !reduce) {
    say.innerHTML = say.textContent.split(' ').map(function(w){ return '<span>' + w + '</span>'; }).join(' ');
    var words = say.children, busy = false;
    var fill = function(){
      busy = false;
      var r = say.getBoundingClientRect(), k = (innerHeight * .92 - r.top) / (innerHeight * .5);
      for (var i = 0; i < words.length; i++) words[i].classList.toggle('off', i / words.length >= k);
    };
    addEventListener('scroll', function(){ if (!busy) { busy = true; requestAnimationFrame(fill); } }, {passive: true});
    addEventListener('resize', fill); fill();
  }

  // lightbox
  var lb = document.getElementById('lb');
  if (lb) {
    var lbi = lb.querySelector('img'), lbp = lb.querySelector('p');
    document.querySelectorAll('.zoom').forEach(function(b){
      b.addEventListener('click', function(){
        var im = b.querySelector('img'), cap = b.parentNode.querySelector('figcaption');
        lbi.src = im.dataset.full || im.currentSrc || im.src; lbi.alt = im.alt; lbp.innerHTML = cap ? cap.innerHTML : ''; lb.showModal();
      });
    });
    lb.querySelector('button').addEventListener('click', function(){ lb.close(); });
    lb.addEventListener('click', function(e){ if (e.target === lb) lb.close(); });
  }

  // 3D models: a still picture until someone asks for the live one
  document.querySelectorAll('.m3').forEach(function(f){
    var go = document.createElement('button'), msg = f.querySelector('.m3s');
    go.type = 'button'; go.className = 'm3go'; go.innerHTML = '<span>View in 3D</span>';
    go.setAttribute('aria-label', 'View in 3D: ' + f.dataset.label);
    go.addEventListener('click', function(){
      go.remove(); msg.textContent = 'Loading 3D model\u2026';
      import('./3d/viewer.js?v=2').then(function(v){ v.start(f); }, function(){ msg.textContent = "The 3D model couldn't load. Reload the page to try again."; });
    });
    f.querySelector('.m3v').appendChild(go);
  });

  // front page models: 36 ready-made pictures per turn, so dragging never needs the graphics card
  document.querySelectorAll('.spin').forEach(function(b){
    var N = 36, cols = 6, f = 0, from = 0, x0 = 0, down = false, moved = false, fr = null, asked = false;
    function load(){
      if (asked) return; asked = true;
      var im = new Image();
      im.onload = function(){ fr = document.createElement('div'); fr.className = 'fr'; fr.style.backgroundImage = 'url("' + im.src + '")'; b.appendChild(fr); show(); };
      im.onerror = function(){ asked = false; };
      im.src = b.dataset.sheet;
    }
    function show(){
      var i = ((Math.round(f) % N) + N) % N;
      b.setAttribute('aria-valuenow', i * 360 / N);
      if (!fr) return;
      fr.style.backgroundPosition = (i % cols) * 100 / (cols - 1) + '% ' + Math.floor(i / cols) * 100 / (N / cols - 1) + '%';
      b.classList.toggle('on', moved || i !== 0);
    }
    b.tabIndex = 0; b.setAttribute('role', 'slider'); b.setAttribute('aria-label', 'Turn the ' + b.dataset.label + ' model');
    b.setAttribute('aria-valuemin', 0); b.setAttribute('aria-valuemax', 350); b.setAttribute('aria-valuenow', 0);
    b.addEventListener('pointerenter', load); b.addEventListener('focus', load);
    b.addEventListener('pointerdown', function(e){ if (e.button) return; load(); down = true; moved = false; x0 = e.clientX; from = f; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', function(e){
      if (!down) return; var d = e.clientX - x0;
      if (Math.abs(d) > 5) moved = true;
      if (moved) { f = from - d * N / b.clientWidth; show(); }
    });
    b.addEventListener('pointerup', function(){ down = false; });
    b.addEventListener('pointercancel', function(){ down = false; });
    b.addEventListener('dragstart', function(e){ e.preventDefault(); });
    b.addEventListener('click', function(){ if (!moved) location.href = b.dataset.href; });
    b.addEventListener('keydown', function(e){
      if (e.key === 'ArrowLeft') f += 1; else if (e.key === 'ArrowRight') f -= 1; else if (e.key === 'Enter') { location.href = b.dataset.href; return; } else return;
      e.preventDefault(); moved = true; show();
    });
  });
})();
